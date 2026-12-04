// Usage: node tests/benchmark/semantic-goal/judge-checklist.mjs <rows.jsonl> <verdicts.jsonl> [model vibe:deepseek-v4-1-flash-1017] [effort low|high] [rows per call 10] [part i/n] < /dev/null
// Checklist judge (experiment): a short digest of the form and seven yes/no checks per goal; a goal fails when any check is N.
import {mkdtempSync, readFileSync, rmSync, appendFileSync, existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const {llmCall} = await import('../llm-call.mjs')
const [rowsFile, out, model = 'vibe:deepseek-v4-1-flash-1017', effort = 'low', per = '10', part = '0/1'] = process.argv.slice(2)
const [pi, pn] = part.split('/').map(Number)
const rows = readFileSync(rowsFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).input) : [])
const HEAD = `You check goal circuits that formalise what a user said. A circuit has wires "@id semantic-goal.<type> key=value ...".
Types: task or query = a request (either is fine); info = something the user states; a thing that should already exist ("the", "my", "this", a name) is a query wire; attachment = pasted text; constraint = a rule for the answer; expressive = thanks, greeting.
Values are ONE word in base form, a number, $id (a wire), or atoms: user (I/me/my), assistant (you/your, the unspoken doer of a command), asked (where the answer goes), several (plural with no number). Grammar words (articles, auxiliaries, pronouns, question words) never appear as values. Plural with no number must be quantity=several; tense (past/present/future, on statements and questions about facts, not on requests), polarity=negative, modality, focus (also/only/even), certainty, emphasis, attitude, degree must be kept when the input says them. Roles: agent (doer), theme (what it is done to/about), recipient, possessor, location, time, source, destination, beneficiary, instrument, manner, cause, purpose, condition, topic, duration, frequency; a linking word whose role is unclear may stay as its own key (for=, in=, with=...): not an error.

For EACH goal of each row answer these seven checks with Y or N, and be strict: when in doubt, N.
C1 COMPLETE: every meaning-bearing word of the input that belongs to this goal is in it (no lost thing, property, number, time, place, name).
C2 REFERENCES: every pronoun or "the/this X" that points to something earlier is replaced by that thing's wire or word, not left vague.
C3 NUMBER: plurals keep their number (quantity=several or the number); singular things are not made plural.
C4 ROLES: each role key fits (who does it is agent, what it is done to is theme, etc.); no role is attached to the wrong wire.
C5 TYPE: the wire types fit (statement=info, request=task or query, known thing=query, new thing in a statement=info).
C6 GRAMMAR KEPT: tense, negation, modality and the nuance keys are kept where the input says them, and absent where it does not.
C7 NOTHING INVENTED: no value, role or thing that the input does not say.
Then one line per row: whether the row's goals together cover everything the input asks or states (Y/N).
Answer ONLY lines, tab-separated:
<n>\t<k>\t<C1><C2><C3><C4><C5><C6><C7>\t<short reason for each N, or ->
<n>\tROW\t<Y or N>
ROWS:
`
const todo = rows.filter((r, i) => i % pn === pi && !done.has(r.input))
for (let b = 0; b < todo.length; b += Number(per)) {
  const batch = todo.slice(b, b + Number(per))
  const text = HEAD + batch.map((r, i) => JSON.stringify({n: i + 1, context: r.context ? r.context.slice(-1500) : '', input: r.input.slice(0, 3000), goals: r.goals.map((g, k) => ({k: k + 1, sop: g}))})).join('\n') + '\n'
  const dir = mkdtempSync(join(tmpdir(), 'chk-')); const run = llmCall(text, {model, effort, dir}); rmSync(dir, {recursive: true, force: true})
  const got = new Map()
  for (const line of run.answer.split('\n')) {
    const [n, k, v, why] = line.trim().split('\t'); const r = batch[Number(n) - 1]; if (!r) continue
    const e = got.get(r) ?? {goals: {}, row: null}; got.set(r, e)
    if (k === 'ROW') e.row = v?.trim().startsWith('Y') ? 'complete' : 'incomplete'
    else if (/^[YN]{7}$/u.test(v?.trim() ?? '')) e.goals[Number(k)] = {checks: v.trim(), why}
  }
  for (const [r, e] of got) {
    if (!r.goals.every((g, k) => e.goals[k + 1]) || !e.row) continue   // every goal answered under its own number
    r.goals.forEach((g, k) => appendFileSync(out, JSON.stringify({kind: 'goal', context: r.context, input: r.input, goal: g, verdict: e.goals[k + 1].checks.includes('N') ? 'reject' : 'accept', checks: e.goals[k + 1].checks, why: e.goals[k + 1].why}) + '\n'))
    const allOk = r.goals.every((g, k) => !e.goals[k + 1].checks.includes('N'))
    appendFileSync(out, JSON.stringify({kind: 'row', context: r.context, input: r.input, goals: r.goals, verdict: e.row === 'complete' && allOk ? 'complete' : 'incomplete'}) + '\n')
  }
  appendFileSync(out + '.log', JSON.stringify({rows: batch.length, answered: got.size, cost: run.cost, status: run.status}) + '\n')
}
