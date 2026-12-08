// Semantic-goal training rows from the syntax dataset by ASKING (owner idea 2026-12-08): the goal rules read lines of
// webmeet-dataset/syntax/train (their judged syntax circuits, cut per sentence; ask-select.mjs found the candidates), the
// local Qwen answers a few short questions per line where the rules left something open (workflows/pworker/sg-ask.md:
// each question twice, the things numbered in two orders; one-line answers in big batches), the agreed answers complete
// the rules' circuits (ask-lib.mjs fill: roles the text did not say marked inferred=<key>), the schema, form and
// completeness checks run, and the wire-by-wire judge checks only the touched wires. Accepted goals and agreed
// reference answers become training rows.
//   node tests/benchmark/semantic-goal/train-ask.mjs batch <N> [--size 200] [--batch k] [--dry-run] [--fake] [--read-missing on|off] [--commit]
//   node tests/benchmark/semantic-goal/train-ask.mjs run [--batches 500] [same options]   batches until the candidates are used up or STOP
//   node tests/benchmark/semantic-goal/train-ask.mjs status                                exit 0 while candidates are left, 3 when used up
// --dry-run: nothing is written to the dataset (no rows, no verdicts); the rows that would be stored go to the batch folder
// (store-preview.jsonl). --fake: a fake model answers (flow/ask-engine.mjs fakeClient), offline; implies --dry-run and a
// scratch pworker home. --batch k: k requests per call (pworker's calibration off). --read-missing on (default): the
// sentences the judged circuit could not be cut for are read by brainVSS on the CPU (run-baseline.mjs read); off: such
// lines are skipped. --commit: after a batch, commit its own paths (docs/results/2026-12-08-train-ask of soplang-nlu;
// semantic-goal/train and verdicts of webmeet-dataset), no push.
// Local Qwen only, through pworker (purpose sop:semantic-train-ask, priority SOP_LLM_PRIORITY, default 50); no DeepSeek.
// Rows go to webmeet-dataset/semantic-goal/train/sentences/<source>/ (one sentence) or texts/<source>/ (several), <source>
// the syntax folder with "general/" left out and "/" as "-" (WebMeet tabs: webmeet-<tab>); written_by
// goal-rules-<commit>+qwen-ask, accepted_by the judge of the touched wires and/or the reference questions, rules
// "<judge rules> touched-wires", complete 0 (only the changed goals are stored), fixed (every goal column), refs, asked
// (JSON: the questions and agreed answers of each goal column), source_id syntax/train/<folder>.
// Local working files: $SOP_NLU_LOCAL_DATA/semantic-goal/train-ask/bNNNN/; report $SOP_NLU_RUNS/2026-12-08-train-ask/.
import {spawn, spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readCsv, writeCsv} from '../syntax/lib.mjs'
import {SG_TRAIN, SG_VERDICTS, SYNTAX_TRAIN, trainingOnly} from '../../../lib/dataset-paths.mjs'
import {norm} from '../../../strategies/cutter/eval-texts.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'
import {storeTrainRows} from './train-rows.mjs'
import {checkWrittenBy} from './train-by-judging.mjs'
import {REPORT, WORK, analyse, semanticGoalTexts} from './ask-select.mjs'
import {splitGold} from './ask-lib.mjs'
import {QWEN, engineLabel, writerOf} from '../llm-engine.mjs'
import {ASK_JUDGE, ASK_JUDGE_RULES, AskFlow, fakeClient, replayClient} from './flow/ask-engine.mjs'
import {judgeFor} from './flow/engine.mjs'

