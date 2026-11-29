// A second judge on a sample of the circuits Sol judged in this run: gpt-6.2-astra (effort high, --mode full).
//   node eval-results/2026-11-29-nlu-benchmark/judging/astra/astra.mjs draw [--size 300] [--seed nlu-astra-2026-11-29]
//     part-astra.csv: <size> circuits Sol judged in judging/verdicts-<k>.jsonl, half accepted by Sol and half rejected,
//     drawn by a seeded hash of text and core (the same circuit as Sol saw, never Sol's correction); n = the run's item n
//   node tests/benchmark/syntax/codex/judge-batch.mjs eval-results/2026-11-29-nlu-benchmark/judging/astra/part-astra.csv \
//     --model gpt-6.2-astra --effort high --mode full --rows 150
//   node eval-results/2026-11-29-nlu-benchmark/judging/astra/astra.mjs compare
//     agreement of the two judges (accept / reject), raw and weighted back to Sol's accept / reject shares in the run,
//     and on disagreement the grades and notes of both; writes agreement.json and agreement.md here.
// Astra's verdicts are kept here only (part-astra.verdicts.jsonl): they never count in the run's levels.
import {readFileSync, writeFileSync, existsSync, readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {writeCsv} from '../../../../tests/benchmark/syntax/lib.mjs'

const here = dirname(fileURLToPath(import.meta.url)), judging = join(here, '..'), runDir = join(judging, '..')
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d }
const readJsonl = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const items = new Map(readJsonl(join(runDir, 'key/items.jsonl')).map(i => [i.n, i]))
const sol = new Map()
for (const k of readdirSync(judging).map(f => /^verdicts-(\d+)\.jsonl$/u.exec(f)?.[1]).filter(Boolean)) for (const v of readJsonl(join(judging, `verdicts-${k}.jsonl`))) sol.set(v.n, v)
const sourceOf = item => { const text = item.text; return sourceByText.get(text) ?? '?' }
const sourceByText = new Map()
{
  const {gunzipSync} = await import('node:zlib')
  for (const row of JSON.parse(gunzipSync(readFileSync(join(runDir, 'sample.json.gz'))))) sourceByText.set(row.text, row.id.split('/')[1])
}

if (args[0] === 'draw') {
  const size = Number(opt('--size', 300)), seed = opt('--seed', 'nlu-astra-2026-11-29')
  const rank = item => createHash('sha256').update(seed + '\0' + item.text + '\0' + item.core).digest('hex')
  const pick = accepted => [...sol.values()].filter(v => (v.grade === 'L8') === accepted).map(v => items.get(v.n))
    .map(item => ({item, at: rank(item)})).sort((a, b) => a.at < b.at ? -1 : 1).slice(0, size / 2).map(x => x.item)
  const chosen = [...pick(true), ...pick(false)].sort((a, b) => a.n - b.n)
  writeFileSync(join(here, 'part-astra.csv'), writeCsv(['n', 'text', 'sop'], chosen.map(i => [i.n, i.text, i.sop])))
  console.log(`part-astra.csv: ${chosen.length} circuits (${chosen.filter(i => sol.get(i.n).grade === 'L8').length} accepted by Sol) of ${sol.size} Sol verdicts`)
} else if (args[0] === 'compare') {
  const astra = readJsonl(join(here, 'part-astra.verdicts.jsonl'))
  const solAccepted = [...sol.values()].filter(v => v.grade === 'L8').length, solRejected = sol.size - solAccepted
  const cell = {AA: 0, AR: 0, RA: 0, RR: 0}, disagreements = [], gradePairs = {}
  for (const a of astra) {
    const s = sol.get(a.n), item = items.get(a.n)
    const key = (s.grade === 'L8' ? 'A' : 'R') + (a.grade === 'L8' ? 'A' : 'R')
    cell[key]++
    if (key === 'RR') gradePairs[`${s.grade}/${a.grade}`] = (gradePairs[`${s.grade}/${a.grade}`] ?? 0) + 1
    if (key[0] !== key[1]) disagreements.push({n: a.n, source: sourceOf(item), text: item.text, sol: {grade: s.grade, note: s.note}, astra: {grade: a.grade, note: a.note}, sources: item.sources})
  }
  const total = astra.length, nA = cell.AA + cell.AR, nR = cell.RA + cell.RR
  const agreeA = nA ? cell.AA / nA : null, agreeR = nR ? cell.RR / nR : null
  const weighted = (solAccepted * agreeA + solRejected * agreeR) / sol.size
  const sameGrade = Object.entries(gradePairs).filter(([p]) => p.split('/')[0] === p.split('/')[1]).reduce((s, [, c]) => s + c, 0)
  const out = {judged: total, cells: cell, solAcceptedInRun: solAccepted, solRejectedInRun: solRejected,
    agreementRaw: (cell.AA + cell.RR) / total, astraAcceptsSolAccepted: agreeA, astraRejectsSolRejected: agreeR, agreementWeightedToRun: weighted,
    bothRejectSameGrade: sameGrade, bothReject: cell.RR, gradePairsBothReject: gradePairs, disagreements}
  writeFileSync(join(here, 'agreement.json'), JSON.stringify(out, null, 1) + '\n')
  const p = x => x === null ? '—' : (100 * x).toFixed(1) + '%'
  let md = `# Sol and Astra on the same circuits\n\n${total} circuits that gpt-6.2-sol judged in this run (half accepted, half rejected by Sol), judged again by gpt-6.2-astra (effort high, --mode full).\n\n`
  md += '| Sol \\ Astra | Astra accepts | Astra rejects |\n| --- | ---: | ---: |\n'
  md += `| Sol accepted (${nA}) | ${cell.AA} | ${cell.AR} |\n| Sol rejected (${nR}) | ${cell.RA} | ${cell.RR} |\n\n`
  md += '| Measure | Value |\n| --- | ---: |\n'
  md += `| agreement on the sample (accept / reject) | ${p(out.agreementRaw)} |\n| Astra accepts what Sol accepted | ${p(agreeA)} |\n| Astra rejects what Sol rejected | ${p(agreeR)} |\n`
  md += `| agreement weighted to the run's shares (${solAccepted} accepted, ${solRejected} rejected by Sol) | ${p(weighted)} |\n| both reject with the same grade | ${sameGrade} of ${cell.RR} |\n\n`
  md += '## Disagreements\n\n'
  for (const d of disagreements) md += `- n=${d.n} (${d.source}) "${d.text}"\n  - Sol ${d.sol.grade}: ${d.sol.note || '(accepted)'}\n  - Astra ${d.astra.grade}: ${d.astra.note || '(accepted)'}\n`
  writeFileSync(join(here, 'agreement.md'), md)
  console.log(md)
} else { console.error('first argument: draw or compare'); process.exit(2) }
