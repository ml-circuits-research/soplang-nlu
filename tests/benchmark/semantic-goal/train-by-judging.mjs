// Training data for the semantic-goal heads of syntacticSegmenter (act type, reference, person or group) made by
// JUDGING OUR OWN OUTPUTS, not by writing labels in advance (owner, 2026-12-07). Each batch: real user turns of the
// training side are read (brainVSS syntax, then the rules strategies/goal-rules with the session of
// lib/goal-session.mjs, hints off), the goal circuits and the reference decisions of the rules are judged by the local
// Qwen judge (local-wire-judge.mjs wires and refs, through pworker at low priority), Qwen's rejected goals go once to
// DeepSeek (capped per batch), and what is accepted becomes training rows.
//   node tests/benchmark/semantic-goal/train-by-judging.mjs pool                 build the pool (kept; built once)
//   node tests/benchmark/semantic-goal/train-by-judging.mjs batch <N> [--size 200] [--shards 6] [--max-usd 3] [--jobs 8]
//   node tests/benchmark/semantic-goal/train-by-judging.mjs status               counts against the targets (JSON);
//                                                                                exit 0 while work is left, 3 when the
//                                                                                targets are reached or the pool is used up
// A batch is resumable: each step keeps what exists (rows.jsonl, the syntax files, baseline.jsonl, the verdicts in the
// store, which are never asked twice) and `batch N` run again continues where it stopped.
//
// The pool (training side only). Real user turns, English:
//   oasst2  every reviewed prompter message of the OpenAssistant oasst2 dump (webmeet-dataset/imported/_downloads/oasst2,
//           Apache-2.0) whose conversation tree is on the training side (the rule of webmeet-dataset
//           tools/semantic-goal/sessions.mjs: a tree whose SHA-256 read as a 32-bit number falls in the lowest 10% is
//           held out); its context: at most the last two earlier user turns of the thread, then the assistant reply
//           just before it as a `response:` message (its last 600 characters, cut at a sentence; "[…] " marks a cut);
//   wildchat the training turns of webmeet-dataset/syntactic/general/real-turns-pending/wildchat (first turns, no
//           context; WildChat-1M, ODC-BY 1.0).
// Left out (by text, normalised as eval-texts.mjs): every evaluation text (strategies/cutter/eval-texts.mjs: nlu/, the
// official benchmarks of syntax and semantic goal, public prompts with ARC, every benchmark folder, the qa-formaliser
// rows), the semantic-goal evaluation rows (benchmark-1/, real-pending-eval/, official-eval/, the sample of
// eval-results/2026-12-04-semantic-goal-1), the real-segment dev set, the Colab rows (colab/semantic-goal-annotate),
// and for oasst2 every tree that holds any of these texts. Also left out: a row already in semantic-goal/train/, a text
// with a credential or contact details (sample.mjs unsafe), an oasst2 message with a spam, PII, toxicity, hate,
// sexual or violence label, a turn with a fenced code block, under 2 or over 250 words.
// Each row is tagged by cue phrases (function words and discourse formulas only, never nouns or adjectives) with the
// rare goal types it may hold, and by its third-person pronouns.
//
// A batch (size rows, default 200): 70% rows whose cues name a rare type still under its target (round robin over
// those types, the rarest first), 30% multi-sentence rows or rows with a context that hold third-person pronouns
// (while the references are under their target); rows of earlier batches are never taken again. Steps:
//   read   brainVSS (its own installed model) in --shards CPU processes, run-baseline.mjs read/goals, hints off
//   judge  local-wire-judge.mjs wires and refs, SOP_LLM_URL=http://127.0.0.1:18080/u/qwen,
//          SOP_LLM_PURPOSE=sop:semantic-train-judge, SOP_LLM_PRIORITY=low; then DeepSeek once for every goal Qwen did
//          not accept (local-wire-judge.mjs --engine deepseek, cap --max-usd per batch; skipped without `vibe`)
//   store  every row with an accepted goal or an accepted reference decision -> webmeet-dataset/semantic-goal/train/
//          by-judging/<source>/NNNN.csv (format: the dataset README, "Rows made by judging"); the verdicts are only in
//          the store webmeet-dataset/annotations/semantic-goal/judged/<run>.jsonl, run = <date>-train-by-judging-bNNNN
//   report eval-results/2026-12-07-train-by-judging/batches/bNNNN.json and progress.json
// Local working files: .local-data/semantic-goal/train-by-judging/ (pool, batch rows, syntax readings).
import {spawn, spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, relative, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {readCsv} from '../syntax/lib.mjs'
import {goalCore, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {messagesOf} from '../../../lib/goal-session.mjs'
import {piecesOf} from '../../../strategies/goal-rules/pieces.mjs'
import {loadEvalTexts, norm} from '../../../strategies/cutter/eval-texts.mjs'
import {unsafe, wordCount} from './sample.mjs'
import {finalGoals, readJudged, refKey} from './judged-store.mjs'
import {judgeRules, REF_RULES} from './judge-rules.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const packageRoot = resolve(here, '../../..'), data = resolve(packageRoot, '../webmeet-dataset'), sgRoot = join(data, 'semantic-goal')
const work = join(packageRoot, '.local-data/semantic-goal/train-by-judging'), report = join(packageRoot, 'eval-results/2026-12-07-train-by-judging')
const outRoot = join(sgRoot, 'train/by-judging')
export const RARE = ['correction', 'topic', 'declaration', 'suggestion', 'answer', 'commitment', 'acknowledgement', 'disagreement',
  'agreement', 'opinion', 'intention', 'preference', 'desire']
export const TARGET = {perType: 200, refs: 5000}
const RULES = judgeRules().name
const LLM_ENV = {SOP_LLM_URL: process.env.SOP_LLM_URL ?? 'http://127.0.0.1:18080/u/qwen', SOP_LLM_PURPOSE: process.env.SOP_LLM_PURPOSE ?? 'sop:semantic-train-judge',
  SOP_LLM_PRIORITY: process.env.SOP_LLM_PRIORITY ?? 'low'}

const args = process.argv.slice(2), named = {}, words = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else words.push(args[i]) }
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const sha = t => createHash('sha256').update(t, 'utf8').digest('hex')
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const writeJsonl = (f, rows) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')) }
const writeJson = (f, o) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, JSON.stringify(o, null, 1) + '\n') }
const readJson = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
const textKey = (context, input) => JSON.stringify([context ?? '', input])
const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
const csvRecords = file => { const [h, ...rows] = readCsv(readFileSync(file, 'utf8')); return rows.filter(r => r.length > 1).map(r => Object.fromEntries(h.map((c, i) => [c, r[i] ?? '']))) }

