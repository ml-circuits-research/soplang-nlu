// Count the rows a judge found complete: node score-rows.mjs <rows.jsonl> <verdicts.jsonl>... [--complete out.jsonl]
// A row counts when the judge gave a verdict on the row with exactly these goals; rows not judged are reported apart.
// Rows with `clean: false` (convert-rows.mjs) are counted apart as well.
import {readFileSync, writeFileSync} from 'node:fs'
const {readVerdicts, rowKey, goalKey} = await import('/home/salboaie/work/sopworlds/soplang-nlu/tests/benchmark/semantic-goal/judge.mjs')
const args = process.argv.slice(2), k = args.indexOf('--complete'), out = k >= 0 ? args.splice(k, 2)[1] : null
const [rowsFile, ...files] = args
const rows = readFileSync(rowsFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const v = readVerdicts(...files)
const t = {rows: rows.length, judged: 0, complete: 0, clean: 0, cleanJudged: 0, cleanComplete: 0, goals: 0, accepted: 0}, kept = [], causes = {}
for (const r of rows) {
  const verdict = v.rows.get(rowKey(r.context ?? '', r.input, r.goals))
  const clean = r.clean !== false
  if (clean) t.clean++
  for (const g of r.goals) { const x = v.goals.get(goalKey(r.context ?? '', r.input, g)); if (x) { t.goals++; if (x.verdict === 'accept') t.accepted++; else causes[x.cause] = (causes[x.cause] ?? 0) + 1 } }
  if (!verdict) continue
  t.judged++; if (clean) t.cleanJudged++
  if (verdict.verdict === 'complete') { t.complete++; if (clean) t.cleanComplete++; kept.push(r) }
}
console.log(JSON.stringify(t), JSON.stringify(causes))
if (out) writeFileSync(out, kept.map(r => JSON.stringify({source: r.source, context: r.context ?? '', input: r.input, syntax: r.syntax, goals: r.goals})).join('\n') + '\n')
