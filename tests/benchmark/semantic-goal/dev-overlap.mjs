// Smatch-style overlap (overlap.mjs) of rule outputs with the written labels of TRAINING-side rows, for several rule
// versions on the same rows: a quick development measure between judged comparisons (labels are written by LLMs and
// partly wrong, so it orders changes; it does not replace the judge).
//   node tests/benchmark/semantic-goal/dev-overlap.mjs <rows.csv> <baseline.A.jsonl> [<baseline.B.jsonl> ...]
import {readFileSync} from 'node:fs'
import {readCsv} from '../syntax/lib.mjs'
import {overlap} from './overlap.mjs'

const [rowsFile, ...outs] = process.argv.slice(2)
const [header, ...body] = readCsv(readFileSync(rowsFile, 'utf8'))
const labels = new Map(body.filter(r => r.length > 1).map(r => [JSON.stringify([r[header.indexOf('context')] ?? '', r[header.indexOf('input')]]),
  r.filter((c, k) => header[k].startsWith('goal') && c.trim())]))
for (const f of outs) {
  let match = 0, tested = 0, written = 0
  for (const r of readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))) {
    const gold = labels.get(JSON.stringify([r.context ?? '', r.input]))
    if (!gold) continue
    const o = overlap(r.goals, gold)
    match += o.matched; tested += o.testTriples; written += o.goldTriples
  }
  const p = match / tested, rc = match / written
  console.log(`${f.split('/').pop()}: precision ${(100 * p).toFixed(2)} recall ${(100 * rc).toFixed(2)} F1 ${(200 * p * rc / (p + rc)).toFixed(2)}`)
}
