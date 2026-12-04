// Judge goal circuits of the semantic-goal layer with Codex, in one call per batch of rows (no agent steps): the rules
// (judge-rules.md beside this file, identical in every call, first) and the rows go inline in the prompt; the model
// answers with one line per goal and one per row; the script checks every line and asks again, once, for the rows that
// got no valid answer. Modelled on tests/benchmark/syntax/codex/judge-batch.mjs.
//   node tests/benchmark/semantic-goal/judge.mjs <rows.jsonl> <verdicts.jsonl> [--part i/n] [--rows 8] [--model gpt-6.2-sol] [--effort medium]
// <rows.jsonl>: {context, input, goals: [sop]} per line (the written circuits, or a strategy's output).
// <verdicts.jsonl>: one line per judged goal {kind: "goal", context, input, goal, verdict: "accept"|"reject", cause, why}
// and one per row {kind: "row", context, input, goals, verdict: "complete"|"incomplete", why}: verdicts are keyed by the
// row's text and the circuit, never by a row number. A goal or row already judged (same text and circuit) is skipped,
// so a stopped run can be started again. --part i/n judges every n-th batch (at most 3 jobs in parallel).
// Codex runs as `codex exec … --sandbox read-only --ephemeral` with the prompt on stdin; the caller runs this script
// with `< /dev/null`. If Codex reports a usage limit, the script stops with exit code 3 and keeps what is done.
// Cost: every call is logged in <verdicts>.log (prompt and answer sizes, seconds).
import {appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {llmCall} from '../llm-call.mjs'
import {spawnSync} from 'node:child_process'
import {dirname, join, resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
// The commit of the last change to the rules the judge reads (judge-rules.md, docs/semantic-goal/form.md), stamped on
// every verdict, so verdicts given under older rules can be found and judged again.
export const RULES_COMMIT = spawnSync('git', ['log', '-1', '--format=%h', '--', 'tests/benchmark/semantic-goal/judge-rules.md', 'docs/semantic-goal/form.md'],
  {cwd: join(here, '../../..'), encoding: 'utf8'}).stdout?.trim() || 'unknown'
export const CAUSES = ['role', 'reference', 'type', 'missing', 'invented', 'grammar', 'merged', 'split', 'link', 'form']
export const goalKey = (context, input, goal) => JSON.stringify([context ?? '', input, goal])
export const rowKey = (context, input, goals) => JSON.stringify([context ?? '', input, goals])

/** The verdicts of one or more files: {goals: Map(goalKey -> verdict), rows: Map(rowKey -> verdict)}; the last wins. */
export function readVerdicts(...files) {
  const goals = new Map(), rows = new Map()
  for (const file of files) if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue
    const v = JSON.parse(line)
    if (v.kind === 'goal') goals.set(goalKey(v.context, v.input, v.goal), v)
    if (v.kind === 'row') rows.set(rowKey(v.context, v.input, v.goals), v)
  }
  return {goals, rows}
}

/** A circuit for the prompt: an attachment text found in the session is abbreviated to «start…end». */
function shown(sop, session) {
  return sop.replace(/text=("(?:[^"\\]|\\.)*")/gu, (all, raw) => {
    let text
    try { text = JSON.parse(raw) } catch { return all }
    if (text.length < 120 || !session.includes(text)) return all
    return `text=«${text.slice(0, 50)}…${text.slice(-40)}» (${text.length} characters of the input)`.replace(/\n/gu, '\\n')
  })
}

export function prompt(rules, batch) {
  return `You judge goal circuits of the semantic-goal layer. Below are the RULES of the form (fixed text, identical in every call), then ROWS as JSON lines {n, context, input, goals: [{k, sop}]}: the earlier messages of the session (context; messages separated by an empty line, "response:" and "system:" mark the assistant's and the system's messages, the others are the user's), the user's new text (input), and the goal circuits written for the input.
For every goal decide whether it is a plausible reading of one goal of the input under the RULES (with the context in mind): roles, decided references, types, links and values. Then decide for the row whether the goals cover all the goals of the input with none extra (several goals merged into one, or one goal split into several, also count against the row).
Answer with lines only, tab-separated, nothing else:
<n>\\t<k>\\tA                                  the goal is acceptable
<n>\\t<k>\\tR\\t<cause>\\t<at most 15 words why>   the goal is wrong; cause is one of: role, reference, type, missing (content of the input lost), invented (content not in the session), grammar (a grammar word left as a value), merged (several goals in one), split (one goal cut in parts), link (wrong or missing given/depends), form
<n>\\tROW\\tA                                  all goals of the input are there, none extra
<n>\\tROW\\tR\\t<at most 15 words: what is missing or extra>
Judge fairly: a reasonable reading under the RULES is acceptable even if you would have written it differently. Do not run commands; just answer.

RULES:
${rules}
ROWS:
${batch.map(r => JSON.stringify({n: r.n, context: r.context, input: r.input, goals: r.goals.map((sop, k) => ({k: k + 1, sop: shown(sop, r.context + '\n' + r.input)}))})).join('\n')}
`
}