const here = dirname(fileURLToPath(import.meta.url)), packageRoot = resolve(here, '../../..'), dataRoot = resolve(packageRoot, '../webmeet-dataset')
const args = process.argv.slice(2), named = {}, words = []
for (let i = 0; i < args.length; i++) { if (!args[i].startsWith('--')) { words.push(args[i]); continue } const k = args[i].slice(2); if (['commit', 'dry-run', 'fake'].includes(k)) named[k] = true; else named[k] = args[++i] }
const opt = {size: Number(named.size ?? 200), batch: named.batch ? Number(named.batch) : null, fake: !!named.fake, replay: named.replay ?? null, dryRun: !!named['dry-run'] || !!named.fake,
  readMissing: (named['read-missing'] ?? 'on') === 'on', commit: !!named.commit && !named['dry-run'] && !named.fake, priority: process.env.SOP_LLM_PRIORITY ?? '50', shards: Number(named.shards ?? 4)}
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const writeJsonl = (f, rows) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')) }
const writeJson = (f, o) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, JSON.stringify(o, null, 1) + '\n') }
const git = (cwd, ...a) => spawnSync('git', a, {cwd, encoding: 'utf8'})
const sha = t => createHash('sha256').update(t, 'utf8').digest('hex')
export const batchName = n => 'b' + String(n).padStart(4, '0')
const REF_LABEL = 'qwen4-35b-a3b twice, two orders (reference questions, batched lines)'
const TRUST = {judge: 0, written: 0, agreement: 0, codex: 1, 'schema-valid': 1}

// ---- selection (owner, 2026-12-08): the lines by score (ask-select.mjs, ask-lib.mjs focus), highest first; texts of
// several sentences fill the batch, lines of one sentence at most SHORT_SHARE of it (more only when no long text is left);
// equal scores: the trusted syntax labels first, then spread by a hash
export const SHORT_SHARE = 0.15
const batchDirs = () => existsSync(WORK) ? readdirSync(WORK).filter(d => /^b\d{4}$/u.test(d)).sort() : []
function free() {
  const taken = new Set()
  for (const d of batchDirs()) for (const r of jsonl(join(WORK, d, 'rows.jsonl'))) taken.add(norm(r.text))
  const sg = semanticGoalTexts()
  return jsonl(join(WORK, 'candidates.jsonl')).filter(r => !taken.has(norm(r.text)) && !sg.has(norm(r.text)) && (opt.readMissing || !r.unread))
}
// dry runs (--dry-run, --fake) keep their own batch folders and reports: their lines are not taken for real batches
const BATCHES = opt.dryRun ? join(WORK, 'dry') : WORK, BATCH_REPORTS = join(REPORT, opt.dryRun ? 'dry-batches' : 'batches')
/** The order of the candidates: score (high first), trust of the syntax label, a hash of the text. */
export const byScore = (a, b) => (b.score ?? 0) - (a.score ?? 0) || (TRUST[a.accepted_by] ?? 2) - (TRUST[b.accepted_by] ?? 2) || (sha('ask\0' + a.text) < sha('ask\0' + b.text) ? -1 : 1)
/** size lines: long ones by score, short ones by score up to SHORT_SHARE (the rest of the batch when the long ones run out). */
export function pickLines(all, size) {
  const long = all.filter(r => r.long).sort(byScore), short = all.filter(r => !r.long).sort(byScore)
  const nShort = Math.min(short.length, Math.max(size - long.length, Math.floor(size * SHORT_SHARE)))
  return [...long.slice(0, size - nShort), ...short.slice(0, nShort)]
}
export function select(n, size) {
  // --replay: the lines of the real batch that was asked (its answers are in the audit file)
  const file = join(opt.replay ? WORK : BATCHES, batchName(n), 'rows.jsonl')
  if (existsSync(file)) return jsonl(file)
  // --pick unread (tests): only lines with a sentence the judged circuit could not be cut for
  const picked = pickLines(free().filter(r => named.pick !== 'unread' || r.unread), size)
  writeJsonl(file, picked)
  return picked
}

// ---- the syntax circuit of a line, found by text in its folder
const folderCache = new Map()
function sopOf(folder, text) {
  if (!folderCache.has(folder)) {
    const dir = trainingOnly(join(SYNTAX_TRAIN, folder)), m = new Map()
    for (const f of readdirSync(dir).filter(f => f.endsWith('.csv')).sort()) {
      const [h, ...rows] = readCsv(readFileSync(join(dir, f), 'utf8')), ti = h.indexOf('text'), si = h.indexOf('sop')
      for (const r of rows) if (r[si]?.trim() && !m.has(r[ti]?.trim())) m.set(r[ti].trim(), r[si])
    }
    folderCache.set(folder, m)
  }
  return folderCache.get(folder).get(text) ?? null
}
/** The folder of a stored row: sentences/<source> or texts/<source>. */
export function storeFolder(folder, long) {
  const src = folder.startsWith('general/') ? folder.slice('general/'.length).replaceAll('/', '-') : 'webmeet-' + folder.replaceAll('/', '-')
  return `${long ? 'texts' : 'sentences'}/${src}`
}

