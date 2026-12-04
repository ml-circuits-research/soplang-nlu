// Convert rows {source, input, syntax} again with the current rules baseline (strategies/goal-rules), for judging the
// same sentences before and after a change of the rule tables.
//   node convert-rows.mjs <rows.jsonl> <out.jsonl>
// Writes {source, context, input, syntax, goals, clean} per row; clean: no decision with more than one candidate and no
// undecided linking key (the criterion of select-rules-only.mjs). The syntax circuit of a row covers the whole text, so
// the text is sent as one piece (select-rules-only.mjs gave the whole circuit to every sentence of a text of several
// sentences, which wrote every goal once per sentence).
import {readFileSync, writeFileSync} from 'node:fs'
const nlu = '/home/salboaie/work/sopworlds/soplang-nlu'
const {createGoalSession} = await import(nlu + '/lib/goal-session.mjs')
const {goalRules} = await import(nlu + '/strategies/goal-rules/index.mjs')
const {goalSchema} = await import(nlu + '/lib/semantic-goal.mjs')
const LINKING = new Set(goalSchema.order.slice(goalSchema.order.indexOf('depends') + 1))
const strategy = {...goalRules, piecesOf: text => { const p = goalRules.piecesOf(text); return p.some(x => x.attachment) ? p : [{text}] }}
const rows = readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const out = []
let clean = 0
for (const r of rows) {
  const reader = {async propose() { return {candidates: [{sop: r.syntax}], error: null} }}
  const session = await createGoalSession({strategy, reader})
  let goals = [], ok = false
  try {
    const res = await session.send({role: 'request', text: r.input})
    goals = res.goals.map(g => g.sop)
    const open = (session.memory.decisions ?? []).filter(d => d.count > 1).length
    const linking = goals.some(g => [...g.matchAll(/\b([a-z]+)=/g)].some(m => LINKING.has(m[1])))
    ok = !res.error && goals.length > 0 && !open && !linking
  } catch (e) { goals = []; console.error(r.input, e.message) }
  await session.close()
  if (ok) clean++
  out.push({source: r.source, context: '', input: r.input, syntax: r.syntax, goals, clean: ok})
}
writeFileSync(process.argv[3], out.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(rows.length, 'rows,', clean, 'clean')
