// Corrections for what the judges rejected in a batch of train-by-judging.mjs (owner decision 2026-12-07: training data
// that keeps only the cases the rules already solve teaches the hint heads to imitate the rules; when a judge rejects,
// an LLM supplies the right answer, the answer is checked, and checked answers become training rows).
//   node tests/benchmark/semantic-goal/fix-rejected.mjs refs  <batchDir> <run> [--confirm qwen|deepseek] [--max-usd 1] [--cost f] [--jobs 8]
//   node tests/benchmark/semantic-goal/fix-rejected.mjs goals <batchDir> <run> [--engine qwen|deepseek] [--completeness on|off] [--max-usd 1]
//                                                              [--cost f] [--out f] [--limit n] [--jobs 8]
// <batchDir> holds baseline.jsonl (the rules' reading: goals, decisions, pieces) and syntax/syntax.brainvss.*.jsonl
// (the brainVSS reading of every piece of the input and of the context). <run> is the run whose verdicts are corrected.
//
// refs: every pronoun or pointing word (decision kind `reference`) whose decision the local judge rejected under
//   "reference-probe v1" in <run>. The candidates are numbered: the noun phrases of the brainVSS reading of the same
//   sentence, of the other sentences of the input and of the earlier messages, each other sentence as a whole (a word
//   such as "that" may point to what a sentence says), then NONE (no referent) and OUTSIDE (not in the shown text).
//   Qwen (temperature 0, thinking off) chooses one, twice, with the candidates in two orders (forward and reversed);
//   the answer must be exactly one line `ANSWER <number>|NONE|OUTSIDE`, anything else counts as no answer. Confirmed:
//   both Qwen answers name the same candidate and it is not the rules' choice (that choice was rejected); with
//   --confirm deepseek (off by default: owner 2026-12-07, local Qwen only) DeepSeek (deepseek-v4-1-flash-1017, thinking
//   low, a third order) must name it too. Every complete attempt is a judgment in the
//   store (kind reference, rules "reference-fix v1", `chosen` = the rules' choice, `fix` = the answer); `verdict`
//   accepted only when confirmed.
// goals: every goal circuit of the baseline whose newest verdict (Qwen, or DeepSeek on appeal when there was one) in <run> is a rejection
//   of some of its wires (a goal rejected as a whole, merged, split or none, is not rewritten). One call per row:
//   the rules of the form, the 20 wire types, the keys, the examples (write-goals.mjs formParts), the session, the
//   input, each rejected goal with the judges' findings; the LLM rewrites only the wrong wires and answers one JSON line
//   per goal. The prompt states the owner's completeness rule (2026-12-07) and may add roles inferred from the session,
//   marked inferred=<key> (form.md "Said or inferred"); a rewrite must pass completeness() below (checkComplete:
//   content word, doer, object), and the SOP schema checker (lib/schema.mjs checkCircuit with schemas/semantic-goal, as
//   `bin/soplang-nlu check`) and the form check (lib/semantic-goal.mjs checkForm); a failing rewrite is sent back once
//   with the findings. Output --out (default <batchDir>/fix-goals.<engine>.jsonl): one line per row {context, input,
//   goals: [rewrite], fixes: [{original, rewrite, engine}]}, ready for local-wire-judge.mjs wires (Qwen judges every
//   rewrite wire by wire; train-by-judging.mjs keeps only accepted rewrites).
// Costs: DeepSeek through Vibe at $0.30 / $0.03 cached / $1.20 per million tokens; no call starts once --max-usd is
// reached; --cost writes {calls, input, cached, output, usd, stoppedByCap, failed} plus the counts of the step.
// Every LLM answer is cached by the SHA-256 of its prompt in $SOP_NLU_LOCAL_DATA/semantic-goal/local-judge (the cache
// of local-wire-judge.mjs): a batch run again asks nothing twice and pays nothing twice.
// Engines (2026-12-08): calls go to pworker's virtual models (llm-engine.mjs: references judge, rewrites writer, the
// retry with the checker's findings writer-strong). The engine that answered (x-pworker-upstream, cached with the
// answer) is kept: fixes[].engine of a rewrite (written_by <engine>-fix), fix.engine and the judge name of a reference
// fix (<engine>-ref-fix); qwen keeps the old names. Rewrites are read by goal-lines.mjs (also a wrapped Copilot answer).
import {httpFetch} from '../../../../external/Ploinky-Worker/lib/http-fetch.mjs' // no fixed 300 s header timeout (Node's fetch drops calls queued behind other work)
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {localLlmUrl, localLlmHeaders} from '../local-llm-endpoint.mjs'
import {QWEN, RETRY_STATUS, engineLabel, engineOfHeaders, mergeEngines, modelFor, roleOfKind} from '../llm-engine.mjs'
import {readGoalLines} from './goal-lines.mjs'
import {checkComplete, checkForm, goalCore, goalSchemaChecked, parseGoalCircuit, reachable} from '../../../lib/semantic-goal.mjs'
import {checkCircuit} from '../../../lib/schema.mjs'
import {messagesOf} from '../../../lib/goal-session.mjs'
import {piecesOf} from '../../../strategies/goal-rules/pieces.mjs'
import {appendJudged, finalGoals, readJudged, refKey} from './judged-store.mjs'
import {judgeRules, REF_RULES} from './judge-rules.mjs'
import {formParts} from './write-goals.mjs'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'