// ---- brainVSS on the CPU for the sentences the judged circuit could not be cut for
function node(argv, logFile) {
  return new Promise((ok, no) => {
    const env = {...process.env}; delete env.SOP_GOAL_HINTS; delete env.SOP_NLU_SEGMENTER_HINTS
    const child = spawn(process.execPath, ['--max-old-space-size=6000', ...argv], {stdio: ['ignore', 'pipe', 'pipe'], env})
    child.stdout.on('data', d => appendFileSync(logFile, d)); child.stderr.on('data', d => appendFileSync(logFile, d))
    child.on('exit', code => code === 0 ? ok() : no(Error(`${basename(argv[0])} ended with ${code}; see ${logFile}`)))
  })
}
async function readMissing(dir, lines) {
  const sdir = join(dir, 'syntax'), rowsFile = join(dir, 'missing-rows.jsonl')
  mkdirSync(sdir, {recursive: true})
  // the pieces cut from the judged circuits are in the reader's cache, so only the others are read
  const gold = []
  for (const l of lines) for (const [text, sop] of l.byPiece) gold.push({text, sop, error: null, by: 'syntax label, cut per sentence'})
  writeJsonl(join(sdir, 'syntax.brainvss.gold.jsonl'), gold)
  writeJsonl(rowsFile, lines.map(l => ({context: '', input: l.text})))
  await Promise.all(Array.from({length: opt.shards}, (_, i) => node([join(here, 'run-baseline.mjs'), 'read', rowsFile, sdir, '--reader', 'brainvss', '--part', `${i}/${opt.shards}`], join(dir, `read.${i}.log`))))
  const m = new Map()
  for (const f of readdirSync(sdir).filter(f => /^syntax\.brainvss\.\d+\.jsonl$/u.test(f))) for (const r of jsonl(join(sdir, f))) if (r.sop) m.set(r.text, r.sop)
  return m
}

