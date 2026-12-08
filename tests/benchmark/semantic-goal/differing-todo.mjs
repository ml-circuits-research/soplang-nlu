// node tests/benchmark/semantic-goal/differing-todo.mjs <out.jsonl> <run A> <run B> [<run C> ...]
// The rows of run A whose goal circuits differ from run B (same row, same goal index), with the differing goals of every
// run given (deduplicated): input for local-wire-judge.mjs wires.
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const [out, A, ...Bs] = process.argv.slice(2)
const rows = d => new Map(readFileSync(join(d, 'baseline.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => [JSON.stringify([r.context ?? '', r.input]), r]))
const a = rows(A), bs = Bs.map(rows), lines = []
let n = 0
for (const [k, ra] of a) {
  const goals = new Set()
  for (const b of bs) { const rb = b.get(k); if (!rb) continue
    const len = Math.max(ra.goals.length, rb.goals.length)
    for (let i = 0; i < len; i++) if (ra.goals[i] !== rb.goals[i]) { if (ra.goals[i] !== undefined) goals.add(ra.goals[i]); if (rb.goals[i] !== undefined) goals.add(rb.goals[i]) } }
  if (goals.size) { n += goals.size; lines.push(JSON.stringify({context: ra.context ?? '', input: ra.input, goals: [...goals]})) }
}
writeFileSync(out, lines.join('\n') + '\n'); console.log(JSON.stringify({rows: lines.length, goals: n}))
