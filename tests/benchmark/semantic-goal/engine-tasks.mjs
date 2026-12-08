// Where can the subscription engines (GitHub Copilot CLI, devin CLI) take semantic-goal work off the local Qwen, task by
// task (owner 2026-12-08: keep the GPU free for training)? Each task gets the same inputs the loops give Qwen today, and
// each engine's answers are scored against a reference. An evaluation tool: nothing goes to the dataset or to the main
// verdict store; every answer stays in the output folder.
//   node tests/benchmark/semantic-goal/engine-tasks.mjs <task> <engine ...> [--n 20] [--jobs 4] [--batch k] [--tag t] [--max-usd 3]
//   node tests/benchmark/semantic-goal/engine-tasks.mjs score [<task>]          the tables of every run
// Engines: qwen (the local Qwen through the live pworker http://127.0.0.1:18080/u/qwen, purpose test:engine-tasks, priority
// 40), copilot (Copilot CLI, auto model), devin-<alias> (devin CLI models, see the config of the private pworker below),
// deepseek (deepseek-v4-1-flash-1017 low through Vibe, as local-wire-judge.mjs --engine deepseek; the reference of `ask`).
// The CLI engines go through a private pworker instance on http://127.0.0.1:18086 (home
// $SOP_NLU_LOCAL_DATA/semantic-goal/engine-tasks/pworker-home, cli upstreams only: copilot -p with no tools; devin
// --permission-mode normal from the workspace; stdin closed), response cache off, so every call is timed.
// Tasks (inputs and truth):
//   goal   the wire judge's prompt (local-wire-judge.mjs, completeness on, up to 6 goals of a row a call) on the calibration
//          items of engine-screen.mjs (calib-<n>-keys.json, truth-dump.jsonl); scored as engine-screen.mjs scores.
//   refs   the loop's blind reference question (flow/packs.mjs where: same, sentence, message, outside, none) on the
//          reference entries of the train-data audit (train-audit/refs-all.jsonl), mapped to the label classes (same; sentence,
//          message, outside -> outside; none). Truth: the label where DeepSeek's blind answer agreed with it ("agreed" set),
//          and agreement with the label on every entry. --batch k: k questions in one call (pworker's compact lines format).
//   write  write-rare.mjs's writer prompt (the full goals of a turn, one retry with the checker's findings, normalise) on
//          20 rare-loop rows (train-rare b0069-b0070, precheck yes; Qwen's circuits are those of the loop) and on long
//          turns (--set long: the train-by-judging pool, 120-250 words; Qwen is asked here, the type hint left out).
//          Scored: goals that pass the schema/form/completeness checks (allFindings), then DeepSeek's wire-by-wire verdict on
//          the passing goals (local-wire-judge.mjs --engine deepseek, store SEMANTIC_GOAL_JUDGED = <out>/verdicts).
//   ask    20 single ask prompts of train-ask (taken from the live pworker's request log, with Qwen's answer there);
//          reference: DeepSeek's answer to the same prompt; agreement per question.
// Output: $SOP_NLU_LOCAL_DATA/semantic-goal/engine-tasks/<task>/<engine>[-b<k>]-j<jobs>[-<tag>].jsonl (+ .summary.json).
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'
import {parseGoalCircuit, goalCore} from '../../../lib/semantic-goal.mjs'
import {piecesOf} from '../../../strategies/goal-rules/pieces.mjs'
import {LINES_RULE, parseLines} from '../../../../external/Ploinky-Worker/lib/item-batch.mjs'
import {httpFetch} from '../../../../external/Ploinky-Worker/lib/http-fetch.mjs' // no fixed 300 s header timeout (Qwen requests wait in pworker's queue)

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [task, ...engines] = files
const OUT = join(LOCAL_DATA, 'semantic-goal/engine-tasks'), SCREEN = join(LOCAL_DATA, 'semantic-goal/engine-screen')
const N = Number(named.n ?? 20), JOBS = Number(named.jobs ?? 4), BATCH = Number(named.batch ?? 1), MAX_USD = Number(named['max-usd'] ?? 3)
const PW = 'http://127.0.0.1:18086', QWEN = 'http://127.0.0.1:18080/u/qwen'
const lines = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const sha = t => createHash('sha256').update(t).digest('hex')
const pct = x => x == null ? '-' : Math.round(x * 100) + '%'
mkdirSync(OUT, {recursive: true})

