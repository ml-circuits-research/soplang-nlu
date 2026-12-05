// Round 2 (and later rounds): unblinds r<k>-verdicts-*.jsonl with r<k>-key.jsonl, adds r<k>-reused.jsonl, prints
// strict acceptance (L8) by reader and bucket.
//   node score-r.mjs <k> <readers,comma,separated> [--notes]
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname, old = join(here, '../../2026-12-05-cut-then-read/strict-judge')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
import {readdirSync} from 'node:fs'
const R = process.argv[2], readers = process.argv[3].split(',')
const got = new Map(readdirSync(here).filter(f => f.startsWith(`r${R}-verdicts-`)).flatMap(f => jl(join(here, f))).map(v => [v.n + v.slot, v]))
const out = jl(join(here, `r${R}-reused.jsonl`)).map(r => ({...r, reused: true}))
for (const k of jl(join(here, `r${R}-key.jsonl`))) for (const [slot, readers] of Object.entries(k.slots)) {
  const v = got.get(k.n + slot); if (!v) { console.error(`no verdict n=${k.n} ${slot}`); continue }
  for (const reader of readers) out.push({reader, id: k.id, bucket: k.bucket, grade: v.grade, note: v.note})
}
const pct = (a, b) => b ? `${a}/${b} (${Math.round(100 * a / b)}%)` : '-'
console.log('| Reader | 21-40 | 41+ | all 50 |\n| --- | ---: | ---: | ---: |')
for (const r of readers) { const cell = b => { const s = out.filter(o => o.reader === r && (b === 'all' || o.bucket === b)); return pct(s.filter(o => o.grade === 'L8').length, s.length) }; console.log(`| ${r} | ${cell('21-40')} | ${cell('41+')} | ${cell('all')} |`) }
for (const r of readers) console.log(r, 'grades:', Object.entries(out.filter(o => o.reader === r).reduce((m, o) => (m[o.grade] = (m[o.grade] ?? 0) + 1, m), {})).sort().map(([g, c]) => `${g} ${c}`).join(', '), '; reused', out.filter(o => o.reader === r && o.reused).length)
const g = (r, id) => out.find(o => o.reader === r && o.id === id)?.grade
const [ra, rb] = readers, ids = [...new Set(out.map(o => o.id))]
if (rb) console.log(`${ra} vs ${rb}: accepted only by the first ${ids.filter(id => g(ra, id) === 'L8' && g(rb, id) !== 'L8').join(' ') || '-'}; only by the second ${ids.filter(id => g(rb, id) === 'L8' && g(ra, id) !== 'L8').join(' ') || '-'}`)
if (process.argv.includes('--notes')) for (const o of out.filter(o => o.grade !== 'L8' && true)) console.log(o.reader, o.id, o.grade, o.note)
