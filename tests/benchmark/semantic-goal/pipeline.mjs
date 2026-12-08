// The semantic-goal data pipeline (owner 2026-12-08): one command submits a pworker job that runs rows through the
// workflow workflows/pworker/sg-goal.md (flow/engine.mjs) and stores the result; a coordinator then only reads summary.json.
//   node tests/benchmark/semantic-goal/pipeline.mjs submit --rows N --source train|fresh [--per-call 10] [--rounds 2]
//        [--commit-every 50] [--no-commit] [--dry-run]
//     submits `pworker job run` (purpose sop:semantic-goal-pipeline) and prints {job, out, wait, summary}; then
//     `pworker job wait <job>`; the summary is <out>/summary.json.
//   node tests/benchmark/semantic-goal/pipeline.mjs run ...    the job's own command (same options, plus --out DIR)
// Per row (the steps and their virtual models are described in sg-goal.md): read (our reader, the goal rules on the
// brainVSS syntax, only for a row without circuits), check (form, case 30, dropped content words), judge (virtual model
// judge, about --per-call rows per call, a verdict and a cause per wire), repair (only the wrong wires, virtual model
// writer, with the judge's cause; check and judge again; at most --rounds rounds), the hard-case judge once for goals
// still rejected (virtual model judge-strong), store. The workflow names only virtual models; engines, fallbacks,
// parallelism and caps are pworker's configuration.
// Sources:
//   train  the rows of webmeet-dataset/semantic-goal/train (training side only) with goals the DeepSeek filter rejected
//          or no judge has judged (rewrite-rejected.mjs units: rare goal types first); the rejected goals go straight to
//          repair with the filter's cause, the others are checked and judged; judge rules of the filter
//          (judge-rules-filter.md). Store: rewrite-rejected.mjs applyToRow (the original kept in replaced_goals,
//          written_by +<engine>-fix, accepted_by the judge, ds_verdicts), attempts and queue in its work folder;
//          every --commit-every rows a commit in webmeet-dataset (semantic-goal/train and /verdicts), never pushed.
//   fresh  new turns of the train-by-judging pool (training side only; eval texts are held out when the pool is built),
//          read by the reader; complete judge rules (judge-rules.md); stored as new training rows at the end
//          (train-by-judging.mjs storeBatch), then one commit.
// Eval texts are never trained on: a row from an /eval/ path writes verdicts only. --dry-run: verdicts go to a scratch
// store in the run folder and no dataset file is written.
// Output folder: $SOP_NLU_LOCAL_DATA/semantic-goal/pipeline/<run>/ (summary.json, outcomes.jsonl, fix-goals.jsonl, the read chunks).
// outcomes.jsonl: one line per row stored, each goal with `origin` (preset: rejected before by the DeepSeek filter or
// case 30, so its original is not judged again and `verdict` is null; checked-out; judged; unjudged) and `final`
// (accepted, accepted rewrite (round N|hard), rejected..., failed checks: X, noAnswer/unjudged: asked again later);
// then one line per row whose task failed after the retries ({unfinished: true, error}), selected again by the next run,
// and one per row whose goals were all rejected as a whole ({queuedOnly: true}: queued, not rewritten).
// summary.json: rows = rowsStored + rowsUnfinished + rowsQueuedOnly (`consistent`), goals by origin and by final, callSizes (calls and
// items per call of each virtual model).
import {spawn, spawnSync} from 'node:child_process'
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url)), packageRoot = resolve(here, '../../..')
const args = process.argv.slice(2), named = {}, words = []
const FLAGS = new Set(['no-commit', 'dry-run'])
for (let i = 0; i < args.length; i++) { if (!args[i].startsWith('--')) { words.push(args[i]); continue } const k = args[i].slice(2); named[k] = FLAGS.has(k) ? true : args[++i] }
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const writeJson = (f, o) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, JSON.stringify(o, null, 1) + '\n') }
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const writeJsonl = (f, rows) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')) }
const textKey = (context, input) => JSON.stringify([context ?? '', input])
const PWORKER = resolve(packageRoot, '../external/Ploinky-Worker/bin/pworker.mjs')
const PURPOSE = 'sop:semantic-goal-pipeline'
const TRAILER = '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01Sv5kD9QwRCshvWvNSZh4BV\n'