export const REF_FIX_RULES = 'reference-fix v1'
export const DEEPSEEK_MODEL = 'deepseek-v4-1-flash-1017'
export const QWEN_FIX_JUDGE = 'qwen4-35b-a3b twice (two orders, temperature 0)'
export const QWEN_DEEPSEEK_FIX_JUDGE = 'qwen4-35b-a3b twice (two orders, temperature 0) + deepseek-v4-1-flash-1017 low (vibe)'
const PRICE = {input: 0.30, cached: 0.03, output: 1.20}
const here = fileURLToPath(new URL('.', import.meta.url))
const cacheDir = join(LOCAL_DATA, 'semantic-goal/local-judge')
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []

// ---- LLM calls (the same cache and settings as local-wire-judge.mjs)
export function llm({maxUsd = 1} = {}) {
  mkdirSync(cacheDir, {recursive: true})
  const spent = {calls: 0, input: 0, cached: 0, output: 0, usd: 0, stoppedByCap: 0, failed: 0}
  // One call through SOP_LLM_URL (pworker, or the llama server directly): {content, engine} or null. engine: the
  // x-pworker-upstream of the answer (llm-engine.mjs; no header = qwen), kept with the cached answer (an old cache entry
  // without it was Qwen's). kind: the x-pworker-task-kind (goal-write, precheck, ref-judge); role: the virtual model asked
  // for (llm-engine.mjs modelFor: judge, writer, writer-retry, fast; default the role of the kind, else the Qwen model).
  // The cache key is the prompt only: an answer cached before is reused whatever model is asked now.
  async function call(prompt, {maxTokens = 300, kind = null, role = null} = {}) {
    const r = role ?? roleOfKind(kind), model = r ? modelFor(r) : 'qwen4-35b-a3b'
    const file = join(cacheDir, createHash('sha256').update('v1\n' + prompt).digest('hex').slice(0, 24) + '.json')
    if (existsSync(file)) { const c = JSON.parse(readFileSync(file, 'utf8')); return {content: c.content, engine: mergeEngines(c.engine ?? QWEN)} }
    for (let attempt = 1; attempt <= 3; attempt++) {
      const body = {model, messages: [{role: 'user', content: prompt}], temperature: 0, reasoning_effort: 'none', max_tokens: maxTokens}
      const started = Date.now()
      try {
        const res = await httpFetch(localLlmUrl() + '/v1/chat/completions', {method: 'POST', headers: localLlmHeaders(kind), body: JSON.stringify(body), signal: AbortSignal.timeout(1200 * 1000)})
        const e = await res.json(), c = e?.choices?.[0]
        if (c?.finish_reason === 'stop') {
          const engine = engineOfHeaders(res.headers)
          writeFileSync(file, JSON.stringify({content: c.message.content, usage: e.usage, seconds: (Date.now() - started) / 1000, engine}))
          return {content: c.message.content, engine}
        }
        process.stderr.write(`qwen call failed (${c?.finish_reason ?? res.status}): ${JSON.stringify(e).slice(0, 200)}\n`)
        if (c?.finish_reason === 'length') return null
        if (RETRY_STATUS.has(res.status)) await new Promise(r => setTimeout(r, 5000 * attempt))   // proxy or upstream briefly unavailable
      } catch (err) { process.stderr.write(`qwen call error: ${err.message}\n`); await new Promise(r => setTimeout(r, 30000)) }
    }
    return null
  }
  /** The answer text only (null when none), as before. */
  const qwen = async (prompt, maxTokens = 300, kind = null, role = null) => (await call(prompt, {maxTokens, kind, role}))?.content ?? null
  async function deepseek(prompt) {
    const file = join(cacheDir, createHash('sha256').update('deepseek v1\n' + prompt).digest('hex').slice(0, 24) + '.json')
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).content
    if (spent.usd >= maxUsd) { spent.stoppedByCap++; return null }
    const dir = join(cacheDir, '.vibe-' + process.pid + '-' + createHash('sha256').update(prompt).digest('hex').slice(0, 12))
    mkdirSync(dir, {recursive: true})
    writeFileSync(join(dir, 'prompt.txt'), prompt)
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
  return {qwen, call, deepseek, spent}
}

