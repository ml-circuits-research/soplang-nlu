// Training rows for the RARE semantic-goal types (owner 2026-12-08: the rules almost never write them, so judging the
// rules' output, train-by-judging.mjs, leaves them with a handful of examples each). Here the local Qwen writes the
// goals itself, for real training turns mined by cue phrases, and the same checks and judge as the loop decide what is
// kept. Local Qwen only, through pworker (SOP_LLM_URL, purpose sop:semantic-train-rare); no DeepSeek, no Codex.
//   node tests/benchmark/semantic-goal/write-rare.mjs batch <N> [--size 40] [--jobs 8] [--max-words 80] [--gen-share 0.5]
//                                                               [--generate on|off]
//   node tests/benchmark/semantic-goal/write-rare.mjs status    counts against the target (JSON); exit 0 while work is
//                                                               left, 3 when every rare type has its target or the
//                                                               candidates are used up
// A batch is resumable: rows.jsonl, prechecks.jsonl and written.jsonl are kept, every Qwen answer is cached by the
// SHA-256 of its prompt (the cache of local-wire-judge.mjs), and the judge never asks the store twice.
//
// Steps of a batch:
//   mine     candidates from the pool of train-by-judging.mjs (training side only: no eval/ or legacy/ text, see that
//            file) whose cue phrases (function words and discourse formulas only: CUES of train-by-judging.mjs plus
//            EXTRA_CUES below) name a rare type still under its target; round robin over those types, the rarest first;
//            at most --max-words words. Never taken again: a text of an earlier batch here or of train-by-judging.mjs,
//            or a text already judged in semantic-goal/train/ (by text).
//   generate (2026-12-08) synthetic candidates of generate-rare.mjs mixed in: the local Qwen writes a short dialogue
//            ending with a user turn that expresses the type in one of its wanted ways. They fill the types that have
//            ways (generate-rare.mjs WAYS) and whose mined candidates are used up or below need (left x YIELD < target -
//            count): up to --gen-share of the batch (default 0.5), and every slot the mined candidates cannot fill.
//            Near duplicates (of earlier generated turns and of train/ inputs) are dropped. They go through the same
//            steps below and are stored in semantic-goal/train/synthetic-qwen/ (written_by qwen-gen+qwen-write, column
//            generator: target type, way, seed and draws).
//   precheck Qwen yes/no, one short call per candidate: "does this turn contain a <type>?" (a fixed prefix with the
//            rare types, then the session and the input). Only YES rows go on.
//   write    Qwen writes the FULL goal circuits of the turn from scratch (every goal, not only the rare one): the 20
//            wire types, the rules of the form (judge-rules.md), the settled cases, the keys, the complete-wire rule
//            and the inferred marking of fix-rejected.mjs, the examples of write-goals.mjs formParts. Each circuit must
//            pass the schema check (checkCircuit), checkForm and checkComplete (fix-rejected.mjs allFindings); a turn
//            with failing circuits is sent back once with the findings; circuits still failing are dropped.
//   judge    local-wire-judge.mjs wires --completeness on (the judge rules at HEAD), every verdict in the store
//            webmeet-dataset/semantic-goal/verdicts/ (run <date>-train-rare-bNNNN).
//   store    storeBatch() of train-by-judging.mjs: accepted complete goals -> semantic-goal/train/<source>/
//            (written_by qwen-write, accepted_by the judge, complete=1 when every written goal was accepted).
// Engines (2026-12-08): the calls ask pworker's virtual models (tests/benchmark/llm-engine.mjs modelFor: pre-check sg-fast,
// write and generate sg-writer, the one retry after failed checks sg-writer-strong; x-pworker-task-kind precheck or
// goal-write). The engine that answered (x-pworker-upstream, kept in written.jsonl `engine` and in generator.engine) names
// the writer: qwen-write / qwen-gen+qwen-write for qwen as before, else e.g. devin-flash-write, copilot-gen+devin-swe2-write.
// Writer answers are read by goal-lines.mjs (strict JSON lines, or the lenient reading of an answer the Copilot CLI wrapped).
//   report   $SOP_NLU_RUNS/2026-12-08-train-rare/batches/bNNNN.json, progress.json, results.json.
// Local working files: $SOP_NLU_LOCAL_DATA/semantic-goal/train-rare/bNNNN/.
import {spawn} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {basename, dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {goalCore, goalSchemaChecked, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {messagesOf} from '../../../lib/goal-session.mjs'
import {RUNS} from '../../../lib/local-paths.mjs'
import {COMPLETE_RULE, INFERRED_RULE, TYPES, allFindings, llm} from './fix-rejected.mjs'
import {formParts} from './write-goals.mjs'
import {isPending, trainRows} from './train-rows.mjs'
import {CUES, JUDGE_LABELS, RARE, RARE_WORK, TARGET, batchName, checkWrittenBy, counts, storeBatch, work as JUDGING_WORK} from './train-by-judging.mjs'
import {SOURCE as GEN_SOURCE, WAYS, dedupper, generate} from './generate-rare.mjs'
import {readGoalLines} from './goal-lines.mjs'
import {QWEN, mergeEngines, writerOf} from '../llm-engine.mjs'

const here = dirname(fileURLToPath(import.meta.url))
export const report = join(RUNS, '2026-12-08-train-rare')
const WRITER = 'qwen-write'   // the local Qwen's name; a row written by another engine is named writerOf(engine, 'write')
/** written_by of a stored row: the engine(s) that wrote its goals (written.jsonl `engine`, none = qwen: qwen-write) and, for
 * a generated turn, the engine(s) that generated it first (generator.engine, none = qwen: qwen-gen+qwen-write). */
export function rareWrittenBy(row, writeEngine) {
  const w = writerOf(writeEngine ?? QWEN, 'write')
  return row.synthetic ? `${writerOf(row.generator?.engine ?? QWEN, 'gen')}+${w}` : w
}
const LLM_ENV = {SOP_LLM_URL: process.env.SOP_LLM_URL ?? 'http://127.0.0.1:18080/u/qwen', SOP_LLM_PURPOSE: process.env.SOP_LLM_PURPOSE ?? 'sop:semantic-train-rare',
  SOP_LLM_PRIORITY: process.env.SOP_LLM_PRIORITY ?? '50'}
Object.assign(process.env, LLM_ENV)   // this process's own calls (precheck, write) go through pworker too

const args = process.argv.slice(2), named = {}, words = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else words.push(args[i]) }
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const writeJsonl = (f, rows) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')) }
const writeJson = (f, o) => { mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, JSON.stringify(o, null, 1) + '\n') }
const readJson = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
const textKey = (context, input) => JSON.stringify([context ?? '', input])
const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t
async function pool(items, jobs, fn) {
  let next = 0
  await Promise.all(Array.from({length: jobs}, async () => { while (next < items.length) { const k = next++; await fn(items[k], k) } }))
}

