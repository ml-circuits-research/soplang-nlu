// Official semantic-goal benchmark (owner decision 2026-12-07, "let's not be fancy"): the evaluation is built by judging
// our own outputs, not by labels written in advance. Each run draws a FRESH random 10% of the pool of held-out real
// user texts, reads them, judges the goal circuits of the rules for plausibility, and saves the accepted ones in the
// dataset, so that the next run matches them exactly with no LLM. After a few run -> judge -> publish rounds the
// evaluation is correct. Same structure as the syntax official v4 (tests/benchmark/syntax/official/run-v4.mjs).
//   node tests/benchmark/semantic-goal/run-official.mjs <step> [--pool fresh|old] [--seed S] [--date D] [--run dir] [--max-usd 5]
// Steps (each can be run again; it keeps what exists):
//   prepare  the pool (below; --pool, default fresh), a draw of SOP_SG_SHARE (default 0.1) of it with a new seed (random
//            when --seed is not given) -> draw.jsonl, build.json (which records the pool: the later steps read it there)
//   read     syntax by brainVSS (its own installed model, $SOP_NLU_LOCAL_DATA/brainvss/model/current, unless
//            SOP_NLU_BRAINVSS_MODEL), 4 CPU processes (run-baseline.mjs read); the readings are kept per model in
//            $SOP_NLU_LOCAL_DATA/semantic-goal/official/syntax/<model>/ and reused by every later run; then the rules
//            (strategies/goal-rules) with the session (lib/goal-session.mjs), hints off (SOP_GOAL_HINTS unset)
//            -> baseline.jsonl (goals, decisions), read.json (counts, speed)
//            --hints <hints.pt> [--hint-mode with|alone]: a comparison run of the syntacticSegmenter hint heads
//            (strategies/syntactic-segmenter/hints.py): the hints of every piece of the draw are computed from the same
//            words and gap atoms by `hints.py annotate` beside the trunk of the brainVSS model read with (the reading is
//            unchanged: parity), kept in <local>/hints/, and the rules use them as SOP_GOAL_HINTS=<mode> says (default
//            with). A piece brainVSS reads in parts (a quoted passage) gets one record for the whole piece here. For
//            comparisons of the same draw (copy draw.jsonl and build.json into a new --run folder); publish is meant
//            for runs without hints.
//   judge    each distinct goal circuit of a row, in this order: (1) label: its goalCore equals a label of the row in the
//            dataset (goal1 … goalN, their `typed` form, or `accepted_goals`) -> accepted, no LLM; (2) reuse: a final
//            verdict in the store of judged circuits under the same judge rules (webmeet-dataset/semantic-goal/
//            verdicts, judged-store.mjs; the same context, input and core) -> kept, no LLM; (3) the local
//            Qwen judge (local-wire-judge.mjs wires, through pworker: SOP_LLM_URL=http://127.0.0.1:18080/u/qwen,
//            SOP_LLM_PURPOSE=semantic-goal-judge, priority normal); (4) a goal Qwen did not accept goes ONCE to DeepSeek
//            (local-wire-judge.mjs --engine deepseek, through Vibe; hard cap --max-usd, default 5; skipped when the
//            `vibe` command is missing). The reference decisions of the inputs (pronouns, "the X", "one", fragments)
//            are probed by the local Qwen judge (local-wire-judge.mjs refs). Verdicts go only to the store
//            (semantic-goal/verdicts/, judged-store.mjs); cost.json holds DeepSeek's cost.
//            --no-labels yes (judge and score): skip route (1), for comparisons of variants on one draw.
//            --rules <file> (judge and score): judge and score under another rules file (default: judge rules v3,
//            judge-rules-v3.md, since 2026-12-11; v2 is judge-rules.md, older versions from git),
//            for paired comparisons across a change of the judge's rules.
//   score    wires plausible, goals accepted, goal type accuracy on the rows with written labels (benchmark-1,
//            type-accuracy.mjs), references and pronouns right, ms per turn, the route of every goal, by kind of row
//            (short, long, with context), the causes of the rejected wires -> results.json
//            also the three levels of the judged goals (levels.mjs, 2026-12-09): perfect (accepted), normal (one goal of
//            the text, no wrong type, reference or invented word, nothing left out that the circuit lacks), flexible (a
//            goal of the text with no wrong type), all and by kind, with what keeps goals below each level
//   publish  every goal circuit of the drawn rows whose final verdict in the store is accepted and which is no label
//            of its row yet is added to the column `accepted_goals` (JSON list of circuits) of its row in
//            webmeet-dataset/semantic-goal/eval/<source>/, or eval/fresh/<source>/ for the fresh pool (old pool: a real
//            turn of the syntax pool that has no row yet gets a new row there, column origin = official-eval). All of these
//            rows are evaluation only. -> published.json.
//            Check and commit the dataset after it.
//   report   README.md of the run; text after the line <!-- notes --> is kept when it is written again
//   all      prepare, read, judge, score, publish, report
// The pools (evaluation only, never used for training), by (context, input), the first home kept:
// --pool fresh (the default since 2026-12-08): the rows of webmeet-dataset/semantic-goal/eval/fresh/<source>/*.csv, about
//   3,000 real user turns that never reached any of our data (WildChat-4.8M 2025 shards, Chatbot Arena 140k prompts,
//   HH-RLHF test files; checked against all our data by exact text and word 3-gram Jaccard >= 0.6; fresh-pool.mjs, the
//   folder's README.md), with the earlier user turns of their conversation as context. Run folder
//   <date>-semantic-goal-official-fresh-s<seed>.
// --pool old (the pool before 2026-12-08, for comparisons; folder <date>-semantic-goal-official-s<seed>): most of its
//   texts had reached training indirectly (soplang-nlu docs/semantic-goal/README.md, "Fresh evaluation pool"):
//   1. the rows of webmeet-dataset/semantic-goal/eval/<source>/*.csv with origin benchmark-1 (100 rows with written
//      and judged labels);
//   2. the rows there with origin real-pending-eval (held-out real sessions, oasst2 with context);
//   3. the eval-only real turns of the syntax official benchmark (957 since 2026-12-08; webmeet-dataset/syntax/eval/real-turns/
//      sample.jsonl, the pool of run-v4.mjs): sources wildchat, mtbench, ifeval, ifeval-transfer, oasst2, gsm8k (arc
//      left out for its share-alike licence, fixtures left out); an MT-Bench second turn gets its first turn as context.
// Left out of every part: a text with a credential or contact details (sample.mjs `unsafe`), and an input that is also an
// input of the training side (semantic-goal/train/), compared by text.
// Kinds of row: context (a non-empty context), long (no context, input of 100 words or more), short (the rest).
import {executableOf, levelCounts, levelOf, turnMeasures} from './levels.mjs'
import {spawn, spawnSync} from 'node:child_process'
import {createHash, randomInt} from 'node:crypto'
import {appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, relative, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readCsv, writeCsv} from '../syntax/lib.mjs'
import {drawShare} from '../syntax/official/official-lib.mjs'
import {checkComplete, clauseCoverage, goalCore, parseGoalCircuit, validateGoals} from '../../../lib/semantic-goal.mjs'
import {unsafe, wordCount, rowKey} from './sample.mjs'
import {goldKeys} from './gold-set.mjs'
import {finalGoals, readJudged, refKey} from './judged-store.mjs'
import {judgeRules, REF_RULES} from './judge-rules.mjs'
import {REAL_TURNS, SG_EVAL, SG_ROOT, SG_TRAIN} from '../../../lib/dataset-paths.mjs'
import {LOCAL_DATA, RUNS} from '../../../lib/local-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const packageRoot = resolve(here, '../../..'), results = join(RUNS)
const sgRoot = SG_ROOT
const REAL_POOL = REAL_TURNS
const SOURCES = ['wildchat', 'mtbench', 'ifeval', 'ifeval-transfer', 'oasst2', 'gsm8k']
const FRESH = join(SG_EVAL, 'fresh')
const isFresh = f => relative(SG_EVAL, f).split(/[\\/]/u)[0] === 'fresh'
// The fixed gold set (eval/gold/, gold-set.mjs, 2026-12-08) is never drawn: its rows left eval/fresh/, and any text of it
// is skipped here as well, in both pools.
const isGold = f => relative(SG_EVAL, f).split(/[\\/]/u)[0] === 'gold'
const SHARE = Number(process.env.SOP_SG_SHARE ?? 0.1)
const PARTS = 4
const B = here
// The judge's rules include complete wires since 2026-12-07 (judge-rules.mjs COMPLETENESS): scores of runs judged before
// (judge-rules c0e2561f51ee) and after are not comparable.
const LLM_ENV = {SOP_LLM_URL: process.env.SOP_LLM_URL ?? 'http://127.0.0.1:18080/u/qwen', SOP_LLM_PURPOSE: process.env.SOP_LLM_PURPOSE ?? 'semantic-goal-judge',
  SOP_LLM_PRIORITY: process.env.SOP_LLM_PRIORITY ?? 'normal'}