async function pool(items, jobs, fn) {
  let next = 0
  await Promise.all(Array.from({length: jobs}, async () => { while (next < items.length) { const k = next++; await fn(items[k], k) } }))
}
const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t

/** text -> brainVSS syntax circuit, from <batchDir>/syntax/syntax.brainvss.*.jsonl */
export function syntaxMap(dir) {
  const m = new Map(), sdir = join(dir, 'syntax')
  if (!existsSync(sdir)) return m
  for (const f of readdirSync(sdir).filter(f => /^syntax\.brainvss\.\d+\.jsonl$/u.test(f))) for (const r of jsonl(join(sdir, f))) if (r.sop) m.set(r.text, r.sop)
  return m
}

// ---- references
const PRONOUNS = new Set(['i', 'me', 'my', 'mine', 'myself', 'you', 'your', 'yours', 'yourself', 'we', 'us', 'our', 'ours', 'he', 'him', 'his', 'she', 'her', 'hers',
  'it', 'its', 'itself', 'they', 'them', 'their', 'theirs', 'this', 'that', 'these', 'those', 'one', 'ones', 'something', 'anything', 'everything', 'nothing',
  'someone', 'anyone', 'everyone', 'what', 'which', 'who', 'whom', 'there', 'here'])
const quoted = (line, key) => [...line.matchAll(new RegExp(`\\s${key}=("(?:[^"\\\\]|\\\\.)*")`, 'gu'))].map(m => { try { return JSON.parse(m[1]) } catch { return '' } }).filter(Boolean)
/** The noun phrases of a brainVSS syntax circuit: [{phrase, head}] (dependents then head; pronoun heads left out). */
function nounPhrases(sop) {
  const out = []
  for (const line of (sop ?? '').split('\n')) {
    if (!/\ssyntax\.nominal\b/u.test(line)) continue
    const head = quoted(line, 'head')[0]
    if (!head || PRONOUNS.has(head.toLowerCase()) || !/\p{L}/u.test(head)) continue
    const deps = quoted(line, 'dependent').filter(d => !['the', 'a', 'an'].includes(d.toLowerCase()))
    out.push({phrase: [...deps, head].join(' '), head})
  }
  return out
}

/** The numbered candidates of a reference decision: [{id, label, place, piece, head, whole}] in reading order. */
export function candidatesOf(row, d, syntax) {
  const k = row.pieces.indexOf(d.piece)
  const list = [], seen = new Set()
  const add = c => { const key = `${c.place}\0${c.piece}\0${c.label}`; if (seen.has(key)) return; seen.add(key); list.push({id: list.length, ...c}) }
  const msgs = messagesOf(row.context ?? '')
  msgs.forEach((m, mi) => {
    const ps = piecesOf(m.text).filter(p => !p.attachment).map(p => p.text)
    const last = mi === msgs.length - 1
    ps.forEach((p, pi) => {
      const where = `message ${mi + 1}${ps.length > 1 ? `, sentence ${pi + 1}` : ''}`
      for (const np of nounPhrases(syntax.get(p))) add({label: `«${np.phrase}» (${where})`, place: 'message', piece: p, head: np.head})
      if (last && ps.length > 1) add({label: `what this sentence says: «${clip(p, 160)}» (${where})`, place: 'message', piece: p, head: null, whole: true})
    })
    add({label: `the whole message ${mi + 1} (${m.role === 'response' ? "the assistant's reply" : 'what the user wrote'})`, place: 'message', piece: m.text, head: null, whole: true})
  })
  row.pieces.forEach((p, pi) => {
    const where = pi === k ? `input sentence ${pi + 1}, the same sentence` : `input sentence ${pi + 1}`
    for (const np of nounPhrases(syntax.get(p))) add({label: `«${np.phrase}» (${where})`, place: pi === k ? 'same' : 'sentence', piece: p, head: np.head})
    if (pi !== k) add({label: `what this sentence says: «${clip(p, 160)}» (${where})`, place: 'sentence', piece: p, head: null, whole: true})
  })
  // at most 60: the farthest context goes first
  while (list.length > 60) { const i = list.findIndex(c => c.place === 'message'); if (i < 0) break; list.splice(i, 1) }
  list.forEach((c, i) => { c.id = i })
  return list
}

