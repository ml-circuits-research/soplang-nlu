// Unblinds verdicts-*.jsonl with key.jsonl, adds reused.jsonl (earlier verdicts of identical circuits), adds the
// earlier strict verdicts of tiny-it2 + brainVSS c14 (../../2026-12-05-tiny-cutter/strict-judge round 4, reader
// "tiny2-brainvss"), and prints strict acceptance (L8) by reader and bucket.
//   node score.mjs [--notes]
import {readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname, old = join(here, '../../2026-12-05-tiny-cutter/strict-judge')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const unblind = (dir, prefix) => {
  const got = new Map(readdirSync(dir).filter(f => f.startsWith(`${prefix}verdicts-`)).flatMap(f => jl(join(dir, f))).map(v => [v.n + v.slot, v]))
  const out = jl(join(dir, `${prefix}reused.jsonl`)).map(r => ({...r, reused: true}))
  for (const k of jl(join(dir, `${prefix}key.jsonl`))) for (const [slot, readers] of Object.entries(k.slots)) {
    const v = got.get(k.n + slot); if (!v) { console.error(`no verdict ${prefix}n=${k.n} ${slot}`); continue }
    for (const reader of readers) out.push({reader, id: k.id, bucket: k.bucket, grade: v.grade, note: v.note})
  }
  return out
}
const out = [...unblind(here, ''), ...unblind(old, 'r4-').filter(o => o.reader === 'tiny2-brainvss').map(o => ({...o, reader: 'it2-c14 (earlier)'}))]
const readers = [...new Set(out.map(o => o.reader))]
const pct = (a, b) => b ? `${a}/${b} (${Math.round(100 * a / b)}%)` : '-'
console.log('| Cut + reader | 21-40 | 41+ | all 50 |\n| --- | ---: | ---: | ---: |')
for (const r of readers) { const cell = b => { const s = out.filter(o => o.reader === r && (b === 'all' || o.bucket === b)); return pct(s.filter(o => o.grade === 'L8').length, s.length) }; console.log(`| ${r} | ${cell('21-40')} | ${cell('41+')} | ${cell('all')} |`) }
for (const r of readers) console.log(r, 'grades:', Object.entries(out.filter(o => o.reader === r).reduce((m, o) => (m[o.grade] = (m[o.grade] ?? 0) + 1, m), {})).sort().map(([g, c]) => `${g} ${c}`).join(', '), '; reused', out.filter(o => o.reader === r && o.reused).length)
const g = (r, id) => out.find(o => o.reader === r && o.id === id)?.grade, ids = [...new Set(out.map(o => o.id))]
for (const r of readers.filter(x => x !== 'it2-c14 (earlier)')) console.log(`${r} vs it2-c14: accepted only by ${r}: ${ids.filter(id => g(r, id) === 'L8' && g('it2-c14 (earlier)', id) !== 'L8').join(' ') || '-'}; only by it2-c14: ${ids.filter(id => g('it2-c14 (earlier)', id) === 'L8' && g(r, id) !== 'L8').join(' ') || '-'}`)
if (process.argv.includes('--notes')) for (const o of out.filter(o => o.grade !== 'L8' && !o.reader.includes('earlier'))) console.log(o.reader, o.id, o.grade, o.note)