// ---- one batch
async function batch(n) {
  const name = batchName(n), dir = join(BATCHES, name)
  mkdirSync(dir, {recursive: true})
  const run = `${new Date().toISOString().slice(0, 10)}-train-ask-${name}${opt.dryRun ? '-dry' : ''}`
  const meta = {batch: n, run, started: new Date().toISOString(), dryRun: opt.dryRun, fake: opt.fake}
  const rows = select(n, opt.size)
  log(`${name}: ${rows.length} lines (${rows.filter(r => r.long).length} of several sentences); run ${run}`)
  if (!rows.length) { writeJson(join(BATCH_REPORTS, name + '.json'), {...meta, empty: true}); return {...meta, empty: true} }
  // the rules, from the judged circuits
  const items = [], noSop = [], missing = []
  for (const row of rows) {
    const sop = sopOf(row.folder, row.text)
    if (!sop) { noSop.push(row.text); continue }
    const a = await analyse(row.text, sop)
    const item = {row, a, sop}
    if (a.read.unread.length) missing.push(item); else items.push(item)
  }
  meta.picked = {long: rows.filter(r => r.long).length, short: rows.filter(r => !r.long).length,
    byBand: rows.reduce((o, r) => (o[r.band ?? 'none'] = (o[r.band ?? 'none'] ?? 0) + 1, o), {})}
  meta.read = {lines: rows.length, noSyntax: noSop.length, sentencesToRead: missing.reduce((s, x) => s + x.a.read.unread.length, 0), linesToRead: missing.length}
  if (missing.length && opt.readMissing) {
    const t0 = Date.now()
    const extra = await readMissing(dir, missing.map(x => ({text: x.row.text, byPiece: x.a.byPiece})))
    for (const x of missing) { const a = await analyse(x.row.text, x.sop, {extraSyntax: extra}); if (!a.read.unread.length) items.push({...x, a}) }
    meta.read.brainvssSeconds = +((Date.now() - t0) / 1000).toFixed(1)
  }
  meta.read.linesAsked = items.filter(x => x.a.questions.length).length
  // the workflow
  const commit = git(packageRoot, 'rev-parse', '--short', 'HEAD').stdout.trim()
  const rulesDirty = !!git(packageRoot, 'status', '--porcelain', '--', 'strategies/goal-rules', 'lib/goal-session.mjs').stdout.trim()
  const source = `goal-rules train-ask ${name} (${commit}${rulesDirty ? ', uncommitted rules' : ''})`
  const client = opt.fake ? fakeClient() : opt.replay ? replayClient(opt.replay) : null
  if (opt.replay) {
    // only the questions both orders of which were asked then (a question new since has no saved answer)
    let missing = 0
    for (const it of items) { const keep = it.a.questions.filter(x => client.has(it.a.read.pieces, it.a.cands, x)); missing += it.a.questions.length - keep.length; it.a.questions = keep.map((x, i) => ({...x, id: 'Q' + (i + 1)})) }
    meta.replay = {audit: opt.replay, saved: client.saved, questionsWithoutSavedAnswer: missing}
  }
  const flow = new AskFlow({run, source, dryRun: opt.dryRun, size: opt.batch ?? (opt.fake || opt.replay ? 1 : null), priority: opt.priority, client, home: opt.fake || opt.replay ? join(WORK, 'fake-pworker-home') : undefined})
  const t1 = Date.now()
  await flow.runRows(items)
  await flow.close()
  meta.qwen = {seconds: +((Date.now() - t1) / 1000).toFixed(1), counts: flow.counts, pworker: flow.stats(), ...(client ? {[opt.replay ? 'replayCalls' : 'fakeCalls']: client.calls.length, fakeBatched: client.calls.filter(c => c.batch).length} : {})}
  // the rows
  // written_by: goal-rules-<commit>+qwen-ask, or the engine(s) that answered the questions (llm-engine.mjs writerOf: +copilot-ask)
  const writtenByOf = it => checkWrittenBy(`goal-rules-${commit}+${writerOf(it.askEngine ?? QWEN, 'ask')}`)
  const out = [], examples = []
  for (const it of flow.items.values()) {
    const accepted = (it.toJudge ?? []).filter(g => g.verdict?.verdict === 'accepted'), refs = it.refs ?? []
    if (!accepted.length && !refs.length) continue
    const judges = new Set([...(accepted.length ? [judgeFor(ASK_JUDGE, it.judgeEngine)] : []), ...(refs.length ? [engineLabel(REF_LABEL, it.askEngine ?? QWEN)] : [])])
    const asked = Object.fromEntries(accepted.map((g, k) => [`goal${k + 1}`, g.answers.map(a => ({question: it.a.questions.find(x => x.id === a.id)?.text, kind: a.kind, wire: a.wire, answer: a.value}))]))
    out.push({folder: storeFolder(it.row.folder, it.row.long), context: '', input: it.row.text, goals: accepted.map(g => g.sop), written_by: writtenByOf(it),
      accepted_by: [...judges].sort().join(' | '), rules: ASK_JUDGE_RULES, source_id: `syntax/train/${it.row.folder}`, complete: '0',
      refs: JSON.stringify(refs.map(({rules, checked, ...r}) => r)), fixed: accepted.map((_, k) => `goal${k + 1}`).join(' '), asked: JSON.stringify(asked)})
    for (const g of accepted) examples.push({text: it.row.text, rules: g.original, answers: g.answers, completed: g.sop, touched: g.touched})
  }
  // the rules' uncertain links checked blind, agreements and disagreements apart (a disagreement: the rules were wrong)
  const checks = [...flow.items.values()].flatMap(it => (it.checks ?? []).map(x => ({text: it.row.text, score: it.row.score, ...x})))
  writeJsonl(join(dir, 'checks-differ.jsonl'), checks.filter(x => x.verdict === 'differ'))
  writeJsonl(join(dir, 'checks-agree.jsonl'), checks.filter(x => x.verdict === 'agree'))
  writeJsonl(join(dir, 'failed-checks.jsonl'), [...flow.items.values()].flatMap(it => (it.failedChecks ?? []).map(g => ({text: it.row.text, rules: g.original, answers: g.answers, completed: g.sop, findings: g.findings}))))
  const stored = storeTrainRows(out, {dryRun: opt.dryRun})
  meta.store = {rows: out.length, rowsWithGoals: out.filter(r => r.goals.length).length, goals: out.reduce((s, r) => s + r.goals.length, 0), refs: out.reduce((s, r) => s + JSON.parse(r.refs).length, 0),
    filled: stored.filled, added: stored.added, skipped: stored.skipped.length, files: stored.files.length, dryRun: opt.dryRun}
  writeJsonl(join(dir, 'store-preview.jsonl'), out)
  writeJsonl(join(dir, 'examples.jsonl'), examples)
  meta.finished = new Date().toISOString()
  // model requests per asked line: ask + ask again, and the judge for the lines with a changed goal (calls are fewer: many requests a call)
  const c = meta.qwen.counts, per = c.rows || 1
  meta.perLine = {questions: +(c.questions / per).toFixed(2), requests: +((2 * c.rows + c.linesJudged) / per).toFixed(2)}
  writeJson(join(dir, 'meta.json'), meta)
  writeJson(join(BATCH_REPORTS, name + '.json'), meta)
  progress()
  log(`${name}: ${JSON.stringify({picked: meta.picked, read: meta.read, counts: meta.qwen.counts, store: meta.store})}`)
  if (opt.commit) commitBatch(name)
  return meta
}