/** The candidate (or NONE / OUTSIDE) the rules chose, as a set of answers that mean the rules' choice. */
export function rulesAnswers(d, cands) {
  if (!d.chosen) return new Set(['NONE', 'OUTSIDE'])
  if (d.chosen === 'the unseen reply') return new Set(['OUTSIDE'])
  const atPiece = d.at?.piece, ch = String(d.chosen).toLowerCase()
  const out = new Set()
  for (const c of cands) {
    if (c.piece !== atPiece) continue
    if (c.whole && /^(?:clause|attachment):/u.test(ch)) out.add(c.id)
    if (c.head && (c.head.toLowerCase() === ch || c.label.toLowerCase().includes(`«${ch}`) || c.label.toLowerCase().includes(` ${ch}»`))) out.add(c.id)
  }
  return out
}

const phrase = d => `the word «${d.word}»`
export function choicePrompt(row, d, order) {
  const k = row.pieces.indexOf(d.piece) + 1
  const ms = messagesOf(row.context ?? '')
  return `You read a user's message in a chat session and choose what one word refers to.

SESSION. Earlier messages (context):
${ms.length ? ms.map((m, i) => `[message ${i + 1}, ${m.role === 'request' ? 'user' : m.role === 'response' ? 'assistant reply (its end only)' : m.role}] ${clip(m.text, 3000)}`).join('\n') : '(none: the input is the first message)'}

INPUT (the user's new message), cut in sentences:
${row.pieces.map((p, i) => `[sentence ${i + 1}] ${clip(p, 600)}`).join('\n')}

QUESTION. In sentence ${k}, ${phrase(d)}: what does it refer to? Choose ONE of the candidates.
${order.map((c, i) => `${i + 1}. ${c.label}`).join('\n')}
NONE. It refers to nothing: "it" in "it rains" or "it is easy to", a generic "they", a word that introduces something new.
OUTSIDE. It refers to something that is not in the shown text: an earlier reply that is not shown, the situation, the world.
Resolve the word from the session whenever you can: the thing talked about, what an earlier message says, an ellipsis of the previous turn. Choose OUTSIDE only when the thing truly cannot be found in the shown text.

Answer with exactly one line and nothing else:
ANSWER <number>
or
ANSWER NONE
or
ANSWER OUTSIDE
`
}
/** Strict: the whole answer is one line ANSWER <n>|NONE|OUTSIDE -> candidate id, 'NONE', 'OUTSIDE', or null. */
export function parseChoice(answer, order) {
  const m = /^ANSWER\s+(\d{1,3}|NONE|OUTSIDE)\.?$/iu.exec((answer ?? '').trim())
  if (!m) return null
  const v = m[1].toUpperCase()
  if (v === 'NONE' || v === 'OUTSIDE') return v
  const c = order[Number(v) - 1]
  return c ? c.id : null
}
const rotate = (a, n) => a.slice(n).concat(a.slice(0, n))

/** The class the hint head learns (train-by-judging.mjs refs column) of a confirmed choice. */
export function fixEntry(choice, cands) {
  if (choice === 'NONE') return {refers: 'none', where: 'none', antecedent: null, means: null}
  if (choice === 'OUTSIDE') return {refers: 'outside', where: 'outside', antecedent: null, means: null}
  const c = cands[choice]
  return {refers: c.place === 'same' ? 'same' : 'outside', where: c.place, antecedent: c.place === 'same' ? c.head : null, means: c.label}
}