const args = process.argv.slice(2), named = {}, words = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else words.push(args[i]) }
const step = words[0]
// --rules <file> (judge, score): another text of judge-rules.md (an older version, e.g. `git show <commit>:tests/benchmark/
// semantic-goal/judge-rules.md`), so that a run is judged and scored under the rules of an earlier run (paired comparisons
// across a change of the rules: the store reuses only verdicts of the same rules name).
const RULES_FILE = named.rules ? resolve(named.rules) : undefined
const RULES = judgeRules(RULES_FILE, {complete: true}).name
const COMPLETE_ARGS = ['--completeness', 'on', ...(RULES_FILE ? ['--rules', RULES_FILE] : [])]
if (!['prepare', 'read', 'judge', 'score', 'publish', 'report', 'all'].includes(step)) {
  console.error('Usage: node tests/benchmark/semantic-goal/run-official.mjs <prepare|read|judge|score|publish|report|all> [--pool fresh|old] [--seed S] [--date D] [--run dir] [--max-usd 5] [--hints hints.pt [--hint-mode with|alone]] [--no-labels yes] [--rules judge-rules.md]')
  process.exit(2)
}
const log = (...a) => console.log(...a)
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const writeJson = (f, o) => writeFileSync(f, JSON.stringify(o, null, 1) + '\n')
const readJson = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
const textKey = (context, input) => JSON.stringify([context ?? '', input])
const coreOf = sop => { try { return goalCore(sop) } catch { return null } }
const pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null
// --no-labels yes (judge and score): no goal is accepted by the label route; every goal goes to the store (reuse) or the
// judge, so that runs compared on the same draw are all judged the same way (a circuit equal to a label was accepted
// unread, and labels came from the rules-alone runs: 2026-12-08 h4 diagnosis). Not for publish.
const NO_LABELS = named['no-labels'] === 'yes'
const shortKey = (context, input, core) => createHash('sha256').update(JSON.stringify([context ?? '', input, core])).digest('hex').slice(0, 16)

// ---- the pool: --pool (prepare), else the one recorded in build.json; the run folder: --run, else
// $SOP_NLU_RUNS/<date>-semantic-goal-official[-fresh]-s<seed>
const POOL_ARG = named.pool ?? 'fresh'
if (!['fresh', 'old'].includes(POOL_ARG)) { console.error('--pool must be fresh or old'); process.exit(2) }
let runDir = named.run ? resolve(named.run) : null
if (!runDir) {
  let seed = named.seed
  if (!seed && (step === 'prepare' || step === 'all')) seed = String(randomInt(1, 1e9))
  if (!seed) { console.error('Give --run <dir> or --seed <s>'); process.exit(2) }
  runDir = join(results, `${named.date ?? new Date().toISOString().slice(0, 10)}-semantic-goal-official${POOL_ARG === 'fresh' ? '-fresh' : ''}-s${seed}`)
}
const runName = basename(runDir), local = join(LOCAL_DATA, 'semantic-goal/official', runName)
mkdirSync(runDir, {recursive: true}); mkdirSync(local, {recursive: true})

// ---- the dataset rows: every CSV of the evaluation folders, by (context, input)
const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
function readTable(file) {
  const text = readFileSync(file, 'utf8'), [header, ...rows] = readCsv(text)
  return {file, header, rows: rows.filter(r => r.length > 1), newline: text.includes('\r\n') ? '\r\n' : '\n'}
}
/** Every row of the eval pool (semantic-goal/eval/<source>/): Map textKey -> {table, row} */
function homes() {
  const m = new Map()
  for (const f of csvFiles(SG_EVAL).filter(f => !isGold(f))) {
    const t = readTable(f), ci = t.header.indexOf('context'), ii = t.header.indexOf('input')
    for (const row of t.rows) { const k = textKey(row[ci], row[ii]); if (!m.has(k)) m.set(k, {table: t, row}) }
  }
  return m
}
/** The label circuits of a dataset row: goal1 … goalN, their typed form, and accepted_goals. */
function labelsOf(home) {
  if (!home) return []
  const {header} = home.table, row = home.row, out = []
  const typedAt = header.indexOf('typed'), typed = typedAt >= 0 && row[typedAt] ? JSON.parse(row[typedAt]) : {}
  header.forEach((h, i) => { if (/^goal\d+$/u.test(h) && row[i]?.trim()) { out.push(row[i]); if (typed[h]) out.push(typed[h]) } })
  const ai = header.indexOf('accepted_goals')
  if (ai >= 0 && row[ai]) out.push(...JSON.parse(row[ai]))
  return out
}

/** The pool of the run: the one recorded in build.json, else --pool. */
const poolOf = () => { const p = readJson(join(runDir, 'build.json'))?.pool; return typeof p === 'string' ? p : p === undefined ? POOL_ARG : 'old' }   // a number: a run of before 2026-12-08

