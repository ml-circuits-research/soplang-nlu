// Semantic-goal training rows by judging our own outputs (owner 2026-12-07), as pworker workflows: the same batches,
// pool, selection, verdict store, training rows and reports as train-by-judging.mjs, with the LLM part rewritten as
// the workflows workflows/pworker/sg-goal.md (the goals of a row: judge, rewrite, check, rewrite again, judge the
// rewrite) and sg-reference.md (a reference decision: where, right, choose forward, choose reversed, agree), run by
// flow/engine.mjs in the pworker library. Their model phases are pworker batched phases with compact line answers:
// many requests in one call, each answered by one short line and validated on its own; an invalid answer is asked
// again in a smaller group, then alone (pworker). Nothing waits for a whole step: the brainVSS reading runs in chunks
// of --chunk rows on --shards CPU processes, each chunk goes to the workflows as soon as it is read, the reading of
// the next batch starts when the reading of this one ends, so the CPU and Qwen overlap.
//   node tests/benchmark/semantic-goal/train-flow.mjs run [--batches 200] [--size 200] [--shards 6] [--chunk 10] [--batch N] [--commit]
//   node tests/benchmark/semantic-goal/train-flow.mjs batch <N> [same options]      one batch (resumable)
// run: batches from the first one without a report until --batches are done, the targets are reached, the pool is used
// up, or the file STOP is in $SOP_NLU_LOCAL_DATA/semantic-goal/train-by-judging/ (checked before each batch starts).
// pworker chooses the number of requests per call of each phase (its batch-size calibration, the phases' `calibrate`
// blocks); --batch N fixes it (calibration off; tests only). --commit: after each batch, commit its own paths (docs/results/ of soplang-nlu; semantic-goal/
// train and verdicts of webmeet-dataset), no push.
// Local Qwen only, through pworker (purposes sop:semantic-train-goal and sop:semantic-train-ref, priority SOP_LLM_PRIORITY, default low); no DeepSeek.
// Rows: training side only (the pool of train-by-judging.mjs). A batch stopped half way continues where it stopped:
// chunks already read are kept, verdicts in the store are never asked again, checked rewrites are in
// fix-goals.jsonl of the batch folder (fix-goals.qwen.jsonl in folders of earlier runs: only a file name).
import {spawn, spawnSync} from 'node:child_process'
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {syntaxMap} from './fix-rejected.mjs'
import {FIX_FILE, FIX_FILE_LEGACY, Flow, PACKED_JUDGE} from './flow/engine.mjs'
import {JUDGE_LABELS, batchName, brainvssModel, buildPool, isPronounRow, progress, report, select, storeBatch, work} from './train-by-judging.mjs'

const here = dirname(fileURLToPath(import.meta.url)), packageRoot = resolve(here, '../../..'), dataRoot = resolve(packageRoot, '../webmeet-dataset')
const args = process.argv.slice(2), named = {}, words = []
for (let i = 0; i < args.length; i++) { if (!args[i].startsWith('--')) { words.push(args[i]); continue } const k = args[i].slice(2); if (['commit'].includes(k)) named[k] = true; else named[k] = args[++i] }
const opt = {size: Number(named.size ?? 200), shards: Number(named.shards ?? 6), chunk: Number(named.chunk ?? 10), batch: named.batch ? Number(named.batch) : null,
  priority: process.env.SOP_LLM_PRIORITY ?? 'low', commit: !!named.commit, affinity: named.affinity === 'on'}
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const writeJsonl = (f, rows) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')) }
const writeJson = (f, o) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, JSON.stringify(o, null, 1) + '\n') }
const readJson = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
const git = (cwd, ...a) => spawnSync('git', a, {cwd, encoding: 'utf8'})
const LABELS = {...JUDGE_LABELS, judge: 'qwen4-35b-a3b (local, wire by wire, batched lines)', rewrite: e => `qwen4-35b-a3b (local, wire by wire, batched lines, rewrite by ${e})`,
  refFix: 'qwen4-35b-a3b twice, two orders (reference fix, batched lines)', refsOnly: 'qwen4-35b-a3b (local, references only, batched lines)'}

const childEnv = () => { const env = {...process.env}; delete env.SOP_GOAL_HINTS; delete env.SOP_NLU_SEGMENTER_HINTS; return env }
function node(argv, logFile) {
  return new Promise((ok, no) => {
    const child = spawn(process.execPath, ['--max-old-space-size=6000', ...argv], {stdio: ['ignore', 'pipe', 'pipe'], env: childEnv()})
    let out = ''
    const append = d => { out += d; appendFileSync(logFile, d) }
    child.stdout.on('data', append); child.stderr.on('data', append)
    child.on('exit', code => code === 0 ? ok(out) : no(Error(`${basename(argv[0])} ${argv[1] ?? ''} ended with ${code}; see ${logFile}`)))
  })
}