function call(text, {model, effort, log}) {
  const dir = mkdtempSync(join(tmpdir(), 'goal-judge-')), last = join(dir, 'last.txt'), started = Date.now()
  const run = llmCall(text, {model, effort, dir}), answer = run.answer
  const stderrTail = (run.stderr ?? '').slice(-400)
  appendFileSync(log, JSON.stringify({model, effort, promptChars: text.length, answerChars: answer.length, seconds: Math.round((Date.now() - started) / 1000), status: run.status, stderrTail: stderrTail.slice(-200), ...(run.cost ? {cost: run.cost} : {})}) + '\n')
  rmSync(dir, {recursive: true, force: true})
  if (/usage limit|hit your limit|rate limit|quota/iu.test(stderrTail) && !answer.trim()) { console.error('Codex reported a usage limit: stopped; what is done is kept.'); process.exit(3) }
  return answer
}

/** Parse an answer: verdicts for the rows of the batch that are complete (every goal and the row answered). */
function parse(batch, answer) {
  const byN = new Map(batch.map(r => [r.n, {row: r, goals: new Map(), whole: null}]))
  for (const line of answer.split('\n')) {
    const [n, k, verdict, a, b] = line.trim().split('\t')
    const entry = byN.get(Number(n))
    if (!entry) continue
    if (k === 'ROW') {
      if (verdict === 'A') entry.whole = {verdict: 'complete', why: ''}
      else if (verdict === 'R') entry.whole = {verdict: 'incomplete', why: (a ?? '').trim()}
      continue
    }
    const index = Number(k) - 1
    if (!(index >= 0 && index < entry.row.goals.length)) continue
    if (verdict === 'A') entry.goals.set(index, {verdict: 'accept', cause: null, why: ''})
    else if (verdict === 'R' && CAUSES.includes((a ?? '').trim())) entry.goals.set(index, {verdict: 'reject', cause: a.trim(), why: (b ?? '').trim()})
  }
  return [...byN.values()].filter(e => e.whole && e.goals.size === e.row.goals.length)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), named = {}, files = []
  for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(resolve(args[i])) }
  const [rowsFile, out] = files
  if (!out) { console.error('Usage: node judge.mjs <rows.jsonl> <verdicts.jsonl> [--part i/n] [--rows 8]'); process.exit(2) }
  const [part, parts] = (named.part ?? '0/1').split('/').map(Number)
  const options = {model: named.model ?? 'gpt-6.2-sol', effort: named.effort ?? 'medium', log: out.replace(/\.jsonl$/u, '') + '.log'}
  // The rules, then the settled cases of the specification (docs/semantic-goal/form.md), so the judge applies them too.
  const form = readFileSync(join(here, '../../../docs/semantic-goal/form.md'), 'utf8')
  const settled = form.includes('## Settled cases') ? '\n' + form.slice(form.indexOf('## Settled cases'), form.indexOf('## Questions')).trim() + '\n' : ''
  const rules = readFileSync(join(here, 'judge-rules.md'), 'utf8') + settled
  const done = readVerdicts(out)
  const rows = readFileSync(rowsFile, 'utf8').split('\n').filter(Boolean).map((line, n) => ({n: n + 1, ...JSON.parse(line)}))
    .map(r => ({...r, context: r.context ?? ''}))
    .filter(r => r.goals.length && !(done.rows.has(rowKey(r.context, r.input, r.goals)) && r.goals.every(g => done.goals.has(goalKey(r.context, r.input, g)))))
  // Batches of at most --rows rows and about 40,000 characters of rows.
  const size = Number(named.rows ?? 8), batches = []
  for (const r of rows) {
    const chars = r.context.length + r.input.length + r.goals.join('\n').length
    const lastBatch = batches.at(-1)
    if (lastBatch && lastBatch.rows.length < size && lastBatch.chars + chars < 40000) { lastBatch.rows.push(r); lastBatch.chars += chars } else batches.push({rows: [r], chars})
  }
  let judged = 0
  for (const [b, {rows: batch}] of batches.entries()) {
    if (b % parts !== part) continue
    let todo = batch
    for (let attempt = 0; attempt < 2 && todo.length; attempt++) {
      const good = parse(todo, call(prompt(rules, todo), options))
      for (const {row, goals, whole} of good) {
        for (const [index, v] of goals) appendFileSync(out, JSON.stringify({kind: 'goal', context: row.context, input: row.input, goal: row.goals[index], ...v, rules: RULES_COMMIT}) + '\n')
        appendFileSync(out, JSON.stringify({kind: 'row', context: row.context, input: row.input, goals: row.goals, ...whole, rules: RULES_COMMIT}) + '\n')
        judged++
      }
      const ok = new Set(good.map(g => g.row.n))
      todo = todo.filter(r => !ok.has(r.n))
    }
    if (todo.length) console.error(`${todo.length} rows without a valid answer after a retry (batch ${b})`)
  }
  console.log(`${judged} rows judged in part ${part}/${parts} -> ${out}`)
}