// ---- prepare
function poolRows(which) {
  const training = new Set(csvFiles(SG_TRAIN).flatMap(f => {
    const t = readTable(f), ii = t.header.indexOf('input'); return ii < 0 ? [] : t.rows.map(r => (r[ii] ?? '').trim())
  }))
  const pool = [], seen = new Set(), left = {unsafe: 0, training: 0, duplicate: 0, source: 0, gold: 0}
  const gold = goldKeys()
  const add = (r, part) => {
    if (gold.has(rowKey(r.context, r.input))) { left.gold++; return }
    if (unsafe(r.input) || (r.context && unsafe(r.context))) { left.unsafe++; return }
    if (training.has(r.input.trim())) { left.training++; return }
    const k = textKey(r.context, r.input)
    if (seen.has(k)) { left.duplicate++; return }
    seen.add(k)
    const words = wordCount(r.input)
    pool.push({key: rowKey(r.context, r.input), part, kind: r.context.trim() ? 'context' : words >= 100 ? 'long' : 'short', home: r.home ?? null,
      source: r.source, source_id: String(r.source_id ?? ''), words, context: r.context, input: r.input})
  }
  if (which === 'fresh') {
    for (const f of csvFiles(FRESH)) { const t = readTable(f), at = n => t.header.indexOf(n)
      for (const r of t.rows) add({context: r[at('context')], input: r[at('input')], source: basename(dirname(f)), source_id: r[at('source_id')], home: relative(sgRoot, f)}, 'fresh') }
    return {pool, left}
  }
  // the eval pool rows: those written as benchmark-1 first, then those taken from the real turns (column `origin`);
  // rows with origin official-eval come again below, as real turns
  const evalRows = csvFiles(SG_EVAL).filter(f => !isFresh(f) && !isGold(f)).flatMap(f => { const t = readTable(f), at = n => t.header.indexOf(n)
    return t.rows.map(r => ({context: r[at('context')], input: r[at('input')], source: basename(dirname(f)), source_id: r[at('source_id')], origin: r[at('origin')], home: relative(sgRoot, f)})) })
  for (const origin of ['benchmark-1', 'real-pending-eval']) for (const r of evalRows) if (r.origin === origin) add(r, origin)
  const turns = jsonl(REAL_POOL), first = new Map(turns.filter(t => t.turn === 1).map(t => [t.source + '\0' + t.source_id, t.text]))
  for (const t of turns) {
    if (!SOURCES.includes(t.source)) { left.source++; continue }
    const context = t.source === 'mtbench' && t.turn === 2 ? first.get(t.source + '\0' + t.source_id) ?? '' : ''
    add({context, input: t.text, source: t.source, source_id: t.source_id}, 'official-2 real turns')
  }
  return {pool, left}
}

function prepare() {
  if (existsSync(join(runDir, 'build.json'))) { log(`prepare: ${runName} exists, kept`); return }
  const seed = Number(/-s(\d+)$/u.exec(runName)?.[1] ?? named.seed)
  if (!Number.isFinite(seed)) throw Error('prepare: the run folder must end in -s<seed>')
  const which = POOL_ARG, {pool, left} = poolRows(which)
  if (!pool.length) throw Error(`prepare: the ${which} pool is empty`)
  const draw = drawShare(pool.map(r => ({...r, text: textKey(r.context, r.input)})), SHARE, `semantic-goal-official\0${seed}`).map(({text, ...r}) => r)
  writeFileSync(join(runDir, 'draw.jsonl'), draw.map(r => JSON.stringify(r)).join('\n') + '\n')
  const count = (rows, f) => rows.reduce((o, r) => (o[f(r)] = (o[f(r)] ?? 0) + 1, o), {})
  const build = {seed, share: SHARE, pool: which, poolRows: pool.length, poolByPart: count(pool, r => r.part), poolByKind: count(pool, r => r.kind), leftOut: left,
    drawn: draw.length, drawnByPart: count(draw, r => r.part), drawnByKind: count(draw, r => r.kind), drawnBySource: count(draw, r => r.source)}
  writeJson(join(runDir, 'build.json'), build)
  log('prepare: ' + JSON.stringify(build))
}

// ---- read
// hints come only from the run's own --hints option (extra), never from the caller's environment
const childEnv = extra => { const env = {...process.env}; delete env.SOP_GOAL_HINTS; delete env.SOP_NLU_SEGMENTER_HINTS; return {...env, ...extra} }
function run(argv, {logFile, env = {}} = {}) {
  return new Promise((ok, no) => {
    const child = spawn(process.execPath, argv, {stdio: ['ignore', 'pipe', 'pipe'], env: childEnv(env)})
    let out = ''
    const append = d => { out += d; if (logFile) appendFileSync(logFile, d) }
    child.stdout.on('data', append); child.stderr.on('data', append)
    child.on('exit', code => code === 0 ? ok(out) : no(Error(`${basename(argv[0])} ${argv[1] ?? ''} ended with ${code}${logFile ? '; see ' + logFile : ''}`)))
  })
}
const brainvssModel = () => basename(process.env.SOP_NLU_BRAINVSS_MODEL ?? realpathSync(join(LOCAL_DATA, 'brainvss/model/current')))

async function read() {
  const draw = join(runDir, 'draw.jsonl'), base = join(runDir, 'baseline.jsonl')
  if (existsSync(base)) { log('read: baseline.jsonl exists, kept'); return }
  const model = brainvssModel(), cache = join(LOCAL_DATA, 'semantic-goal/official/syntax', model)
  mkdirSync(cache, {recursive: true}); mkdirSync(join(local, 'logs'), {recursive: true})
  const t0 = Date.now()
  const outs = await Promise.all(Array.from({length: PARTS}, (_, i) => run([join(B, 'run-baseline.mjs'), 'read', draw, cache, '--reader', 'brainvss', '--part', `${i}/${PARTS}`],
    {logFile: join(local, 'logs', `read.${i}.log`)})))
  const readSeconds = (Date.now() - t0) / 1000
  const piecesRead = outs.reduce((s, o) => s + Number(/(\d+) pieces read/u.exec(o)?.[1] ?? 0), 0), piecesAll = Number(/of (\d+)\)/u.exec(outs[0])?.[1] ?? 0)
  const hinted = named.hints ? await hintsFor(draw, cache, model) : null
  const goalsDir = hinted?.dir ?? cache
  const goals = await run([join(B, 'run-baseline.mjs'), 'goals', draw, goalsDir, '--reader', 'brainvss', '--tag', runName],
    {logFile: join(local, 'logs', 'goals.log'), env: hinted ? {SOP_GOAL_HINTS: hinted.mode} : {}})
  renameSync(join(goalsDir, `baseline.${runName}.jsonl`), base)
  rmSync(join(goalsDir, `judge-input.${runName}.jsonl`), {force: true})
  const m = /(\d+) turns in (\d+) ms \(([\d.]+) ms per turn/u.exec(goals), notRead = Number(/pieces not read (\d+)/u.exec(goals)?.[1] ?? 0)
  const failures = Number(/strategy failures (\d+)/u.exec(goals)?.[1] ?? 0)
  const info = {syntax: 'brainvss', model, cache: relative(packageRoot, cache), pieces: piecesAll, piecesReadNow: piecesRead, piecesFromCache: piecesAll - piecesRead,
    readSeconds: +readSeconds.toFixed(1), readProcesses: PARTS, msPerPieceRead: piecesRead ? Math.round(readSeconds * 1000 * PARTS / piecesRead) : null,
    turns: Number(m?.[1] ?? 0), rulesMs: Number(m?.[2] ?? 0), rulesMsPerTurn: Number(m?.[3] ?? 0), piecesNotRead: notRead, strategyFailures: failures,
    hints: hinted ? hinted.info : 'off'}
  writeJson(join(runDir, 'read.json'), info)
  log('read: ' + JSON.stringify(info))
}

/** --hints: the hints of every piece of the draw (hints.py annotate) beside the readings of the cache, in a folder of
 * their own for the goals phase: {dir, mode, info}. */