// ---- engines
const spentFile = join(OUT, 'deepseek-spent.json')
const dsSpent = () => existsSync(spentFile) ? JSON.parse(readFileSync(spentFile, 'utf8')).usd : 0
let llmMod = null
/** One call: {status, text, seconds, usage: {in, out, cached}, usd, credits, premium} */
async function call(engine, prompt, {maxTokens = 1200} = {}) {
  const t0 = Date.now()
  if (engine === 'deepseek') {
    if (dsSpent() >= MAX_USD) return {status: 'cap', text: null, seconds: 0}
    llmMod ??= await import('./fix-rejected.mjs')
    const {deepseek, spent} = llmMod.llm({maxUsd: MAX_USD})
    const text = await deepseek(prompt)
    const prev = existsSync(spentFile) ? JSON.parse(readFileSync(spentFile, 'utf8')) : {usd: 0, calls: 0, input: 0, cached: 0, output: 0}
    writeFileSync(spentFile, JSON.stringify({usd: +(prev.usd + spent.usd).toFixed(4), calls: prev.calls + spent.calls, input: prev.input + spent.input, cached: prev.cached + spent.cached, output: prev.output + spent.output}) + '\n')
    return {status: text == null ? 'failed' : 200, text, seconds: (Date.now() - t0) / 1000, usd: spent.usd, usage: {in: spent.input, out: spent.output, cached: spent.cached}}
  }
  const url = engine === 'qwen' ? QWEN : `${PW}/u/${engine}`
  const headers = {'content-type': 'application/json', 'x-pworker-purpose': 'test:engine-tasks', 'x-pworker-priority': '40', 'x-pworker-cache': 'off', 'x-client-name': 'engine-tasks'}
  let status = 0, j = null, res = null
  try {
    res = await (engine === 'qwen' ? httpFetch : fetch)(`${url}/v1/chat/completions`, {method: 'POST', headers, body: JSON.stringify({model: 'qwen4-35b-a3b', messages: [{role: 'user', content: prompt}], temperature: 0, reasoning_effort: 'none', max_tokens: maxTokens}), signal: AbortSignal.timeout(engine === 'qwen' ? 3_600_000 : 900_000)})
    status = res.status
    j = await res.json().catch(() => null)
  } catch (e) { status = e.name === 'TimeoutError' ? 'timeout' : 'error' }
  const c = j?.choices?.[0], u = j?.usage
  const text = status === 200 && c?.finish_reason === 'stop' ? c.message.content : null
  return {status: status === 200 && text == null ? `finish:${c?.finish_reason}` : status, text, error: text == null ? (j?.error?.message ?? null) : null, seconds: (Date.now() - t0) / 1000,
    usage: u ? {in: u.prompt_tokens ?? 0, out: u.completion_tokens ?? 0, cached: u.prompt_tokens_details?.cached_tokens ?? 0} : null,
    usd: u?.cost ?? null, credits: j?.x_cli?.credits ?? (Number(res?.headers?.get('x-credit-cost')) || null), premium: j?.x_cli?.premium_requests ?? null,
    toolCalls: Number(res?.headers?.get('x-pworker-cli-tool-calls') ?? 0) || 0}
}
async function pool(items, jobs, fn) {
  let next = 0
  await Promise.all(Array.from({length: Math.min(jobs, items.length)}, async () => { while (next < items.length) { const k = next++; await fn(items[k], k) } }))
}
/** Runs `units` ({prompt, maxTokens, ...}) on one engine; appends {unit index, answer, timing} lines; -> [{...unit, r}] */
async function runEngine(engine, units, file, {jobs = JOBS} = {}) {
  writeFileSync(file, '')
  const s = {engine, task, calls: 0, status: {}, seconds: 0, usd: 0, credits: 0, premium: 0, in: 0, out: 0, cached: 0, toolCalls: 0, started: Date.now(), jobs, batch: BATCH}
  const out = []
  let wall429 = 0, stopped = null
  await pool(units, jobs, async (u, k) => {
    if (stopped) return
    const r = await call(engine, u.prompt, {maxTokens: u.maxTokens})
    s.calls++; s.status[r.status] = (s.status[r.status] ?? 0) + 1; s.seconds += r.seconds
    s.usd += r.usd ?? 0; s.credits += r.credits ?? 0; s.premium += r.premium ?? 0; s.toolCalls += r.toolCalls ?? 0
    if (r.usage) { s.in += r.usage.in; s.out += r.usage.out; s.cached += r.usage.cached }
    if (r.status === 429) { if (++wall429 >= 3) stopped = 'rate-limit wall (3 refusals in a row)' } else wall429 = 0
    out[k] = {...u, r}
    appendFileSync(file, JSON.stringify({k, engine, status: r.status, seconds: r.seconds, usage: r.usage, usd: r.usd, credits: r.credits, error: r.error ?? null, answer: r.text, meta: u.meta ?? null}) + '\n')
  })
  s.wall = (Date.now() - s.started) / 1000; s.stopped = stopped
  return {s, out: out.filter(Boolean)}
}
const fileOf = (engine, extra = '') => { const dir = join(OUT, task); mkdirSync(dir, {recursive: true}); return join(dir, `${engine}${BATCH > 1 ? '-b' + BATCH : ''}-j${JOBS}${named.tag ? '-' + named.tag : ''}${extra}.jsonl`) }
const saveSummary = (file, s) => writeFileSync(file.replace(/\.jsonl$/u, '.summary.json'), JSON.stringify(s, null, 1) + '\n')
const say = (s, extra) => console.log(`${s.engine} ${task}: ${extra}; ${s.calls} calls ${JSON.stringify(s.status)}; ${(s.seconds / Math.max(1, s.calls)).toFixed(1)} s a call; wall ${s.wall.toFixed(0)} s; jobs ${s.jobs}; usd ${s.usd.toFixed(4)} credits ${s.credits.toFixed(3)} premium ${s.premium}${s.stopped ? '; STOPPED ' + s.stopped : ''}`)

