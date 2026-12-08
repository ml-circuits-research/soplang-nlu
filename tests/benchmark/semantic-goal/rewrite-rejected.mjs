// The goals of webmeet-dataset/semantic-goal/train that the DeepSeek filter rejected (column ds_verdicts, lib/train-filter.mjs;
// docs/results/2026-12-08-train-ds-filter) go to a stronger LLM (owner rule: hard examples are never thrown away), and the
// goals the filter did not judge are judged.
//   node tests/benchmark/semantic-goal/rewrite-rejected.mjs batch [--limit 10] [--jobs 4] [--dry-run] [--rules f]
//   node tests/benchmark/semantic-goal/rewrite-rejected.mjs status
//   node tests/benchmark/semantic-goal/rewrite-rejected.mjs run [--size 100] [--jobs 8] [--commit] [--max-batches N]
//     batches one after another until nothing is left (a batch that selects no row); --commit: after each batch, a commit
//     in webmeet-dataset of semantic-goal/train and semantic-goal/verdicts (never pushed). Meant to run as a pworker job
//     (pworker job run --purpose sop:semantic-train-judge -- node ... run --commit), waited for with pworker job wait.
// Input: the rows of the filtered routes (R1-R5, R7); per goal column (the `typed` circuit first, as the hint data reads
// it) its ds_verdicts entry: `rejected` with the hash of the goal as the row holds it now -> rewritten; no entry (or one
// for an older circuit) -> judged only. A goal rejected as a whole (cause "goal merged|split|none") is not rewritten (the
// rewrite prompt keeps the goal; splitting needs another prompt): it is recorded in the queue with that reason.
// Order: rows with a goal of a rare type first, by their rarest type (RARE: opinion, acknowledgement, declaration,
// constraint, commitment, profile, preference, suggestion, correction, intention), then the rest; within each, by the SHA-256 of the input. --limit counts rows.
// Steps of a batch ($SOP_NLU_LOCAL_DATA/semantic-goal/rewrite-rejected/bNNNN/; an unfinished batch is continued first):
//   round 0  one call per row to the virtual model `writer` (llm-engine.mjs; SOP_LLM_MODEL_WRITER) with the prompt of
//            fix-rejected.mjs goals mode (the session, the input, each rejected goal with DeepSeek's cause and the
//            completeness findings) plus FREQUENT_FAULTS (the 6 most frequent judge causes of b0002 with wrong -> right
//            examples, and the content-word rule with "absorbed"); then the program checks before any judge call: schema
//            and form, completeness, case 30 (lib/train-filter.mjs), content words of the goal's piece
//            (lib/content-cover.mjs). A rewrite failing them goes straight back once, with the findings, to
//            `writer-strong`; the rewrites that pass are judged: local-wire-judge.mjs wires (model `judge`, one verdict,
//            completeness on, the filter rules judge-rules-filter.md), with the goals not judged yet.
//   repairs  up to --rounds (default 2) repair rounds: a rewrite the judge rejected (or one still failing the checks)
//            goes to `writer-strong` with the original, its rewrite and the judge's findings per wire, through the same
//            checks, and is judged again. At most 3 judge calls per goal; then it is queued. Files rounds/r<N>-*.
//   store    (not with --dry-run) in the row itself, files re-read just before writing:
//            accepted rewrite: the goal column holds the rewrite (its `typed` entry is removed), the original goes to the
//              column `replaced_goals` (JSON {"goalN": [{sop, typed?, cause, date, by}]}), `fixed` names the column,
//              written_by gets +<engine>-fix (llm-engine.mjs writerOf), accepted_by the rewrite's judge, and ds_verdicts
//              of the column {verdict: accepted, sop: <hash of the rewrite>, rules, judge, writer, by: "rewrite-rejected"}
//              (tools/ds-verdicts-column.mjs keeps entries with `by`);
//            rewrite rejected again, failing the checks or unanswered: the row is unchanged (the original stays, marked
//              rejected); the attempt goes to the queue;
//            goal judged only: ds_verdicts of the column {verdict, sop, cause?, rules, judge, by: "rewrite-rejected judge"}.
//   attempts every goal handled gets a line in attempts.jsonl (append-only); queue.json lists the goals still rejected
//            (rejected again, failed checks, goal-level, no answer) with all their attempts. Never dropped.
// --dry-run: verdicts go to a scratch store, the work folder is <work>/dry-run/, the dataset is not written.
// Calls: SOP_LLM_URL (default http://127.0.0.1:18080/u/qwen), purpose sop:semantic-train-judge, priority 50; the engine that
// answered (x-pworker-upstream) names the writer and the judge.
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, words = []
const FLAGS = new Set(['dry-run', 'commit'])
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) { const k = args[i].slice(2); named[k] = FLAGS.has(k) ? true : args[++i] } else words.push(args[i]) }
const main = import.meta.url === `file://${process.argv[1]}`
const DRY = main && !!named['dry-run']
export const ROOT = join(LOCAL_DATA, 'semantic-goal/rewrite-rejected')
const WORK = DRY ? join(ROOT, 'dry-run') : ROOT
// with --dry-run the judge's verdicts go to a scratch store (set before the store module is loaded)
if (DRY) process.env.SEMANTIC_GOAL_JUDGED = join(WORK, 'verdicts')
const LLM_ENV = {SOP_LLM_URL: process.env.SOP_LLM_URL ?? 'http://127.0.0.1:18080/u/qwen', SOP_LLM_PURPOSE: process.env.SOP_LLM_PURPOSE ?? 'sop:semantic-train-judge',
  SOP_LLM_PRIORITY: process.env.SOP_LLM_PRIORITY ?? '50'}
