// Unblinds the strict verdicts (verdicts-1..4.jsonl: {n, slot, grade, note}) with key.jsonl and prints
// strict acceptance (L8) by reader and bucket, the grades, and the earlier strict verdict of the whole-text Gemini v3
// circuit (../../2026-12-05-qa-formaliser/strict-judge) next to this judge's verdict, for calibration.
//   node score.mjs [--notes]
import {readFileSync, existsSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname, old = join(here, '../../2026-12-05-qa-formaliser/strict-judge')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const key = new Map(jl(join(here, 'key.jsonl')).map(k => [k.n, k]))
const verdicts = ['verdicts-1.jsonl', 'verdicts-2.jsonl', 'verdicts-3.jsonl', 'verdicts-4.jsonl'].filter(f => existsSync(join(here, f))).flatMap(f => jl(join(here, f)))
const got = new Map(verdicts.map(v => [v.n + v.slot, v]))
const out = []   // {reader, id, bucket, grade, note}
for (const k of key.values()) for (const [slot, readers] of Object.entries(k.slots)) {
  const v = got.get(k.n + slot)
  if (!v) { console.error(`no verdict for n=${k.n} ${slot}`); continue }
  for (const reader of readers) out.push({reader, id: k.id, bucket: k.bucket, grade: v.grade, note: v.note, n: k.n, slot})
}
const readers = ['cut-brainvss-max0', 'cut-brainvss-max20', 'cut-qa-max0', 'cut-qa-max20', 'whole-qa-gemini-v3']
const pct = (a, b) => b ? `${a}/${b} (${Math.round(100 * a / b)}%)` : '-'
console.log('| Reader | 21-40 | 41+ | all |\n| --- | ---: | ---: | ---: |')
for (const r of readers) {
  const cell = b => { const s = out.filter(o => o.reader === r && (b === 'all' || o.bucket === b)); return pct(s.filter(o => o.grade === 'L8').length, s.length) }
  console.log(`| ${r} | ${cell('21-40')} | ${cell('41+')} | ${cell('all')} |`)
}
for (const r of readers) console.log(r, 'grades:', Object.entries(out.filter(o => o.reader === r).reduce((m, o) => (m[o.grade] = (m[o.grade] ?? 0) + 1, m), {})).sort().map(([g, c]) => `${g} ${c}`).join(', '))
// calibration: earlier strict verdicts of the same whole-text Gemini v3 circuits
const oldKey = new Map(jl(join(old, 'key.jsonl')).map(k => [k.n, k]))
const oldV = new Map()
for (const v of jl(join(old, 'verdicts.jsonl'))) { const k = oldKey.get(v.n); if (k[v.slot] === 'gemini-v3') oldV.set(k.id, v.grade) }
const g = out.filter(o => o.reader === 'whole-qa-gemini-v3')
const both = g.filter(o => oldV.has(o.id))
console.log(`\nwhole-text Gemini v3: earlier judge accepted ${both.filter(o => oldV.get(o.id) === 'L8').length}/${both.length}, this judge ${both.filter(o => o.grade === 'L8').length}/${both.length}; ` +
  `same verdict on ${both.filter(o => (oldV.get(o.id) === 'L8') === (o.grade === 'L8')).length}`)
// per text: which variants pass
const ids = [...new Set(out.map(o => o.id))]
const ok = (id, r) => out.find(o => o.id === id && o.reader === r)?.grade === 'L8'
const count = f => ids.filter(f).length
console.log(`texts: cut-qa-max20 only ${count(id => ok(id, 'cut-qa-max20') && !ok(id, 'whole-qa-gemini-v3'))}, whole Gemini only ${count(id => !ok(id, 'cut-qa-max20') && ok(id, 'whole-qa-gemini-v3'))}, both ${count(id => ok(id, 'cut-qa-max20') && ok(id, 'whole-qa-gemini-v3'))}, neither ${count(id => !ok(id, 'cut-qa-max20') && !ok(id, 'whole-qa-gemini-v3'))}`)
console.log(`texts: any variant accepted ${count(id => readers.some(r => ok(id, r)))}, any cut variant ${count(id => readers.slice(0, 4).some(r => ok(id, r)))}`)
if (process.argv.includes('--notes')) for (const r of readers) {
  console.log(`\n## ${r} rejections`)
  for (const o of out.filter(o => o.reader === r && o.grade !== 'L8').sort((a, b) => a.id.localeCompare(b.id, 'en', {numeric: true}))) console.log(`- ${o.id} (${o.bucket}, ${o.grade}): ${o.note}`)
}