/** The prompt builders of local-wire-judge.mjs (its text before the line that reads the input file), as engine-screen.mjs takes them. */
async function borrow(file, marker, exports, argv) {
  const src = readFileSync(join(here, file), 'utf8'), cut = src.indexOf(marker)
  if (cut < 0) throw new Error(`${file}: the line "${marker}" was not found`)
  const body = src.slice(0, cut).replace(/from '(\.\.?\/[^']+)'/gu, (all, spec) => `from '${new URL(spec, pathToFileURL(join(here, file))).href}'`)
  const text = body + `\nexport {${exports.join(', ')}}\n`
  const libDir = join(OUT, '.lib'); mkdirSync(libDir, {recursive: true})
  const out = join(libDir, file.replace(/\.mjs$/u, '') + '-' + sha(text).slice(0, 12) + '.mjs')
  if (!existsSync(out)) writeFileSync(out, text)
  const saved = process.argv
  process.argv = [saved[0], join(here, file), ...argv]
  try { return await import(pathToFileURL(out).href) } finally { process.argv = saved }
}

// ---- goal: the calibration items of engine-screen.mjs
const gkey = g => JSON.stringify([g.context ?? '', g.input, g.sop])
function scoreGoals(verdicts, truth) {
  let tp = 0, fp = 0, fn = 0, tn = 0, none = 0
  for (const v of verdicts) {
    const t = truth.get(gkey(v))?.truth
    if (t !== 'wrong' && t !== 'fine') continue
    if (v.verdict !== 'accepted' && v.verdict !== 'rejected') { none++; continue }
    const w = v.verdict === 'rejected'
    if (t === 'wrong') w ? tp++ : fn++; else w ? fp++ : tn++
  }
  const n = tp + fp + fn + tn
  return {n, none, tp, fp, fn, tn, agreement: n ? (tp + tn) / n : null, precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null}
}
async function goalTask() {
  const W = await borrow('local-wire-judge.mjs', 'const rows = readFileSync(resolve(inFile)', ['wirePrompt', 'readWires', 'ownIds', 'RULES_NAME', 'PER_CALL'], ['--completeness', 'on'])
  const {goalRecord} = await import('./judged-store.mjs')
  const truth = new Map(lines(join(SCREEN, 'truth-dump.jsonl')).map(g => [gkey(g), g]))
  const keys = JSON.parse(readFileSync(join(SCREEN, `calib-${N}-keys.json`), 'utf8'))
  const byRow = new Map()
  for (const [context, input, sop] of keys) { const rk = JSON.stringify([context, input]); if (!byRow.has(rk)) byRow.set(rk, {row: {context, input}, goals: []}); byRow.get(rk).goals.push(sop) }
  const units = []
  for (const {row, goals} of byRow.values()) {
    const todo = []
    for (const goal of goals) { let wires; try { wires = parseGoalCircuit(goal) } catch { wires = [] } const ids = W.ownIds(wires); if (ids.length) todo.push({goal, ids}) }
    for (let k = 0; k < todo.length; k += W.PER_CALL) { const batch = todo.slice(k, k + W.PER_CALL); units.push({prompt: W.wirePrompt(row, batch), maxTokens: 1200, row, batch}) }
  }
  for (const engine of engines) {
    const file = fileOf(engine), {s, out} = await runEngine(engine, units, file)
    const verdicts = out.flatMap(u => W.readWires(u.r.text, u.batch).map((v, k) => {
      const rec = goalRecord({context: u.row.context, input: u.row.input, goal: u.batch[k].goal, ...v}, {rules: W.RULES_NAME, date: '', run: 'engine-tasks', source: 'engine-tasks', judge: engine})
      return {context: rec.context, input: rec.input, sop: rec.sop, verdict: u.r.text == null ? null : rec.verdict}
    }))
    writeFileSync(file.replace(/\.jsonl$/u, '.verdicts.jsonl'), verdicts.map(v => JSON.stringify(v)).join('\n') + '\n')
    s.goals = verdicts.length; s.score = scoreGoals(verdicts, truth); saveSummary(file, s)
    say(s, `${s.score.n} scored, ${s.score.none} without verdict, agreement ${pct(s.score.agreement)}, P ${pct(s.score.precision)} R ${pct(s.score.recall)}`)
  }
}