// ---- mining: cue phrases of function words and discourse formulas only (never nouns or adjectives), added to CUES
export const EXTRA_CUES = {
  correction: /\b(?:no,? i meant|i meant to say|what i meant|or rather|i mean,|i should have said|not \w+ but)\b/iu,
  suggestion: /\b(?:maybe (?:you|we) (?:could|should|can)|perhaps (?:you|we)|we could|we should|shall we|could you maybe|try to|have you tried)\b/iu,
  commitment: /\b(?:let me|i can do|i'll do|i will do|i'll try|i will try|i'll get back|i'll let you know|i'll check)\b/iu,
  agreement: /\b(?:go ahead|yes,? (?:please|do|that)|ok(?:ay)?,? (?:do|let's|go|then)|me too|so do i|i do too|that's it)\b/iu,
  disagreement: /\b(?:not really|no,? (?:that|it|this|you|i)\b|that's not|that isn't|it isn't|it's not what|that doesn't|this doesn't|you didn't|but i (?:said|asked)|i didn't (?:say|ask|mean))/iu,
  acknowledgement: /^(?:ah|ahh|oh|hmm|i see|ok|okay|alright|right|got it)\b[.!,]?/iu,
  topic: /\b(?:on the other hand|changing the subject|one more thing|another thing|also,|next,|now,)\b/iu,
  declaration: /\b(?:i (?:hereby|now) |i'll (?:take|go with)|i (?:take|go with) (?:the|option|number))\b/iu,
  answer: /^(?:yes|no|yeah|nope|sure|the (?:first|second|third|last) one)\b/iu,
}
const cuesOfRow = r => {
  const t = r.input.replace(/[’‘]/gu, "'"), out = new Set(r.cues ?? [])
  for (const k of RARE) if (CUES[k]?.test(t) || EXTRA_CUES[k]?.test(t)) out.add(k)
  return [...out]
}

function takenKeys() {
  const taken = new Set()
  for (const dir of [JUDGING_WORK, RARE_WORK]) if (existsSync(dir))
    for (const d of readdirSync(dir).filter(d => /^b\d{4}$/u.test(d))) for (const r of jsonl(join(dir, d, 'rows.jsonl'))) taken.add(textKey(r.context, r.input))
  return taken
}
/** The free candidates by open type: {open: [type], byType: {type: [row]}}. */
export function candidates({maxWords = 80} = {}) {
  const c = counts(), open = RARE.filter(t => c.byType[t] < TARGET.perType).sort((a, b) => c.byType[a] - c.byType[b])
  const taken = takenKeys(), trained = new Set(trainRows().filter(r => !isPending(r)).map(r => (r.input ?? '').trim()))
  const byType = Object.fromEntries(open.map(t => [t, []]))
  for (const r of jsonl(join(JUDGING_WORK, 'pool.jsonl'))) {
    if (r.words > maxWords || taken.has(textKey(r.context, r.input)) || trained.has(r.input.trim())) continue
    for (const t of cuesOfRow(r)) if (byType[t]) byType[t].push(r)
  }
  return {counts: c, open, byType}
}
// the share of mined candidates of a type that ends as an accepted goal of that type (batches b0001-b0005: 42 of 160)
export const YIELD = 0.25
/** The types to generate for: open, with ways, and whose mined candidates are used up or below need. */
export function generationTypes({counts: c, open, byType}) {
  return open.filter(t => WAYS[t] && byType[t].length * YIELD < TARGET.perType - c.byType[t])
}
export async function select(n, size, maxWords, {genShare = 0.5, generateOn = true, qwen, call = null, jobs = 8, meta = {}} = {}) {
  const file = join(RARE_WORK, batchName(n), 'rows.jsonl')
  if (existsSync(file)) return jsonl(file)
  const cands = candidates({maxWords}), {open, byType} = cands
  const genTypes = generateOn ? generationTypes(cands) : []
  const minedFree = new Set(open.flatMap(t => byType[t].map(r => textKey(r.context, r.input)))).size
  const genCount = genTypes.length ? Math.min(size, Math.max(Math.round(size * genShare), size - minedFree)) : 0
  const queues = open.map(t => byType[t].map(r => ({...r, type: t})))
  const picked = [], used = new Set()
  for (let i = 0; picked.length < size - genCount && queues.some(q => q.length); i++) {
    const q = queues[i % queues.length]
    while (q.length) { const r = q.shift(), k = textKey(r.context, r.input); if (used.has(k)) continue; used.add(k); picked.push(r); break }
  }
  if (genCount) {
    // round robin over the generation types, the rarest first (open is sorted by count)
    const quota = Object.fromEntries(genTypes.map(t => [t, 0]))
    for (let i = 0; i < genCount; i++) quota[genTypes[i % genTypes.length]]++
    const existing = [...trainRows().map(r => r.input ?? ''), ...earlierGenerated().map(r => r.input)]
    const g = await generate(quota, {qwen, call, batch: batchName(n), jobs, pool, fresh: dedupper(existing)})
    meta.generate = {types: genTypes, quota, got: g.rows.length, ...g.stats}
    picked.push(...g.rows)
  }
  writeJsonl(file, picked)
  return picked
}
const earlierGenerated = () => !existsSync(RARE_WORK) ? [] : readdirSync(RARE_WORK).filter(d => /^b\d{4}$/u.test(d)).flatMap(d => jsonl(join(RARE_WORK, d, 'rows.jsonl')).filter(r => r.synthetic))

// ---- prompts
const RARE_TYPES = TYPES.split('\n').filter(l => RARE.some(t => l.startsWith(`| \`semantic-goal.${t}\``))).join('\n')
const sessionText = row => {
  const ms = messagesOf(row.context ?? '')
  return ms.length ? ms.map((m, i) => `[message ${i + 1}, ${m.role === 'request' ? 'user' : m.role === 'response' ? 'assistant reply (its end only)' : m.role}] ${clip(m.text, 3000)}`).join('\n') : '(none: the input is the first message)'
}
export const precheckPrompt = (row, type) => `You read one user turn of a chat session and say whether it contains a given kind of act. The kinds:
${RARE_TYPES}
A kind counts only when the user performs that act in the input itself, not when the input merely talks about it or quotes it.

SESSION. Earlier messages (context):
${sessionText(row)}

INPUT (the user's new message):
${clip(row.input, 3000)}

QUESTION. Does the INPUT contain a ${type} (semantic-goal.${type})? Answer with one word: YES or NO.
`
let writeHeadText
export function writeHead() {
  if (writeHeadText) return writeHeadText
  const {rules, settled, keys, shots} = formParts()
  writeHeadText = `You write the goal circuits of the semantic-goal layer: for the user's new message (input), read with the earlier messages of the session, one circuit for each thing the user stated or asked, in the input's order, under the RULES below. Write EVERY goal of the input, not only one kind.
${COMPLETE_RULE}
${INFERRED_RULE}
Below: the RULES of the form, the SETTLED CASES, the 20 WIRE TYPES (the only types allowed: semantic-goal.<type>), the KEYS of the schema in their required order, EXAMPLES of correct circuits, then the session and the input.

RULES:
${rules}
SETTLED CASES:
${settled}

WIRE TYPES:
${TYPES}

KEYS (in order): ${keys.join(' ')}

FORM. One wire per line: @<id> semantic-goal.<type> key=value … Keys of a wire in the order of KEYS. Every value is one word (base form, corrected spelling) in double quotes, a whole number, an atom, or a $reference to a wire of the same circuit; an attachment's text is copied exactly from the input. The goal wire is first, then its things, then copies of the goals it names in given/depends (copies have no given/depends of their own). Every wire is reached from the goal. A plural noun keeps its number: quantity=several (or the number). Do not invent content that is not in the session.

EXAMPLES (JSON: context, input, goals):
${shots.map(x => JSON.stringify(x)).join('\n')}
`
  return writeHeadText
}
export const writePrompt = (row, type, retry = null) => writeHead() + `
SESSION. Earlier messages (context):
${sessionText(row)}

INPUT (the user's new message):
${clip(row.input, 4000)}

A first reading suggests that the input may hold a ${type} (semantic-goal.${type}); write it only if it is truly there, with the right type for every goal.${retry ? `

YOUR EARLIER ANSWER had circuits that fail the checker. The earlier circuits and the checker's findings ({code, wire, key, value}):
${retry.map(x => `--- goal ${x.k + 1}\n${x.sop}\nfindings: ${JSON.stringify(x.findings)}`).join('\n')}
Write ALL the goals again, with the findings fixed.` : ''}

Answer with JSON lines only, one per goal in the input's order, nothing else (no prose, no code fences):
{"goal": <number>, "circuit": "<the circuit, wires joined by \\n>"}
`
/** Mechanical clean-up of a written circuit, no change of content: a wire line repeated exactly (a copy written twice)
 * is kept once, and the keys of each wire are put in the schema's order (stable: repeated keys keep their order). A
 * line that does not tokenise back to itself is left as it is. */
export function normalise(sop) {
  const seen = new Set(), out = []
  for (const line of sop.split('\n').map(l => l.trim()).filter(Boolean)) {
    if (seen.has(line)) continue
    seen.add(line)
    const m = /^(@\S+)\s+(\S+)((?:\s+\S+?=(?:"(?:[^"\\]|\\.)*"|\S+))*)$/u.exec(line)
    const order = m && goalSchemaChecked.types[m[2]]?.order
    if (!order) { out.push(line); continue }
    const slots = [...m[3].matchAll(/\s+(\S+?)=("(?:[^"\\]|\\.)*"|\S+)/gu)].map((x, i) => ({k: x[1], t: `${x[1]}=${x[2]}`, i}))
    const pos = k => { const p = order.indexOf(k); return p < 0 ? order.length : p }
    slots.sort((a, b) => pos(a.k) - pos(b.k) || a.i - b.i)
    out.push([m[1], m[2], ...slots.map(x => x.t)].join(' '))
  }
  return out.join('\n')
}
/** The circuits of a writer's answer (goal-lines.mjs: one JSON object a line, or the lenient reading of an answer wrapped
 * by the Copilot CLI), normalised. */
export const parseGoals = answer => readGoalLines(answer).map(x => normalise(x.circuit))

// ---- a batch
function run(argv, {logFile, env = {}} = {}) {
  return new Promise((ok, no) => {
    const child = spawn(process.execPath, ['--max-old-space-size=6000', ...argv], {stdio: ['ignore', 'pipe', 'pipe'], env: {...process.env, ...env}})
    let out = ''
    const append = d => { out += d; if (logFile) writeFileSync(logFile, d, {flag: 'a'}) }
    child.stdout.on('data', append); child.stderr.on('data', append)
    child.on('exit', code => code === 0 ? ok(out) : no(Error(`${basename(argv[0])} ${argv[1] ?? ''} ended with ${code}${logFile ? '; see ' + logFile : ''}`)))
  })
}

async function batch(n) {
  const size = Number(named.size ?? 40), jobs = Number(named.jobs ?? 8), maxWords = Number(named['max-words'] ?? 80)
  const genShare = Number(named['gen-share'] ?? 0.5), generateOn = (named.generate ?? 'on') !== 'off'
  const name = batchName(n), dir = join(RARE_WORK, name), logs = join(dir, 'logs')
  mkdirSync(logs, {recursive: true})
  const metaFile = join(dir, 'meta.json'), meta = readJson(metaFile) ?? {batch: n, started: new Date().toISOString(), run: `${new Date().toISOString().slice(0, 10)}-train-rare-${name}`}
  writeJson(metaFile, meta)
  const {qwen, call} = llm({maxUsd: 0})
  const rows = await select(n, size, maxWords, {genShare, generateOn, qwen, call, jobs, meta})
  writeJson(metaFile, meta)
  const tally = list => list.reduce((o, r) => (o[r.type] = (o[r.type] ?? 0) + 1, o), {})
  log(`${name}: ${rows.length} candidates, mined ${JSON.stringify(tally(rows.filter(r => !r.synthetic)))}, generated ${JSON.stringify(tally(rows.filter(r => r.synthetic)))}; run ${meta.run}`)
  if (!rows.length) { meta.empty = true; meta.finished = new Date().toISOString(); writeJson(metaFile, meta); writeJson(join(report, 'batches', name + '.json'), {...meta, rowsSelected: 0}); progress(); return meta }
  // precheck
  const preFile = join(dir, 'prechecks.jsonl')
  if (!existsSync(preFile)) {
    const t0 = Date.now(), out = []
    await pool(rows, jobs, async r => {
      const a = await qwen(precheckPrompt(r, r.type), 5, 'precheck')
      out.push({context: r.context, input: r.input, type: r.type, answer: a, yes: /^\s*yes\b/iu.test(a ?? '')})
    })
    writeJsonl(preFile, out)
    meta.precheck = {seconds: +((Date.now() - t0) / 1000).toFixed(1)}
  }
  const pre = new Map(jsonl(preFile).map(p => [textKey(p.context, p.input), p]))
  const byType = {}
  for (const r of rows) { const p = pre.get(textKey(r.context, r.input)); byType[r.type] ??= {candidates: 0, yes: 0}; byType[r.type].candidates++; if (p?.yes) byType[r.type].yes++ }
  const gen = rows.filter(r => r.synthetic)
  meta.precheck = {...meta.precheck, candidates: rows.length, yes: [...pre.values()].filter(p => p.yes).length, byType,
    generated: {candidates: gen.length, yes: gen.filter(r => pre.get(textKey(r.context, r.input))?.yes).length}}
  writeJson(metaFile, meta)
  log(`${name} precheck: ${JSON.stringify(meta.precheck)}`)
  // write (full goals of the turn), schema/form/completeness checks, one rewrite with the findings
  const writtenFile = join(dir, 'written.jsonl')
  if (!existsSync(writtenFile)) {
    const t0 = Date.now(), out = []
    const c = {rows: 0, noAnswer: 0, goals: 0, retried: 0, passed: 0, dropped: 0, findings: {}, byEngine: {}}
    await pool(rows.filter(r => pre.get(textKey(r.context, r.input))?.yes), jobs, async r => {
      c.rows++
      // engine: the engine whose answer gave the goals (pworker's x-pworker-upstream; qwen without pworker)
      const first = await call(writePrompt(r, r.type), {maxTokens: 4000, kind: 'goal-write'})
      let goals = parseGoals(first?.content), engine = first?.engine ?? QWEN
      if (!goals.length) { c.noAnswer++; return }
      let bad = goals.map((sop, k) => ({k, sop, findings: allFindings(sop)})).filter(x => x.findings.length)
      if (bad.length) {
        c.retried++
        const second = await call(writePrompt(r, r.type, bad), {maxTokens: 4000, kind: 'goal-write', role: 'writer-retry'})   // sg-writer-strong
        const again = parseGoals(second?.content)
        if (again.length) { goals = again; engine = second.engine }
      }
      c.byEngine[engine] = (c.byEngine[engine] ?? 0) + 1
      const seen = new Set(), ok = [], dropped = []
      for (const sop of goals) {
        c.goals++
        const findings = allFindings(sop)
        if (findings.length) { c.dropped++; dropped.push({sop, findings}); for (const f of findings) c.findings[f.code] = (c.findings[f.code] ?? 0) + 1; continue }
        let core; try { core = goalCore(sop) } catch { c.dropped++; continue }
        if (seen.has(core)) continue
        seen.add(core); ok.push(sop); c.passed++
      }
      if (ok.length) out.push({context: r.context ?? '', input: r.input, goals: ok, type: r.type, written: goals.length, dropped, engine})
    })
    writeJsonl(writtenFile, out)
    meta.write = {...c, seconds: +((Date.now() - t0) / 1000).toFixed(1)}
    writeJson(metaFile, meta)
    log(`${name} write: ${JSON.stringify(meta.write)}`)
  }
  const written = jsonl(writtenFile)
  // judge wire by wire (the judge rules at HEAD, completeness on)
  if (written.length) {
    const judgeIn = join(dir, 'judge-goals.jsonl'), t0 = Date.now()
    writeJsonl(judgeIn, written.map(w => ({context: w.context, input: w.input, goals: w.goals})))
    const o = await run([join(here, 'local-wire-judge.mjs'), 'wires', judgeIn, meta.run, '--completeness', 'on', '--source', `${WRITER} train-rare ${name}`, '--jobs', String(jobs)],
      {logFile: join(logs, 'qwen-wires.log'), env: LLM_ENV})
    meta.qwen = {wiresSeconds: +((Date.now() - t0) / 1000).toFixed(1), wires: /wires: .*/u.exec(o)?.[0] ?? null}
    writeJson(metaFile, meta)
    log(`${name} judge: ${JSON.stringify(meta.qwen)}`)
  }
  // store: a goal counts as written only when it passed the checks; complete=1 needs every written goal accepted
  const byKey = new Map(rows.map(r => [textKey(r.context, r.input), r]))
  // incomplete: a written goal failed the checks, so the stored goals are not the whole reading (complete=0)
  const baseline = written.map(w => ({context: w.context, input: w.input, goals: w.goals, decisions: [], pieces: [], incomplete: w.written > w.goals.length}))
  // generated rows: written_by qwen-gen+qwen-write (the engines that answered: rareWrittenBy), and the generator's metadata in
  // the column `generator` (checkWrittenBy is imported so that a storeBatch older than per-row writers fails at load instead
  // of storing the function's text, b0007)
  const writeEngine = new Map(written.map(w => [textKey(w.context, w.input), mergeEngines(w.engine ?? QWEN)]))
  const stored = storeBatch(n, written.map(w => byKey.get(textKey(w.context, w.input))).filter(Boolean), baseline, meta,
    {fixFile: join(dir, 'no-fixes.jsonl'), labels: JUDGE_LABELS, writtenBy: row => checkWrittenBy(rareWrittenBy(row, writeEngine.get(textKey(row.context, row.input)))),
      extra: row => row.synthetic ? {generator: JSON.stringify(row.generator)} : {}, metaFile, reportDir: report, onProgress: progress})
  const rareAccepted = Object.fromEntries(RARE.map(t => [t, stored.store?.byType?.[t]?.accepted ?? 0]).filter(([, v]) => v))
  meta.rare = {accepted: rareAccepted, total: Object.values(rareAccepted).reduce((s, v) => s + v, 0)}
  if (gen.length) meta.rare.generated = generatedAccepted(new Set(gen.map(r => r.source_id)), gen.length)
  writeJson(metaFile, meta)
  writeJson(join(report, 'batches', name + '.json'), {...meta, rowsSelected: rows.length})
  progress()
  log(`${name} rare accepted: ${JSON.stringify(meta.rare)}`)
  return meta
}

/** What the generated rows of a batch gave: rows stored, accepted goals by type, rows whose target type was accepted. */
function generatedAccepted(ids, candidates) {
  const head = sop => { try { return parseGoalCircuit(sop)[0]?.type.replace('semantic-goal.', '') ?? '?' } catch { return '?' } }
  const rows = trainRows().filter(r => ids.has(r.source_id) && r.file.includes(`/${GEN_SOURCE}/`))
  const goals = {}, rare = {}
  let targetHit = 0
  for (const r of rows) {
    const types = r.goals.map(head), target = JSON.parse(r.generator || '{}').type
    for (const t of types) { goals[t] = (goals[t] ?? 0) + 1; if (RARE.includes(t)) rare[t] = (rare[t] ?? 0) + 1 }
    if (types.includes(target)) targetHit++
  }
  return {candidates, rowsStored: rows.length, rowsWithTarget: targetHit, rare, rareTotal: Object.values(rare).reduce((s, v) => s + v, 0), goals}
}

export function progress() {
  const {counts: c, open, byType} = candidates({maxWords: Number(named['max-words'] ?? 80)})
  const dir = join(report, 'batches')
  const batches = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => readJson(join(dir, f))) : []
  const left = Object.fromEntries(open.map(t => [t, byType[t].length]))
  const genTypes = (named.generate ?? 'on') !== 'off' ? generationTypes({counts: c, open, byType}) : []
  const p = {updated: new Date().toISOString(), target: TARGET.perType, byType: c.byType, typesUnderTarget: open, candidatesLeft: left, generationTypes: genTypes,
    batches: batches.length, rareAccepted: batches.reduce((s, b) => s + (b.rare?.total ?? 0), 0),
    rareAcceptedGenerated: batches.reduce((s, b) => s + (b.rare?.generated?.rareTotal ?? 0), 0),
    done: !open.length, candidatesUsedUp: open.every(t => !byType[t].length) && !genTypes.length}
  writeJson(join(report, 'progress.json'), p)
  writeJson(join(report, 'results.json'), {progress: p, batches: batches.map(b => ({batch: b.batch, run: b.run, started: b.started, finished: b.finished,
    rowsSelected: b.rowsSelected, generate: b.generate, precheck: b.precheck, write: b.write, qwen: b.qwen, store: b.store, rare: b.rare}))})
  return p
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const step = words[0]
  if (step === 'batch') await batch(Number(words[1]))
  else if (step === 'status') { const p = progress(); console.log(JSON.stringify(p)); process.exit(p.done || p.candidatesUsedUp ? 3 : 0) }
  else { console.error('Usage: write-rare.mjs batch <N> [--size 40] [--jobs 8] [--max-words 80] [--gen-share 0.5] [--generate on|off] | status'); process.exit(2) }
}