async function fixRefs(dir, run, {maxUsd, jobs, cost, confirm = 'qwen'}) {
  const base = jsonl(join(dir, 'baseline.jsonl')), syntax = syntaxMap(dir), {call, deepseek, spent} = llm({maxUsd})
  const rejected = new Map(readJudged({kind: 'reference'}).filter(r => r.rules === REF_RULES && r.run === run && r.verdict === 'rejected' && r.decision === 'reference').map(r => [refKey(r), r]))
  const stored = new Set(readJudged({kind: 'reference'}).filter(r => r.rules === REF_FIX_RULES).map(refKey))
  const items = []
  for (const row of base) for (const d of row.decisions ?? []) {
    if (d.kind !== 'reference' || !d.piece || !row.pieces?.includes(d.piece)) continue
    const key = refKey({context: row.context, input: row.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_RULES})
    if (rejected.has(key)) items.push({row, d, probe: rejected.get(key)})
  }
  const counts = {rejected: items.length, asked: 0, qwenAnswered: 0, qwenAgree: 0, sameAsRules: 0, deepseekAsked: 0, deepseekAgree: 0, confirmed: 0, byClass: {}, alreadyStored: 0}
  const records = [], seen = new Set()
  await pool(items, jobs, async ({row, d, probe}) => {
    const fixKey = refKey({context: row.context, input: row.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_FIX_RULES})
    if (seen.has(fixKey)) return
    seen.add(fixKey)
    if (stored.has(fixKey)) { counts.alreadyStored++; return }
    const cands = candidatesOf(row, d, syntax)
    const fwd = cands, rev = [...cands].reverse()
    counts.asked++
    const [r1, r2] = [await call(choicePrompt(row, d, fwd), {kind: 'ref-judge'}), await call(choicePrompt(row, d, rev), {kind: 'ref-judge'})]
    const c1 = parseChoice(r1?.content, fwd), c2 = parseChoice(r2?.content, rev)
    if (c1 === null || c2 === null) return
    counts.qwenAnswered++
    // the engine(s) that answered the two choices (pworker's x-pworker-upstream; the old Qwen label for qwen)
    const engine = mergeEngines(r1.engine, r2.engine)
    const rec = {kind: 'reference', context: row.context ?? '', input: row.input, piece: d.piece, word: d.word ?? null, decision: d.kind, chosen: d.chosen ?? null,
      chosen_at: d.at ?? null, count: d.count ?? null, where: null, means: null, verdict: 'rejected', note: null, judge: engineLabel(confirm === 'deepseek' ? QWEN_DEEPSEEK_FIX_JUDGE : QWEN_FIX_JUDGE, engine), rules: REF_FIX_RULES,
      run, source: `reference fix of ${probe.run}`, fix: {qwen: [c1, c2].map(c => typeof c === 'number' ? cands[c].label : c), deepseek: null, candidates: cands.length, engine}}
    if (c1 !== c2) { rec.note = 'Qwen chose differently in the two orders'; records.push(rec); return }
    counts.qwenAgree++
    if (rulesAnswers(d, cands).has(c1)) { counts.sameAsRules++; rec.note = "Qwen chose the rules' choice, which the probe rejected"; records.push(rec); return }
    if (confirm === 'deepseek') {
      const third = rotate(cands, Math.floor(cands.length / 2))
      const a3 = await deepseek(choicePrompt(row, d, third))
      if (a3 === null) return    // cap or failure: asked again in a later run
      counts.deepseekAsked++
      const c3 = parseChoice(a3.trim().split('\n').filter(Boolean).at(-1), third)
      rec.fix.deepseek = typeof c3 === 'number' ? cands[c3].label : c3
      if (c3 !== c1) { rec.note = 'DeepSeek chose differently'; records.push(rec); return }
      counts.deepseekAgree++
    }
    counts.confirmed++
    const e = fixEntry(c1, cands)
    counts.byClass[e.refers] = (counts.byClass[e.refers] ?? 0) + 1
    Object.assign(rec, {verdict: 'accepted', where: e.where, means: e.means, note: 'confirmed'})
    rec.fix = {...rec.fix, ...e}
    records.push(rec)
  })
  const written = appendJudged(run, records)
  const out = {...counts, written, deepseek: {...spent}}
  if (cost) writeFileSync(resolve(cost), JSON.stringify(out, null, 1) + '\n')
  console.log(`fix refs: ${JSON.stringify(out)}`)
}

