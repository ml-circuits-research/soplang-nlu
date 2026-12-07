// Write goal circuits of the semantic-goal layer with Codex, in one call per batch of rows (no agent steps), for
// TRAINING rows. Modelled on judge.mjs beside this file and on tests/benchmark/syntax/codex/write-batch.mjs.
//   node tests/benchmark/semantic-goal/write-goals.mjs <rows.jsonl> <written.jsonl> [--part i/n] [--rows 10] [--model gpt-6.2-sol] [--effort medium]
// <rows.jsonl>: {key, source, context, input, syntax?} per line. `syntax`, when present, is an accepted syntax circuit
// of the input (rows of the sentence stream); it is shown beside the input to remove doubt about the syntax.
// <written.jsonl>: one line per row {key, source, context, input, goals: [sop], form: [findings], checks: [codes],
// attempts}. A row whose circuits fail the form check (checkForm) is sent back once with the checker's findings; the
// last answer is kept either way and `form` says what is still wrong. `checks` lists the other findings of
// validateGoals (content, grammar, invented, vague, order): recorded, not a reason to send back, because the checker's
// word tables have known gaps (docs/results/2026-12-04-semantic-goal-1/README.md).
// The prompt starts with a fixed head, identical in every call: the judge's rules of the form (judge-rules.md), the
// settled cases of docs/semantic-goal/form.md, the schema keys, 12 rows of the seed and the 9 examples of
// writer-examples.jsonl beside this file (composed from the specification, not rows of a benchmark). Then the rows.
// Resumable: a row already in <written.jsonl> (same key) is skipped. --part i/n takes every n-th batch (at most 3
// Codex jobs in parallel). Codex runs as `codex exec … --sandbox read-only --ephemeral` with the prompt on stdin; run
// this script with `< /dev/null`. If Codex reports a usage limit, the script stops with exit code 3 and keeps what is
// done. Cost: every call is logged in <written>.log.
import {appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {llmCall} from '../llm-call.mjs'
import {dirname, join, resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {readCsv} from '../syntax/lib.mjs'
import {checkForm, validateGoals} from '../../../lib/semantic-goal.mjs'
import {SG_EXAMPLES} from '../../../lib/dataset-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url)), packageRoot = join(here, '../../..')
const SEED_ROWS = [1, 3, 4, 5, 8, 9, 10, 11, 12, 13, 20, 22]   // rows of examples/0001.csv (0 = first after the header)

/** The parts of the fixed head, also used by fix-rejected.mjs: {rules, settled, keys, shots} (shots: [{context, input, goals}]). */
export function formParts() {
  const rules = readFileSync(join(here, 'judge-rules.md'), 'utf8')
  const form = readFileSync(join(packageRoot, 'docs/semantic-goal/form.md'), 'utf8')
  const settled = form.slice(form.indexOf('## Settled cases'), form.indexOf('## Questions')).trim()
  const schema = readFileSync(join(packageRoot, 'schemas/semantic-goal/schema.sop'), 'utf8')
  const keys = [...schema.matchAll(/^@semantic-goal\.wire\.\S+ core\.slot of=semantic-goal\.wire key=(\S+)/gmu)].map(m => m[1])
  const [h, ...seed] = readCsv(readFileSync(join(SG_EXAMPLES, '0001.csv'), 'utf8'))
  const seedShots = SEED_ROWS.map(i => seed[i]).filter(Boolean).map(r => ({context: r[0], input: r[1], goals: r.slice(2).filter(Boolean)}))
  const composed = readFileSync(join(here, 'writer-examples.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  return {rules, settled, keys, shots: [...seedShots, ...composed]}
}

export function head() {
  const {rules, settled, keys, shots} = formParts()
  return `You write goal circuits of the semantic-goal layer: for the user's new text (input), read with the earlier messages of the session (context), one circuit for each thing the user stated or asked, in the form below. Below are the RULES of the form, the SETTLED CASES (one rule each), the KEYS of the schema in their required order, EXAMPLES, then ROWS as JSON lines {n, context, input} (some rows also give "syntax": an accepted syntax circuit of the input, to show how its words relate; write nothing of it into your answer).
Answer with JSON lines only, one per row, nothing else (no prose, no code fences):
{"n": <number>, "goals": ["<circuit 1: one wire per line, lines joined by \\n>", "<circuit 2>", …]}
Write the goals in the order of the input. Keys of a wire in the order of KEYS. Every value is one word (base form, corrected spelling), a whole number, an atom, or a $reference; an attachment's text is copied exactly from the input. Each circuit is complete: the goal @g1 first, then its things, then copies of the goals it names in given/depends (copies have no given/depends of their own). A plural noun keeps its number: quantity=several (or the number), so it gets a wire of its own ("workers" is a wire with concept="worker" quantity=several, not the bare word). Keep adverbs that change what is said (only, generally, primarily) as manner. Do not invent content that is not in the session. Do not run commands; just answer.

RULES:
${rules}
SETTLED CASES:
${settled}

KEYS (in order): ${keys.join(' ')}

EXAMPLES:
${shots.map(x => JSON.stringify(x)).join('\n')}

ROWS:
`
}

export const prompt = (fixed, batch, findings) => fixed + batch.map(r => JSON.stringify({n: r.n, context: r.context, input: r.input, ...(r.syntax ? {syntax: r.syntax} : {}),
  ...(findings?.has(r.n) ? {your_earlier_answer: findings.get(r.n).goals, checker_findings: findings.get(r.n).form} : {})})).join('\n') +
  (findings ? '\nThese rows come back with your earlier answer and the form checker\'s findings ({goal, code, wire, key, value}; goal counts from 0). Write the goals again with the findings fixed.\n' : '\n')

let usageLimit = false
function call(text, {model, effort, log}) {
  const dir = mkdtempSync(join(tmpdir(), 'goal-write-')), last = join(dir, 'last.txt'), started = Date.now()
  const run = llmCall(text, {model, effort, dir}), answer = run.answer
  const stderrTail = (run.stderr ?? '').slice(-400)
  appendFileSync(log, JSON.stringify({model, effort, promptChars: text.length, answerChars: answer.length, seconds: Math.round((Date.now() - started) / 1000), status: run.status, stderrTail: stderrTail.slice(-200), ...(run.cost ? {cost: run.cost} : {})}) + '\n')
  rmSync(dir, {recursive: true, force: true})
  if (/usage limit|hit your .*limit|rate limit|quota/iu.test(stderrTail) && !answer.trim()) usageLimit = true
  return answer
}

/** The rows of the batch that got an answer: Map(n -> {goals, form, checks}). */
function parse(batch, answer) {
  const byN = new Map(batch.map(r => [r.n, r])), got = new Map()
  for (const line of answer.split('\n')) {
    const s = line.trim()
    if (!s.startsWith('{')) continue
    let v; try { v = JSON.parse(s) } catch { continue }
    const row = byN.get(Number(v.n))
    if (!row || !Array.isArray(v.goals) || !v.goals.length || !v.goals.every(g => typeof g === 'string')) continue
    const goals = v.goals.map(g => g.replace(/\r/gu, '').trim())
    const form = goals.flatMap((sop, goal) => checkForm(sop).map(f => ({goal, ...f})))
    let checks = []
    try { checks = validateGoals({context: row.context, input: row.input, goals}).findings.filter(f => f.check !== 'form').map(f => `${f.check}:${f.code}${f.word ? ':' + f.word : f.value ? ':' + f.value : ''}`) } catch (e) { checks = ['checker-error:' + e.message] }
    got.set(row.n, {goals, form, checks})
  }
  return got
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), named = {}, files = []
  for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(resolve(args[i])) }
  const [rowsFile, out] = files
  if (!out) { console.error('Usage: node write-goals.mjs <rows.jsonl> <written.jsonl> [--part i/n] [--rows 10]'); process.exit(2) }
  const [part, parts] = (named.part ?? '0/1').split('/').map(Number)
  const options = {model: named.model ?? 'gpt-6.2-sol', effort: named.effort ?? 'medium', log: out.replace(/\.jsonl$/u, '') + `.part${part}.log`}
  const fixed = head()
  const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).key) : [])
  const rows = readFileSync(rowsFile, 'utf8').split('\n').filter(Boolean).map((line, n) => ({n: n + 1, ...JSON.parse(line)}))
    .map(r => ({...r, context: r.context ?? ''})).filter(r => !done.has(r.key))
  // Batches of at most --rows rows and about 24,000 characters of rows (an attachment is copied into the answer).
  const size = Number(named.rows ?? 10), batches = []
  for (const r of rows) {
    const chars = r.context.length + 2 * r.input.length + (r.syntax?.length ?? 0)
    const lastBatch = batches.at(-1)
    if (lastBatch && lastBatch.rows.length < size && lastBatch.chars + chars < 24000) { lastBatch.rows.push(r); lastBatch.chars += chars } else batches.push({rows: [r], chars})
  }
  let written = 0, formBad = 0
  for (const [b, {rows: batch}] of batches.entries()) {
    if (b % parts !== part || usageLimit) continue
    const first = parse(batch, call(prompt(fixed, batch), options))
    if (usageLimit) break
    // Rows with no answer are asked again as they are; rows whose circuits fail the form check come back with findings.
    const missing = batch.filter(r => !first.has(r.n)), bad = batch.filter(r => first.get(r.n)?.form.length)
    const second = new Map()
    if (missing.length) for (const [n, v] of parse(missing, call(prompt(fixed, missing), options))) second.set(n, {...v, attempts: 2})
    if (bad.length && !usageLimit) {
      const again = parse(bad, call(prompt(fixed, bad, new Map(bad.map(r => [r.n, first.get(r.n)]))), options))
      for (const [n, v] of again) second.set(n, {...v, attempts: 2})
    }
    for (const r of batch) {
      const v = second.get(r.n) ?? (first.has(r.n) ? {...first.get(r.n), attempts: first.get(r.n).form.length ? 2 : 1} : null)
      if (!v) { console.error(`no answer for row ${r.key} after a retry`); continue }
      appendFileSync(out, JSON.stringify({key: r.key, source: r.source, ...(r.linking ? {linking: r.linking} : {}), ...(r.syntax ? {syntax: true} : {}), context: r.context, input: r.input, goals: v.goals, form: v.form, checks: v.checks, attempts: v.attempts}) + '\n')
      written++
      if (v.form.length) formBad++
    }
  }
  if (usageLimit) { console.error('Codex reported a usage limit: stopped; what is done is kept.'); process.exitCode = 3 }
  console.log(`${written} rows written in part ${part}/${parts} (${formBad} still fail the form check) -> ${out}`)
}