// ---- refs: the audit's reference entries, the loop's blind `where` question
const CLASS = {same: 'same', sentence: 'outside', message: 'outside', outside: 'outside', none: 'none'}
async function refsItems() {
  const P = await import('./flow/packs.mjs')
  const all = lines(join(LOCAL_DATA, 'semantic-goal/train-audit/refs-all.jsonl'))
  const items = []
  for (const e of all) {
    const pieces = piecesOf(e.input).filter(p => !p.attachment).map(p => p.text)
    if (!pieces.includes(e.entry.piece) || !e.entry.word) continue
    const row = {context: e.context, input: e.input, pieces}, d = {kind: e.entry.kind, word: e.entry.word, piece: e.entry.piece}
    items.push({id: 'r' + sha(JSON.stringify([e.context, e.input, d])).slice(0, 8), item: P.whereItem(row, d), label: e.entry.refers, agreed: e.agrees === true, route: e.route, word: d.word, piece: d.piece})
  }
  items.sort((a, b) => a.id < b.id ? -1 : 1)
  return {P, items: items.slice(0, N)}
}
async function refsTask() {
  const {P, items} = await refsItems()
  const units = []
  if (BATCH <= 1) for (const it of items) units.push({prompt: P.PREFIX.where + it.item + P.QUESTION.where, maxTokens: 200, items: [it]})
  else for (let k = 0; k < items.length; k += BATCH) {
    const group = items.slice(k, k + BATCH)
    units.push({prompt: P.PREFIX.where + P.QUESTION.where + '\n' + LINES_RULE + '\nRequests:\n' + JSON.stringify(group.map(it => ({id: it.id, input: it.item}))), maxTokens: 120 * group.length, items: group})
  }
  for (const engine of engines) {
    const file = fileOf(engine), {s, out} = await runEngine(engine, units, file)
    const answers = []
    for (const u of out) {
      if (u.items.length === 1 && BATCH <= 1) { answers.push({...u.items[0], answer: u.r.text, parsed: u.r.text == null ? null : P.parseWhere(u.r.text)}); continue }
      const got = u.r.text == null ? null : parseLines(u.r.text, u.items.map(i => i.id))
      for (const it of u.items) { const a = got?.results?.get(it.id); const txt = a == null ? null : typeof a === 'string' ? a : JSON.stringify(a); answers.push({...it, answer: txt, parsed: txt == null ? null : P.parseWhere(txt)}) }
    }
    const sc = scoreRefs(answers)
    writeFileSync(file.replace(/\.jsonl$/u, '.answers.jsonl'), answers.map(a => JSON.stringify({id: a.id, route: a.route, word: a.word, label: a.label, agreed: a.agreed, answer: a.answer, where: a.parsed?.where ?? null, means: a.parsed?.means ?? null})).join('\n') + '\n')
    s.items = answers.length; s.score = sc; saveSummary(file, s)
    say(s, `${sc.n} items, ${sc.none} unparsed; label ${pct(sc.label)}; agreed-set ${pct(sc.agreedSet)} (${sc.nAgreed})`)
  }
}
function scoreRefs(answers) {
  let n = 0, none = 0, ok = 0, nA = 0, okA = 0
  for (const a of answers) {
    n++
    const c = a.parsed ? CLASS[a.parsed.where] : null
    if (!c) { none++; if (a.agreed) nA++; continue }
    if (c === a.label) ok++
    if (a.agreed) { nA++; if (c === a.label) okA++ }
  }
  return {n, none, label: n ? ok / n : null, nAgreed: nA, agreedSet: nA ? okA / nA : null}
}