// ---- goals
export const TYPES = (() => {
  const t = readFileSync(join(here, '../../../docs/semantic-goal/README.md'), 'utf8')
  const a = t.indexOf('| Type | What a later stage does |'), b = t.indexOf('\n\n', a)
  return t.slice(a, b).trim()
})()
const shortText = sop => sop.replace(/text=("(?:[^"\\]|\\.)*")/gu, (all, raw) => {
  let t; try { t = JSON.parse(raw) } catch { return all }
  return t.length < 120 ? all : `text=«${t.slice(0, 50).replace(/\n/gu, ' ')}…${t.slice(-40).replace(/\n/gu, ' ')}» (${t.length} characters)`
})
// The owner's rules of complete wires and of inferred roles, as the rewrite prompt states them (also write-rare.mjs).
export const COMPLETE_RULE = `COMPLETE AND INTELLIGIBLE (the owner's rule): every action or state wire has its doer (agent; for a state, the thing it is said of as theme) and the roles its verb needs (an object role such as theme filled when the verb takes an object); every thing wire has a concept or a name; no vague fragments. What the text does not say must be resolved from the context: the implied speaker (user) or addressee (assistant), an ellipsis completed from the previous turn, the thing talked about. Only when the thing truly cannot be found in the session, leave it unresolved: a query wire with the criteria the text gives (quantity=1 or several, animacy=human|nonhuman, gender, property, the noun if said), never the pronoun word. A reply the user reacts to but that is not shown is @q query concept="reply" possessor=assistant inferred=concept inferred=possessor; the verb 'be' gets concept="be"; 'how much' with no noun is concept="amount" quantity=asked.`
export const INFERRED_RULE = `INFERRED ROLES. You may also add a role that the user did not say but that the session makes clear and that a later stage needs: a time, place, beneficiary, purpose or condition carried over from an earlier sentence or message, the implied addressee (recipient=assistant or user), the object of a verb whose object was left out (ellipsis). Add it as an ordinary key (and a wire for its thing when needed) and mark it on the same wire with inferred=<that key>, written last (docs/semantic-goal/form.md, "Said or inferred"): e.g. @i2 semantic-goal.info concept="eat" agent=$q1 time="now" inferred=agent. Mark only what is inferred, never what the input says. Add nothing that is merely possible.`
let fixHead
export function goalHead() {
  if (fixHead) return fixHead
  const {rules, settled, keys, shots} = formParts()
  fixHead = `You correct goal circuits of the semantic-goal layer. A program wrote one circuit for each thing the user stated or asked; judges checked each circuit wire by wire and found some wires wrong. Your job: rewrite ONLY the wrong wires of each circuit so that it says what the user meant, under the RULES below. Keep every wire the judges did not find wrong exactly as it is (same id, type, keys and values), unless a fix forces a change (a reference to a wire you removed, a wire a fix needs). You may add a wire when a role needs a thing of its own, and remove a wire that is invented. Do not change what the goal is about.
${COMPLETE_RULE}
${INFERRED_RULE}
Below: the RULES of the form, the SETTLED CASES, the 20 WIRE TYPES (the only types allowed: semantic-goal.<type>), the KEYS of the schema in their required order, EXAMPLES of correct circuits, then the session, the input and the circuits to correct.

RULES:
${rules}
SETTLED CASES:
${settled}

WIRE TYPES:
${TYPES}

KEYS (in order): ${keys.join(' ')}

FORM. One wire per line: @<id> semantic-goal.<type> key=value … Keys of a wire in the order of KEYS. Every value is one word (base form, corrected spelling) in double quotes, a whole number, an atom, or a $reference to a wire of the same circuit; an attachment's text is copied exactly from the input. The goal wire is first, then its things, then copies of the goals it names in given/depends (copies have no given/depends of their own). Every wire is reached from the goal.

EXAMPLES (JSON: context, input, goals):
${shots.map(x => JSON.stringify(x)).join('\n')}
`
  return fixHead
}
// notes (optional): extra text put before the session (rewrite-rejected.mjs: frequent judge causes, content words);
// a retry entry may name its findings with `label` (default: the checker's findings).
export function goalPrompt(row, items, retry = null, notes = '') {
  const ms = messagesOf(row.context ?? '')
  return goalHead() + (notes ? '\n' + notes.trim() + '\n' : '') + `
SESSION. Earlier messages (context):
${ms.length ? ms.map((m, i) => `[message ${i + 1}, ${m.role === 'request' ? 'user' : m.role === 'response' ? 'assistant reply (its end only)' : m.role}] ${clip(m.text, 3000)}`).join('\n') : '(none: the input is the first message)'}

INPUT (the user's new message):
${clip(row.input, 6000)}

CIRCUITS TO CORRECT:
${items.map((it, k) => `--- goal ${k + 1}
${shortText(it.sop)}
findings of the judges and of the completeness check (wires not listed were judged right):
${it.findings.map(f => `  ${f}`).join('\n')}${retry?.has(k) ? `\nyour earlier rewrite:\n${retry.get(k).rewrite}\n${retry.get(k).label ?? "the checker's findings on it (fix them)"}: ${JSON.stringify(retry.get(k).form)}` : ''}`).join('\n')}

Answer with JSON lines only, one per goal, nothing else (no prose, no code fences):
{"goal": <number>, "circuit": "<the corrected circuit, wires joined by \\n>"}
`
}
/** The judges' findings on the wrong wires of a goal: lines "<wire> <cause> «words» why (judge)". */
export function findingsOf(e) {
  const out = []
  for (const [who, v] of [['first judge', e.first], ['appeal judge', e.appeal]]) {
    if (!v || v.verdict !== 'rejected') continue
    for (const w of v.wires ?? []) if (w.ok === false) out.push(`${w.id} wrong ${w.cause ?? 'other'}${w.words ? ` «${w.words}»` : ''}${w.why ? ' ' + w.why : ''} (${who})`)
  }
  return [...new Set(out)]
}
export const formFindings = sop => {
  const generic = checkCircuit(sop, goalSchemaChecked)          // the check of `bin/soplang-nlu check --schema schemas/semantic-goal/schema.sop`
  const form = checkForm(sop)
  const seen = new Set(), all = []
  for (const f of [...generic, ...form]) { const k = JSON.stringify(f); if (!seen.has(k)) { seen.add(k); all.push(f) } }
  return all.filter(f => !(f.code === 'wrong-wire-type' && form.every(g => g.code !== 'wrong-wire-type')))
}
// Completeness (owner, 2026-12-07: circuits must be complete and intelligible): checkComplete of lib/semantic-goal.mjs
// (docs/semantic-goal/form.md, "Complete wires"), on the goal's own wires (the copies of linked goals are checked in
// their own circuit). Blocking: missing-content, missing-argument (doer, holder, object), missing-wire. A pronoun left as
// the content word (undecided-reference) is shown to the LLM and the judge as a hint, not blocking: it is right when
// the thing truly is outside the text (settled cases 10, 14, 17).
const BLOCKING = new Set(['missing-content', 'missing-argument', 'missing-wire'])
export function completeness(sop, {all = false} = {}) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return [{code: 'not-a-circuit', gap: 'form'}] }
  const own = wires.length ? reachable(wires, wires[0].id, {links: false}) : new Set()
  return checkComplete(sop).filter(f => (!f.wire || own.has(f.wire)) && (all || BLOCKING.has(f.code)))
}
export const allFindings = sop => { const f = formFindings(sop); return f.length ? f : completeness(sop) }
export const gapLine = g => `${g.wire} incomplete ${g.gap ?? g.code}${g.key ? ` (${g.key})` : ''}${g.value ? ` «${g.value}»` : ''} (completeness check)`