function progress() {
  const dir = join(REPORT, 'batches')
  const batches = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(readFileSync(join(dir, f), 'utf8'))) : []
  const real = batches.filter(b => !b.dryRun)
  const p = {updated: new Date().toISOString(), candidates: jsonl(join(WORK, 'candidates.jsonl')).length, batches: real.length, dryRuns: batches.length - real.length,
    rowsStored: real.reduce((s, b) => s + (b.store?.rows ?? 0), 0), goalsStored: real.reduce((s, b) => s + (b.store?.goals ?? 0), 0), refsStored: real.reduce((s, b) => s + (b.store?.refs ?? 0), 0)}
  writeJson(join(REPORT, 'progress.json'), p)
  writeJson(join(REPORT, 'results.json'), {progress: p, batches: batches.map(b => ({batch: b.batch, run: b.run, dryRun: b.dryRun, fake: b.fake, started: b.started, finished: b.finished, picked: b.picked, read: b.read, checks: b.qwen?.counts?.checks, perLine: b.perLine,
    counts: b.qwen?.counts, store: b.store}))})
  return p
}

function commitBatch(name) {
  const trailer = '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01VCvMG5a8E7rQ8Xiby4yw2k'
  spawnSync(process.execPath, ['tools/results-record.mjs', '2026-12-08-train-ask'], {cwd: packageRoot, stdio: 'ignore'})
  git(packageRoot, 'add', 'docs/results/2026-12-08-train-ask')
  git(packageRoot, 'commit', '-q', '-m', `Semantic-goal rows by asking, batch ${name}: counts and progress${trailer}`, '--', 'docs/results/2026-12-08-train-ask')
  // only this route's own changes: its row folders, and in the shared verdict files only its own lines (other loops
  // append to the same files and commit their own)
  const own = ['semantic-goal/train/sentences', 'semantic-goal/train/texts'].filter(d => existsSync(join(dataRoot, d)))
  if (own.length) git(dataRoot, 'add', '--', ...own)
  const vdir = 'semantic-goal/verdicts', prefix = `goal-rules train-ask ${name} (`
  for (const f of readdirSync(join(dataRoot, vdir)).filter(f => f.endsWith('.jsonl'))) {
    const mine = readFileSync(join(dataRoot, vdir, f), 'utf8').split('\n').filter(Boolean).filter(l => { try { const r = JSON.parse(l); return r.judgments?.length && r.judgments.every(j => String(j.source ?? '').startsWith(prefix)) } catch { return false } })
    if (!mine.length) continue
    const head = git(dataRoot, 'show', `HEAD:${vdir}/${f}`).stdout ?? '', have = new Set(head.split('\n'))
    const add = mine.filter(l => !have.has(l))
    if (!add.length) continue
    const blob = spawnSync('git', ['hash-object', '-w', '--stdin'], {cwd: dataRoot, input: head + add.map(l => l + '\n').join(''), encoding: 'utf8'}).stdout.trim()
    git(dataRoot, 'update-index', '--cacheinfo', `100644,${blob},${vdir}/${f}`)
  }
  git(dataRoot, 'commit', '-q', '-m', `Semantic-goal rows by asking, batch ${name}: syntax-train lines whose rule circuits were completed from short Qwen answers (asked twice, two orders), touched wires accepted by the Qwen judge; verdicts in the store${trailer}`)
}

