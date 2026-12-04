// Score a reader on the fixed dev set of real segments (segments.csv) with the stored verdicts (verdicts.jsonl).
//   node score.mjs <readings.jsonl> [--name <reader>] [--packet <dir>] [--out <result.json>]
//       readings: lines {text, sop} (more fields are ignored; a missing segment counts as no reading).
//       Prints accepted / rejected / not yet judged per source and class, and the estimated share of accepted
//       segments over the whole pool (weights.json). With --packet, writes the circuits not judged yet to
//       <dir>/<source>/<name>.circuits.jsonl ({n, text, sop}) for webmeet-dataset tools/real-turns/judge-labels.sh 4 <dir>.
//   node score.mjs merge <dir> [--name <reader>]   adds the verdicts the judge wrote in <dir> to verdicts.jsonl
//   node score.mjs weights                          refreshes weights.json from route-segments.mjs stats
// A reading is accepted when a verdict for the same text and the same core (lib/syntax.mjs coreOf) has grade L8, L9
// or L10 (the judge's accepting grades; L1-L6 are rejections). A reading that is missing or fails validateSyntax is
// rejected without a judge ("no valid reading").
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {coreOf, validateSyntax} from '../../lib/syntax.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const lines = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const accepting = grade => ['L8', 'L9', 'L10'].includes(grade)
const classes = ['agree', 'differ', 'one'], sources = ['gsm8k', 'oasst2', 'wildchat']
const [header, ...body] = readCsv(readFileSync(join(here, 'segments.csv'), 'utf8'))
const segments = body.filter(r => r.length > 1).map(r => Object.fromEntries(header.map((h, k) => [h, r[k]])))
const verdictsFile = join(here, 'verdicts.jsonl'), verdicts = new Map(lines(verdictsFile).map(v => [v.text + '\0' + v.core, v]))

if (files[0] === 'weights') {
  const route = join(here, '../../../webmeet-dataset/tools/real-turns/route-segments.mjs')
  const counts = JSON.parse(execFileSync('node', [route, 'stats'], {encoding: 'utf8', maxBuffer: 1 << 26}))
  writeFileSync(join(here, 'weights.json'), JSON.stringify({made: new Date().toISOString().slice(0, 10),
    by: 'webmeet-dataset tools/real-turns/route-segments.mjs stats (the pool files read by both spaCy and rVSS)', counts}, null, 1) + '\n')
  console.log(JSON.stringify(counts))
} else if (files[0] === 'merge') {
  const dir = resolve(files[1]), name = named.name
  let added = 0
  for (const source of sources) {
    if (!existsSync(join(dir, source))) continue
    for (const file of readdirSync(join(dir, source)).filter(f => f.endsWith('.circuits.jsonl'))) {
      const base = join(dir, source, file.replace(/\.circuits\.jsonl$/u, ''))
      const byN = new Map(lines(base + '.circuits.jsonl').map(r => [r.n, r]))
      for (const v of lines(base + '.verdicts.jsonl')) {
        const {text, sop} = byN.get(v.n), core = coreOf(text, sop)
        if (verdicts.has(text + '\0' + core)) continue
        const line = {text, core, sop, grade: v.grade, note: v.note, reader: name ?? file.replace(/\.circuits\.jsonl$/u, ''), judge: 'codex gpt-6.2-sol medium', batch: named.batch ?? 'dev-' + new Date().toISOString().slice(0, 10)}
        verdicts.set(text + '\0' + core, line); appendFileSync(verdictsFile, JSON.stringify(line) + '\n'); added++
      }
    }
  }
  console.log(`${added} verdicts added; ${verdicts.size} in verdicts.jsonl`)
} else {
  if (!files[0]) { console.error('Usage: node score.mjs <readings.jsonl> [--name reader] [--packet dir] [--out result.json] | merge <dir> | weights'); process.exit(2) }
  const name = named.name ?? files[0].split('/').pop().replace(/\..*$/u, '')
  const readings = new Map(lines(resolve(files[0])).map(r => [r.text, r.sop]))
  const cell = () => ({segments: 0, accepted: 0, rejected: 0, invalid: 0, unjudged: 0})
  const table = {}, packet = {}
  for (const s of segments) {
    const c = ((table[s.source] ??= {})[s.class] ??= cell()); c.segments++
    const sop = readings.get(s.text)
    if (!sop || !validateSyntax(s.text, sop).valid) { c.invalid++; continue }
    const v = verdicts.get(s.text + '\0' + coreOf(s.text, sop))
    if (!v) { c.unjudged++; (packet[s.source] ??= []).push({text: s.text, sop}) } else if (accepting(v.grade)) c.accepted++; else c.rejected++
  }
  const weights = JSON.parse(readFileSync(join(here, 'weights.json'), 'utf8')).counts
  const rate = c => c.accepted + c.rejected + c.invalid ? c.accepted / (c.accepted + c.rejected + c.invalid) : null
  const estimate = {}
  let total = 0, all = 0
  for (const source of sources) {
    const w = weights[source], read = classes.reduce((sum, k) => sum + w[k], 0)
    estimate[source] = classes.reduce((sum, k) => sum + w[k] / read * (rate(table[source][k]) ?? 0), 0)
    total += estimate[source] * w.segments; all += w.segments
  }
  estimate.total = total / all
  const pct = x => x === null ? '-' : (100 * x).toFixed(1) + '%'
  console.log(`${name} on ${segments.length} real segments (accepted / judged; not yet judged in brackets)`)
  console.log('| Source and class | Accepted |\n| --- | --- |')
  for (const source of sources) for (const k of classes) {
    const c = table[source][k]
    console.log(`| ${source} ${k} | ${c.accepted} of ${c.segments - c.unjudged} (${pct(rate(c))})${c.unjudged ? ` [${c.unjudged} not judged]` : ''}${c.invalid ? `, ${c.invalid} without a valid reading` : ''} |`)
  }
  for (const source of sources) console.log(`| ${source}, weighted by class shares | ${pct(estimate[source])} |`)
  console.log(`| All sources, weighted by pool size | ${pct(estimate.total)} |`)
  if (named.packet) for (const [source, rows] of Object.entries(packet)) {
    mkdirSync(join(resolve(named.packet), source), {recursive: true})
    writeFileSync(join(resolve(named.packet), source, name + '.circuits.jsonl'), rows.map((r, i) => JSON.stringify({n: i + 1, ...r})).join('\n') + '\n')
    console.log(`${rows.length} ${source} circuits to judge -> ${join(named.packet, source, name + '.circuits.jsonl')}`)
  }
  if (named.out) writeFileSync(resolve(named.out), JSON.stringify({reader: name, table, estimate, weights}, null, 1) + '\n')
}