/** The roles a circuit marks as inferred (key inferred=<key>, form.md "Said or inferred"): ["<wire> <key>"]. */
export function inferredOf(sop) {
  let wires; try { wires = parseGoalCircuit(sop) } catch { return [] }
  return wires.flatMap(w => w.slots.filter(([k]) => k === 'inferred').map(([, v]) => `${w.id} ${v}`))
}
/** -> Map(goal index -> {sop, inferred, engine}) from JSON lines (goal-lines.mjs: strict, or the lenient reading of a
 * wrapped Copilot answer); engine: the engine that wrote the answer. */
export function parseRewrites(answer, n, engine = QWEN) {
  const got = new Map()
  for (const v of readGoalLines(answer, {keepEmpty: true})) {
    const k = Number(v.goal) - 1
    if (!(k >= 0 && k < n) || got.has(k)) continue
    got.set(k, {sop: v.circuit, inferred: inferredOf(v.circuit), engine, absorbed: v.absorbed ?? []})
  }
  return got
}

/** The final checks of a rewrite (after the one retry): null when it passes, else the reason: formBad (schema or form),
 * incomplete (completeness), unchanged (same core as the original), typeChanged (the goal wire's type changed while no
 * finding says the type is wrong: "<id> wrong type" of the judges here, "<id>: type" of a DeepSeek verdict note). */
export function rewriteProblem(it, rw) {
  if (formFindings(rw).length) return 'formBad'
  if (completeness(rw).length) return 'incomplete'
  let same = false
  try { same = goalCore(rw) === goalCore(it.sop) } catch {}
  if (same) return 'unchanged'
  // the goal stays the same goal: its type changes only when a judge found the type of the goal wire wrong
  let o, n
  try { [o, n] = [parseGoalCircuit(it.sop)[0], parseGoalCircuit(rw)[0]] } catch { return 'formBad' }
  if (o.type !== n.type && !it.findings.some(f => f.startsWith(`${o.id} wrong type`) || f.startsWith(`${o.id}: type`))) return 'typeChanged'
  return null
}

