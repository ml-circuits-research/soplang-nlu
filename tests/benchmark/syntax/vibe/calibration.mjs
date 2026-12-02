// Calibrates a cheap vibe judge against Codex's verdicts of an official run.
//   node tests/benchmark/syntax/vibe/calibration.mjs build <runDir> <outDir> [--accepted 85] [--rejected 85] [--labels 30] [--seed vibe-cal-1]
//     writes <outDir>/calibration.csv (n, text, sop: what the judge sees) and <outDir>/calibration.key.jsonl (n, kind:
//     accepted | rejected | label, codex grade, sources). Pairs: items of the run's NLU sample (no linked spans) that Codex
//     judged in the run, preferring circuits of the brainVSS readers (the readers the judge will be used for), half
//     accepted (L8) and half rejected; plus label circuits (L9, equal to a label, must be accepted). One pair per text.
//   node tests/benchmark/syntax/vibe/calibration.mjs score <outDir> <verdicts.jsonl …>
//     prints per verdicts file: agreement with Codex, false-accept rate (accepts what Codex rejected), false-reject
//     rate, L9 acceptance, rows without a verdict.
import {readFileSync, writeFileSync, readdirSync, mkdirSync} from 'node:fs'
import {join, resolve, basename} from 'node:path'
import {createHash} from 'node:crypto'
import {readJsonl, readSample, writeCsv} from '../lib.mjs'

const [cmd, ...rest] = process.argv.slice(2), named = {}, pos = []
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) named[rest[i].slice(2)] = rest[++i]; else pos.push(resolve(rest[i])) }
const rank = (seed, s) => createHash('sha256').update(seed + '\0' + s).digest('hex')

if (cmd === 'build') {
  const [runDir, outDir] = pos, seed = named.seed ?? 'vibe-cal-1'
  const nA = Number(named.accepted ?? 85), nR = Number(named.rejected ?? 85), nL = Number(named.labels ?? 30)
  const texts = new Set(readSample(join(runDir, 'sample.json.gz')).map(m => m.text))
  const verdicts = new Map()
  for (const f of readdirSync(join(runDir, 'judging')).filter(f => /^verdicts-\d+\.jsonl$/u.test(f))) for (const v of readJsonl(join(runDir, 'judging', f))) verdicts.set(v.n, v)
  const items = readJsonl(join(runDir, 'key/items.jsonl')).filter(i => !i.span && texts.has(i.text) && verdicts.has(i.n))
  const brain = i => i.sources.some(s => /^brainvss-.*gb(\.|$)/u.test(s))
  const order = items.map(i => ({...i, brain: brain(i), r: rank(seed, i.text + '\0' + i.core)})).sort((a, b) => (b.brain - a.brain) || a.r.localeCompare(b.r))
  const used = new Set(), picked = []
  const take = (want, kind, ok) => { let k = 0; for (const i of order) { if (k >= want) break; if (used.has(i.text) || !ok(verdicts.get(i.n).grade)) continue; used.add(i.text); picked.push({text: i.text, sop: i.sop, kind, codex: verdicts.get(i.n).grade, sources: i.sources}); k++ } }
  take(nA, 'accepted', g => g === 'L8'); take(nR, 'rejected', g => g !== 'L8')
  const labels = readJsonl(join(runDir, 'key/labels-before.jsonl')).filter(l => texts.has(l.text) && !used.has(l.text) && l.label).sort((a, b) => rank(seed, a.text).localeCompare(rank(seed, b.text))).slice(0, nL)
  for (const l of labels) picked.push({text: l.text, sop: l.label, kind: 'label', codex: 'L9', sources: ['label']})
  picked.sort((a, b) => rank(seed + 'order', a.text).localeCompare(rank(seed + 'order', b.text)))
  picked.forEach((p, k) => p.n = k + 1)
  mkdirSync(outDir, {recursive: true})
  writeFileSync(join(outDir, 'calibration.csv'), writeCsv(['n', 'text', 'sop'], picked.map(p => [p.n, p.text, p.sop])))
  writeFileSync(join(outDir, 'calibration.key.jsonl'), picked.map(p => JSON.stringify({n: p.n, kind: p.kind, codex: p.codex, sources: p.sources, text: p.text})).join('\n') + '\n')
  const count = k => picked.filter(p => p.kind === k).length
  console.log(`${picked.length} pairs: ${count('accepted')} accepted, ${count('rejected')} rejected, ${count('label')} labels; brainVSS circuits among the judged: ${picked.filter(p => p.kind !== 'label' && p.sources.some(s => s.startsWith('brainvss'))).length}`)
} else if (cmd === 'score') {
  const [outDir, ...vfiles] = pos
  const key = readJsonl(join(outDir, 'calibration.key.jsonl'))
  const pct = (a, b) => b ? `${(100 * a / b).toFixed(1)}% (${a}/${b})` : '-'
  console.log('| Verdicts | Agreement with Codex (judged pairs) | False accepts (of Codex rejections) | False rejects (of Codex acceptances) | L9 accepted | No verdict |')
  console.log('| --- | ---: | ---: | ---: | ---: | ---: |')
  for (const f of vfiles) {
    const v = new Map(readJsonl(f).map(x => [x.n, x]))
    const s = {agree: 0, judged: 0, fa: 0, rej: 0, fr: 0, acc: 0, l9: 0, labels: 0, none: 0}
    for (const k of key) {
      const x = v.get(k.n)
      if (!x) { s.none++; if (k.kind === 'label') s.labels++; else if (k.kind === 'accepted') s.acc++; else s.rej++; continue }
      const yes = x.grade === 'L8'
      if (k.kind === 'label') { s.labels++; if (yes) s.l9++; continue }
      s.judged++
      if (k.kind === 'accepted') { s.acc++; if (yes) s.agree++; else s.fr++ } else { s.rej++; if (!yes) s.agree++; else s.fa++ }
    }
    console.log(`| ${basename(f)} | ${pct(s.agree, s.judged)} | ${pct(s.fa, s.rej)} | ${pct(s.fr, s.acc)} | ${pct(s.l9, s.labels)} | ${s.none} |`)
  }
} else { console.error('Usage: calibration.mjs build <runDir> <outDir> | score <outDir> <verdicts.jsonl …>'); process.exit(2) }