// ---- unstore a batch: its rows (written_by ...+qwen-ask, input among the batch's lines) leave semantic-goal/train (a file
// left with no row is removed) and its verdict lines (every judgment from "goal-rules train-ask <batch> (...)") leave the store
export function unstore(name) {
  const texts = new Set(jsonl(join(WORK, name, 'rows.jsonl')).map(r => r.text))
  const out = {rows: 0, files: 0, removedFiles: 0, verdictLines: 0}
  const walk = dir => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : f.endsWith('.csv') ? [p] : [] })
  for (const file of walk(SG_TRAIN)) {
    const [h, ...rows] = readCsv(readFileSync(file, 'utf8')), wi = h.indexOf('written_by'), ii = h.indexOf('input')
    if (wi < 0) continue
    const keep = rows.filter(r => !(/\+[A-Za-z0-9._-]+-ask$/u.test(String(r[wi])) && texts.has(r[ii])))   // +qwen-ask, +<engine>-ask
    if (keep.length === rows.length) continue
    out.rows += rows.length - keep.length; out.files++
    if (keep.filter(r => r.length > 1).length) writeFileSync(file, writeCsv(h, keep)); else { rmSync(file); out.removedFiles++ }
  }
  const source = `goal-rules train-ask ${name} (`
  for (const f of readdirSync(SG_VERDICTS).filter(f => f.endsWith('.jsonl'))) {
    const lines = readFileSync(join(SG_VERDICTS, f), 'utf8').split('\n').filter(Boolean)
    const keep = lines.filter(l => { const r = JSON.parse(l); return !(r.judgments?.length && r.judgments.every(j => String(j.source ?? '').startsWith(source))) })
    if (keep.length !== lines.length) { out.verdictLines += lines.length - keep.length; writeFileSync(join(SG_VERDICTS, f), keep.map(l => l + '\n').join('')) }
  }
  return out
}

const stopFile = join(WORK, 'STOP')
const nextBatch = () => { let n = 1; while (existsSync(join(BATCH_REPORTS, `${batchName(n)}.json`))) n++; return n }
if (import.meta.url === `file://${process.argv[1]}`) {
const step = words[0]
if (step === 'batch') await batch(Number(words[1]))
else if (step === 'run') {
  for (let k = 0, n = nextBatch(); k < Number(named.batches ?? 500); k++, n++) {
    if (existsSync(stopFile)) { log('STOP file found'); break }
    const m = await batch(n)
    if (m.empty) { log('candidates used up'); break }
  }
} else if (step === 'unstore') console.log(JSON.stringify(unstore(batchName(Number(words[1])))))
else if (step === 'status') { const p = progress(); const left = free().length; console.log(JSON.stringify({...p, left})); process.exit(left ? 0 : 3) }
else { console.error('Usage: train-ask.mjs batch <N> | run [--batches 500] | status  [--size 200] [--batch k] [--dry-run] [--fake] [--read-missing on|off] [--commit]'); process.exit(2) }
process.exit(0)
}