async function fixGoals(dir, run, {engine, maxUsd, jobs, cost, out, limit, complete = true}) {
  const base = jsonl(join(dir, 'baseline.jsonl')), {call, deepseek, spent} = llm({maxUsd})
  const f = finalGoals(judgeRules(undefined, {complete}).name)   // the verdicts of the rules of complete wires (--completeness off: the rules before)
  const coreKey = (b, sop) => { try { return JSON.stringify([b.context ?? '', b.input, goalCore(sop)]) } catch { return null } }
  const rows = []
  const counts = {rejected: 0, goalLevel: 0, incompleteAccepted: 0, toRewrite: 0, rows: 0, answered: 0, formOk: 0, formRetried: 0, formBad: 0, incomplete: 0, typeChanged: 0, withInferred: 0, inferredRoles: 0, unchanged: 0, noAnswer: 0}
  for (const b of base) {
    const items = [], done = new Set()
    for (const sop of b.goals ?? []) {
      const ck = coreKey(b, sop); if (!ck || done.has(ck)) continue
      done.add(ck)
      const e = f.get(ck)
      if (!e?.final || (e.first?.run !== run && e.final.run !== run)) continue
      if (e.final.verdict === 'accepted') {
        // accepted by the judges but incomplete (owner 2026-12-07): rewritten like a rejection; the original is not stored
        const gaps = completeness(sop)
        if (gaps.length) { counts.incompleteAccepted++; items.push({sop, findings: gaps.map(gapLine), incomplete: true}) }
        continue
      }
      if (e.final.verdict !== 'rejected') continue
      counts.rejected++
      if (e.final.goal_ok === false || !(e.final.wires ?? []).some(w => w.ok === false)) { counts.goalLevel++; continue }
      items.push({sop, findings: [...findingsOf(e), ...completeness(sop, {all: true}).map(gapLine)]})
    }
    if (items.length) rows.push({row: b, items})
  }
  const todo = limit ? rows.slice(0, limit) : rows
  counts.toRewrite = todo.reduce((s, r) => s + r.items.length, 0); counts.rows = todo.length
  // -> {content, engine}: engine = the engine that answered (pworker's x-pworker-upstream), 'deepseek' for --engine deepseek (Vibe)
  // the retry with the checker's findings asks the writer-retry model (writer-strong)
  const ask = engine === 'qwen' ? (p, role = 'writer') => call(p, {maxTokens: 3000, kind: 'goal-write', role}) : async p => { const c = await deepseek(p); return c === null ? null : {content: c, engine: 'deepseek'} }
  const results = []
  await pool(todo, jobs, async ({row, items}) => {
    const a = await ask(goalPrompt(row, items))
    if (a === null) { counts.noAnswer += items.length; return }
    const got = parseRewrites(a.content, items.length, a.engine)
    const retry = new Map()
    for (const [k, rw] of got) { const form = allFindings(rw.sop); if (form.length) retry.set(k, {rewrite: rw.sop, form}) }
    if (retry.size) {
      counts.formRetried += retry.size
      const b = await ask(goalPrompt(row, items, retry), 'writer-retry')
      const again = parseRewrites(b?.content, items.length, b?.engine)
      for (const k of retry.keys()) if (again.has(k)) got.set(k, again.get(k))
    }
    const fixes = []
    items.forEach((it, k) => {
      const answer = got.get(k)
      if (!answer) { counts.noAnswer++; return }
      const rw = answer.sop
      counts.answered++
      const problem = rewriteProblem(it, rw)
      if (problem) { counts[problem]++; return }
      counts.formOk++
      if (answer.inferred.length) { counts.withInferred++; counts.inferredRoles += answer.inferred.length }
      fixes.push({original: it.sop, rewrite: rw, engine: answer.engine, findings: it.findings, inferred: answer.inferred, ...(it.incomplete ? {incomplete: true} : {})})
    })
    if (fixes.length) results.push({context: row.context ?? '', input: row.input, goals: fixes.map(x => x.rewrite), fixes})
  })
  const file = out ?? join(dir, `fix-goals.${engine}.jsonl`)
  writeFileSync(file, results.map(r => JSON.stringify(r)).join('\n') + (results.length ? '\n' : ''))
  const o = {engine, ...counts, deepseek: {...spent}}
  if (cost) writeFileSync(resolve(cost), JSON.stringify(o, null, 1) + '\n')
  console.log(`fix goals: ${JSON.stringify(o)} -> ${file}`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), named = {}, words = []
  for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else words.push(args[i]) }
  const [mode, dir, run] = words
  if (!dir || !run || !['refs', 'goals'].includes(mode)) { console.error('Usage: fix-rejected.mjs refs|goals <batchDir> <run> [--engine qwen|deepseek] [--confirm qwen|deepseek] [--max-usd 1] [--cost f] [--out f] [--limit n] [--jobs 8]'); process.exit(2) }
  const opts = {maxUsd: Number(named['max-usd'] ?? 1), jobs: Number(named.jobs ?? 8), cost: named.cost ?? null}
  if (mode === 'refs') await fixRefs(resolve(dir), run, {...opts, confirm: named.confirm ?? 'qwen'})
  else await fixGoals(resolve(dir), run, {...opts, engine: named.engine ?? 'qwen', out: named.out ? resolve(named.out) : null, limit: Number(named.limit ?? 0), complete: named.completeness !== 'off'})
}