async function hintsFor(draw, cache, model) {
  const {piecesOf} = await import('../../../strategies/goal-rules/pieces.mjs')
  const {messagesOf} = await import('../../../lib/goal-session.mjs')
  const {readerInput} = await import('../../../lib/syntax.mjs')
  const file = resolve(named.hints), mode = named['hint-mode'] ?? 'with'
  if (!['with', 'alone'].includes(mode)) throw Error('--hint-mode must be with or alone')
  const dir = join(local, 'hints'); mkdirSync(dir, {recursive: true})
  const texts = [...new Set(jsonl(draw).flatMap(r => [...messagesOf(r.context ?? ''), {text: r.input}].flatMap(m => piecesOf(m.text)).filter(p => !p.attachment).map(p => p.text)))]
  writeFileSync(join(dir, 'pieces.jsonl'), texts.map(text => { const x = readerInput(text); return JSON.stringify({text, words: x.words, gaps: x.gaps}) }).join('\n') + '\n')
  const trunk = process.env.SOP_NLU_BRAINVSS_MODEL ?? realpathSync(join(LOCAL_DATA, 'brainvss/model/current'))
  const py = spawnSync(process.env.SOP_NLU_BRAINVSS_PYTHON ?? join(process.env.HOME, 'nlp-venv/bin/python'), [join(packageRoot, 'strategies/syntactic-segmenter/hints.py'), 'annotate',
    '--trunk', trunk, '--hints', file, '--data', join(dir, 'pieces.jsonl'), '--out', join(dir, 'hints.jsonl'), '--threads', '4'],
    {encoding: 'utf8', env: {...process.env, CUDA_VISIBLE_DEVICES: ''}})
  if (py.status !== 0) throw Error('hints.py annotate failed: ' + py.stderr.slice(-2000))
  const hints = new Map(jsonl(join(dir, 'hints.jsonl')).map(r => [r.text, r.hints]))
  const readings = new Map()
  for (const f of readdirSync(cache).filter(f => /^syntax\.brainvss\..*\.jsonl$/u.test(f))) for (const r of jsonl(join(cache, f))) readings.set(r.text, r)
  const lines = texts.filter(t => readings.has(t)).map(t => JSON.stringify({...readings.get(t), hints: hints.get(t) ?? []}))
  rmSync(join(dir, 'syntax.brainvss.0.jsonl'), {force: true})
  writeFileSync(join(dir, 'syntax.brainvss.0.jsonl'), lines.join('\n') + '\n')
  const sha = createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 12)
  return {dir, mode, info: {mode, file: relative(packageRoot, file), sha1: sha, model, pieces: texts.length, withHints: [...hints.values()].filter(h => h.length).length}}
}

// ---- the goals of the run and their route
/** The wires of a goal itself and its things (not the copies of the goals named in given/depends). */
function ownWires(sop) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return [] }
  const byId = new Map(wires.map(w => [w.id, w])), seen = new Set(), queue = [wires[0]?.id]
  while (queue.length) {
    const id = queue.shift()
    if (!id || seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    for (const [k, raw] of byId.get(id).slots) if (raw.startsWith('$') && k !== 'given' && k !== 'depends') queue.push(raw.slice(1))
  }
  return wires.filter(w => seen.has(w.id))
}
const baselineRows = () => jsonl(join(runDir, 'baseline.jsonl'))
const drawRows = () => new Map(jsonl(join(runDir, 'draw.jsonl')).map(r => [textKey(r.context, r.input), r]))

/** Every distinct goal of every row with its route and final verdict now. */
function goalsNow() {
  const finals = finalGoals(RULES), home = homes(), draw = drawRows(), out = []
  // the circuits this run's publish added are no labels for the run itself (a score run again after publish)
  const addedHere = new Set(readJson(join(runDir, 'published.json'))?.addedKeys ?? [])
  for (const b of baselineRows()) {
    const k = textKey(b.context, b.input), row = draw.get(k), labels = new Set(labelsOf(home.get(k)).map(coreOf).filter(Boolean)), done = new Set()
    for (const sop of b.goals) {
      const core = coreOf(sop)
      if (done.has(core ?? sop)) continue
      done.add(core ?? sop)
      const g = {context: b.context, input: b.input, kind: row?.kind ?? '?', sop, core, types: new Map(ownWires(sop).map(w => [w.id, w.type.replace('semantic-goal.', '')]))}
      if (!core) { out.push({...g, route: 'form', verdict: 'rejected', wires: []}); continue }
      const e = finals.get(JSON.stringify([b.context ?? '', b.input, core]))
      // a verdict of this run means the goal was no label when judged (its publish may have made it one since)
      // a label that is not complete goes to the judge (complete wires, 2026-12-07)
      if (!NO_LABELS && labels.has(core) && !checkComplete(sop).length && e?.final.run !== runName && !addedHere.has(shortKey(b.context, b.input, core))) { out.push({...g, route: 'label', verdict: 'accepted', wires: ownWires(sop).map(w => ({id: w.id, ok: true}))}); continue }
      if (!e) { out.push({...g, route: 'open', verdict: null, wires: []}); continue }
      const f = e.final, route = f.run !== runName ? 'reuse' : f.appeal ? 'deepseek' : 'qwen'
      out.push({...g, route, verdict: f.verdict, wires: f.wires ?? [], record: f, first: e.first})
    }
  }
  return out
}

// ---- judge
const hasVibe = () => spawnSync('sh', ['-c', 'command -v vibe'], {encoding: 'utf8'}).status === 0
async function judge() {
  mkdirSync(join(local, 'logs'), {recursive: true})
  const rows = baselineRows(), source = `goal-rules official ${runName} (${spawnSync('git', ['rev-parse', '--short', 'HEAD'], {cwd: packageRoot, encoding: 'utf8'}).stdout.trim()})`
  const writeTodo = (file, goals) => {
    const by = new Map()
    for (const g of goals) { const k = textKey(g.context, g.input); if (!by.has(k)) by.set(k, {context: g.context, input: g.input, goals: []}); by.get(k).goals.push(g.sop) }
    writeFileSync(file, [...by.values()].map(r => JSON.stringify(r)).join('\n') + (by.size ? '\n' : ''))
    return by.size
  }
  // (3) the local Qwen judge: the goals with no label and no verdict
  const before = goalsNow(), toQwen = before.filter(g => g.route === 'open')
  const routesBefore = before.reduce((o, g) => (o[g.route] = (o[g.route] ?? 0) + 1, o), {})
  log(`judge: ${before.length} distinct goals; before judging: ${JSON.stringify(routesBefore)}; to the local Qwen judge: ${toQwen.length}`)
  const qin = join(local, 'qwen-goals.jsonl')
  if (writeTodo(qin, toQwen)) await run([join(B, 'local-wire-judge.mjs'), 'wires', qin, runName, '--source', source, ...COMPLETE_ARGS], {logFile: join(local, 'logs', 'qwen-wires.log'), env: LLM_ENV})
  // the reference decisions of the inputs (the probe skips those already in the store)
  await run([join(B, 'local-wire-judge.mjs'), 'refs', join(runDir, 'baseline.jsonl'), runName, '--source', source], {logFile: join(local, 'logs', 'qwen-refs.log'), env: LLM_ENV})
  // (4) DeepSeek once for every goal Qwen did not accept (no appeal yet)
  const toAppeal = goalsNow().filter(g => g.record && !g.record.appeal && g.record.verdict !== 'accepted')
  const maxUsd = Number(named['max-usd'] ?? 5), costFile = join(local, 'deepseek-cost.json')
  let deepseek
  if (!toAppeal.length) deepseek = {status: 'nothing to appeal', calls: 0, usd: 0}
  else if (maxUsd <= 0) deepseek = {status: 'skipped: Qwen only (--max-usd 0)', goals: toAppeal.length, calls: 0, usd: 0}
  else if (!hasVibe()) deepseek = {status: 'skipped: no `vibe` command, so no DeepSeek route is configured', goals: toAppeal.length, calls: 0, usd: 0}
  else {
    const ain = join(local, 'appeal-goals.jsonl')
    writeTodo(ain, toAppeal)
    log(`judge: ${toAppeal.length} goals not accepted by Qwen go to DeepSeek once (cap $${maxUsd})`)
    rmSync(costFile, {force: true})
    await run([join(B, 'local-wire-judge.mjs'), 'wires', ain, runName, '--engine', 'deepseek', '--max-usd', String(maxUsd), '--cost', costFile, '--source', source, ...COMPLETE_ARGS],
      {logFile: join(local, 'logs', 'deepseek-wires.log')})
    deepseek = {status: 'done', goals: toAppeal.length, ...(readJson(costFile) ?? {})}
  }
  const old = readJson(join(runDir, 'cost.json'))
  // a judge step run again adds its DeepSeek cost to the earlier one of the run
  const total = +(((old?.deepseek?.usdTotal ?? 0)) + (deepseek.usd ?? 0)).toFixed(4)
  writeJson(join(runDir, 'cost.json'), {deepseek: {...deepseek, usdTotal: total}, qwen: 'local, no money cost', routesBefore})
  log('judge: DeepSeek ' + JSON.stringify(deepseek))
}

