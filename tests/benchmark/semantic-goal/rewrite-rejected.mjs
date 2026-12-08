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
//   rewrite  one call per row to the virtual model `writer` (llm-engine.mjs; SOP_LLM_MODEL_WRITER) with the prompt of
//            fix-rejected.mjs goals mode: the session, the input, each rejected goal with DeepSeek's cause and the
//            completeness findings; the checks of fix-rejected.mjs (schema checkCircuit, checkForm, completeness); rewrites
//            failing them go once more, with the checker's findings, to `writer-strong`; then the final checks
//            (rewriteProblem: form, completeness, unchanged, goal type changed with no type finding; case30: the shown
//            reply named by the unseen-reply stand-in, lib/train-filter.mjs shownReplyStandIns, checked before the retry
//            too, so the writer gets the cause once more). A goal not judged that breaks case 30 is rewritten, not judged.
//   judge    local-wire-judge.mjs wires (model `judge`, completeness on, the filter rules judge-rules-filter.md, as
//            ds_verdicts) on every rewrite that passed and every goal not judged yet; run <date>-rewrite-rejected-bNNNN.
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
  const u = {file, context: cells.context ?? '', input: cells.input, rejected: [], unjudged: [], goalLevel: [], rare: false, rank: RARE.length}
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
const findingsOf = g => [`${g.cause} (${g.cause === CASE30_CAUSE ? 'program check' : 'DeepSeek judge'})`, ...completeness(g.sop, {all: true}).map(gapLine)]
/** The checks of a rewrite before the retry: the form and completeness findings (fix-rejected.mjs), then case 30. */
const checksOf = (u, sop) => { const f = allFindings(sop); if (f.length) return f; const c = case30Finding(u.context, u.input, sop); return c ? [{code: 'case-30', message: c}] : [] }
/** Rewrites the rejected goals of one unit. call: fix-rejected.mjs llm().call. -> [{col, original, rewrite, writer, retried, problem}] */
export async function rewriteUnit(u, call) {
  const items = u.rejected.map(g => ({sop: g.sop, findings: findingsOf(g)}))
  if (!items.length) return []
  const row = {context: u.context, input: u.input}
  const a = await call(goalPrompt(row, items), {maxTokens: 3000, kind: 'goal-write', role: 'writer'})
  const got = a ? parseRewrites(a.content, items.length, a.engine) : new Map()
  const retry = new Map()
  // a rewrite failing the checks (form, completeness, case 30) goes once more, with the findings, to writer-strong
  for (const [k, rw] of got) { const form = checksOf(u, rw.sop); if (form.length) retry.set(k, {rewrite: rw.sop, form}) }
  if (retry.size) {
    const b = await call(goalPrompt(row, items, retry), {maxTokens: 3000, kind: 'goal-write', role: 'writer-retry'})
    const again = b ? parseRewrites(b.content, items.length, b.engine) : new Map()
    for (const k of retry.keys()) if (again.has(k)) got.set(k, again.get(k))
  }
  return u.rejected.map((g, k) => {
    const rw = got.get(k)
    if (!rw) return {col: g.col, original: g.sop, rewrite: null, writer: a?.engine ?? null, retried: retry.has(k), problem: a ? 'noAnswer' : 'noCall'}
    const problem = rewriteProblem(items[k], rw.sop) ?? (shownReplyStandIns(u.context, u.input, rw.sop).length ? 'case30' : null)
    return {col: g.col, original: g.sop, rewrite: rw.sop, writer: rw.engine, retried: retry.has(k), problem}
  })
}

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
  // rewrite
  const rwFile = join(dir, 'rewrites.jsonl')
  if (!existsSync(rwFile)) {
    const {call} = llm({maxUsd: 0}), out = [], t0 = Date.now()
    await pool(us, jobs, async u => { for (const r of await rewriteUnit(u, call)) out.push({context: u.context, input: u.input, ...r}) })
    writeJsonl(rwFile, out)
    meta.rewrite = {goals: out.length, passed: out.filter(r => r.rewrite && !r.problem).length, problems: out.reduce((o, r) => (r.problem && (o[r.problem] = (o[r.problem] ?? 0) + 1), o), {}),
      retried: out.filter(r => r.retried).length, writers: out.reduce((o, r) => (r.writer && (o[r.writer] = (o[r.writer] ?? 0) + 1), o), {}), seconds: +((Date.now() - t0) / 1000).toFixed(1)}
    writeJson(join(dir, 'meta.json'), meta)
    log(`${name} rewrite: ${JSON.stringify(meta.rewrite)}`)
  }
  const rws = jsonl(rwFile), passed = rws.filter(r => r.rewrite && !r.problem)
  // judge: the rewrites that passed and the goals not judged yet
  const judgeIn = join(dir, 'judge-goals.jsonl')
  const byRow = new Map()
  for (const r of passed) { const k = textKey(r.context, r.input); if (!byRow.has(k)) byRow.set(k, {context: r.context, input: r.input, goals: []}); byRow.get(k).goals.push(r.rewrite) }
  for (const u of us) for (const g of u.unjudged) { const k = textKey(u.context, u.input); if (!byRow.has(k)) byRow.set(k, {context: u.context, input: u.input, goals: []}); byRow.get(k).goals.push(g.sop) }
  if (byRow.size && !existsSync(join(dir, 'judged.json'))) {
    writeJsonl(judgeIn, [...byRow.values()])
    const t0 = Date.now()
    const o = await run([judgeScript, 'wires', judgeIn, meta.run, '--completeness', 'on', '--rules', RULES_FILE, '--source', `rewrite-rejected ${name}`, '--jobs', String(jobs)],
      {logFile: join(logs, 'judge.log'), env: {...LLM_ENV, ...(DRY ? {SEMANTIC_GOAL_JUDGED: process.env.SEMANTIC_GOAL_JUDGED} : {})}})
    writeJson(join(dir, 'judged.json'), {seconds: +((Date.now() - t0) / 1000).toFixed(1), out: /wires: .*/u.exec(o)?.[0] ?? null})
  }
  // the verdicts (the newest under the rules, first judgments only)
  const inputs = new Set([...byRow.values()].map(r => r.input))
  const verdict = new Map()
  if (inputs.size) for (const r of readJudged({kind: 'goal', inputs})) if (r.rules === RULES && !r.appeal) verdict.set(JSON.stringify([r.context ?? '', r.input, r.sop]), r)
  const vOf = (context, input, sop) => verdict.get(JSON.stringify([context ?? '', input, sop])) ?? null
  // outcomes per row, attempts
  const date = new Date().toISOString().slice(0, 10), attempts = [], changes = new Map(), counts = {rows: us.length, rewritten: 0, accepted: 0, rejectedAgain: 0, incomplete: 0, failedChecks: 0, noAnswer: 0, goalLevel: 0, judgedOnly: 0, judgedAccepted: 0, judgedRejected: 0, judgedIncomplete: 0, judges: {}, writers: {}}
  const add = (u, o) => { if (!changes.has(u.file)) changes.set(u.file, new Map()); const m = changes.get(u.file), k = textKey(u.context, u.input); const e = m.get(k) ?? {accepted: [], judged: []}; e.accepted.push(...(o.accepted ?? [])); e.judged.push(...(o.judged ?? [])); m.set(k, e) }
  for (const u of us) {
    for (const g of u.rejected) {
      const r = rws.find(x => x.context === u.context && x.input === u.input && x.col === g.col)
      const base = {key: goalKeyOf(u.context, u.input, g.col, g.sop), date, batch: name, run: meta.run, context: u.context, input: u.input, col: g.col, original: g.sop, cause: g.cause, kind: 'rewrite'}
      if (!r?.rewrite || r.problem) {
        counts[r?.problem && r.problem !== 'noAnswer' && r.problem !== 'noCall' ? 'failedChecks' : 'noAnswer']++
        attempts.push({...base, rewrite: r?.rewrite ?? null, writer: r?.writer ?? null, retried: !!r?.retried, outcome: r?.problem ?? 'noAnswer'})
        continue
      }
      counts.rewritten++
      const v = vOf(u.context, u.input, r.rewrite), judge = v ? engineOfLabel(v.judge) ?? QWEN : null
      counts.writers[r.writer] = (counts.writers[r.writer] ?? 0) + 1
      if (judge) counts.judges[judge] = (counts.judges[judge] ?? 0) + 1
      const outcome = !v || v.verdict === 'incomplete' ? 'notJudged' : v.verdict === 'accepted' ? 'accepted' : 'rejectedAgain'
      counts[outcome === 'notJudged' ? 'incomplete' : outcome]++
      attempts.push({...base, rewrite: r.rewrite, writer: r.writer, retried: r.retried, outcome, judge, note: v?.note ?? null, split: v?.split ?? false})
      if (outcome === 'accepted') add(u, {accepted: [{col: g.col, rewrite: r.rewrite, writer: r.writer, judge, cause: g.cause}]})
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
    `${st.accepted} of ${st.rewritten} rewrites of rejected goals accepted by the judge pool and stored in their rows (original kept in replaced_goals, written_by +<engine>-fix, ` +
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
