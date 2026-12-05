// Unblinds the strict verdicts (verdicts-1..4.jsonl) with key.jsonl, adds the reused earlier verdicts (reused.jsonl),
// and prints strict acceptance (L8) by reader and bucket, plus the calibration circuit (Gemini cut + qa, max0) against
// its earlier verdict (../../2026-12-05-cut-then-read/strict-judge).
//   node score.mjs [--notes]
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname, old = join(here, '../../2026-12-05-cut-then-read/strict-judge')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const got = new Map([1, 2, 3, 4].flatMap(k => jl(join(here, `verdicts-${k}.jsonl`))).map(v => [v.n + v.slot, v]))
const out = jl(join(here, 'reused.jsonl')).map(r => ({...r, reused: true}))
for (const k of jl(join(here, 'key.jsonl'))) for (const [slot, readers] of Object.entries(k.slots)) {
  const v = got.get(k.n + slot); if (!v) { console.error(`no verdict n=${k.n} ${slot}`); continue }
  for (const reader of readers) out.push({reader, id: k.id, bucket: k.bucket, grade: v.grade, note: v.note})
}
const pct = (a, b) => b ? `${a}/${b} (${Math.round(100 * a / b)}%)` : '-'
const readers = ['tiny-brainvss', 'tiny-brainvss-standalone', 'tiny-qa', 'gemini-cut-qa-max0']
console.log('| Reader | 21-40 | 41+ | all 50 |\n| --- | ---: | ---: | ---: |')
for (const r of readers) { const cell = b => { const s = out.filter(o => o.reader === r && (b === 'all' || o.bucket === b)); return pct(s.filter(o => o.grade === 'L8').length, s.length) }; console.log(`| ${r} | ${cell('21-40')} | ${cell('41+')} | ${cell('all')} |`) }
for (const r of readers) console.log(r, 'grades:', Object.entries(out.filter(o => o.reader === r).reduce((m, o) => (m[o.grade] = (m[o.grade] ?? 0) + 1, m), {})).sort().map(([g, c]) => `${g} ${c}`).join(', '), '; reused', out.filter(o => o.reader === r && o.reused).length)
// calibration
const oldKey = jl(join(old, 'key.jsonl')), oldV = new Map([1, 2, 3, 4].flatMap(k => jl(join(old, `verdicts-${k}.jsonl`))).map(v => [v.n + v.slot, v]))
const before = new Map(); for (const k of oldKey) for (const [slot, rs] of Object.entries(k.slots)) if (rs.includes('cut-qa-max0')) before.set(k.id, oldV.get(k.n + slot)?.grade)
const cal = out.filter(o => o.reader === 'gemini-cut-qa-max0'), same = cal.filter(o => (o.grade === 'L8') === (before.get(o.id) === 'L8')).length
console.log(`calibration: Gemini cut + qa max0 accepted ${cal.filter(o => o.grade === 'L8').length}/50 now, ${[...before.values()].filter(g => g === 'L8').length}/50 by the earlier judge; same verdict on ${same}/50`)
const both = id => ['tiny-brainvss', 'tiny-brainvss-standalone'].map(r => out.find(o => o.reader === r && o.id === id)?.grade)
const diff = [...new Set(out.map(o => o.id))].filter(id => { const [a, b] = both(id); return (a === 'L8') !== (b === 'L8') })
console.log('brainVSS mechanical vs standalone differ on:', diff.map(id => `${id} (${both(id).join(' -> ')})`).join(', ') || 'none')
if (process.argv.includes('--notes')) for (const o of out.filter(o => o.grade !== 'L8' && o.reader !== 'gemini-cut-qa-max0')) console.log(o.reader, o.id, o.grade, o.note)