// ---- score
/** The syntax readings of the run's pieces, by text (the cache read.json names), or an empty map. */
function syntaxReadings() {
  const dir = readJson(join(runDir, 'read.json'))?.cache, m = new Map()
  const at = dir ? [resolve(packageRoot, dir), resolve(dir)].find(d => existsSync(d)) : null
  if (!at) return m
  for (const f of readdirSync(at).filter(f => /^syntax\..*\.jsonl$/u.test(f))) for (const r of jsonl(join(at, f))) if (r.sop) m.set(r.text, r.sop)
  return m
}
/** turnMeasures (levels.mjs) of the rows of the run, all and by kind: each row's distinct judged goals at their level
 * (a goal with no verdict is unknown), the content words its goals leave out (validateGoals) and its clauses
 * (clauseCoverage, from the syntax readings when the cache is there). */
function wholeTurns(goals) {
  const byRow = new Map(), draw = drawRows(), syntax = syntaxReadings()
  for (const g of goals) {
    const k = textKey(g.context, g.input), r = byRow.get(k) ?? byRow.set(k, {levels: [], executable: []}).get(k)
    const rec = g.record ?? {verdict: g.verdict, sop: g.sop, wires: g.wires, goal_cause: g.route === 'form' ? 'form' : null}
    r.levels.push(levelOf(rec).level); r.executable.push(executableOf(rec).executable)
  }
  const turns = baselineRows().map(b => {
    const r = byRow.get(textKey(b.context, b.input)) ?? {levels: [], executable: []}
    let coverage
    try { coverage = validateGoals({context: b.context ?? '', input: b.input, goals: b.goals}).coverage } catch { coverage = {contentWords: 0, missing: 0} }
    const pieces = (b.pieces ?? []).map(p => syntax.get(p)).filter(Boolean)
    return {kind: draw.get(textKey(b.context, b.input))?.kind ?? '?', ...r, coverage, ...(syntax.size ? {clauses: clauseCoverage({goals: b.goals, syntax: pieces})} : {})}
  })
  return {all: turnMeasures(turns), byKind: Object.fromEntries(['short', 'long', 'context'].map(k => [k, turnMeasures(turns.filter(t => t.kind === k))]))}
}
const REF_KINDS = new Set(['reference', 'definite', 'one-anaphora', 'fragment'])
function score() {
  const goals = goalsNow(), draw = drawRows(), kinds = ['short', 'long', 'context']
  const blank = () => ({goals: 0, accepted: 0, judgedGoals: 0, wires: 0, wiresOk: 0})
  const t = {all: blank(), byKind: Object.fromEntries(kinds.map(k => [k, blank()])), byPronoun: {'with a pronoun': blank(), 'without': blank()},
    routes: {}, routesByKind: {}, causes: {}, causeByType: {}, wordsByCause: {}, goalCauses: {}, byGoalType: {}}
  // rows whose input says a third-person pronoun (he, she, it, they and their forms): where references are decided
  const PRONOUN = /\b(he|she|it|they|him|her|them|his|hers|its|their|theirs|himself|herself|itself|themselves)\b/iu
  const examples = {}
  for (const g of goals) {
    t.routes[g.route] = (t.routes[g.route] ?? 0) + 1
    if (g.route === 'deepseek') { t.deepseekAccepted = (t.deepseekAccepted ?? 0) + (g.verdict === 'accepted' ? 1 : 0) }
    t.routesByKind[g.kind] ??= {}; t.routesByKind[g.kind][g.route] = (t.routesByKind[g.kind][g.route] ?? 0) + 1
    const gt = g.types.get(ownWires(g.sop)[0]?.id) ?? '?'
    t.byGoalType[gt] ??= blank()
    for (const o of [t.all, t.byKind[g.kind], t.byGoalType[gt], t.byPronoun[PRONOUN.test(g.input) ? 'with a pronoun' : 'without']]) {
      if (!o) continue
      o.goals++
      if (g.verdict) o.judgedGoals++
      if (g.verdict === 'accepted') o.accepted++
      for (const w of g.wires) if (w.ok !== null && w.ok !== undefined) { o.wires++; if (w.ok) o.wiresOk++ }
    }
    if (g.verdict && g.verdict !== 'accepted' && g.record?.goal_ok === false) t.goalCauses[g.record.goal_cause ?? 'other'] = (t.goalCauses[g.record.goal_cause ?? 'other'] ?? 0) + 1
    for (const w of g.wires) if (w.ok === false) {
      const cause = w.cause ?? 'other', wt = g.types.get(w.id) ?? '?', ck = `${cause} on a ${wt} wire`
      t.causes[cause] = (t.causes[cause] ?? 0) + 1
      t.causeByType[ck] = (t.causeByType[ck] ?? 0) + 1
      examples[ck] ??= []
      if (examples[ck].length < 3) examples[ck].push({words: w.words ?? null, why: w.why ?? null, input: g.input.slice(0, 120)})
      const word = (w.words ?? '').toLowerCase().trim()
      if (word && word.split(/\s+/u).length <= 3) { const wk = `${cause} «${word}»`; t.wordsByCause[wk] = (t.wordsByCause[wk] ?? 0) + 1 }
    }
  }
  // Three levels (owner direction 2026-12-09, levels.mjs): perfect (accepted), normal, flexible, from the stored per-wire
  // verdicts; a goal accepted with no record (a label) is perfect, an invalid circuit (route form) is below every level
  const judgedRecords = gs => gs.filter(g => g.verdict).map(g => g.record ?? {verdict: g.verdict, sop: g.sop, wires: g.wires, goal_cause: g.route === 'form' ? 'form' : null})
  t.levels = {all: levelCounts(judgedRecords(goals)), byKind: Object.fromEntries(kinds.map(k => [k, levelCounts(judgedRecords(goals.filter(g => g.kind === k)))]))}
  // Whole turns (evaluation audit M2, 2026-12-11): content words and clauses of the input held by some goal, and turns
  // complete at each level (every goal at the level, nothing left out); the levels alone reward leaving a goal out
  t.turns = wholeTurns(goals)
  const finish = o => ({...o, acceptedPct: pct(o.accepted, o.judgedGoals), wiresOkPct: pct(o.wiresOk, o.wires)})
  t.all = finish(t.all); for (const k of kinds) t.byKind[k] = finish(t.byKind[k]); for (const k in t.byPronoun) t.byPronoun[k] = finish(t.byPronoun[k]); for (const k in t.byGoalType) t.byGoalType[k] = finish(t.byGoalType[k])
  const sortObj = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]))
  t.causes = sortObj(t.causes); t.causeByType = sortObj(t.causeByType); t.goalCauses = sortObj(t.goalCauses)
  t.wordsByCause = Object.fromEntries(Object.entries(sortObj(t.wordsByCause)).filter(([, v]) => v > 1).slice(0, 25))
  t.causeExamples = Object.fromEntries(Object.keys(t.causeByType).slice(0, 10).map(k => [k, examples[k]]))
  // references: the store's probes of the input's decisions (as loss-report.mjs)
  const refs = new Map(readJudged({kind: 'reference'}).filter(r => r.rules === REF_RULES).map(r => [refKey(r), r]))
  const r = {decisions: 0, judged: 0, right: 0, pronouns: 0, pronounsJudged: 0, pronounsRight: 0, byKind: {}, byDecision: {}, thisRun: 0}
  for (const b of baselineRows()) for (const d of b.decisions ?? []) {
    if (!REF_KINDS.has(d.kind) || (d.kind === 'fragment' && !d.count) || !d.piece || !b.pieces?.includes(d.piece)) continue
    const v = refs.get(refKey({context: b.context, input: b.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_RULES}))
    const kind = draw.get(textKey(b.context, b.input))?.kind ?? '?'
    r.decisions++; if (d.kind === 'reference') r.pronouns++
    if (!v || v.verdict === 'incomplete') continue
    if (v.run === runName) r.thisRun++
    const ok = v.verdict === 'accepted'
    r.judged++; if (ok) r.right++
    if (d.kind === 'reference') { r.pronounsJudged++; if (ok) r.pronounsRight++ }
    for (const [o, k] of [[r.byKind, kind], [r.byDecision, d.kind]]) { o[k] ??= {n: 0, right: 0}; o[k].n++; if (ok) o[k].right++ }
  }
  for (const o of [r.byKind, r.byDecision]) for (const k in o) o[k].rightPct = pct(o[k].right, o[k].n)
  r.rightPct = pct(r.right, r.judged); r.pronounsRightPct = pct(r.pronounsRight, r.pronounsJudged)
  // type accuracy on the rows with written labels (benchmark-1)
  const ta = spawnSync(process.execPath, [join(B, 'type-accuracy.mjs'), join(runDir, 'baseline.jsonl'), SG_EVAL, '--origin', 'benchmark-1'], {encoding: 'utf8', maxBuffer: 1 << 26})
  let types = null
  try { const j = JSON.parse(ta.stdout); types = {rows: j.rowsFound, written: j.written, paired: j.paired, agree: j.typeAgree, agreePct: j.typeAgreePct, confusion: Object.fromEntries(Object.entries(j.confusion).slice(0, 8))} } catch { types = {error: ta.stderr.slice(0, 300)} }
  const rows = baselineRows()
  // Complete wires (checker, no LLM): the share of the goals' wires with a gap, by kind of gap.
  const completeness = {goals: 0, wires: 0, incompleteWires: 0, byGap: {}}
  for (const g of goals) {
    let ws
    try { ws = parseGoalCircuit(g.sop) } catch { continue }
    const found = checkComplete(g.sop)
    completeness.goals++; completeness.wires += ws.length
    completeness.incompleteWires += new Set(found.map(x => x.wire)).size
    for (const x of new Map(found.map(x => [x.wire + x.gap, x])).values()) completeness.byGap[x.gap] = (completeness.byGap[x.gap] ?? 0) + 1
  }
  completeness.incompletePct = completeness.wires ? +(100 * completeness.incompleteWires / completeness.wires).toFixed(1) : null
  const res = {run: runName, rules: RULES, completeness, referenceRules: REF_RULES, rows: rows.length, rowsWithGoals: rows.filter(b => b.goals.length).length,
    strategyFailures: rows.filter(b => b.error?.startsWith('strategy failed')).length, ...t, references: r, typeAccuracy: types, read: readJson(join(runDir, 'read.json'))}
  writeJson(join(runDir, 'results.json'), res)
  log(`score: levels perfect ${t.levels.all.perfectPct}%, normal ${t.levels.all.normalPct}%, flexible ${t.levels.all.flexiblePct}% of ${t.levels.all.goals} judged goals (unknown ${t.levels.all.unknown}); executable ${t.levels.all.executablePct}%`)
  const W = t.turns.all
  log(`score: whole message: content words held ${W.wholeMessage.recallPct}% (${W.wholeMessage.covered}/${W.wholeMessage.contentWords}), clauses ${W.wholeMessage.clauseRecallPct}%; complete turns perfect ${W.completeTurns.perfectPct}%, normal ${W.completeTurns.normalPct}%, flexible ${W.completeTurns.flexiblePct}%, executable ${W.completeTurns.executablePct}% of ${W.turns}`)
  log(`score: wires plausible ${t.all.wiresOkPct}% (${t.all.wiresOk}/${t.all.wires}), goals accepted ${t.all.acceptedPct}% (${t.all.accepted}/${t.all.judgedGoals}), routes ${JSON.stringify(t.routes)}, references right ${r.rightPct}%, pronouns ${r.pronounsRightPct}%, types ${types?.agreePct}%`)
}

