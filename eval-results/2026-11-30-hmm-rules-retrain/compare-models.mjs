// One-off: two hmm-rules models on the 1,600 messages of the seed-1 official sample, with no judge: how many circuits
// equal a variant of the label (level L9 of the benchmark: the same core as sop, sop2 or sop3), and how many circuits
// differ between the two models. Labels: those kept before the official run (key/labels-before.jsonl), so the count of
// the as-is model equals its L9 of the official tables; --labels-now reads nlu/ as it is now instead.
//   node compare-models.mjs <outputs A .jsonl> <outputs B .jsonl> [--labels-now]
import {readFileSync} from 'node:fs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabelsBefore, readLabels, isVariant, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const runDir = root + 'eval-results/2026-11-30-official-1'
const [fileA, fileB] = process.argv.slice(2)
const labels = process.argv.includes('--labels-now') ? readLabels('/home/salboaie/work/sopworlds/webmeet-dataset/nlu') : readLabelsBefore(runDir)
const read = file => new Map(readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)).map(row => [row.text, {id: row.id, core: row.sop ? normalForm(row.text, row.sop)?.core ?? null : null}]))
const a = read(fileA), b = read(fileB)
const out = {labels: process.argv.includes('--labels-now') ? 'nlu/ now' : 'before the official run', messages: a.size, labelled: 0,
  A: {file: fileA, circuits: 0, L9: 0}, B: {file: fileB, circuits: 0, L9: 0}, sameCircuit: 0, changed: 0, L9both: 0, L9onlyA: 0, L9onlyB: 0, changedBySource: {}}
for (const [text, x] of a) {
  const y = b.get(text) ?? {core: null}
  if (labels.has(text)) out.labelled++
  const okA = isVariant(labels, text, x.core), okB = isVariant(labels, text, y.core)
  if (x.core) out.A.circuits++
  if (y.core) out.B.circuits++
  if (okA) out.A.L9++
  if (okB) out.B.L9++
  if (okA && okB) out.L9both++; else if (okA) out.L9onlyA++; else if (okB) out.L9onlyB++
  const source = x.id.split('/')[1], s = out.changedBySource[source] ??= {messages: 0, changed: 0, L9A: 0, L9B: 0}
  s.messages++; if (okA) s.L9A++; if (okB) s.L9B++
  if (x.core === y.core) out.sameCircuit++; else { out.changed++; s.changed++ }
}
console.log(JSON.stringify(out, null, 2))
