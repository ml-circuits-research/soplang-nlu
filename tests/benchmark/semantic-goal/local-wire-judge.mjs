// Judge semantic-goal circuits wire by wire with the local Qwen server (tools/local-llm.sh), and probe each reference
// decision of the rules baseline. No paid model is called.
//   node tests/benchmark/semantic-goal/local-wire-judge.mjs wires <baseline.jsonl> <run> [--jobs 4] [--per 6] [--rows a,b] [--rules f] [--completeness on] [--source s]
// --completeness on: the rules of complete wires are added (judge-rules.mjs COMPLETENESS) and each goal is shown with
//        the completeness findings of the checker (lib/semantic-goal.mjs checkComplete) as "checker:" lines.
//   node tests/benchmark/semantic-goal/local-wire-judge.mjs refs  <baseline.jsonl> <run> [--jobs 4] [--source s]
// Every verdict goes to the dataset's store of judged circuits (judged-store.mjs:
// webmeet-dataset/semantic-goal/verdicts/ (run <run>)); nothing is written beside the baseline. A goal (or a
// reference decision) the store already holds under the same rules is not judged again.
// wires: one call per row holds up to --per 6 goal circuits not judged yet (the judge's rules, judge-rules.mjs, and the settled
//        reference cases first, the same in every call so the server can reuse the prefix; then context, input,
//        circuits). The model answers one line per wire of each goal itself (copies of the goals it names in
//        given/depends are shown but not judged) and one line per goal as a whole. Record: kind "goal" with the
//        verdict per wire, `rules` = "judge-rules <hash of the rules text>".
// refs:  for every reference decision of the input logged by the baseline (a pronoun, "the X", "one", a fragment), two
//        calls: WHERE (blind: what the word points to: the same sentence, another sentence of the input, an earlier
//        message, outside the shown text, or no reference) and RIGHT (the rules' choice shown: is it the thing meant?).
//        Record: kind "reference", `rules` = "reference-probe v1".
// Calls: thinking off, temperature 0; raw answers cached by the SHA-256 of the judge's identity, the rules name and the prompt in
// $SOP_NLU_LOCAL_DATA/semantic-goal/local-judge (a cache only: a question asked before of the same judge is never asked
// again; key v2 since 2026-12-11, evaluation audit M5: before, the key was the prompt alone, so another model or endpoint
// got the first one's answer). The server URL: SOP_LLM_URL, else LOCAL_LLM_URL (default 127.0.0.1:8090).
// The judge's identity (JUDGE_POOL, recorded as `judge_pool` with every verdict): the endpoint (the pworker lane, e.g.
// u/judge-devin, or host:port), the model asked and the effort; DeepSeek's name for an appeal. A goal or reference is
// not judged again when the store holds a judgment of it by the same judge under the same rules (verdictKey).
// Model: pworker's virtual model judge (SOP_LLM_MODEL_JUDGE; qwen4-35b-a3b restores the old behaviour), task kind
// goal-judge or ref-judge. The judge recorded in the store is the engine that answered (header x-pworker-upstream, kept
// with the cached answer; none = qwen): the old Qwen name for qwen, else e.g. "devin-flash (pworker, thinking off, temperature 0)".
// A 502/503/504 answer is asked again after a short wait (three tries in all). A goal the engines of the judge pool split on
// (header x-pworker-split-items: its number in the call) is recorded rejected, note "split between engines: ...", split: true.
// Appeal (the owner's judging scheme; run-official.mjs): `wires <file> <run> --engine deepseek [--max-usd 5] [--cost f]`
//        judges the same prompt with DeepSeek deepseek-v4-1-flash-1017 through Vibe (thinking low, one turn, no tools,
//        stdin closed, at most --jobs 3 calls at a time) and writes records with `appeal: true` (the final verdict of
//        the goal; a goal that already has an appeal under the same rules is not sent again). No call starts once the
//        measured cost reaches --max-usd; --cost writes {calls, input, cached, output, usd, stoppedByCap}.
import {httpFetch} from '../../../../external/Ploinky-Worker/lib/http-fetch.mjs' // no fixed 300 s header timeout (Node's fetch drops calls queued behind other work)
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {localLlmUrl, localLlmHeaders} from '../local-llm-endpoint.mjs'
import {QWEN, RETRY_STATUS, engineLabel, engineOfHeaders, mergeEngines, modelFor} from '../llm-engine.mjs'
import {checkComplete, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {contextMessages} from '../../../lib/goal-session.mjs'
import {stackOn} from '../../../strategies/goal-rules/switches.mjs'
import {LOCAL_JUDGE, appendJudged, goalRecord, readJudged, refRecord, verdictKey} from './judged-store.mjs'
import {judgeRules, REF_RULES} from './judge-rules.mjs'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode, inFile, run] = files
const date = new Date().toISOString().slice(0, 10)
const url = localLlmUrl() + '/v1/chat/completions' // SOP_LLM_URL, else LOCAL_LLM_URL, else 8090
const cacheDir = join(LOCAL_DATA, 'semantic-goal/local-judge'); mkdirSync(cacheDir, {recursive: true})
const DEEPSEEK = named.engine === 'deepseek', DEEPSEEK_MODEL = 'deepseek-v4-1-flash-1017'
const DEEPSEEK_JUDGE = `${DEEPSEEK_MODEL} low (vibe)`
const jobs = Number(named.jobs ?? (DEEPSEEK ? 3 : 4))
// DeepSeek prices through Vibe ($ per million tokens: input, cached input, output), as run-v4.mjs counts them
const PRICE = {input: 0.30, cached: 0.03, output: 1.20}
const maxUsd = Number(named['max-usd'] ?? 5), spent = {calls: 0, input: 0, cached: 0, output: 0, usd: 0, stoppedByCap: 0, failed: 0}