// ---- ask: single train-ask prompts from the live pworker's request log
function askItems() {
  const dir = '/home/salboaie/work/sopworlds/.pworker-home/audit', seen = new Map()
  for (const f of readdirSync(dir).filter(f => f.endsWith('.jsonl')).sort()) {
    for (const l of readFileSync(join(dir, f), 'utf8').split('\n')) {
      if (!l.includes('sop:semantic-train-ask')) continue
      let r; try { r = JSON.parse(l) } catch { continue }
      if (r.purpose !== 'sop:semantic-train-ask' || r.status !== 200) continue
      const p = (r.request?.messages ?? []).map(m => m.content).join('\n')
      if (!p.includes('QUESTIONS (') || p.includes('[{"id":')) continue
      const ans = typeof r.response === 'string' ? r.response : r.response?.text ?? r.response?.content ?? ''
      seen.set(sha(p), {id: sha(p).slice(0, 10), prompt: p, qwen: ans, questions: Number(/QUESTIONS \((\d+)\)/u.exec(p)?.[1] ?? 0)})
    }
  }
  return [...seen.values()].sort((a, b) => a.id < b.id ? -1 : 1).slice(0, N)
}
const askParts = t => t == null ? null : t.replace(/<think>[\s\S]*?<\/think>/gu, '').trim().split('\n').map(x => x.trim()).filter(Boolean).at(-1)?.split('|').map(x => x.trim().toLowerCase().replace(/[.;]$/u, '')) ?? null
async function askTask() {
  const items = askItems()
  writeFileSync(join(OUT, 'ask-items.jsonl'), items.map(i => JSON.stringify(i)).join('\n') + '\n')
  const ref = new Map(lines(join(OUT, 'ask', 'deepseek-j3.jsonl')).map(l => [l.meta.id, askParts(l.answer)]))
  for (const engine of engines) {
    const units = engine === 'qwen-log' ? null : items.map(i => ({prompt: i.prompt, maxTokens: 200, meta: {id: i.id}}))
    let s, out
    if (engine === 'qwen-log') { s = {engine, task, calls: 0, status: {}, seconds: 0, usd: 0, credits: 0, premium: 0, wall: 0, jobs: 0}; out = items.map(i => ({meta: {id: i.id}, r: {text: i.qwen}})) }
    else ({s, out} = await runEngine(engine, units, fileOf(engine)))
    let q = 0, agree = 0, items0 = 0, itemsAll = 0, bad = 0
    for (const u of out) {
      const mine = askParts(u.r.text), theirs = ref.get(u.meta.id), it = items.find(i => i.id === u.meta.id)
      if (!theirs || theirs.length !== it.questions) continue
      items0++; q += it.questions
      if (!mine || mine.length !== it.questions) { bad++; continue }
      const same = mine.filter((x, k) => x === theirs[k]).length
      agree += same; if (same === it.questions) itemsAll++
    }
    s.score = {items: items0, questions: q, agreeQuestions: q ? agree / q : null, itemsAllSame: items0 ? itemsAll / items0 : null, badFormat: bad}
    if (engine !== 'qwen-log') saveSummary(fileOf(engine), s); else writeFileSync(join(OUT, 'ask', 'qwen-log.summary.json'), JSON.stringify(s, null, 1) + '\n')
    say(s, `vs DeepSeek: ${pct(s.score.agreeQuestions)} of ${q} questions, ${pct(s.score.itemsAllSame)} of ${items0} prompts all same, ${bad} bad format`)
  }
}

