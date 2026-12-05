// Unblinds the strict verdicts of a packet and prints acceptance by status (unanimous / repaired), bucket and source.
//   node score.mjs <name>
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const name = process.argv[2], jl = f => readFileSync(join(import.meta.dirname, f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const key = new Map(jl(`key-${name}.jsonl`).map(k => [k.n, k])), verdicts = jl(`verdicts-${name}.jsonl`)
const rows = verdicts.map(v => ({...key.get(v.n), ...v}))
const line = (label, set) => console.log(`${label.padEnd(22)} ${set.filter(r => r.grade === 'L8').length} of ${set.length} (${(100 * set.filter(r => r.grade === 'L8').length / set.length).toFixed(1)}%)`)
line('all', rows)
for (const field of ['status', 'bucket', 'source']) for (const v of [...new Set(rows.map(r => r[field]))].sort()) line(`${field} ${v}`, rows.filter(r => r[field] === v))
for (const r of rows.filter(r => r.grade !== 'L8' || r.note)) console.log(`  n${r.n} ${r.status} ${r.bucket} ${r.grade}: ${r.note}`)