if (main) Object.assign(process.env, LLM_ENV)

const {readCsv} = await import('../syntax/lib.mjs')
const {SG_TRAIN, trainingOnly} = await import('../../../lib/dataset-paths.mjs')
const {DS_COLUMN, CASE30_CAUSE, case30Finding, dsVerdicts, filtered, goalColumns, shownReplyStandIns, sopHash} = await import('../../../lib/train-filter.mjs')
const {parseGoalCircuit} = await import('../../../lib/semantic-goal.mjs')
const {droppedFinding, droppedWords} = await import('../../../lib/content-cover.mjs')
const {allFindings, completeness, gapLine, goalPrompt, llm, parseRewrites, rewriteProblem} = await import('./fix-rejected.mjs')
const {judgeRules} = await import('./judge-rules.mjs')
const {readJudged} = await import('./judged-store.mjs')
const {QWEN, engineLabel, engineOfLabel, enginesOf, mergeEngines, writerOf} = await import('../llm-engine.mjs')

// rare goal types, rarest first (a row's rank is that of its rarest goal type)
export const RARE = ['opinion', 'acknowledgement', 'declaration', 'constraint', 'commitment', 'profile', 'preference', 'suggestion', 'correction', 'intention']
export const RULES_FILE = named.rules ? resolve(named.rules) : join(here, 'judge-rules-filter.md')
export const RULES = judgeRules(RULES_FILE, {complete: true}).name
const sha = t => createHash('sha256').update(t).digest('hex')
const textKey = (context, input) => JSON.stringify([context ?? '', input])
const goalKeyOf = (context, input, col, sop) => JSON.stringify([context ?? '', input, col, sopHash(sop)])
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const writeJsonl = (f, rows) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')) }
const writeJson = (f, o) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, JSON.stringify(o, null, 1) + '\n') }
const readJson = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const quote = v => /[",\n\r]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
const headType = sop => { try { return parseGoalCircuit(sop)[0]?.type?.replace('semantic-goal.', '') ?? null } catch { return null } }
const isGoalLevel = cause => /^goal\b/u.test(cause ?? '')
async function pool(items, jobs, fn) {
  let next = 0
  await Promise.all(Array.from({length: Math.min(jobs, items.length)}, async () => { while (next < items.length) { const k = next++; await fn(items[k], k) } }))
}

// ---- reading the rows
/** Every row of the training files: [{file, cells: {column: value}}] */
export function readRows(root = SG_TRAIN) {
  return csvFiles(trainingOnly(root)).flatMap(file => {
    const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
    return rows.filter(r => r.length > 1).map(r => ({file, cells: Object.fromEntries(header.map((c, i) => [c, r[i] ?? '']))}))
  })
}
/** The work of one row: {file, context, input, row, rare, rejected: [{col, sop, cause, typed}], unjudged: [{col, sop}], goalLevel: [...]} or null. */
export function unitOf({file, cells}, done = new Set()) {
  if (!filtered(cells)) return null
  const v = dsVerdicts(cells), typed = (() => { try { return cells.typed ? JSON.parse(cells.typed) : {} } catch { return {} } })()
  const u = {file, context: cells.context ?? '', input: cells.input, goals: goalColumns(cells).map(({col, sop}) => ({col, sop})), rejected: [], unjudged: [], goalLevel: [], rare: false, rank: RARE.length}
  for (const {col, sop} of goalColumns(cells)) {
    const r = RARE.indexOf(headType(sop))
    if (r >= 0) { u.rare = true; u.rank = Math.min(u.rank, r) }
    // done: attempts already made, by kind ("rewrite|<key>", "judge|<key>"): a goal judged here and found wrong is rewritten later
    const d = v[col], g = {col, sop, typed: !!typed[col]}, k = goalKeyOf(u.context, u.input, col, sop)
    // a goal not judged that breaks case 30 (the program check, lib/train-filter.mjs) is rejected without judging: rewritten
    const c30 = (!d || d.sop !== sopHash(sop)) && shownReplyStandIns(u.context, u.input, sop).length > 0
    if (c30) { if (!done.has('rewrite|' + k)) u.rejected.push({...g, cause: CASE30_CAUSE}) }
    else if (!d || d.sop !== sopHash(sop)) { if (!done.has('judge|' + k)) u.unjudged.push(g) }
    else if (d.verdict === 'rejected' && !done.has('rewrite|' + k)) (isGoalLevel(d.cause) ? u.goalLevel : u.rejected).push({...g, cause: d.cause ?? 'rejected'})
  }
  return u.rejected.length || u.unjudged.length || u.goalLevel.length ? u : null
}
/** The units of the dataset in their order: rare rows first, then by the SHA-256 of the input. */
export function units(rows, done = new Set()) {
  const out = rows.map(r => unitOf(r, done)).filter(Boolean)
  return out.sort((a, b) => ((a.rank ?? RARE.length) - (b.rank ?? RARE.length)) || (sha(a.input + '\0' + a.context) < sha(b.input + '\0' + b.context) ? -1 : 1))
}
const attemptedKeys = () => new Set(jsonl(join(WORK, 'attempts.jsonl')).map(a => `${a.kind}|${a.key}`))

// ---- rewriting
// The most frequent causes of the judge's rejections of rewrites in batch b0002 (role 40, missing 31, type 14, form 10,
// link 7, grammar 6), each with one wrong -> right example from the training rows of that batch, so the writer avoids
// them up front. Training rows only, never eval texts.
export const FREQUENT_FAULTS = `FREQUENT FAULTS (the judge rejected earlier rewrites for these; avoid them):
1. role: a word put in the wrong role, or cut short. "tell me more": wrong recipient as theme "@g1 semantic-goal.task concept=\\"tell\\" agent=assistant theme=user"; right "@g1 semantic-goal.task concept=\\"tell\\" agent=assistant recipient=user ...". "their inventory turnover ratios": wrong property="turn"; right property="turnover" (the written word in base form, never shortened).
2. missing: a said word or nuance dropped. "carbon brushes": wrong concept="carbon-brush" with no quantity; right concept="carbon-brush" quantity=several (a bare plural). "too far north and the commute would be longer": "too far north" must be on the wire it describes, not dropped.
3. type: the goal type does not fit what is said. "the content now is amazing": wrong "@g1 semantic-goal.info concept=\\"amazing\\" ..."; right "@g1 semantic-goal.opinion concept=\\"amazing\\" ..." (a judgement is an opinion). "it's an older laptop": a stated fact is info, not opinion.
4. form: a proper name as concept, or a misspelled word. "sintra sounds fun": wrong @q1 semantic-goal.query concept="Sintra"; right @q1 semantic-goal.query name="Sintra". "advancemet": write the corrected base form "advancement".
5. link: given names only an info, constraint or attachment goal the request needs. "That was a great summary. Can you tell me more about the Civilization games?": wrong given=$g2 where g2 is the opinion about the summary; right: no given to an opinion.
6. grammar: a clause read with the wrong function. "a product is even if either x or y is even": wrong polarity=asked (a yes-or-no question) on the "if" clause; right condition=$i2 with no polarity=asked (it is a condition).
CONTENT WORDS. Every content word (noun, verb, adjective, adverb, name, number) of the part of the input a goal covers must be a value of that goal or of another goal of the row, in base form. A word you leave out on purpose (its meaning is given by the goal's type or an atom value) goes in "absorbed": {"goal": <number>, "circuit": "...", "absorbed": ["<word>"]}.`
const findingsOf = g => [`${g.cause} (${g.cause === CASE30_CAUSE ? 'program check' : 'DeepSeek judge'})`, ...completeness(g.sop, {all: true}).map(gapLine)]
/** The goals of the row with a rewrite in place of its column, and the column's index. */
const rowGoals = (u, col, sop) => { const gs = u.goals ?? [...u.rejected, ...u.unjudged, ...u.goalLevel]; const goals = gs.map(g => g.col === col ? sop : g.sop); const i = gs.findIndex(g => g.col === col); return i < 0 ? {goals: [...goals, sop], goal: goals.length} : {goals, goal: i} }
/** The program checks of a rewrite before any judge call: form and completeness (fix-rejected.mjs), case 30, then the
 * content words of its piece (lib/content-cover.mjs). -> findings [] when it passes. */
export function checksOf(u, col, sop, absorbed = []) {
  const f = allFindings(sop); if (f.length) return f
  const c = case30Finding(u.context, u.input, sop); if (c) return [{code: 'case-30', message: c}]
  const d = droppedFinding({context: u.context, input: u.input, ...rowGoals(u, col, sop), absorbed}); if (d) return [{code: 'content-word-dropped', message: d}]
  return []
}
/** The final problem of a rewrite after its bounce: rewriteProblem (form, completeness, unchanged, type changed), case30, dropped. */
function problemOf(u, item, col, rw) {
  return rewriteProblem(item, rw.sop) ?? (shownReplyStandIns(u.context, u.input, rw.sop).length ? 'case30' : null) ??
    (droppedWords({context: u.context, input: u.input, ...rowGoals(u, col, rw.sop), absorbed: rw.absorbed ?? []}).length ? 'dropped' : null)
}
/**
 * One writing round for some rejected goals of a unit. entries: [{g, previous?: {rewrite, findings, label}}] (round 0:
 * no previous; a repair round: the earlier rewrite and the judge's findings on it). The answer goes through the program
 * checks; a rewrite failing them goes straight back once (writer-strong) with the findings, without a judge call.
 * -> [{col, original, rewrite, writer, bounced, problem, absorbed, findings}]
 */
export async function writeRound(u, call, entries, {role = 'writer'} = {}) {
  if (!entries.length) return []
  const items = entries.map(e => ({sop: e.g.sop, findings: findingsOf(e.g)}))
  const prev = new Map(entries.flatMap((e, k) => e.previous ? [[k, {rewrite: e.previous.rewrite, form: e.previous.findings, label: e.previous.label}]] : []))
  const row = {context: u.context, input: u.input}
  const a = await call(goalPrompt(row, items, prev.size ? prev : null, FREQUENT_FAULTS), {maxTokens: 3000, kind: 'goal-write', role})
  const got = a ? parseRewrites(a.content, items.length, a.engine) : new Map()
  const bounce = new Map()
  for (const [k, rw] of got) { const form = checksOf(u, entries[k].g.col, rw.sop, rw.absorbed); if (form.length) bounce.set(k, {rewrite: rw.sop, form, label: "the program checks' findings on it (fix them; no judge has seen it)"}) }
  if (bounce.size) {
    const b = await call(goalPrompt(row, items, bounce, FREQUENT_FAULTS), {maxTokens: 3000, kind: 'goal-write', role: 'writer-retry'})
    const again = b ? parseRewrites(b.content, items.length, b.engine) : new Map()
    for (const k of bounce.keys()) if (again.has(k)) got.set(k, again.get(k))
  }
  return entries.map(({g}, k) => {
    const rw = got.get(k)
    if (!rw) return {col: g.col, original: g.sop, rewrite: null, writer: a?.engine ?? null, bounced: bounce.has(k), problem: a ? 'noAnswer' : 'noCall', findings: null}
    const problem = problemOf(u, items[k], g.col, rw)
    return {col: g.col, original: g.sop, rewrite: rw.sop, writer: rw.engine, bounced: bounce.has(k), problem, absorbed: rw.absorbed ?? [],
      findings: problem ? checksOf(u, g.col, rw.sop, rw.absorbed).map(f => f.message ?? JSON.stringify(f)) : null}
  })
}
/** Round 0 of a unit (kept for callers of the first version). */
export const rewriteUnit = (u, call) => writeRound(u, call, u.rejected.map(g => ({g})))
/** The judge's findings on a rejected circuit: lines "<wire> wrong <cause> «words» why (judge)". */
export const judgeFindings = v => [...(v.wires ?? []).filter(w => w.ok === false).map(w => `${w.id} wrong ${w.cause ?? 'other'}${w.words ? ` «${w.words}»` : ''}${w.why ? ' ' + w.why : ''} (judge)`),
  ...(v.goal_ok === false ? [`GOAL wrong ${v.goal_cause ?? 'other'} (judge)`] : []), ...(v.note && !(v.wires ?? []).some(w => w.ok === false) ? [`${v.note} (judge)`] : [])]

// ---- storing in the rows
const REWRITE_JUDGE = writer => `qwen4-35b-a3b (local, wire by wire, rewrite by ${enginesOf(writer).join('+')})`
/** Applies the outcomes to one row's cells (a copy). outcome: {accepted: [{col, original, rewrite, writer, judge, cause, typed}], judged: [{col, sop, verdict, cause, judge}]} */
export function applyToRow(cells, {accepted = [], judged = []}, {date = new Date().toISOString().slice(0, 10), rules = RULES} = {}) {
  const c = {...cells}
  const ds = (() => { try { return c[DS_COLUMN] ? JSON.parse(c[DS_COLUMN]) : {} } catch { return {} } })()
  const typed = (() => { try { return c.typed ? JSON.parse(c.typed) : {} } catch { return {} } })()
  const replaced = (() => { try { return c.replaced_goals ? JSON.parse(c.replaced_goals) : {} } catch { return {} } })()
  const fixed = new Set((c.fixed ?? '').split(/\s+/u).filter(Boolean))
  const writers = (c.written_by ?? '').split('+').filter(Boolean), judges = (c.accepted_by ?? '').split(' | ').filter(Boolean)
  const hash = rules.replace('judge-rules ', '')
  for (const x of accepted) {
    if (c[x.col] === x.rewrite && !typed[x.col]) continue   // already applied (a batch continued after a stop)
    (replaced[x.col] ??= []).push({sop: c[x.col], ...(typed[x.col] ? {typed: typed[x.col]} : {}), cause: x.cause, date, by: 'rewrite-rejected'})
    delete typed[x.col]
    c[x.col] = x.rewrite
    fixed.add(x.col)
    for (const w of writerOf(x.writer ?? QWEN, 'fix').split('+')) if (!writers.includes(w)) writers.push(w)
    const label = engineLabel(REWRITE_JUDGE(x.writer ?? QWEN), x.judge ?? QWEN)
    if (!judges.includes(label)) judges.push(label)
    ds[x.col] = {verdict: 'accepted', sop: sopHash(x.rewrite), rules: hash, judge: mergeEngines(x.judge ?? QWEN), writer: mergeEngines(x.writer ?? QWEN), by: 'rewrite-rejected'}
  }
  for (const x of judged) ds[x.col] = {verdict: x.verdict, sop: sopHash(x.sop), ...(x.verdict === 'rejected' ? {cause: x.cause} : {}), rules: hash, judge: mergeEngines(x.judge ?? QWEN), by: 'rewrite-rejected judge'}
  if (accepted.length) {
    if ('typed' in c || Object.keys(typed).length) c.typed = Object.keys(typed).length ? JSON.stringify(typed) : ''
    c.replaced_goals = JSON.stringify(replaced)
    c.fixed = [...fixed].sort((a, b) => +a.slice(4) - +b.slice(4)).join(' ')
    c.written_by = writers.join('+')
    c.accepted_by = judges.join(' | ')
  }
  if (accepted.length || judged.length) c[DS_COLUMN] = JSON.stringify(ds)
  return c
}
/** Writes the changes of rows into their files (each re-read just before writing). changes: Map(file -> Map(textKey -> outcome)) -> rows changed */
export function storeChanges(changes, opts = {}) {
  let n = 0
  for (const [file, byKey] of changes) {
    const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
    const cols = [...header]
    const out = rows.filter(r => r.length > 1).map(r => {
      const cells = Object.fromEntries(header.map((c, i) => [c, r[i] ?? '']))
      const o = byKey.get(textKey(cells.context, cells.input))
      if (!o) return cells
      n++
      const next = applyToRow(cells, o, opts)
      for (const c of Object.keys(next)) if (!cols.includes(c)) cols.push(c)
      return next
    })
    writeFileSync(file + '.tmp', [cols.map(quote).join(','), ...out.map(c => cols.map(k => quote(c[k] ?? '')).join(','))].join('\n') + '\n')
    renameSync(file + '.tmp', file)
  }
  return n
}

// ---- a batch
function run(argv, {logFile, env = {}} = {}) {
  return new Promise((ok, no) => {
    const child = spawn(process.execPath, ['--max-old-space-size=6000', ...argv], {stdio: ['ignore', 'pipe', 'pipe'], env: {...process.env, ...env}})
    let out = ''
    const append = d => { out += d; if (logFile) writeFileSync(logFile, d, {flag: 'a'}) }
    child.stdout.on('data', append); child.stderr.on('data', append)
    child.on('exit', code => code === 0 ? ok(out) : no(Error(`${argv[0]} ended with ${code}${logFile ? '; see ' + logFile : ''}`)))
  })
}
const batchName = n => 'b' + String(n).padStart(4, '0')
function nextBatch() {
  mkdirSync(WORK, {recursive: true})
  const ds = readdirSync(WORK).filter(d => /^b\d{4}$/u.test(d)).sort()
  const open = ds.find(d => !existsSync(join(WORK, d, 'done.json')))
  return open ? {n: Number(open.slice(1)), resumed: true} : {n: ds.length ? Number(ds.at(-1).slice(1)) + 1 : 1, resumed: false}
}

export async function batch({limit = 10, jobs = 4, root = SG_TRAIN, judgeScript = join(here, 'local-wire-judge.mjs')} = {}) {
  const {n, resumed} = nextBatch(), name = batchName(n), dir = join(WORK, name), logs = join(dir, 'logs')
  mkdirSync(logs, {recursive: true})
  const run_ = `${new Date().toISOString().slice(0, 10)}-rewrite-rejected-${name}${DRY ? '-dry' : ''}`
  const meta = readJson(join(dir, 'meta.json')) ?? {batch: n, run: run_, started: new Date().toISOString(), dryRun: DRY, rules: RULES, limit}
  writeJson(join(dir, 'meta.json'), meta)
  // select
  const unitsFile = join(dir, 'units.jsonl')
  if (!existsSync(unitsFile)) {
    const done = attemptedKeys()
    writeJsonl(unitsFile, units(readRows(root), done).slice(0, limit))
  }
  const us = jsonl(unitsFile)
  log(`${name}${resumed ? ' (continued)' : ''}: ${us.length} rows (${us.filter(u => u.rare).length} with a rare type), ${us.reduce((s, u) => s + u.rejected.length, 0)} rejected goals, ${us.reduce((s, u) => s + u.unjudged.length, 0)} not judged, ${us.reduce((s, u) => s + u.goalLevel.length, 0)} rejected as a whole; run ${meta.run}${DRY ? ' [dry run]' : ''}`)
  // rounds: round 0 writes every rejected goal (writer); the rewrites failing the program checks go straight back once
  // (writer-strong) without a judge call; the rest are judged (with, in round 0, the goals not judged yet). A rewrite the
  // judge rejects, or one still failing the checks, gets a repair round: the writer (writer-strong) sees the original, its
  // rewrite and the judge's (or the checks') findings per wire. Up to ROUNDS repair rounds: at most ROUNDS + 1 judge
  // calls per goal; then it is queued. Each round is kept in rounds/r<N>-writes.jsonl and rounds/r<N>-judged.json, so a
  // stopped batch continues where it was.
  const ROUNDS = Number(named.rounds ?? 2), roundsDir = join(dir, 'rounds')
  mkdirSync(roundsDir, {recursive: true})
  const {call} = llm({maxUsd: 0})
  const unitBy = new Map(us.map(u => [textKey(u.context, u.input), u]))
  const verdict = new Map(), inputs = new Set(us.map(u => u.input))
  const loadVerdicts = () => { verdict.clear(); if (inputs.size) for (const r of readJudged({kind: 'goal', inputs})) if (r.rules === RULES && !r.appeal) verdict.set(JSON.stringify([r.context ?? '', r.input, r.sop]), r) }
  const vOf = (context, input, sop) => verdict.get(JSON.stringify([context ?? '', input, sop])) ?? null
  const history = new Map(), final = new Map()   // goal key -> [round entries]; goal key -> the accepted rewrite
  const keyOf = (u, g) => goalKeyOf(u.context, u.input, g.col, g.sop)
  let pending = us.flatMap(u => u.rejected.map(g => ({u, g})))
  meta.rounds = []
  for (let r = 0; r <= ROUNDS && (pending.length || r === 0); r++) {
    const wFile = join(roundsDir, `r${r}-writes.jsonl`), t0 = Date.now()
    if (!existsSync(wFile)) {
      const byUnit = new Map()
      for (const p of pending) { const k = textKey(p.u.context, p.u.input); if (!byUnit.has(k)) byUnit.set(k, {u: p.u, list: []}); byUnit.get(k).list.push(p) }
      const out = []
      await pool([...byUnit.values()], jobs, async ({u, list}) => {
        for (const x of await writeRound(u, call, list.map(p => ({g: p.g, previous: p.previous})), {role: r ? 'writer-retry' : 'writer'})) out.push({context: u.context, input: u.input, round: r, ...x})
      })
      writeJsonl(wFile, out)
    }
    const writes = jsonl(wFile), passed = writes.filter(w => w.rewrite && !w.problem)
    // judge the rewrites that passed the checks (and in round 0 the goals not judged yet)
    const byRow = new Map(), put = (c, i, sop) => { const k = textKey(c, i); if (!byRow.has(k)) byRow.set(k, {context: c, input: i, goals: []}); byRow.get(k).goals.push(sop) }
    for (const w of passed) put(w.context, w.input, w.rewrite)
    if (r === 0) for (const u of us) for (const g of u.unjudged) put(u.context, u.input, g.sop)
    const jFile = join(roundsDir, `r${r}-judged.json`)
    if (byRow.size && !existsSync(jFile)) {
      const judgeIn = join(roundsDir, `r${r}-judge-goals.jsonl`), t1 = Date.now()
      writeJsonl(judgeIn, [...byRow.values()])
      const o = await run([judgeScript, 'wires', judgeIn, meta.run, '--completeness', 'on', '--rules', RULES_FILE, '--source', `rewrite-rejected ${name} round ${r}`, '--jobs', String(jobs)],
        {logFile: join(logs, `judge-r${r}.log`), env: {...LLM_ENV, ...(DRY ? {SEMANTIC_GOAL_JUDGED: process.env.SEMANTIC_GOAL_JUDGED} : {})}})
      writeJson(jFile, {seconds: +((Date.now() - t1) / 1000).toFixed(1), goals: [...byRow.values()].reduce((s, x) => s + x.goals.length, 0), out: /wires: .*/u.exec(o)?.[0] ?? null})
    }
    loadVerdicts()
    const next = [], stat = {round: r, written: writes.length, failedChecks: writes.filter(w => w.rewrite && w.problem).length, noAnswer: writes.filter(w => !w.rewrite).length,
      bounced: writes.filter(w => w.bounced).length, judged: passed.length, accepted: 0, rejected: 0, notJudged: 0, judges: {}}
    for (const w of writes) {
      const u = unitBy.get(textKey(w.context, w.input)), g = u.rejected.find(x => x.col === w.col), key = keyOf(u, g)
      if (!history.has(key)) history.set(key, [])
      const e = {round: r, rewrite: w.rewrite, writer: w.writer, bounced: w.bounced, problem: w.problem ?? null, absorbed: w.absorbed?.length ? w.absorbed : undefined}
      history.get(key).push(e)
      if (!w.rewrite || w.problem) {
        if (r < ROUNDS) next.push({u, g, previous: w.rewrite ? {rewrite: w.rewrite, findings: w.findings ?? [w.problem], label: "the program checks' findings on it (fix them)"} : undefined})
        continue
      }
      const v = vOf(w.context, w.input, w.rewrite), judge = v ? engineOfLabel(v.judge) ?? QWEN : null
      Object.assign(e, {verdict: v?.verdict ?? 'incomplete', judge, note: v?.note ?? null})
      if (judge) stat.judges[judge] = (stat.judges[judge] ?? 0) + 1
      if (v?.verdict === 'accepted') { stat.accepted++; final.set(key, {round: r, rewrite: w.rewrite, writer: w.writer, judge}) }
      else if (v?.verdict === 'rejected') {
        stat.rejected++
        if (r < ROUNDS) next.push({u, g, previous: {rewrite: w.rewrite, findings: judgeFindings(v), label: "the judge's findings on it (fix exactly these wires; keep the wires the judge did not name)"}})
      } else stat.notJudged++
    }
    stat.seconds = +((Date.now() - t0) / 1000).toFixed(1)
    meta.rounds.push(stat)
    writeJson(join(dir, 'meta.json'), meta)
    log(`${name} round ${r}: ${JSON.stringify(stat)}`)
    pending = next
  }
  // outcomes per row, attempts
  const date = new Date().toISOString().slice(0, 10), attempts = [], changes = new Map(), counts = {rows: us.length, rewritten: 0, accepted: 0, acceptedByRound: Array(ROUNDS + 1).fill(0), judgeCalls: 0,
    rejectedAgain: 0, incomplete: 0, failedChecks: 0, noAnswer: 0, goalLevel: 0, judgedOnly: 0, judgedAccepted: 0, judgedRejected: 0, judgedIncomplete: 0, judges: {}, writers: {}}
  const add = (u, o) => { if (!changes.has(u.file)) changes.set(u.file, new Map()); const m = changes.get(u.file), k = textKey(u.context, u.input); const e = m.get(k) ?? {accepted: [], judged: []}; e.accepted.push(...(o.accepted ?? [])); e.judged.push(...(o.judged ?? [])); m.set(k, e) }
  for (const u of us) {
    for (const g of u.rejected) {
      const key = keyOf(u, g), h = history.get(key) ?? [], last = h.at(-1), fin = final.get(key)
      const base = {key, date, batch: name, run: meta.run, context: u.context, input: u.input, col: g.col, original: g.sop, cause: g.cause, kind: 'rewrite'}
      counts.judgeCalls += h.filter(e => e.verdict).length
      if (h.some(e => e.rewrite && !e.problem)) counts.rewritten++
      const outcome = fin ? 'accepted' : !last ? 'noAnswer' : last.verdict === 'rejected' ? 'rejectedAgain' : last.verdict ? 'notJudged' : last.rewrite ? last.problem : 'noAnswer'
      counts[outcome === 'accepted' ? 'accepted' : outcome === 'rejectedAgain' ? 'rejectedAgain' : outcome === 'notJudged' ? 'incomplete' : outcome === 'noAnswer' || outcome === 'noCall' ? 'noAnswer' : 'failedChecks']++
      const shown = fin ?? last ?? {}
      if (shown.writer) counts.writers[shown.writer] = (counts.writers[shown.writer] ?? 0) + 1
      if (shown.judge) counts.judges[shown.judge] = (counts.judges[shown.judge] ?? 0) + 1
      if (fin) counts.acceptedByRound[fin.round]++
      attempts.push({...base, rewrite: shown.rewrite ?? null, writer: shown.writer ?? null, outcome, judge: shown.judge ?? null, note: fin ? null : last?.note ?? null, acceptedRound: fin?.round ?? null, rounds: h})
      if (fin) add(u, {accepted: [{col: g.col, rewrite: fin.rewrite, writer: fin.writer, judge: fin.judge, cause: g.cause}]})
    }
    for (const g of u.goalLevel) {
      counts.goalLevel++
      attempts.push({key: goalKeyOf(u.context, u.input, g.col, g.sop), date, batch: name, run: meta.run, context: u.context, input: u.input, col: g.col, original: g.sop, cause: g.cause, kind: 'rewrite', outcome: 'goalLevel'})
    }
    for (const g of u.unjudged) {
      counts.judgedOnly++
      const v = vOf(u.context, u.input, g.sop), judge = v ? engineOfLabel(v.judge) ?? QWEN : null
      const verdict = v?.verdict ?? 'incomplete'
      counts[verdict === 'accepted' ? 'judgedAccepted' : verdict === 'rejected' ? 'judgedRejected' : 'judgedIncomplete']++
      attempts.push({key: goalKeyOf(u.context, u.input, g.col, g.sop), date, batch: name, run: meta.run, context: u.context, input: u.input, col: g.col, original: g.sop, kind: 'judge', outcome: verdict, judge, note: v?.note ?? null})
      if (verdict !== 'incomplete') add(u, {judged: [{col: g.col, sop: g.sop, verdict, cause: v.note ?? v.grade, judge}]})
    }
  }
  meta.store = {...counts, rowsChanged: DRY ? 0 : storeChanges(changes, {date}), dryRun: DRY, rowsThatWouldChange: [...changes.values()].reduce((s, m) => s + m.size, 0)}
  writeJsonl(join(dir, 'attempts.jsonl'), attempts)
  if (!existsSync(join(dir, 'done.json'))) for (const a of attempts) appendFileSync(join(WORK, 'attempts.jsonl'), JSON.stringify(a) + '\n')
  writeQueue()
  meta.finished = new Date().toISOString()
  writeJson(join(dir, 'meta.json'), meta)
  writeJson(join(dir, 'done.json'), {finished: meta.finished})
  log(`${name} store: ${JSON.stringify(meta.store)}`)
  return meta
}

/** queue.json: every goal whose newest attempt did not end accepted (judged-only goals that were judged are not queued). */
function writeQueue() {
  const by = new Map()
  for (const a of jsonl(join(WORK, 'attempts.jsonl'))) { if (!by.has(a.key)) by.set(a.key, []); by.get(a.key).push(a) }
  const queue = [...by.values()].filter(list => { const last = list.at(-1); return last.kind === 'rewrite' ? last.outcome !== 'accepted' : last.outcome === 'incomplete' })
    .map(list => ({context: list[0].context, input: list[0].input, col: list[0].col, original: list[0].original, cause: list[0].cause ?? null, attempts: list.map(({context, input, original, ...a}) => a)}))
  writeJson(join(WORK, 'queue.json'), {updated: new Date().toISOString(), goals: queue.length, byOutcome: queue.reduce((o, q) => { const k = q.attempts.at(-1).outcome; o[k] = (o[k] ?? 0) + 1; return o }, {}), queue})
  return queue.length
}

export function status(root = SG_TRAIN) {
  const rows = readRows(root), all = units(rows), left = units(rows, attemptedKeys())
  const attempts = jsonl(join(WORK, 'attempts.jsonl')), outcomes = {}
  for (const a of attempts) { const k = `${a.kind} ${a.outcome}`; outcomes[k] = (outcomes[k] ?? 0) + 1 }
  const q = readJson(join(WORK, 'queue.json'))
  return {dataset: {rows: all.length, rareRows: all.filter(u => u.rare).length, rejected: all.reduce((s, u) => s + u.rejected.length, 0), rejectedAsWhole: all.reduce((s, u) => s + u.goalLevel.length, 0), notJudged: all.reduce((s, u) => s + u.unjudged.length, 0)},
    left: {rows: left.length, rareRows: left.filter(u => u.rare).length, rejected: left.reduce((s, u) => s + u.rejected.length, 0), rejectedAsWhole: left.reduce((s, u) => s + u.goalLevel.length, 0), notJudged: left.reduce((s, u) => s + u.unjudged.length, 0)},
    attempts: attempts.length, outcomes, queue: q ? {goals: q.goals, byOutcome: q.byOutcome} : null, work: WORK, rules: RULES}
}

/** One commit in webmeet-dataset of the rows and verdicts a batch changed (paths semantic-goal/train and /verdicts only);
 * tried again while another process holds the git index. -> true when a commit was made. */
async function commitBatch(meta) {
  const {DATASET} = await import('../../../lib/dataset-paths.mjs')
  const {execFileSync} = await import('node:child_process')
  const git = (...a) => execFileSync('git', ['-C', DATASET, ...a], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']})
  const st = meta.store
  const msg = `semantic-goal/train: rewrite-rejected ${meta.run.replace(/.*-(b\d+)$/u, '$1')} (soplang-nlu tests/benchmark/semantic-goal/rewrite-rejected.mjs, ${st.rows} rows): ` +
    `${st.accepted} of ${st.rows ? st.accepted + st.rejectedAgain + st.failedChecks + st.noAnswer + st.incomplete : 0} rejected goals rewritten and accepted by the judge (by round ${JSON.stringify(st.acceptedByRound ?? [])}, ${st.judgeCalls ?? '?'} judge verdicts) and stored in their rows (original kept in replaced_goals, written_by +<engine>-fix, ` +
    `accepted_by the judge engines), ${st.rejectedAgain} rejected again, ${st.failedChecks} failed the checks, ${st.noAnswer} unanswered, ${st.goalLevel} rejected as a whole (queued); ` +
    `${st.judgedOnly} goals not judged before: ${st.judgedAccepted} accepted, ${st.judgedRejected} rejected; writers ${JSON.stringify(st.writers)}, judges ${JSON.stringify(st.judges)}; verdicts of run ${meta.run}\n\n` +
    `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01VCvMG5a8E7rQ8Xiby4yw2k\n`
  for (let i = 0; i < 10; i++) {
    try {
      git('add', '-A', 'semantic-goal/train', 'semantic-goal/verdicts')
      if (!git('diff', '--cached', '--name-only').trim()) return false
      git('commit', '-q', '-m', msg)
      return true
    } catch (e) { log(`commit: ${String(e.stderr ?? e.message).trim().split('\n')[0]}; again in 30 s`); await new Promise(r => setTimeout(r, 30000)) }
  }
  log('commit: given up after 10 tries (the rows stay written; commit them by hand)')
  return false
}

if (main) {
  const step = words[0]
  if (step === 'batch') await batch({limit: Number(named.limit ?? 10), jobs: Number(named.jobs ?? 4)})
  else if (step === 'run') {
    const max = Number(named['max-batches'] ?? Infinity)
    for (let k = 0; k < max; k++) {
      const meta = await batch({limit: Number(named.size ?? 100), jobs: Number(named.jobs ?? 8)})
      if (named.commit && !DRY && meta.store.rows) log(`commit: ${await commitBatch(meta) ? 'made' : 'nothing to commit'}`)
      if (!meta.store.rows) break
    }
    console.log(JSON.stringify(status(), null, 1))
  }
  else if (step === 'status') console.log(JSON.stringify(status(), null, 1))
  else { console.error('Usage: rewrite-rejected.mjs batch [--limit 10] [--jobs 4] [--dry-run] [--rules f] | status'); process.exit(2) }
}