const step = words[0], source = named.source ?? 'train', size = Number(named.rows ?? 100)
if (!['train', 'fresh'].includes(source)) { console.error('--source train|fresh'); process.exit(2) }

// ---- submit: one pworker command job
if (step === 'submit') {
  const stamp = new Date().toISOString().replace(/[-:]/gu, '').replace(/\.\d+Z$/u, '').replace('T', '-')
  const out = join(LOCAL_DATA, 'semantic-goal/pipeline', `${stamp}-${source}-${size}${named['dry-run'] ? '-dry' : ''}`)
  mkdirSync(out, {recursive: true})
  const pass = args.filter((a, i) => !(i === args.indexOf('submit')))
  const r = spawnSync(process.execPath, [PWORKER, 'job', 'run', '--purpose', PURPOSE, '--name', `sg-pipeline-${source}-${size}`, '--cwd', packageRoot, '--out', join(out, 'summary.json'),
    '--', process.execPath, '--max-old-space-size=8000', fileURLToPath(import.meta.url), 'run', ...pass, '--out', out], {encoding: 'utf8'})
  if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1) }
  const j = JSON.parse(r.stdout)
  console.log(JSON.stringify({job: j.id, out, log: j.log, wait: `pworker job wait ${j.id}`, summary: join(out, 'summary.json')}, null, 1))
  process.exit(0)
}
if (step !== 'run') { console.error('Usage: pipeline.mjs submit --rows N --source train|fresh [--per-call 10] [--rounds 2] [--commit-every 50] [--no-commit] [--dry-run]'); process.exit(2) }

// ---- run (the job's command)
const out = resolve(named.out ?? join(LOCAL_DATA, 'semantic-goal/pipeline', `manual-${source}`))
mkdirSync(out, {recursive: true})
const DRY = !!named['dry-run'], perCall = Number(named['per-call'] ?? 10), rounds = Number(named.rounds ?? 2), every = Number(named['commit-every'] ?? 50)
const commitOn = !named['no-commit'] && !DRY
if (DRY) process.env.SEMANTIC_GOAL_JUDGED = join(out, 'verdicts')
// the judge's rules are set before the workflow's prompts are loaded: the filter's rules for train rows
const R = source === 'train' ? await import('./rewrite-rejected.mjs') : null
const T = source === 'fresh' ? await import('./train-by-judging.mjs') : null
const {Flow, FIX_FILE, RETRYABLE} = await import('./flow/engine.mjs')
const {DATASET} = await import('../../../lib/dataset-paths.mjs')
const started = new Date(), run = `${started.toISOString().slice(0, 10)}-sg-pipeline-${out.split('/').pop()}`
const git = (...a) => spawnSync('git', ['-C', DATASET, ...a], {encoding: 'utf8'})

/** One commit in webmeet-dataset of semantic-goal/train and /verdicts (tried again while another process holds the index). */
async function commit(msg) {
  if (!commitOn) return false
  for (let i = 0; i < 10; i++) {
    const a = git('add', '-A', 'semantic-goal/train', 'semantic-goal/verdicts')
    if (a.status === 0) {
      if (!git('diff', '--cached', '--name-only').stdout.trim()) return false
      const c = git('commit', '-q', '-m', msg + TRAILER)
      if (c.status === 0) return true
    }
    await new Promise(r => setTimeout(r, 30000))
  }
  log('commit: given up after 10 tries')
  return false
}