/** CPU slots shared by every batch of this process: at most --shards reading processes at once. */
const cpu = {free: opt.shards, waiting: []}
const takeCpu = () => cpu.free > 0 ? (cpu.free--, Promise.resolve()) : new Promise(r => cpu.waiting.push(r))
const giveCpu = () => { const w = cpu.waiting.shift(); if (w) w(); else cpu.free++ }

/** Reads one chunk (brainVSS, then the rules) unless its baseline exists: -> {rows (baseline), syntax (Map)}. */
async function readChunk(dir, name, k, rows) {
  const cdir = join(dir, 'chunks', `c${String(k).padStart(3, '0')}`), rowsFile = join(cdir, 'rows.jsonl'), base = join(cdir, `baseline.${name}.jsonl`)
  if (!existsSync(base)) {
    mkdirSync(cdir, {recursive: true})
    writeJsonl(rowsFile, rows)
    await takeCpu()
    try {
      await node([join(here, 'run-baseline.mjs'), 'read', rowsFile, cdir, '--reader', 'brainvss'], join(cdir, 'read.log'))
      await node([join(here, 'run-baseline.mjs'), 'goals', rowsFile, cdir, '--reader', 'brainvss', '--tag', name], join(cdir, 'goals.log'))
    } finally { giveCpu() }
  }
  const syntax = new Map()
  for (const f of readdirSync(cdir).filter(f => /^syntax\.brainvss\.\d+\.jsonl$/u.test(f))) for (const r of jsonl(join(cdir, f))) if (r.sop) syntax.set(r.text, r.sop)
  return {rows: jsonl(base), syntax, dir: cdir}
}

/**
 * One batch: select, read in chunks (each chunk to the workflows as soon as it is read), store. Returns
 * {reading: promise of the end of the reading, done: promise of the batch's meta}.
 */
function startBatch(n) {
  const name = batchName(n), dir = join(work, name)
  mkdirSync(join(dir, 'logs'), {recursive: true})
  const metaFile = join(dir, 'meta.json')
  const meta = readJson(metaFile) ?? {batch: n, started: new Date().toISOString(), run: `${new Date().toISOString().slice(0, 10)}-train-by-judging-${name}`}
  meta.engine = 'train-flow (pworker workflows sg-goal.md, sg-reference.md; batched line answers)'
  writeJson(metaFile, meta)
  const rows = select(n, opt.size)
  log(`${name}: ${rows.length} rows (${rows.filter(r => r.cues.length).length} with cues, ${rows.filter(isPronounRow).length} pronoun rows); run ${meta.run}`)
  if (!rows.length) {
    meta.empty = true; writeJson(metaFile, meta); writeJson(join(report, 'batches', name + '.json'), {...meta, rowsSelected: 0}); progress()
    return {reading: Promise.resolve(), done: Promise.resolve(meta)}
  }
  const rulesCommit = git(packageRoot, 'rev-parse', '--short', 'HEAD').stdout.trim()
  const rulesDirty = !!git(packageRoot, 'status', '--porcelain', '--', 'strategies/goal-rules', 'lib/goal-session.mjs').stdout.trim()
  const source = `goal-rules train-by-judging ${name} (${rulesCommit}${rulesDirty ? ', uncommitted rules' : ''}; train-flow)`
  const flow = new Flow({run: meta.run, source, dir, size: opt.batch, priority: opt.priority, affinity: opt.affinity})
  const t0 = Date.now(), chunks = []
  for (let k = 0; k * opt.chunk < rows.length; k++) chunks.push(rows.slice(k * opt.chunk, (k + 1) * opt.chunk))
  const flows = [], baseline = [], syntax = new Map()
  let readDone = 0, readSeconds = 0
  const reading = Promise.all(chunks.map(async (part, k) => {
    const r = await readChunk(dir, name, k, part)
    baseline[k] = r.rows
    for (const [a, b] of r.syntax) syntax.set(a, b)
    readDone++
    flows.push(flow.runRows(r.rows, r.syntax))
  })).then(() => { readSeconds = (Date.now() - t0) / 1000; log(`${name} read: ${chunks.length} chunks in ${readSeconds.toFixed(0)} s`) })
  const done = reading.then(async () => {
    await Promise.all(flows)
    await flow.close()
    const base = baseline.flat()
    writeJsonl(join(dir, 'baseline.jsonl'), base)
    // the syntax readings, as train-by-judging.mjs keeps them (fix-rejected.mjs syntaxMap reads them)
    mkdirSync(join(dir, 'syntax'), {recursive: true})
    writeJsonl(join(dir, 'syntax', 'syntax.brainvss.0.jsonl'), [...syntax].map(([text, sop]) => ({text, sop, error: null})))
    const llmSeconds = (Date.now() - t0) / 1000
    meta.read = {model: brainvssModel(), shards: opt.shards, chunks: chunks.length, chunkRows: opt.chunk, piecesRead: syntax.size, readSeconds: +readSeconds.toFixed(1), rulesCommit, rulesDirty}
    meta.qwen = {engine: 'pworker workflows', judge: PACKED_JUDGE, requestsPerCall: opt.batch ?? 'calibrated by pworker', priority: opt.priority,
      secondsFromStart: +llmSeconds.toFixed(1), counts: {rows: flow.counts.rows, goals: flow.counts.goals, decisions: flow.counts.decisions, judged: flow.counts.judged,
        failedTasks: flow.counts.failed, failures: flow.counts.failures, retries: flow.counts.retries, retriedFor: flow.counts.retried, recovered: flow.counts.recovered, resumed: flow.counts.resumed}, pworker: flow.stats()}
    meta.deepseek = {status: 'not used (train-flow: local Qwen only)', usdTotal: 0}
    meta.fixes = {refs: flow.counts.fixes.refs, goals: flow.counts.fixes.goals, engine: 'qwen', usd: 0, status: 'done'}
    writeJson(metaFile, meta)
    const out = storeBatch(n, rows, base, meta, {fixFile: [FIX_FILE_LEGACY, FIX_FILE].map(f => join(dir, f)), labels: LABELS})
    const minutes = (Date.parse(out.finished) - Date.parse(meta.started)) / 60000
    log(`${name} stored: ${out.store.rowsWritten} rows written in ${minutes.toFixed(1)} min (${(out.store.rowsWritten / minutes).toFixed(1)} rows/min); ${JSON.stringify(meta.qwen.counts)}`)
    if (opt.commit) commit(name)
    return out
  })
  return {reading, done}
}