// ---- publish
const EVAL_HEADER = ['context', 'input', 'source_id', 'origin', 'converted', 'typed', 'typed_note', 'accepted_goals']
function publish() {
  const finals = finalGoals(RULES), draw = drawRows(), home = homes()
  const tables = new Map(), counts = {added: 0, rows: 0, newRows: 0, alreadyLabel: 0}
  const loaded = new Map([...home.values()].map(h => [h.table.file, h.table]))   // one object per file
  const tableOf = t => { if (!tables.has(t.file)) tables.set(t.file, t); return tables.get(t.file) }
  // accepted goals of the drawn rows, by row
  const accepted = new Map(), addedKeys = []
  for (const e of finals.values()) {
    const f = e.final, k = textKey(f.context, f.input)
    if (f.verdict !== 'accepted' || !draw.has(k)) continue
    if (!accepted.has(k)) accepted.set(k, [])
    accepted.get(k).push(f)
  }
  for (const [k, list] of accepted) {
    const r = draw.get(k)
    let h = home.get(k)
    if (!h && poolOf() === 'fresh') throw Error(`publish: a drawn row of the fresh pool has no home: ${r.input.slice(0, 80)}`)
    if (!h) {   // a real turn of the syntax pool with no row yet: a new row of eval/<source>/ with origin official-eval
      const dir = join(SG_EVAL, r.source), files = csvFiles(dir)
      let t = files.length ? tableOf(loaded.get(files.at(-1)) ?? readTable(files.at(-1))) : null
      if (!t || t.rows.length >= 100) {
        mkdirSync(dir, {recursive: true})
        t = tableOf({file: join(dir, String(files.length + 1).padStart(4, '0') + '.csv'), header: EVAL_HEADER, rows: [], newline: '\n'})
      }
      const cells = {context: r.context, input: r.input, source_id: r.source_id, origin: 'official-eval'}, row = t.header.map(n => cells[n] ?? '')
      t.rows.push(row); h = {table: t, row}; home.set(k, h); counts.newRows++
    }
    const t = tableOf(h.table)
    let ai = t.header.indexOf('accepted_goals')
    if (ai < 0) { t.header.push('accepted_goals'); ai = t.header.length - 1; for (const row of t.rows) while (row.length < t.header.length) row.push('') }
    while (h.row.length < t.header.length) h.row.push('')
    const known = new Set(labelsOf(h).map(coreOf).filter(Boolean)), list2 = h.row[ai] ? JSON.parse(h.row[ai]) : []
    let n = 0
    for (const f of list) { if (known.has(f.core)) { counts.alreadyLabel++; continue } known.add(f.core); list2.push(f.sop); addedKeys.push(shortKey(f.context, f.input, f.core)); n++ }
    if (n) { h.row[ai] = JSON.stringify(list2); counts.added += n; counts.rows++ }
  }
  for (const t of tables.values()) {
    for (const row of t.rows) while (row.length < t.header.length) row.push('')
    writeFileSync(t.file, writeCsv(t.header, t.rows, t.newline))
  }
  const earlier = readJson(join(runDir, 'published.json'))
  const report = {published: new Date().toISOString(), ...counts, files: [...tables.keys()].map(f => relative(sgRoot, f)), addedKeys: [...new Set([...(earlier?.addedKeys ?? []), ...addedKeys])]}
  writeJson(join(runDir, 'published.json'), report)
  log('publish: ' + JSON.stringify(report))
  if (counts.files) log('Check and commit the dataset: (cd ../webmeet-dataset && git add semantic-goal && git commit)')
}