/** One DeepSeek call through Vibe, asynchronous; the answer is cached like the local ones (key prefix "deepseek"). */
async function askDeepSeek(prompt) {
  const file = join(cacheDir, createHash('sha256').update(`deepseek v2 ${DEEPSEEK_MODEL}\n${RULES_NAME}\n` + prompt).digest('hex').slice(0, 24) + '.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).content
  if (spent.usd >= maxUsd) { spent.stoppedByCap++; return null }
  const dir = join(cacheDir, '.vibe-' + process.pid + '-' + createHash('sha256').update(prompt).digest('hex').slice(0, 12))
  mkdirSync(dir, {recursive: true})
  writeFileSync(join(dir, 'prompt.txt'), prompt)
  const {spawn} = await import('node:child_process')
  const started = Date.now()
  const {code, stdout} = await new Promise(done => {
    const child = spawn('vibe', ['-p', '--prompt-file', join(dir, 'prompt.txt'), '--model', DEEPSEEK_MODEL, '--thinking', 'low', '--max-turns', '1',
      '--max-price', '1', '--enabled-tools', 'none', '--output', 'text', '--output-dir', join(dir, 'out'), '--workdir', dir, '--trust'], {stdio: ['ignore', 'pipe', 'pipe']})
    let out = '', err = ''
    child.stdout.on('data', d => { out += d }); child.stderr.on('data', d => { err += d })
    const timer = setTimeout(() => child.kill('SIGTERM'), 1800 * 1000)
    child.on('exit', c => { clearTimeout(timer); if (c !== 0) process.stderr.write(`vibe ended with ${c}: ${(err + out).slice(-300)}\n`); done({code: c, stdout: out}) })
  })
  let usage = null
  try { const e = JSON.parse(readFileSync(join(dir, 'out', 'export.json'), 'utf8')); usage = e.usage ?? e.token_usage ?? null } catch {}
  rmSync(dir, {recursive: true, force: true})
  if (usage) {
    const i = usage.input_tokens ?? 0, c = usage.cached_input_tokens ?? 0, o = usage.output_tokens ?? 0
    spent.calls++; spent.input += i; spent.cached += c; spent.output += o
    spent.usd = +(spent.usd + ((i - c) * PRICE.input + c * PRICE.cached + o * PRICE.output) / 1e6).toFixed(4)
  }
  if (code !== 0 || !stdout.trim()) { spent.failed++; return null }
  writeFileSync(file, JSON.stringify({content: stdout, usage, seconds: (Date.now() - started) / 1000, model: DEEPSEEK_MODEL}))
  return stdout
}

// SOP_LLM_EFFORT: the reasoning effort asked (default none; low/medium for API judges that think, e.g. pworker's
// anthropic-haiku or openai-luna); SOP_LLM_TOKENS_EXTRA: tokens added to max_tokens (their thinking counts against it).
// The effort is part of the cache key and of the judge's name in the store when it is not none.
const EFFORT = process.env.SOP_LLM_EFFORT || 'none', TOKENS_EXTRA = Number(process.env.SOP_LLM_TOKENS_EXTRA ?? 0)
const effortLabel = label => EFFORT === 'none' ? label : label.replace('thinking off', `effort ${EFFORT}`)
// The identity of the judge asked (2026-12-11): the endpoint without scheme (a pworker lane: host/u/<lane>), the model
// asked and the effort; for an appeal, DeepSeek's name.
const endpointOf = u => u.replace(/^\w+:\/\//u, '').replace(/\/v1\/chat\/completions$/u, '')
const JUDGE_POOL = DEEPSEEK ? DEEPSEEK_JUDGE : `${endpointOf(url)} model=${modelFor('judge')}${EFFORT === 'none' ? '' : ' effort=' + EFFORT}`
// One judge call: {content, engine} or null. engine: the engine that answered (pworker's x-pworker-upstream, llm-engine.mjs;
// no header = the llama server = qwen), kept with the cached answer (an old cache entry without it was Qwen's).
// kind: the x-pworker-task-kind (goal-judge, ref-judge); the model asked is the judge's virtual model (llm-engine.mjs
// modelFor('judge'): SOP_LLM_MODEL_JUDGE, default judge; qwen4-35b-a3b restores the old behaviour).
async function ask(prompt, maxTokens = 1200, kind = 'goal-judge') {
  // the key: the judge asked, the rules (judge-rules <hash>, or the reference probe's), the prompt (2026-12-11)
  const rules = kind === 'ref-judge' ? REF_RULES : RULES_NAME
  const file = join(cacheDir, createHash('sha256').update(`v2\n${JUDGE_POOL}\n${rules}\n` + prompt).digest('hex').slice(0, 24) + '.json')
  if (existsSync(file)) { const c = JSON.parse(readFileSync(file, 'utf8')); return {content: c.content, engine: mergeEngines(c.engine ?? QWEN), split: c.split ?? []} }
  for (let attempt = 1; attempt <= 3; attempt++) {
    const body = {model: modelFor('judge'), messages: [{role: 'user', content: prompt}], temperature: attempt === 1 ? 0 : 0.3, reasoning_effort: EFFORT, max_tokens: maxTokens + TOKENS_EXTRA}
    const started = Date.now()
    try {
      const res = await httpFetch(url, {method: 'POST', headers: localLlmHeaders(kind), body: JSON.stringify(body), signal: AbortSignal.timeout(1200 * 1000)})
      const e = await res.json(), c = e?.choices?.[0]
      if (c?.finish_reason === 'stop') {
        // a judge pool that confirms (pworker model judge: one engine judges, another confirms what it accepted) lists the
        // goals the engines split on in x-pworker-split-items (goal numbers of the call); their lines are the rejecting engine's
        const engine = engineOfHeaders(res.headers), split = splitItemsOf(res.headers)
        writeFileSync(file, JSON.stringify({content: c.message.content, usage: e.usage, seconds: (Date.now() - started) / 1000, engine, ...(split.length ? {split} : {})}))
        return {content: c.message.content, engine, split}
      }
      process.stderr.write(`call failed (${c?.finish_reason ?? res.status}): ${JSON.stringify(e).slice(0, 200)}\n`)
      if (RETRY_STATUS.has(res.status)) await new Promise(r => setTimeout(r, 5000 * attempt))   // proxy or upstream briefly unavailable
    } catch (err) { process.stderr.write(`call error: ${err.message}\n`); await new Promise(r => setTimeout(r, 30000)) }
  }
  return null
}

/** The goal numbers of x-pworker-split-items ("1,3" -> [1, 3]). */
const splitItemsOf = headers => String(headers?.get?.('x-pworker-split-items') ?? '').split(',').map(x => Number(x.trim())).filter(n => Number.isInteger(n) && n > 0)
/** A goal the judging engines split on is rejected, with the reason "split between engines" (and `split: true`). */
function markSplit(rec, split) {
  if (!split) return rec
  return {...rec, verdict: 'rejected', grade: rec.verdict === 'rejected' ? rec.grade : 'split', note: `split between engines${rec.note ? ': ' + rec.note : ''}`, split: true}
}

/** Run fn over items with at most `jobs` calls at once. */
async function pool(items, fn) {
  let next = 0
  await Promise.all(Array.from({length: jobs}, async () => { while (next < items.length) { const k = next++; await fn(items[k], k) } }))
}

const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t
const contextBlock = context => {
  // the turns as the reader decoded them (lib/goal-session.mjs contextMessages, 2026-12-11: B10)
  const ms = contextMessages(context, {merge: stackOn('contextmerge')})
  return ms.length ? ms.map((m, k) => `[message ${k + 1}, ${m.role === 'request' ? 'user' : m.role}] ${clip(m.text, 3000)}`).join('\n') : '(none: the input is the first message)'
}
// The rules of the judge (judge-rules.mjs): by default judge rules v3 (judge-rules-v3.md, since 2026-12-11), a complete
// file with its own way to answer. --rules <file> judges under another text of the rules (v2: judge-rules.md, with the
// settled cases on references; or an older text, to compare runs judged before).
// --completeness on adds the rule of complete wires and shows the checker's completeness findings under each goal.
const COMPLETE = named.completeness === 'on'
const {text: RULES, name: RULES_NAME, answer: ANSWER} = judgeRules(named.rules, {complete: COMPLETE})
const GAP_TEXT = {fragment: 'holds no content word (a fragment)', 'no-verb': 'a statement or question with no verb', 'no-content': 'holds no content word',
  'missing-doer': 'its verb needs a doer and has none', 'missing-object': 'its verb needs an object and has none',
  'dangling-reference': 'refers to no wire', 'undecided-reference': 'a pronoun or pointing word left as the content word'}
/** The checker's completeness findings of a goal, as lines under it (only with --completeness on). */
const checkerLines = (goal, ids) => COMPLETE ? [...new Map(checkComplete(goal).filter(f => ids.includes(f.wire)).map(f => [f.wire + f.gap, f])).values()].map(f => `checker: ${f.wire} ${GAP_TEXT[f.gap] ?? f.gap}`).join('\n') : ''

/** The wires of the goal itself and its things, not the copies of the goals named in given/depends. */
function ownIds(wires) {
  const byId = new Map(wires.map(w => [w.id, w])), seen = new Set(), queue = [wires[0]?.id]
  while (queue.length) {
    const id = queue.shift()
    if (!id || seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    for (const [k, raw] of byId.get(id).slots) if (raw.startsWith('$') && k !== 'given' && k !== 'depends') queue.push(raw.slice(1))
  }
  return wires.filter(w => seen.has(w.id)).map(w => w.id)
}

const shortText = sop => sop.replace(/text=("(?:[^"\\]|\\.)*")/gu, (all, raw) => {
  let t; try { t = JSON.parse(raw) } catch { return all }
  return t.length < 120 ? all : `text=«${t.slice(0, 50).replace(/\n/gu, ' ')}…${t.slice(-40).replace(/\n/gu, ' ')}» (${t.length} characters)`
})

const CAUSES = ['type', 'role', 'reference', 'missing', 'invented', 'grammar', 'form', 'link']
// One call holds the goals of one row that are not judged yet, at most PER_CALL of them (the rules, the session and the
// input are sent once; the answer is still one line per wire).
const PER_CALL = Number(named.per ?? 6)
// The paragraph on how to judge of rules v2 and older; a complete rules file (judge-rules.mjs, v3) brings its own.
const HOW_V2 = "HOW TO ANSWER. Judge each wire of each goal by itself: is this wire a plausible part of what the user meant, under the RULES? Check its type, its concept, each key and value, and every reference: a $id, or a value that stands for a pronoun or \"the X\". A reference must be the thing the user meant; a thing the shown text does not hold must stay an undecided query, not be bound to something else. A linking word written as a key (for=, in=, of=, with=, …) is cause form. A reasonable reading is acceptable even if you would write it differently. Judge only what the wire itself says; a problem of another wire is reported on that wire. In a goal, the wires after its own wires are copies of linked goals: do not judge them, but judge on @g1 whether its given/depends links are right (cause link). Goals are judged each by itself."
function wirePrompt(row, batch) {
  return `You check goal circuits of the semantic-goal layer, WIRE BY WIRE. The RULES of the form come first (the same in every call), then the session, then the goal circuits written for the input.

RULES:
${RULES}
${ANSWER ?? HOW_V2}
Answer with lines only, nothing else: no headings, and do not copy the wire, write only its id. For goal <k>, one line per wire listed for it, in that order:
<k> <wire> ok
<k> <wire> wrong <cause> «<the words of the input concerned>» <at most 12 words why>
cause is one of: ${CAUSES.join(', ')}
Example of the start of an answer: "1 g1 ok", "1 q1 wrong reference «it» the thing meant is the report", "1 GOAL ok", "2 g1 ok".
Then one line for goal <k> as a whole:
<k> GOAL ok                       (it is one goal of the input: not several merged, not a piece of one)
<k> GOAL wrong merged|split|none  <at most 12 words why>   (none: the input states or asks no such thing)

SESSION. Earlier messages (context):
${contextBlock(row.context)}

INPUT (the user's new message):
${clip(row.input, 6000)}

GOAL CIRCUITS:
${batch.map((b, k) => `--- goal ${k + 1} (wires to judge: ${b.ids.join(' ')})\n${shortText(b.goal)}${checkerLines(b.goal, b.ids) ? '\n' + checkerLines(b.goal, b.ids) : ''}`).join('\n')}
`
}

function readWires(answer, batch) {
  const found = batch.map(() => ({wires: new Map(), goalOk: null, goalCause: null}))
  let current = batch.length === 1 ? 1 : null
  for (const raw of (answer ?? '').split('\n')) {
    const line = raw.trim().replace(/^[-*]\s*/u, '').replace(/\*\*/gu, '').replace(/^<g?(\d+)>\s*/u, '$1 ').replace(/^goal\s+(\d+)[:.]?\s+(?=\S+\s.*\b(?:ok|wrong)\b)/iu, '$1 ')
    const head = /^(?:-+\s*)?goal\s+(\d+)\b[^@]*$/iu.exec(line)
    if (head) { current = Number(head[1]); continue }
    const g = /^(?:(\d+)[.:)]?\s+)?GOAL\s+(ok|wrong)\b\s*(\w+)?/iu.exec(line)
    if (g) { const f = found[Number(g[1] ?? current) - 1]; if (f) { f.goalOk = g[2].toLowerCase() === 'ok'; f.goalCause = f.goalOk ? null : (g[3] ?? 'other').toLowerCase() } continue }
    const m = /^(?:(\d+)[.:)]?\s+)?@?([A-Za-z][A-Za-z0-9_-]*)\b(.*?)\s(ok|wrong)\b\s*(\w+)?\s*(?:«([^»]*)»)?\s*(.*)$/iu.exec(line)
    if (!m) continue
    const k = Number(m[1] ?? current), f = found[k - 1], b = batch[k - 1]
    if (!f || !b.ids.includes(m[2]) || f.wires.has(m[2])) continue
    const ok = m[4].toLowerCase() === 'ok', cause = ok ? null : (CAUSES.includes((m[5] ?? '').toLowerCase()) ? m[5].toLowerCase() : 'other')
    f.wires.set(m[2], {id: m[2], ok, cause, words: m[6] ?? null, why: ok ? null : m[7]?.trim() ?? null})
  }
  return found.map((f, k) => ({wires: batch[k].ids.map(id => f.wires.get(id) ?? {id, ok: null, cause: null}), goalOk: f.goalOk, goalCause: f.goalCause}))
}