// rows
let rows, units = null, batchN = null, reader = null
if (source === 'train') {
  units = R.units(R.readRows(), R.attemptedKeys()).slice(0, size)
  rows = units.map(u => ({context: u.context, input: u.input, goals: u.unjudged.map(g => g.sop), rejected: u.rejected.map(g => ({sop: g.sop, cause: g.cause})),
    allGoals: (u.goals ?? [...u.rejected, ...u.unjudged, ...u.goalLevel]).map(g => g.sop), file: u.file}))
} else {
  const done = readdirSync(T.work).filter(d => /^b\d{4}$/u.test(d)).map(d => Number(d.slice(1)))
  batchN = (done.length ? Math.max(...done) : 0) + 1
  // select() keeps the rows in the train-by-judging batch folder; a dry run leaves no folder there
  const bdir = join(T.work, 'b' + String(batchN).padStart(4, '0')), had = existsSync(bdir)
  rows = T.select(batchN, size).map(r => ({...r}))
  if (DRY && !had) rmSync(bdir, {recursive: true, force: true})
  for (const r of rows) delete r.goals
  reader = chunkReader(join(out, 'chunks'))
}
const evalRows = rows.filter(r => /\/eval\//u.test(r.file ?? '')).length
const verdictsOnly = DRY || evalRows > 0
log(`${run}: ${rows.length} rows from ${source}${verdictsOnly ? ' (verdicts only)' : ''}; ${perCall} rows per call, ${rounds} repair rounds`)

/** The reader for rows without circuits: rows gathered for up to 3 s (at most 10), read together by run-baseline.mjs
 * (brainVSS syntax, then the goal rules), at most 2 chunks at once on the CPU. */
function chunkReader(dir) {
  let waiting = [], timer = null, k = 0, busy = 0
  const queue = []
  const go = () => {
    while (busy < 2 && queue.length) {
      const part = queue.shift(); busy++
      readPart(part).finally(() => { busy--; go() })
    }
  }
  const readPart = async part => {
    const cdir = join(dir, `c${String(k++).padStart(3, '0')}`), rowsFile = join(cdir, 'rows.jsonl')
    try {
      writeJsonl(rowsFile, part.map(p => p.row))
      for (const phase of ['read', 'goals']) {
        const r = spawnSync(process.execPath, ['--max-old-space-size=6000', join(here, 'run-baseline.mjs'), phase, rowsFile, cdir, '--reader', 'brainvss', ...(phase === 'goals' ? ['--tag', 'pipeline'] : [])],
          {encoding: 'utf8', env: (() => { const e = {...process.env}; delete e.SOP_GOAL_HINTS; delete e.SOP_NLU_SEGMENTER_HINTS; return e })(), maxBuffer: 1 << 28})
        appendFileSync(join(cdir, `${phase}.log`), (r.stdout ?? '') + (r.stderr ?? ''))
        if (r.status !== 0) throw Error(`run-baseline ${phase} ended with ${r.status}; see ${cdir}`)
      }
      const base = new Map(jsonl(join(cdir, 'baseline.pipeline.jsonl')).map(b => [textKey(b.context, b.input), b]))
      for (const p of part) { const b = base.get(textKey(p.row.context, p.row.input)); p.row.baseline = b ?? null; p.ok(b?.goals ?? []) }
    } catch (e) { for (const p of part) p.no(e) }
  }
  const flush = () => { clearTimeout(timer); timer = null; if (waiting.length) { queue.push(waiting); waiting = []; go() } }
  return row => new Promise((ok, no) => {
    waiting.push({row, ok, no})
    if (waiting.length >= 10) flush(); else timer ??= setTimeout(flush, 3000)
  })
}

// store
const counts = R ? R.newCounts(rounds, rows.length) : null
let changes = new Map(), attempts = [], storedRows = 0, commits = 0, sinceCommit = 0
const date = started.toISOString().slice(0, 10)
const outcomes = join(out, 'outcomes.jsonl')
let flow = null
async function flushStore(final = false) {
  flow?.flush()
  if (R) {
    if (!verdictsOnly) R.storeChanges(changes, {date})
    if (!verdictsOnly) for (const a of attempts) appendFileSync(join(R.WORK, 'attempts.jsonl'), JSON.stringify(a) + '\n')
    if (!verdictsOnly) R.writeQueue()
    changes = new Map(); attempts = []
  }
  if (sinceCommit && (R || final)) {
    if (await commit(`semantic-goal/train: pipeline ${run} (soplang-nlu tests/benchmark/semantic-goal/pipeline.mjs, source ${source}): ${storedRows} rows so far; accepted ${counts ? counts.accepted : '?'}, ` +
      `by round ${counts ? JSON.stringify(counts.acceptedByRound) + ' + hard-case judge ' + counts.acceptedHard : ''}` +
      `${counts ? `; rejected again ${counts.rejectedAgain}, failed checks ${counts.failedChecks}, without an answer ${counts.noAnswer + counts.unjudged} (asked again later)` : ''}; original goals kept in replaced_goals; verdicts in the store`)) commits++
    sinceCommit = 0
  }
}
// per goal of outcomes.jsonl: where it started (origin: `preset` = rejected before by the DeepSeek filter or case 30, so its
// original is not judged again and `verdict` stays null; `checked-out` = failed the program checks; `judged` = judged here;
// `unjudged` = asked, no verdict came back; `no-wires`) and how it ended (final)
const originOf = g => g.checkedOut ? 'checked-out' : g.preset ? 'preset' : g.verdict ? 'judged' : g.problem === 'unjudged' ? 'unjudged' : g.ids?.length ? 'unjudged' : 'no-wires'
const finalOf = g => g.acceptedRound != null ? `accepted rewrite (round ${g.acceptedRound})`
  : RETRYABLE.has(g.problem) ? `${g.problem} (asked again in a later run)`
  : g.rounds?.at(-1)?.round === 'hard' ? 'rejected (hard-case judge)'
  : g.problem ? `failed checks: ${g.problem}`
  : g.rounds?.length ? 'rejected'
  : g.verdict?.verdict === 'accepted' ? 'accepted'
  : g.verdict?.verdict === 'rejected' ? 'rejected (goal as a whole, queued)' : 'unknown'
const finals = {}, origins = {}
const unitOfRow = new Map(rows.map((r, k) => [r, units?.[k]]))
async function onStore(it) {
  storedRows++; sinceCommit++
  const goals = it.goals.map(g => ({sop: g.sop, origin: originOf(g), final: finalOf(g), preset: g.preset ?? null, verdict: g.verdict?.verdict ?? null, note: g.verdict?.note ?? null, checkedOut: !!g.checkedOut,
    rounds: g.rounds ?? [], acceptedRound: g.acceptedRound ?? null, problem: g.problem ?? null}))
  for (const g of goals) { finals[g.final.split(/[:(]/u)[0].trim()] = (finals[g.final.split(/[:(]/u)[0].trim()] ?? 0) + 1; origins[g.origin] = (origins[g.origin] ?? 0) + 1 }
  appendFileSync(outcomes, JSON.stringify({context: it.row.context, input: it.row.input, goals}) + '\n')
  if (R) {
    const u = unitOfRow.get(it.row)
    const o = R.rowOutcome(u, it, counts, {date, batch: 'pipeline', run})
    attempts.push(...o.attempts)
    R.addChange(changes, u, o)
    if (sinceCommit >= every) await flushStore()
  }
}

flow = new Flow({run, source: `sg-pipeline ${source} ${out.split('/').pop()}`, dir: out, size: perCall, priority: process.env.SOP_LLM_PRIORITY ?? 'low', cloud: true, rounds,
  rewriteIncomplete: false, reader, onStore})
const t0 = Date.now()
try { await flow.runRows(rows) } finally { await flow.close() }
// rows whose task still failed after the driver's retries (an engine outage): never stored, so no attempt is written and the
// next run selects them again; listed here, never counted as judged
const unfinished = [...flow.items.values()].filter(it => it.kind === 'row' && !it.storedOnce).map(it => ({context: it.row.context, input: it.row.input, error: String(it.result?.error ?? 'not run').slice(0, 300)}))
for (const u of unfinished) appendFileSync(outcomes, JSON.stringify({...u, unfinished: true}) + '\n')
// train rows with nothing for the workflow (every goal rejected as a whole: not rewritten, see rewrite-rejected.mjs): the
// workflow never sees them, so their goals are queued here (attempts: goalLevel); before, they were left out of the
// outcomes and selected again by every run
const enqueued = new Set([...flow.items.values()].filter(it => it.kind === 'row').map(it => it.row))
let queuedOnly = 0
for (const row of rows) {
  if (enqueued.has(row)) continue
  queuedOnly++
  const u = unitOfRow.get(row)
  appendFileSync(outcomes, JSON.stringify({context: row.context, input: row.input, queuedOnly: true, goals: (u?.goalLevel ?? []).map(g => ({sop: g.sop, origin: 'preset', final: 'rejected (goal as a whole, queued)', preset: g.cause}))}) + '\n')
  for (const g of u?.goalLevel ?? []) { finals.rejected = (finals.rejected ?? 0) + 1; origins.preset = (origins.preset ?? 0) + 1 }
  if (R && u) { const o = R.rowOutcome(u, null, counts, {date, batch: 'pipeline', run}); attempts.push(...o.attempts) }
}
if (unfinished.length) log(`${unfinished.length} rows unfinished (asked again in a later run): ${[...new Set(unfinished.map(u => u.error.slice(0, 80)))].join('; ')}`)
await flushStore(true)
let fresh = null
if (T && !verdictsOnly) {
  const base = rows.map(r => r.baseline ?? {context: r.context, input: r.input, goals: r.goals ?? [], decisions: []})
  const meta = {batch: batchN, run, started: started.toISOString(), engine: 'sg-pipeline (pworker workflow sg-goal.md, virtual models)', read: {rulesCommit: spawnSync('git', ['-C', packageRoot, 'rev-parse', '--short', 'HEAD'], {encoding: 'utf8'}).stdout.trim()}}
  const labels = {...T.JUDGE_LABELS, judge: 'qwen4-35b-a3b (local, wire by wire, batched lines)', rewrite: e => `qwen4-35b-a3b (local, wire by wire, batched lines, rewrite by ${e})`}
  const stored = T.storeBatch(batchN, rows, base, meta, {fixFile: join(out, FIX_FILE), labels, metaFile: join(out, 'meta.json')})
  fresh = stored.store
  if (await commit(`semantic-goal/train: pipeline ${run} (source fresh, train-by-judging batch ${batchN}): ${JSON.stringify(fresh).slice(0, 300)}`)) commits++
}

// summary
const fx = flow.counts.fixes.goals, calls = {}
for (const [k, n] of Object.entries(flow.client.tracker?.calls ?? {})) { const [model, engine] = k.split(' '); (calls[model] ??= {total: 0, byEngine: {}}); calls[model].total += n; calls[model].byEngine[engine] = (calls[model].byEngine[engine] ?? 0) + n }
const queued = R ? counts.queuedCauses : (() => { const q = {}; for (const o of jsonl(outcomes)) for (const g of o.goals) { const rejected = g.acceptedRound == null && (g.verdict === 'rejected' || g.preset); if (rejected) { const c = g.rounds.at(-1)?.note ?? g.note ?? g.problem ?? g.preset ?? 'unjudged'; const k = String(c).split(/[«:]/u)[0].trim().slice(0, 40); q[k] = (q[k] ?? 0) + 1 } } return q })()
const sizes = Object.fromEntries(Object.entries(flow.callSizes).map(([m, e]) => [m, {...e, itemsPerCall: +(e.items / Math.max(1, e.calls)).toFixed(2)}]))
const summary = {run, source, rows: rows.length, rowsStored: storedRows, rowsUnfinished: unfinished.length, rowsQueuedOnly: queuedOnly, consistent: storedRows + unfinished.length + queuedOnly === rows.length, verdictsOnly, evalRows, out,
  goalsByOrigin: origins, goalsByFinal: finals, callSizes: sizes, batching: flow.stats(),
  wiresJudged: flow.counts.wiresJudged, goals: flow.counts.goals, readRows: flow.counts.readRows,
  originals: {judged: flow.counts.judged, checkedOutBeforeJudge: fx.checkedOut},
  repairs: {toRewrite: fx.toRewrite, repairRounds: fx.repairs, acceptedByRound: fx.acceptedByRound, hardJudged: fx.hardJudged, hardAccepted: fx.hardAccepted,
    hardAfterFailedRepair: fx.hardAfterFailedRepair, failedChecks: {form: fx.formBad, incomplete: fx.incomplete, case30: fx.case30, dropped: fx.dropped, unchanged: fx.unchanged, typeChanged: fx.typeChanged},
    noAnswer: fx.noAnswer, repairNoAnswer: fx.repairNoAnswer, rewriteUnjudged: fx.rewriteUnjudged, hardUnjudged: fx.hardUnjudged, originalsUnjudged: flow.counts.judged.unjudged},
  unfinished,
  stored: R ? counts : fresh, queued, callsPerVirtualModel: calls, failedTasks: flow.counts.failed, failures: flow.counts.failures,
  wallSeconds: +((Date.now() - t0) / 1000).toFixed(1), started: started.toISOString(), finished: new Date().toISOString(), commits}
writeJson(join(out, 'summary.json'), summary)
log(`summary: ${join(out, 'summary.json')}`)
console.log(JSON.stringify(summary, null, 1))