// ---- write: the rare loop's writer
async function writeRows(set) {
  if (set === 'long') {
    const pool = lines(join(LOCAL_DATA, 'semantic-goal/train-by-judging/pool.jsonl')).filter(r => r.words >= 120 && r.words <= 250 && !/```/u.test(r.input))
    return pool.sort((a, b) => sha(a.source_id) < sha(b.source_id) ? -1 : 1).slice(0, N).map(r => ({context: r.context ?? '', input: r.input, type: null, qwen: null}))
  }
  const out = []
  for (const b of ['b0070', 'b0069', 'b0068']) {
    const dir = join(LOCAL_DATA, 'semantic-goal/train-rare', b)
    const yes = new Map(lines(join(dir, 'prechecks.jsonl')).filter(p => p.yes).map(p => [JSON.stringify([p.context ?? '', p.input]), p]))
    const written = new Map(lines(join(dir, 'written.jsonl')).map(w => [JSON.stringify([w.context ?? '', w.input]), w]))
    for (const r of lines(join(dir, 'rows.jsonl'))) {
      const k = JSON.stringify([r.context ?? '', r.input])
      if (!yes.has(k)) continue
      const w = written.get(k)
      out.push({context: r.context ?? '', input: r.input, type: r.type, synthetic: !!r.synthetic, qwen: w ? {passed: w.goals, written: w.written, dropped: w.dropped ?? []} : {passed: [], written: 0, dropped: [], noAnswer: true}})
    }
  }
  return out.slice(0, N)
}
async function writeTask() {
  const set = named.set ?? 'rare'
  const R = await import('./write-rare.mjs'), {allFindings} = await import('./fix-rejected.mjs')
  const rows = await writeRows(set)
  const promptOf = (r, retry = null) => r.type ? R.writePrompt(r, r.type, retry) : R.writePrompt(r, 'X', retry)
    .replace(/\nA first reading suggests that the input may hold a X \(semantic-goal\.X\); write it only if it is truly there, with the right type for every goal\./u, '')
  // strict: write-rare.mjs's reading (one JSON object a line). lenient: the Copilot CLI prints its answer wrapped at about 100
  // columns and without the backslashes of \" (so the JSON lines do not parse); the circuits are read between {"goal": n,
  // "circuit": " and "}, a wrap is read as a space and a literal \n as a line break. The larger reading counts.
  const parseGoals = answer => {
    const got = []
    for (const line of (answer ?? '').split('\n')) { const s = line.trim(); if (!s.startsWith('{')) continue; let v; try { v = JSON.parse(s) } catch { continue } if (typeof v.circuit === 'string' && v.circuit.trim()) got.push(R.normalise(v.circuit.replace(/\r/gu, '').trim())) }
    const loose = []
    for (const m of (answer ?? '').replace(/\r/gu, '').matchAll(/\{\s*"goal"\s*:\s*\d+\s*,\s*"circuit"\s*:\s*"([\s\S]*?)"\s*\}\s*(?=\{\s*"goal"|$)/gu)) {
      const c = m[1].replace(/\s*\n\s*/gu, ' ').replace(/\\"/gu, '"').split('\\n').map(l => l.trim()).filter(Boolean).join('\n')
      if (c) loose.push(R.normalise(c))
    }
    return loose.length > got.length ? loose : got
  }
  const dir = join(OUT, 'write'); mkdirSync(dir, {recursive: true})
  for (const engine of engines) {
    if (engine === 'qwen-log') {
      const res = rows.map(r => ({context: r.context, input: r.input, type: r.type, goals: r.qwen.passed, written: r.qwen.written, failing: r.qwen.dropped.length, retried: null}))
      writeFileSync(join(dir, `qwen-log-${set}.written.jsonl`), res.map(x => JSON.stringify(x)).join('\n') + '\n')
      console.log(`qwen-log write ${set}: ${res.reduce((s, x) => s + x.goals.length, 0)} passing of ${res.reduce((s, x) => s + x.written, 0)} written in ${res.filter(x => x.goals.length).length}/${res.length} rows`)
      continue
    }
    // first answers (in parallel), then one retry with the findings for turns with failing circuits
    const file = fileOf(engine, '-' + set)
    const first = await runEngine(engine, rows.map((r, i) => ({prompt: promptOf(r), maxTokens: 6000, meta: {i}})), file)
    const res = rows.map(r => ({context: r.context, input: r.input, type: r.type, goals: [], written: 0, failing: 0, retried: false}))
    const retry = []
    for (const u of first.out) {
      const goals = parseGoals(u.r.text), bad = goals.map((sop, k) => ({k, sop, findings: allFindings(sop)})).filter(x => x.findings.length)
      res[u.meta.i].first = goals
      if (bad.length) retry.push({prompt: promptOf(rows[u.meta.i], bad), maxTokens: 6000, meta: {i: u.meta.i}})
    }
    const again = retry.length ? await runEngine(engine, retry, file.replace(/\.jsonl$/u, '.retry.jsonl')) : {s: {calls: 0, seconds: 0, usd: 0, credits: 0, premium: 0, wall: 0, status: {}}, out: []}
    for (const u of again.out) { const g = parseGoals(u.r.text); res[u.meta.i].retried = true; if (g.length) res[u.meta.i].first = g }
    for (const x of res) {
      const seen = new Set()
      for (const sop of x.first ?? []) {
        x.written++
        if (allFindings(sop).length) { x.failing++; continue }
        let core; try { core = goalCore(sop) } catch { x.failing++; continue }
        if (seen.has(core)) continue
        seen.add(core); x.goals.push(sop)
      }
      delete x.first
    }
    writeFileSync(join(dir, `${engine}-j${JOBS}-${set}.written.jsonl`), res.map(x => JSON.stringify(x)).join('\n') + '\n')
    const s = first.s
    for (const k of ['calls', 'seconds', 'usd', 'credits', 'premium', 'wall']) s[k] += again.s[k] ?? 0
    for (const [k, v] of Object.entries(again.s.status)) s.status[k] = (s.status[k] ?? 0) + v
    s.retries = retry.length; s.rows = rows.length; s.set = set
    s.goalsWritten = res.reduce((a, x) => a + x.written, 0); s.goalsPassing = res.reduce((a, x) => a + x.goals.length, 0); s.rowsWithGoals = res.filter(x => x.goals.length).length
    saveSummary(file, s)
    say(s, `${s.goalsPassing} passing of ${s.goalsWritten} written in ${s.rowsWithGoals}/${rows.length} rows, ${retry.length} retried`)
  }
}

// write-judge: DeepSeek judges the passing goals of every written file of a set (separate store), then the table
async function writeJudge() {
  const set = named.set ?? 'rare', dir = join(OUT, 'write'), store = join(OUT, 'verdicts')
  mkdirSync(store, {recursive: true})
  const filesW = readdirSync(dir).filter(f => f.endsWith(`-${set}.written.jsonl`))
  const input = join(dir, `judge-in-${set}.jsonl`), byText = new Map()
  for (const f of filesW) for (const x of lines(join(dir, f))) { const k = JSON.stringify([x.context, x.input]); if (!byText.has(k)) byText.set(k, {context: x.context, input: x.input, goals: new Set()}); for (const g of x.goals) byText.get(k).goals.add(g) }
  writeFileSync(input, [...byText.values()].map(r => JSON.stringify({context: r.context, input: r.input, goals: [...r.goals]})).join('\n') + '\n')
  const left = MAX_USD - dsSpent()
  if (left <= 0.05) throw new Error('DeepSeek cap reached')
  const costFile = join(dir, `judge-cost-${set}.json`)
  await new Promise((ok, no) => {
    const child = spawn(process.execPath, [join(here, 'local-wire-judge.mjs'), 'wires', input, `2026-12-08-engine-tasks-${set}`, '--engine', 'deepseek', '--completeness', 'on', '--max-usd', left.toFixed(2), '--cost', costFile, '--jobs', '4', '--source', 'engine-tasks'],
      {stdio: ['ignore', 'inherit', 'inherit'], env: {...process.env, SEMANTIC_GOAL_JUDGED: store}})
    child.on('exit', c => c === 0 ? ok() : no(Error('local-wire-judge ended with ' + c)))
  })
  if (existsSync(costFile)) { const c = JSON.parse(readFileSync(costFile, 'utf8')); const prev = existsSync(spentFile) ? JSON.parse(readFileSync(spentFile, 'utf8')) : {usd: 0, calls: 0}; writeFileSync(spentFile, JSON.stringify({...prev, usd: +(prev.usd + c.usd).toFixed(4), calls: prev.calls + c.calls}) + '\n') }
  await writeScore(set)
}
async function writeScore(set) {
  process.env.SEMANTIC_GOAL_JUDGED = join(OUT, 'verdicts')
  const {readJudged} = await import('./judged-store.mjs')
  const v = new Map()
  for (const r of readJudged({kind: 'goal'})) if (r.appeal) v.set(JSON.stringify([r.context, r.input, r.sop]), r.verdict)
  const dir = join(OUT, 'write')
  console.log(`| Writer (${set}) | Rows | Goals written | Pass the checks | Rows with a passing goal | DeepSeek accepts (of passing) | Rows all accepted | Accepted goals per row |`)
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const f of readdirSync(dir).filter(f => f.endsWith(`-${set}.written.jsonl`)).sort()) {
    const xs = lines(join(dir, f))
    let w = 0, p = 0, acc = 0, judged = 0, rowsAll = 0
    for (const x of xs) {
      w += x.written; p += x.goals.length
      const vs = x.goals.map(g => v.get(JSON.stringify([x.context, x.input, g])))
      judged += vs.filter(Boolean).length; acc += vs.filter(y => y === 'accepted').length
      if (x.goals.length && vs.every(y => y === 'accepted')) rowsAll++
    }
    console.log(`| ${f.replace(`-${set}.written.jsonl`, '')} | ${xs.length} | ${w} | ${p} (${pct(w ? p / w : null)}) | ${xs.filter(x => x.goals.length).length} | ${acc} of ${judged} (${pct(judged ? acc / judged : null)}) | ${rowsAll} | ${(acc / xs.length).toFixed(2)} |`)
  }
}

// ---- score: every summary
function scoreAll() {
  for (const t of ['goal', 'refs', 'ask', 'write']) {
    const dir = join(OUT, t); if (!existsSync(dir) || (task === 'score' && engines[0] && engines[0] !== t)) continue
    console.log(`\n## ${t}`)
    for (const f of readdirSync(dir).filter(f => f.endsWith('.summary.json')).sort()) {
      const s = JSON.parse(readFileSync(join(dir, f), 'utf8'))
      const per = s.calls ? (s.seconds / s.calls).toFixed(1) : '-'
      console.log(`${f.replace('.summary.json', '')}: ${JSON.stringify(s.score ?? {goalsPassing: s.goalsPassing, goalsWritten: s.goalsWritten, rows: s.rows})} | calls ${s.calls} ${JSON.stringify(s.status)} | ${per} s/call | wall ${s.wall?.toFixed?.(0)} s | usd ${s.usd?.toFixed?.(4)} credits ${s.credits?.toFixed?.(3)} premium ${s.premium} | in ${s.in} cached ${s.cached} out ${s.out}${s.stopped ? ' | STOPPED ' + s.stopped : ''}`)
    }
  }
  console.log(`\nDeepSeek spent: ${JSON.stringify(existsSync(spentFile) ? JSON.parse(readFileSync(spentFile, 'utf8')) : null)}`)
}

if (task === 'goal') await goalTask()
else if (task === 'refs') await refsTask()
else if (task === 'ask') await askTask()
else if (task === 'write') await writeTask()
else if (task === 'write-judge') await writeJudge()
else if (task === 'write-score') await writeScore(named.set ?? 'rare')
else if (task === 'score') scoreAll()
else { console.error('usage: engine-tasks.mjs goal|refs|ask|write|write-judge|write-score|score <engine ...> [--n 20] [--jobs 4] [--batch k] [--set rare|long]'); process.exit(2) }