const rows = readFileSync(resolve(inFile), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const only = named.rows ? new Set(named.rows.split(',').map(Number)) : null
const source = named.source ?? 'goal-rules ' + (inFile.match(/baseline\.([^/]+)\.jsonl$/u)?.[1] ?? '')
if (!run) throw new Error('Give the run: the name of the store file (webmeet-dataset/semantic-goal/verdicts/ (run <run>)).')

if (mode === 'wires') {
  // A goal judged once by this judge under the same rules (same context, input and circuit) is not judged again.
  const stored = new Set(readJudged({kind: 'goal'}).map(verdictKey))
  const meta = {rules: RULES_NAME, date, run, source, pool: JUDGE_POOL, ...(DEEPSEEK ? {judge: DEEPSEEK_JUDGE, appeal: true} : {})}
  const calls = []
  let reused = 0
  rows.forEach((row, r) => {
    if (only && !only.has(r)) return
    const todo = []
    for (const goal of [...new Set(row.goals)]) {
      if (stored.has(verdictKey({kind: 'goal', context: row.context, input: row.input, sop: goal, rules: RULES_NAME, judge_pool: JUDGE_POOL, appeal: DEEPSEEK}))) { reused++; continue }
      let wires
      try { wires = parseGoalCircuit(goal) } catch { wires = [] }
      const ids = ownIds(wires)
      if (!ids.length) { appendJudged(run, [goalRecord({context: row.context, input: row.input, goal, wires: [], goalOk: false, goalCause: 'form'}, meta)], stored); continue }
      todo.push({goal, ids})
    }
    for (let k = 0; k < todo.length; k += PER_CALL) calls.push({row, batch: todo.slice(k, k + PER_CALL)})
  })
  let n = 0, goals = 0
  await pool(calls, async ({row, batch}) => {
    const prompt = wirePrompt(row, batch)
    const got = DEEPSEEK ? await askDeepSeek(prompt) : await ask(prompt, 400 + 60 * batch.reduce((s, b) => s + b.ids.length + 1, 0))
    if (got === null) return
    // the judge recorded: DeepSeek's name on appeal, else the engine that answered (the old Qwen name for qwen)
    const answer = DEEPSEEK ? got : got.content, m = DEEPSEEK ? meta : {...meta, judge: effortLabel(engineLabel(LOCAL_JUDGE, got.engine))}
    const split = new Set(DEEPSEEK ? [] : got.split ?? [])
    const records = readWires(answer, batch).map((v, k) => markSplit(goalRecord({context: row.context, input: row.input, goal: batch[k].goal, ...v}, m), split.has(k + 1)))
    goals += appendJudged(run, records, stored)
    if (++n % 20 === 0) console.log(`${n} of ${calls.length} calls`)
  })
  console.log(`wires: ${goals} goals judged in ${n} calls; ${reused} already in the store` + (DEEPSEEK ? `; DeepSeek ${JSON.stringify(spent)}` : ''))
  if (DEEPSEEK && named.cost) writeFileSync(resolve(named.cost), JSON.stringify({model: DEEPSEEK_JUDGE, maxUsd, prices: '$0.30 / $0.03 cached / $1.20 per million tokens', ...spent}, null, 1) + '\n')
}

// ---- references ----
const KINDS = new Set(['reference', 'definite', 'one-anaphora', 'fragment'])
const WHERE = ['same', 'sentence', 'message', 'outside', 'none']
function piecesBlock(row) {
  return row.pieces.map((p, k) => `[sentence ${k + 1}] ${clip(p, 600)}`).join('\n')
}
const phrase = d => d.kind === 'reference' ? `the word «${d.word}»` : d.kind === 'definite' ? `the phrase with «${d.word}» ("the/this/that ${d.word}")`
  : d.kind === 'one-anaphora' ? 'the word «one» ("the last one", "that one")' : 'this short fragment (a phrase with no verb that continues something said before)'
function wherePrompt(row, d) {
  const k = row.pieces.indexOf(d.piece) + 1
  return `You read a user's message in a chat session and say what one word refers to.

SESSION. Earlier messages of the user (context; the assistant's replies are NOT shown):
${contextBlock(row.context)}

INPUT (the user's new message), cut in sentences:
${piecesBlock(row)}

QUESTION. In sentence ${k}, ${phrase(d)}: what does it refer to? Answer with exactly one line:
WHERE <place> | <the words it means, copied from the text, or a short description>
where <place> is one of:
same      the thing is named in the same sentence ${k}
sentence  the thing is named in another sentence of the input (give its number: "sentence 2")
message   the thing is named in an earlier message (give its number: "message 1")
outside   the thing is not in the shown text: an earlier reply of the assistant that is not shown, the situation, the world
none      it is no reference: "it" in "it rains", a generic "you" or "they", or a new thing
`
}
function rightPrompt(row, d) {
  const k = row.pieces.indexOf(d.piece) + 1
  const loc = !d.chosen ? 'nothing: it is left unresolved (a query wire with the criteria the text gives, to be found later; the thing is outside the text)'
    : d.chosen === 'the unseen reply' ? "the assistant's earlier reply, or something said in it, which is not shown (outside the text)"
    : `«${d.chosen}», ${d.at?.samePiece ? `named in the same sentence ${k}` : d.at?.sameTurn ? `named in sentence ${row.pieces.indexOf(d.at.piece) + 1} of the input` : `named in an earlier message («${clip(d.at?.piece ?? '', 160)}»)`}`
  return `You read a user's message in a chat session and check what a program decided one word refers to.

SESSION. Earlier messages of the user (context; the assistant's replies are NOT shown):
${contextBlock(row.context)}

INPUT (the user's new message), cut in sentences:
${piecesBlock(row)}

In sentence ${k}, ${phrase(d)}. The program decided that it means: ${loc}.
A thing that is not in the shown text (an earlier reply not shown, the situation) should be left undecided, never bound to another thing by guess. A word that is no reference ("it" in "it rains", a generic "you") is right when left undecided.
Is the program's decision right? Answer with exactly one line:
RIGHT yes
RIGHT no | <at most 12 words: what it really means>
`
}

if (mode === 'refs') {
  const items = []
  rows.forEach((row, r) => { if (!only || only.has(r)) for (const d of row.decisions ?? []) if (KINDS.has(d.kind) && !(d.kind === 'fragment' && !d.count) && d.piece && row.pieces?.includes(d.piece)) items.push({row, d}) })
  const stored = new Set(readJudged({kind: 'reference'}).map(verdictKey)), meta = {rules: REF_RULES, date, run, source, pool: JUDGE_POOL}
  const todo = items.filter(({row, d}) => !stored.has(verdictKey({kind: 'reference', context: row.context, input: row.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_RULES, judge_pool: JUDGE_POOL})))
  let n = 0
  await pool(todo, async ({row, d}) => {
    const [wa, ra] = [await ask(wherePrompt(row, d), 200, 'ref-judge'), await ask(rightPrompt(row, d), 200, 'ref-judge')]
    if (wa === null || ra === null) return
    const w = wa.content, r = ra.content
    const wm = /WHERE\s+(\w+)[^|]*\|?\s*(.*)/iu.exec(w ?? ''), rm = /RIGHT\s+(yes|no)\b\s*\|?\s*(.*)/iu.exec(r ?? '')
    const where = WHERE.includes(wm?.[1]?.toLowerCase()) ? wm[1].toLowerCase() : null
    appendJudged(run, [refRecord({context: row.context, input: row.input, kind: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen, at: d.at,
      count: d.count, where, means: wm?.[2]?.trim() ?? null, right: rm ? rm[1].toLowerCase() === 'yes' : null, why: rm?.[2]?.trim() || null},
      {...meta, judge: engineLabel(LOCAL_JUDGE, mergeEngines(wa.engine, ra.engine))})], stored)
    if (++n % 50 === 0) console.log(`${n} of ${todo.length} references`)
  })
  console.log(`refs: ${n} decisions judged of ${todo.length} to do (${items.length} in all)`)
}