function commit(name) {
  const trailer = '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01VCvMG5a8E7rQ8Xiby4yw2k'
  spawnSync(process.execPath, ['tools/results-record.mjs', '2026-12-07-train-by-judging'], {cwd: packageRoot, stdio: 'ignore'})
  git(packageRoot, 'add', 'docs/results/2026-12-07-train-by-judging')
  git(packageRoot, 'commit', '-q', '-m', `Semantic-goal training by judging (train-flow), batch ${name}: counts and progress${trailer}`, '--', 'docs/results/2026-12-07-train-by-judging')
  git(dataRoot, 'add', 'semantic-goal/train', 'semantic-goal/verdicts')
  git(dataRoot, 'commit', '-q', '-m', `Semantic-goal training rows by judging (train-flow), batch ${name}: accepted goals, checked rewrites and corrected reference decisions; verdicts in the store${trailer}`, '--', 'semantic-goal/train', 'semantic-goal/verdicts')
}

const nextBatch = () => { let n = 1; while (existsSync(join(report, 'batches', `${batchName(n)}.json`))) n++; return n }
const stopFile = join(work, 'STOP')

async function runLoop(maxBatches) {
  buildPool()
  const pending = []
  let n = nextBatch()
  for (let k = 0; k < maxBatches; k++, n++) {
    if (existsSync(stopFile)) { log(`STOP file found: no new batch`); break }
    const p = progress()
    if (p.done || p.poolUsedUp) { log('targets reached or pool used up'); break }
    const b = startBatch(n)
    pending.push(b.done.catch(e => { log(`${batchName(n)} failed: ${e.stack ?? e}`); throw e }))
    // the next batch starts reading when this one is read; at most two batches at once
    await b.reading
    if (pending.length >= 2) await pending.shift()
  }
  await Promise.allSettled(pending)
  log('done')
}

const step = words[0]
if (step === 'run') await runLoop(Number(named.batches ?? 200))
else if (step === 'batch') { buildPool(); await startBatch(Number(words[1])).done }
else { console.error('Usage: train-flow.mjs run [--batches 200] [--size 200] [--shards 6] [--chunk 10] [--batch N] [--commit] | batch <N> [...]'); process.exit(2) }
process.exit(0)