// ---- cues: function words and discourse formulas only (never nouns or adjectives)
const CUES = {
  correction: /\b(?:actually|i meant|i mean|not what i (?:asked|meant|said|wanted)|that's not what i|that is not what i|i said|instead of|let me rephrase|to clarify|sorry,? i|no,? i)\b/iu,
  topic: /\b(?:by the way|btw|anyway|anyways|speaking of|on another note|on a different note|moving on|back to|let's talk about|let us talk about|let's discuss|another question|as for|regarding)\b/iu,
  declaration: /\bi (?:hereby |now |officially )?(?:accept|cancel|decline|confirm|approve|refuse|withdraw|choose|select|pick|agree to|give up|declare|resign|quit)\b/iu,
  suggestion: /\b(?:how about|what about|what if|you could|you might|you should|maybe you|perhaps you|why don't you|why not|let's|let us|i suggest|i recommend|i'd suggest|i would suggest)\b/iu,
  commitment: /\b(?:i will|i'll|i promise|i shall|i'm going to|i am going to|i commit|you have my word)\b/iu,
  intention: /\b(?:i'm going to|i am going to|i plan to|i'm planning|i am planning|i intend|i'm about to|i am about to|i'm trying to|i am trying to|i'm thinking of|i am thinking of)\b/iu,
  acknowledgement: /(?:^|[.!?]\s+)(?:ok|okay|thanks|thank you|thx|got it|i see|understood|alright|all right|sure|noted|oh)\b|\b(?:thank you|thanks)\b/iu,
  agreement: /\b(?:i agree|you're right|you are right|that's right|that is right|exactly|absolutely|makes sense|sounds good|that's true|that is true|indeed)\b|^(?:yes|yeah|yep)\b/iu,
  disagreement: /\b(?:i disagree|i don't agree|i do not agree|that's not (?:true|right|correct)|that is not (?:true|right|correct)|you're wrong|you are wrong|not true|i don't think so|that's not it)\b|^no\b/iu,
  opinion: /\b(?:i think|i believe|in my opinion|i feel|imo|i guess|i'd say|it seems to me|personally|i suppose)\b/iu,
  preference: /\b(?:i prefer|i'd rather|i would rather|i'd prefer|i would prefer|i like|i love|i hate|i dislike|i enjoy|rather than)\b/iu,
  desire: /\b(?:i want|i'd like|i would like|i wish|i hope|i need|i'm looking for|i am looking for)\b/iu,
}
const PRONOUN = /\b(?:it|its|they|them|their|theirs|he|him|his|she|her|hers|this|these|those)\b/giu
const wordsIn = t => (t.match(/[\p{L}\p{N}']+/gu) ?? []).length

/** The cues of a row: [type]. answer: a short turn after an assistant reply that ends by asking something. */
function cuesOf(input, reply) {
  const t = input.replace(/[’‘]/gu, "'")
  const out = RARE.filter(k => CUES[k]?.test(t))
  if (reply && wordsIn(input) <= 25 && /\?/u.test(reply.trim().split(/(?<=[.!?])\s+/u).slice(-2).join(' '))) out.push('answer')
  return out
}

// ---- the pool
const oneMessage = t => t.trim().replace(/\n[ \t]*\n+/gu, '\n')
function clipEnd(t, n) {
  if (t.length <= n) return t
  const tail = t.slice(-n), cut = tail.search(/(?<=[.!?])\s+\S/u)
  return '[…] ' + (cut >= 0 && cut < n / 2 ? tail.slice(cut).trim() : tail.trim())
}
function buildPool() {
  const file = join(work, 'pool.jsonl')
  if (existsSync(file)) { log(`pool: ${relative(packageRoot, file)} exists, kept`); return }
  const ev = loadEvalTexts(), held = new Set()
  const hold = t => { if (!t?.trim()) return; held.add(norm(t)); for (const p of piecesOf(t)) held.add(norm(p.text)) }
  for (const f of ['benchmark-1', 'real-pending-eval', 'official-eval'].flatMap(d => csvFiles(join(sgRoot, d))))
    for (const r of csvRecords(f)) { hold(r.input); for (const m of messagesOf(r.context ?? '')) hold(m.text) }
  for (const r of jsonl(join(packageRoot, 'eval-results/2026-12-04-semantic-goal-1/sample.jsonl'))) { hold(r.input); for (const m of messagesOf(r.context ?? '')) hold(m.text) }
  const segDev = join(packageRoot, 'eval-results/2026-12-04-real-segments-dev/segments.csv')
  if (existsSync(segDev)) for (const r of csvRecords(segDev)) hold(r.text)
  for (const r of csvRecords(join(data, 'colab/semantic-goal-annotate/rows.csv'))) { hold(r.text); for (const m of messagesOf(r.context ?? '')) hold(m.text) }
  const isHeld = t => held.has(norm(t)) || !!ev.excluded(t)
  const trained = new Set(csvFiles(join(sgRoot, 'train')).flatMap(f => csvRecords(f).map(r => (r.input ?? '').trim())))
  const left = {heldOut: 0, evalTree: 0, trained: 0, unsafe: 0, length: 0, code: 0, labels: 0, duplicate: 0}
  const pool = [], seen = new Set()
  const add = r => {
    const k = textKey(r.context, r.input)
    if (seen.has(k)) { left.duplicate++; return }
    seen.add(k)
    const n = wordCount(r.input)
    if (n < 2 || n > 250) { left.length++; return }
    if (/```/u.test(r.input)) { left.code++; return }
    if (unsafe(r.input) || unsafe(r.context)) { left.unsafe++; return }
    if (trained.has(r.input.trim())) { left.trained++; return }
    const pieces = piecesOf(r.input).filter(p => !p.attachment).length
    pool.push({...r, words: n, pieces, cues: cuesOf(r.input, r.reply), pronouns: (r.input.match(PRONOUN) ?? []).length, reply: undefined})
  }
  // oasst2
  const messages = new Map()
  for (const line of gunzipSync(readFileSync(join(data, 'imported/_downloads/oasst2/2023-11-05_oasst2_ready.messages.jsonl.gz'))).toString().split('\n')) {
    if (!line) continue
    const m = JSON.parse(line)
    messages.set(m.message_id, {id: m.message_id, parent: m.parent_id, role: m.role, text: m.text, lang: m.lang, tree: m.message_tree_id,
      ok: m.review_result !== false && !m.deleted && !m.synthetic && !['spam', 'pii', 'toxicity', 'hate_speech', 'sexual_content', 'violence', 'not_appropriate', 'lang_mismatch'].some(l => (m.labels?.[l]?.value ?? 0) >= 0.5)})
  }
  const heldTree = tree => createHash('sha256').update(tree, 'utf8').digest().readUInt32BE(0) < 0.1 * 2 ** 32
  const evalTrees = new Set()
  for (const m of messages.values()) if (m.lang === 'en' && isHeld(m.text)) evalTrees.add(m.tree)
  for (const m of [...messages.values()].sort((a, b) => sha(a.id) < sha(b.id) ? -1 : 1)) {
    if (m.role !== 'prompter' || m.lang !== 'en') continue
    if (heldTree(m.tree)) { left.heldOut++; continue }
    if (evalTrees.has(m.tree)) { left.evalTree++; continue }
    if (!m.ok) { left.labels++; continue }
    const chain = []
    for (let p = messages.get(m.parent); p; p = messages.get(p.parent)) chain.unshift(p)
    const reply = chain.at(-1)?.role === 'assistant' ? chain.at(-1) : null
    const users = chain.filter(x => x.role === 'prompter').slice(-2).map(x => clipEnd(oneMessage(x.text), 1000))
    const context = [...users, ...(reply ? ['response: ' + clipEnd(oneMessage(reply.text), 600)] : [])].join('\n\n')
    add({source: 'oasst2', source_id: m.id, context, input: m.text.trim(), reply: reply?.text ?? null})
  }
  // wildchat (training turns of the screened pool)
  const wc = join(data, 'syntactic/general/real-turns-pending/wildchat')
  for (const f of readdirSync(wc).filter(f => f.endsWith('.csv.pending')).sort()) {
    const [h, ...rows] = readCsv(readFileSync(join(wc, f), 'utf8'))
    for (const r of rows) {
      if (r.length < h.length) continue
      const text = r[h.indexOf('text')].trim()
      if (isHeld(text)) { left.heldOut++; continue }
      add({source: 'wildchat', source_id: r[h.indexOf('source_id')], context: '', input: text, reply: null})
    }
  }
  for (const r of pool) delete r.reply
  writeJsonl(file, pool)
  const count = {}
  for (const r of pool) for (const c of r.cues) count[c] = (count[c] ?? 0) + 1
  const info = {rows: pool.length, bySource: pool.reduce((o, r) => (o[r.source] = (o[r.source] ?? 0) + 1, o), {}), withContext: pool.filter(r => r.context).length,
    cueRows: pool.filter(r => r.cues.length).length, byCue: count, pronounRows: pool.filter(isPronounRow).length, leftOut: left}
  writeJson(join(report, 'pool.json'), info)
  log('pool: ' + JSON.stringify(info))
}
const isPronounRow = r => r.pronouns > 0 && (r.pieces >= 2 || r.context) && r.words <= 150

// ---- counts now (train/ goals by type; reference decisions judged in our runs)
const headType = sop => { try { return parseGoalCircuit(sop)[0]?.type.replace('semantic-goal.', '') ?? null } catch { return null } }
function counts() {
  const byType = Object.fromEntries(RARE.map(t => [t, 0])), byTypeHere = Object.fromEntries(RARE.map(t => [t, 0]))
  let refsUsable = 0
  for (const f of csvFiles(join(sgRoot, 'train'))) {
    const mine = f.startsWith(outRoot)
    for (const r of csvRecords(f)) {
      let typed = {}
      try { typed = r.typed ? JSON.parse(r.typed) : {} } catch {}
      for (const [k, v] of Object.entries(r)) if (/^goal\d+$/u.test(k) && v.trim()) {
        const t = headType(typed[k] ?? v)
        if (t in byType) { byType[t]++; if (mine) byTypeHere[t]++ }
      }
      if (r.refs) { try { refsUsable += JSON.parse(r.refs).length } catch {} }
    }
  }
  const refs = readJudged({kind: 'reference'}).filter(r => /train-by-judging/u.test(r.run) && r.verdict !== 'incomplete')
  return {byType, byTypeHere, refsJudged: refs.length, refsAccepted: refs.filter(r => r.verdict === 'accepted').length, refsUsable}
}

// ---- batches
const batchName = n => 'b' + String(n).padStart(4, '0')
function select(n, size) {
  const dir = join(work, batchName(n)), file = join(dir, 'rows.jsonl')
  if (existsSync(file)) return jsonl(file)
  const pool = jsonl(join(work, 'pool.jsonl'))
  if (!pool.length) throw Error('no pool: run `pool` first')
  const taken = new Set()
  for (const d of readdirSync(work).filter(d => /^b\d{4}$/u.test(d) && d !== batchName(n))) for (const r of jsonl(join(work, d, 'rows.jsonl'))) taken.add(textKey(r.context, r.input))
  const free = pool.filter(r => !taken.has(textKey(r.context, r.input))).sort((a, b) => sha('tbj\0' + a.source_id + a.input) < sha('tbj\0' + b.source_id + b.input) ? -1 : 1)
  const c = counts(), open = RARE.filter(t => c.byType[t] < TARGET.perType).sort((a, b) => c.byType[a] - c.byType[b])
  const refsOpen = c.refsJudged < TARGET.refs
  const picked = [], used = new Set()
  const take = r => { const k = textKey(r.context, r.input); if (used.has(k)) return false; used.add(k); picked.push(r); return true }
  const cueSize = refsOpen ? Math.round(size * 0.7) : size
  const queues = open.map(t => free.filter(r => r.cues.includes(t)))
  for (let i = 0; picked.length < cueSize && queues.some(q => q.length); i++) {
    const q = queues[i % queues.length]
    while (q.length && !take(q.shift())) {}
  }
  if (refsOpen) for (const r of free) { if (picked.length >= size) break; if (isPronounRow(r)) take(r) }
  for (const r of free) { if (picked.length >= size) break; if (r.cues.length || isPronounRow(r)) take(r) }
  writeJsonl(file, picked)
  return picked
}

const childEnv = extra => { const env = {...process.env, ...extra}; delete env.SOP_GOAL_HINTS; delete env.SOP_NLU_SEGMENTER_HINTS; return env }
function run(argv, {logFile, env = {}} = {}) {
  return new Promise((ok, no) => {
    const child = spawn(process.execPath, ['--max-old-space-size=6000', ...argv], {stdio: ['ignore', 'pipe', 'pipe'], env: childEnv(env)})
    let out = ''
    const append = d => { out += d; if (logFile) appendFileSync(logFile, d) }
    child.stdout.on('data', append); child.stderr.on('data', append)
    child.on('exit', code => code === 0 ? ok(out) : no(Error(`${basename(argv[0])} ${argv[1] ?? ''} ended with ${code}${logFile ? '; see ' + logFile : ''}`)))
  })
}
const brainvssModel = () => basename(process.env.SOP_NLU_BRAINVSS_MODEL ?? realpathSync(join(packageRoot, '.local-data/brainvss/model/current')))
const hasVibe = () => spawnSync('sh', ['-c', 'command -v vibe'], {encoding: 'utf8'}).status === 0
const git = (...a) => spawnSync('git', a, {cwd: packageRoot, encoding: 'utf8'}).stdout.trim()

/** The decision of the rules on a reference, as the class the hint head learns: same (antecedent in the same piece),
 * outside (another piece, an earlier turn, or not in the shown text), none (no referent) -> null when the blind WHERE
 * answer of the judge does not agree with the decision's place. */
function refClass(rec) {
  const w = rec.where
  if (!w) return null
  if (rec.chosen && rec.chosen !== 'the unseen reply') {
    if (rec.chosen_at?.samePiece) return w === 'same' ? 'same' : null
    return w === 'sentence' || w === 'message' ? 'outside' : null
  }
  if (rec.chosen === 'the unseen reply') return w === 'outside' || w === 'message' ? 'outside' : null
  return w === 'none' ? 'none' : w === 'outside' ? 'outside' : null
}

async function batch(n) {
  const size = Number(named.size ?? 200), shards = Number(named.shards ?? 6), maxUsd = Number(named['max-usd'] ?? 3), jobs = String(named.jobs ?? 8)
  const name = batchName(n), dir = join(work, name), logs = join(dir, 'logs')
  mkdirSync(logs, {recursive: true})
  const metaFile = join(dir, 'meta.json'), meta = readJson(metaFile) ?? {batch: n, started: new Date().toISOString(), run: `${new Date().toISOString().slice(0, 10)}-train-by-judging-${name}`}
  writeJson(metaFile, meta)
  const rows = select(n, size)
  log(`${name}: ${rows.length} rows (${rows.filter(r => r.cues.length).length} with cues, ${rows.filter(isPronounRow).length} pronoun rows); run ${meta.run}`)
  if (!rows.length) { meta.empty = true; writeJson(metaFile, meta); writeJson(join(report, 'batches', name + '.json'), {...meta, rowsSelected: 0}); progress(); return meta }
  // read
  const base = join(dir, 'baseline.jsonl'), syntax = join(dir, 'syntax'), rowsFile = join(dir, 'rows.jsonl')
  if (!existsSync(base)) {
    mkdirSync(syntax, {recursive: true})
    const t0 = Date.now()
    const outs = await Promise.all(Array.from({length: shards}, (_, i) => run([join(here, 'run-baseline.mjs'), 'read', rowsFile, syntax, '--reader', 'brainvss', '--part', `${i}/${shards}`], {logFile: join(logs, `read.${i}.log`)})))
    const readSeconds = (Date.now() - t0) / 1000, piecesRead = outs.reduce((s, o) => s + Number(/(\d+) pieces read/u.exec(o)?.[1] ?? 0), 0)
    const goals = await run([join(here, 'run-baseline.mjs'), 'goals', rowsFile, syntax, '--reader', 'brainvss', '--tag', name], {logFile: join(logs, 'goals.log')})
    writeFileSync(base, readFileSync(join(syntax, `baseline.${name}.jsonl`)))
    meta.read = {model: brainvssModel(), shards, piecesRead, readSeconds: +readSeconds.toFixed(1), rules: /(\d+) turns in (\d+) ms/u.exec(goals)?.[0] ?? null,
      rulesCommit: git('rev-parse', '--short', 'HEAD'), rulesDirty: !!git('status', '--porcelain', '--', 'strategies/goal-rules', 'lib/goal-session.mjs')}
    writeJson(metaFile, meta)
    log(`${name} read: ${JSON.stringify(meta.read)}`)
  }
  const baseline = jsonl(base)
  // judge
  const source = `goal-rules train-by-judging ${name} (${meta.read?.rulesCommit ?? git('rev-parse', '--short', 'HEAD')}${meta.read?.rulesDirty ? ', uncommitted rules' : ''})`
  const judgeIn = join(dir, 'judge-goals.jsonl')
  writeJsonl(judgeIn, baseline.filter(b => b.goals?.length).map(b => ({context: b.context, input: b.input, goals: b.goals})))
  const t1 = Date.now()
  const wiresOut = await run([join(here, 'local-wire-judge.mjs'), 'wires', judgeIn, meta.run, '--source', source, '--jobs', jobs], {logFile: join(logs, 'qwen-wires.log'), env: LLM_ENV})
  const t2 = Date.now()
  const refsOut = await run([join(here, 'local-wire-judge.mjs'), 'refs', base, meta.run, '--source', source, '--jobs', jobs], {logFile: join(logs, 'qwen-refs.log'), env: LLM_ENV})
  const t3 = Date.now()
  meta.qwen = {...(meta.qwen ?? {}), wiresSeconds: (meta.qwen?.wiresSeconds ?? 0) + (t2 - t1) / 1000, refsSeconds: (meta.qwen?.refsSeconds ?? 0) + (t3 - t2) / 1000,
    wires: /wires: .*/u.exec(wiresOut)?.[0] ?? null, refs: /refs: .*/u.exec(refsOut)?.[0] ?? null}
  writeJson(metaFile, meta)
  log(`${name} qwen: ${JSON.stringify(meta.qwen)}`)
  // DeepSeek once for Qwen's rejections
  const finals = () => finalGoals(RULES)
  const coreKey = (b, sop) => { try { return JSON.stringify([b.context ?? '', b.input, goalCore(sop)]) } catch { return null } }
  const toAppeal = new Map()
  let f = finals()
  for (const b of baseline) for (const sop of b.goals ?? []) {
    const e = f.get(coreKey(b, sop))
    if (e?.first && !e.appeal && e.first.verdict !== 'accepted' && e.first.run === meta.run) {
      const k = textKey(b.context, b.input)
      if (!toAppeal.has(k)) toAppeal.set(k, {context: b.context, input: b.input, goals: []})
      toAppeal.get(k).goals.push(sop)
    }
  }
  const appealGoals = [...toAppeal.values()].reduce((s, r) => s + r.goals.length, 0)
  const spentBefore = meta.deepseek?.usdTotal ?? 0
  if (!appealGoals) meta.deepseek = {...(meta.deepseek ?? {}), status: 'nothing to appeal', usdTotal: spentBefore}
  else if (!hasVibe()) meta.deepseek = {status: 'skipped: no `vibe` command', goals: appealGoals, usdTotal: spentBefore}
  else if (spentBefore >= maxUsd) meta.deepseek = {...meta.deepseek, status: `cap of $${maxUsd} reached in this batch`}
  else {
    const ain = join(dir, 'appeal-goals.jsonl'), costFile = join(dir, 'deepseek-cost.json')
    writeJsonl(ain, [...toAppeal.values()])
    log(`${name}: ${appealGoals} goals not accepted by Qwen go to DeepSeek once (cap $${(maxUsd - spentBefore).toFixed(2)})`)
    await run([join(here, 'local-wire-judge.mjs'), 'wires', ain, meta.run, '--engine', 'deepseek', '--max-usd', String(maxUsd - spentBefore), '--cost', costFile, '--source', source],
      {logFile: join(logs, 'deepseek-wires.log')})
    const c = readJson(costFile) ?? {}
    meta.deepseek = {status: 'done', goals: appealGoals, calls: c.calls ?? 0, usd: c.usd ?? 0, stoppedByCap: c.stoppedByCap ?? 0, failed: c.failed ?? 0, usdTotal: +(spentBefore + (c.usd ?? 0)).toFixed(4)}
  }
  writeJson(metaFile, meta)
  log(`${name} deepseek: ${JSON.stringify(meta.deepseek)}`)
  // store
  f = finals()
  const refs = new Map(readJudged({kind: 'reference'}).filter(r => r.rules === REF_RULES).map(r => [refKey(r), r]))
  const byKey = new Map(rows.map(r => [textKey(r.context, r.input), r]))
  const stats = {rows: baseline.length, rowsWithGoals: 0, goals: 0, judged: 0, accepted: 0, acceptedByQwen: 0, acceptedByDeepseek: 0, rejected: 0,
    byType: {}, refDecisions: 0, refsJudged: 0, refsAccepted: 0, refsUsable: 0, refsUsableByClass: {}, rowsWritten: 0}
  const out = []
  for (const b of baseline) {
    const row = byKey.get(textKey(b.context, b.input)); if (!row) continue
    const kept = [], judges = new Set(), done = new Set()
    if (b.goals?.length) stats.rowsWithGoals++
    for (const sop of b.goals ?? []) {
      const ck = coreKey(b, sop); if (!ck || done.has(ck)) continue
      done.add(ck)
      stats.goals++
      const t = headType(sop) ?? '?', e = f.get(ck)?.final
      stats.byType[t] ??= {goals: 0, judged: 0, accepted: 0}
      stats.byType[t].goals++
      if (!e || e.verdict === 'incomplete') continue
      stats.judged++; stats.byType[t].judged++
      if (e.verdict !== 'accepted') { stats.rejected++; continue }
      stats.accepted++; stats.byType[t].accepted++
      if (e.appeal) stats.acceptedByDeepseek++; else stats.acceptedByQwen++
      judges.add(e.appeal ? 'deepseek-v4-1-flash-1017 (appeal, wire by wire)' : 'qwen4-35b-a3b (local, wire by wire)')
      kept.push(sop)
    }
    // the reference decisions, with the occurrence of the word in its piece
    const nth = new Map(), refCol = []
    for (const d of b.decisions ?? []) {
      if (!['reference', 'definite', 'one-anaphora', 'fragment'].includes(d.kind) || (d.kind === 'fragment' && !d.count) || !d.piece || !b.pieces?.includes(d.piece)) continue
      const occ = `${d.piece}\0${d.kind}\0${(d.word ?? '').toLowerCase()}`; nth.set(occ, (nth.get(occ) ?? 0) + 1)
      stats.refDecisions++
      const v = refs.get(refKey({context: b.context, input: b.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_RULES}))
      if (!v || v.verdict === 'incomplete') continue
      stats.refsJudged++
      if (v.verdict !== 'accepted') continue
      stats.refsAccepted++
      const cls = refClass(v)
      if (!cls) continue
      stats.refsUsable++; stats.refsUsableByClass[cls] = (stats.refsUsableByClass[cls] ?? 0) + 1
      refCol.push({piece: d.piece, kind: d.kind, word: d.word ?? null, n: nth.get(occ), refers: cls, where: v.where, antecedent: cls === 'same' ? d.chosen : null})
    }
    if (!kept.length && !refCol.length) continue
    out.push({source: row.source, context: b.context, input: b.input, goals: kept, complete: kept.length === done.size && done.size > 0 ? '1' : '0',
      written_by: `goal-rules-${meta.read?.rulesCommit ?? ''}`, accepted_by: [...judges].sort().join(' | '), rules: RULES, source_id: row.source_id, refs: JSON.stringify(refCol)})
  }
  stats.rowsWritten = appendRows(out)
  meta.store = stats
  meta.finished = new Date().toISOString()
  writeJson(metaFile, meta)
  writeJson(join(report, 'batches', name + '.json'), {...meta, rowsSelected: rows.length})
  progress()
  log(`${name} store: ${JSON.stringify(stats)}`)
  return meta
}

// The training rows: train/by-judging/<source>/NNNN.csv, at most 100 rows a file; a row already in train/ is skipped.
const TAIL = ['written_by', 'accepted_by', 'rules', 'source_id', 'converted', 'typed', 'typed_note', 'complete', 'refs']
const quote = v => /[",\n\r]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
function writeFile(file, records) {
  const width = Math.max(1, ...records.map(r => r.goals.length))
  const header = ['context', 'input', ...Array.from({length: width}, (_, k) => `goal${k + 1}`), ...TAIL]
  writeFileSync(file, [header.join(','), ...records.map(r => [r.context, r.input, ...Array.from({length: width}, (_, k) => r.goals[k] ?? ''), ...TAIL.map(c => r[c] ?? '')].map(quote).join(','))].join('\n') + '\n')
}
function appendRows(rows) {
  const stored = new Set(csvFiles(join(sgRoot, 'train')).flatMap(f => csvRecords(f).map(r => textKey(r.context, r.input))))
  const fresh = rows.filter(r => !stored.has(textKey(r.context, r.input)))
  const groups = new Map()
  for (const r of fresh) { if (!groups.has(r.source)) groups.set(r.source, []); groups.get(r.source).push(r) }
  for (const [src, list] of groups) {
    const dir = join(outRoot, src)
    mkdirSync(dir, {recursive: true})
    const files = readdirSync(dir).filter(n => /^\d{4}\.csv$/u.test(n)).sort()
    let pending = list, number = files.length
    if (files.length) {
      const last = join(dir, files.at(-1))
      const old = csvRecords(last).map(r => ({...r, goals: Object.keys(r).filter(c => /^goal\d+$/u.test(c)).map(c => r[c]).filter(Boolean)}))
      const room = Math.max(0, 100 - old.length)
      if (room) { writeFile(last, [...old, ...pending.slice(0, room)]); pending = pending.slice(room) }
    }
    for (; pending.length; pending = pending.slice(100)) writeFile(join(dir, `${String(++number).padStart(4, '0')}.csv`), pending.slice(0, 100))
  }
  return fresh.length
}

function progress() {
  const c = counts(), pool = jsonl(join(work, 'pool.jsonl'))
  const batches = existsSync(join(report, 'batches')) ? readdirSync(join(report, 'batches')).filter(f => f.endsWith('.json')).sort().map(f => readJson(join(report, 'batches', f))) : []
  const taken = new Set(batches.flatMap(b => b.batch !== undefined ? [b.batch] : []))
  const rowsTaken = readdirSync(work).filter(d => /^b\d{4}$/u.test(d)).reduce((s, d) => s + jsonl(join(work, d, 'rows.jsonl')).length, 0)
  const left = RARE.filter(t => c.byType[t] < TARGET.perType)
  const p = {updated: new Date().toISOString(), target: TARGET, typesUnderTarget: left, ...c, batches: taken.size, poolRows: pool.length, poolRowsTaken: rowsTaken,
    deepseekUsd: +batches.reduce((s, b) => s + (b.deepseek?.usdTotal ?? 0), 0).toFixed(4),
    done: !left.length && c.refsJudged >= TARGET.refs, poolUsedUp: rowsTaken >= pool.length}
  writeJson(join(report, 'progress.json'), p)
  return p
}

const step = words[0]
if (step === 'pool') buildPool()
else if (step === 'batch') { buildPool(); await batch(Number(words[1])) }
else if (step === 'status') { const p = progress(); console.log(JSON.stringify(p)); process.exit(p.done || p.poolUsedUp ? 3 : 0) }
else { console.error('Usage: train-by-judging.mjs pool | batch <N> [--size 200] [--shards 6] [--max-usd 3] [--jobs 8] | status'); process.exit(2) }