// ---- report
function report() {
  const res = readJson(join(runDir, 'results.json')), b = readJson(join(runDir, 'build.json')), c = readJson(join(runDir, 'cost.json')), pub = readJson(join(runDir, 'published.json'))
  const rd = res.read ?? {}, f = x => x === null || x === undefined ? '-' : x + '%', n = x => (x ?? 0).toLocaleString('en')
  const L = []
  const head = cols => ['| ' + cols.join(' | ') + ' |', '|' + cols.map((_, i) => i ? ' ---: |' : ' --- |').join('')]
  L.push(`[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Official semantic-goal benchmark, seed ${b.seed}`, '',
    `# Official semantic-goal benchmark, seed ${b.seed} (${runName.slice(0, 10)})`, '',
    `This page: one run of the official semantic-goal benchmark: a fresh random ${Math.round(b.share * 100)}% of the held-out real texts, read by brainVSS syntax and the rules (\`goal-rules\`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../docs/semantic-goal/README.md#official-semantic-goal-benchmark).`, '',
    `**Draw.** ${n(b.drawn)} of the ${n(b.poolRows ?? b.pool)} rows of the ${poolOf() === 'fresh' ? 'fresh pool (semantic-goal/eval/fresh: texts that never reached any of our data)' : 'old pool'} (${Object.entries(b.poolByPart).map(([k, v]) => `${k} ${n(v)}`).join(', ')}). Drawn: ${Object.entries(b.drawnByPart).map(([k, v]) => `${k} ${v}`).join(', ')}; by kind ${Object.entries(b.drawnByKind).map(([k, v]) => `${k} ${v}`).join(', ')}.`, '',
    '## Results', '', ...head(['Measure', 'All', 'Short', 'Long', 'With context']))
  const K = res.byKind, cols = o => [res.all, K.short, K.long, K.context].map(o)
  L.push(`| Rows | ${res.rows} | ` + ['short', 'long', 'context'].map(k => b.drawnByKind[k] ?? 0).join(' | ') + ' |')
  L.push('| **Wires plausible** | ' + cols(o => `${f(o.wiresOkPct)} (${n(o.wiresOk)} of ${n(o.wires)})`).join(' | ') + ' |')
  L.push('| Goals accepted (every wire and the goal as a whole) | ' + cols(o => `${f(o.acceptedPct)} (${n(o.accepted)} of ${n(o.judgedGoals)})`).join(' | ') + ' |')
  if (res.levels) {
    const LV = [res.levels.all, res.levels.byKind.short, res.levels.byKind.long, res.levels.byKind.context], lv = key => LV.map(o => `${f(o?.[key + 'Pct'])} (${n(o?.[key])} of ${n(o?.goals)})`).join(' | ')
    L.push(`| **Goals perfect** (accepted by the judge) | ${lv('perfect')} |`)
    L.push(`| **Goals normal** (one goal of the text; no wrong type, reference or invented word; nothing left out that the circuit lacks) | ${lv('normal')} |`)
    L.push(`| **Goals flexible** (a goal of the text with the right types; the inside may be imperfect) | ${lv('flexible')} |`)
    if (res.levels.all.executable !== undefined) L.push(`| Goals executable (actor, object, recipient, polarity, conditions, alternatives, order exact: accepted, or wrong only in grammar words) | ${lv('executable')} |`)
  }
  if (res.turns) {
    const TT = [res.turns.all, res.turns.byKind.short, res.turns.byKind.long, res.turns.byKind.context]
    L.push('| **Content words held** (recall over the whole input: content words some goal holds) | ' + TT.map(o => `${f(o.wholeMessage.recallPct)} (${n(o.wholeMessage.covered)} of ${n(o.wholeMessage.contentWords)})`).join(' | ') + ' |')
    L.push('| Clauses held (the content word of each syntax clause in some goal) | ' + TT.map(o => `${f(o.wholeMessage.clauseRecallPct)} (${n(o.wholeMessage.clausesCovered)} of ${n(o.wholeMessage.clauses)})`).join(' | ') + ' |')
    for (const [L2, what] of [['normal', 'every goal normal'], ['perfect', 'every goal perfect'], ['executable', 'every goal executable']])
      L.push(`| **Complete turns, ${L2}** (${what} and no content word left out) | ` + TT.map(o => `${f(o.completeTurns[L2 + 'Pct'])} (${n(o.completeTurns[L2])} of ${n(o.turns)})`).join(' | ') + ' |')
  }
  const R = res.references, rk = k => R.byKind[k] ? `${f(R.byKind[k].rightPct)} (${R.byKind[k].right} of ${R.byKind[k].n})` : '-'
  L.push(`| References right | ${f(R.rightPct)} (${R.right} of ${R.judged}) | ${rk('short')} | ${rk('long')} | ${rk('context')} |`)
  L.push(`| Pronouns right | ${f(R.pronounsRightPct)} (${R.pronounsRight} of ${R.pronounsJudged}) | | | |`)
  const T = res.typeAccuracy
  L.push(`| Goal type accuracy (benchmark-1 rows of the draw, ${T?.rows ?? 0} rows; query = task) | ${f(T?.agreePct)} (${T?.agree ?? 0} of ${T?.paired ?? 0} paired goals) | | | |`)
  const C = res.completeness
  if (C) L.push(`| Incomplete wires (checker, no LLM; all wires of the goals, copies included) | ${f(C.incompletePct)} (${n(C.incompleteWires)} of ${n(C.wires)}; ${Object.entries(C.byGap).map(([k, v]) => `${k} ${v}`).join(', ')}) | | | |`)
  L.push(`| Rules ms per turn (syntax read from the cache) | ${rd.rulesMsPerTurn ?? '-'} | | | |`)
  L.push(`| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | ${rd.msPerPieceRead ?? '-'} (${n(rd.piecesReadNow)} pieces read now, ${n(rd.piecesFromCache)} from the cache; model ${rd.model}) | | | |`)
  L.push('', `Judge rules: \`${res.rules}\`${res.completeness ? ' (with the rule of complete wires, 2026-12-07: not comparable with runs judged under judge-rules c0e2561f51ee)' : ''}. DeepSeek route: ${c?.deepseek?.status ?? '-'}.`)
  L.push('', 'Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.', '')
  if (res.levels) {
    const A = res.levels.all, line = o => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'
    L.push('## Three levels', '', 'Computed from the judge\'s stored per-wire verdicts, no LLM (tests/benchmark/semantic-goal/levels.mjs; owner direction 2026-12-09). **Perfect**: the judge accepted the goal. **Normal**: the goal is one goal of the text (not "no goal", not merged or split, right type), no wire has a wrong type, a wrong reference or an invented word, and no wire leaves out words that are absent from the circuit (a `missing` whose words are in the circuit is a matter of form); wrong roles, grammar, form and links are forgiven. **Flexible**: a goal of the text with no wrong type; anything inside may be imperfect.', '',
      `What keeps goals from normal (they are flexible): ${line(A.belowNormal)}. What keeps goals below flexible: ${line(A.belowFlexible)}.`, '',
      'Beside the levels (evaluation audit, 2026-12-11): the levels count the goals that were emitted, so leaving a goal out raises them. **Content words held** is the recall over the whole input (validateGoals: the content words no goal holds); **complete turns** count a turn only when every goal is at the level and no content word is left out. **Executable**: accepted, or wrong only in grammar words (docs/semantic-goal/measures.md, "Executable semantics"). A goal whose judgment is incomplete is unknown: counted, at no level' + (A.unknown ? ` (${A.unknown} here)` : '') + '.', '')
  }
  L.push('## Route of each goal', '', 'Each distinct goal circuit of a row, by how its verdict was reached (owner\'s judging scheme):', '', ...head(['Route', 'All', 'Short', 'Long', 'With context']))
  const RK = res.routesByKind
  for (const [route, what] of [['label', 'equals a label of its row in the dataset (written label or accepted earlier): no LLM'], ['reuse', 'a verdict of an earlier run in the store: no LLM'],
    ['qwen', 'judged now by the local Qwen judge (its acceptance is final)'], ['deepseek', 'not accepted by Qwen, judged once by DeepSeek (final)'], ['form', 'not a valid circuit: rejected with no LLM'], ['open', 'no verdict (a judge did not answer, or the DeepSeek cap was reached)']])
    if (res.routes[route]) L.push(`| \`${route}\`: ${what} | ${res.routes[route]} | ${['short', 'long', 'context'].map(k => RK[k]?.[route] ?? 0).join(' | ')} |`)
  const d = c?.deepseek ?? {}
  if (res.routes.deepseek) L.push('', `DeepSeek accepted ${res.deepseekAccepted ?? 0} of the ${res.routes.deepseek} goals the local Qwen judge had not accepted.`)
  L.push('', `**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $${d.maxUsd ?? named['max-usd'] ?? 5}): ${d.status === 'done' ? `${d.calls ?? 0} calls, $${d.usdTotal ?? d.usd ?? 0} (${d.input ?? 0} input tokens, ${d.cached ?? 0} cached, ${d.output ?? 0} output; ${d.prices ?? ''})${d.stoppedByCap ? `; ${d.stoppedByCap} calls not made because the cap was reached` : ''}` : d.status ?? '-'}.`, '')
  L.push('## Why wires were rejected: the work list for rule fixes', '', 'Cause (the judge\'s cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:', '', ...head(['Cause on wire type', 'Wires', 'Examples (words of the input concerned: why)']))
  for (const [k, v] of Object.entries(res.causeByType).slice(0, 15)) L.push(`| ${k} | ${v} | ${(res.causeExamples[k] ?? []).map(e => `«${(e.words ?? '').replace(/\|/gu, '/').slice(0, 40)}»: ${(e.why ?? '').replace(/\|/gu, '/').slice(0, 80)}`).join('; ')} |`)
  L.push('', 'By cause alone: ' + Object.entries(res.causes).map(([k, v]) => `${k} ${v}`).join(', ') + '. Goals wrong as a whole: ' + (Object.entries(res.goalCauses).map(([k, v]) => `${k} ${v}`).join(', ') || 'none') + '.', '',
    'Words of the input named by more than one rejection: ' + (Object.entries(res.wordsByCause).slice(0, 15).map(([k, v]) => `${k} ${v}`).join(', ') || 'none') + '.', '')
  L.push('## By goal type', '', ...head(['Type of the goal wire', 'Goals', 'Accepted', 'Wires plausible']))
  for (const [k, o] of Object.entries(res.byGoalType).sort((a, z) => z[1].goals - a[1].goals)) L.push(`| ${k} | ${o.goals} | ${f(o.acceptedPct)} | ${f(o.wiresOkPct)} |`)
  if (pub) L.push('', '## Published', '', `${pub.added} accepted goal circuits added to the column \`accepted_goals\` of ${pub.rows} rows (${pub.newRows} new rows in \`eval/<source>/\`, origin official-eval), in ${pub.files.length} files of webmeet-dataset/semantic-goal; ${pub.alreadyLabel} accepted circuits were labels already. Every row is evaluation only.`)
  L.push('', '## Files', '', '| File | What it holds |', '| --- | --- |', '| `draw.jsonl`, `build.json` | the draw and the pool counts |', '| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |',
    `| webmeet-dataset \`semantic-goal/verdicts/\` (run ${runName}) | this run's new verdicts (goals and references), in the store |`, '| `results.json` | every number of this page |', '| `cost.json`, `published.json` | cost and publish counts |', '',
    'Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).', '')
  const file = join(runDir, 'README.md'), old = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const notes = old.includes('<!-- notes -->') ? old.slice(old.indexOf('<!-- notes -->')) : '<!-- notes -->\n'
  writeFileSync(file, L.join('\n') + '\n' + notes)
  log('report: ' + file)
}

if (step === 'prepare' || step === 'all') prepare()
if (step === 'read' || step === 'all') await read()
if (step === 'judge' || step === 'all') await judge()
if (step === 'score' || step === 'all') score()
if (step === 'publish' || step === 'all') publish()
if (step === 'report' || step === 'all') report()
