// Judge semantic-goal circuits wire by wire with the local Qwen server (tools/local-llm.sh), and probe each reference
// decision of the rules baseline. No paid model is called.
//   node tests/benchmark/semantic-goal/local-wire-judge.mjs wires <baseline.jsonl> <verdicts.jsonl> [--jobs 4] [--per 6] [--rows a,b]
//   node tests/benchmark/semantic-goal/local-wire-judge.mjs refs  <baseline.jsonl> <refs.jsonl>     [--jobs 4]
// wires: one call per row holds up to --per 6 goal circuits not judged yet (the rules of judge-rules.md and the settled
//        reference cases first, the same in every call so the server can reuse the prefix; then context, input,
//        circuits). The model answers one line per wire of each goal itself (copies of the goals it names in
//        given/depends are shown but not judged) and one line per goal as a whole. Output: one line per goal
//        {context, input, goal, wires: [{id, ok, cause, words, why}], goalOk, goalCause}. A goal judged in full is kept
//        in a goal cache shared by all runs (goals.<hash of the rules>.jsonl in the cache folder), so it is never judged
//        twice under the same rules.
// refs:  for every reference decision of the input logged by the baseline (a pronoun, "the X", "one", a fragment), two
//        calls: WHERE (blind: what the word points to: the same sentence, another sentence of the input, an earlier
//        message, outside the shown text, or no reference) and RIGHT (the rules' choice shown: is it the thing meant?).
//        Output: one line per decision {context, input, kind, word, piece, chosen, at, where, means, right, why}.
// Calls: thinking off, temperature 0; answers cached by the SHA-256 of the prompt in .local-data/semantic-goal/local-judge
// (a goal or a question asked before is never asked again). The server URL: LOCAL_LLM_URL (default 127.0.0.1:8090).
import {createHash} from 'node:crypto'
import {appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {messagesOf} from '../../../lib/goal-session.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode, inFile, outFile] = files
const url = (process.env.LOCAL_LLM_URL ?? 'http://127.0.0.1:8090') + '/v1/chat/completions'
const cacheDir = resolve(here, '../../../.local-data/semantic-goal/local-judge'); mkdirSync(cacheDir, {recursive: true})
const jobs = Number(named.jobs ?? 4)

async function ask(prompt, maxTokens = 1200) {
  const file = join(cacheDir, createHash('sha256').update('v1\n' + prompt).digest('hex').slice(0, 24) + '.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).content
  for (let attempt = 1; attempt <= 3; attempt++) {
    const body = {model: 'qwen4-35b-a3b', messages: [{role: 'user', content: prompt}], temperature: attempt === 1 ? 0 : 0.3, reasoning_effort: 'none', max_tokens: maxTokens}
    const started = Date.now()
    try {
      const res = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout(1200 * 1000)})
      const e = await res.json(), c = e?.choices?.[0]
      if (c?.finish_reason === 'stop') {
        writeFileSync(file, JSON.stringify({content: c.message.content, usage: e.usage, seconds: (Date.now() - started) / 1000}))
        return c.message.content
      }
      process.stderr.write(`call failed (${c?.finish_reason ?? res.status}): ${JSON.stringify(e).slice(0, 200)}\n`)
    } catch (err) { process.stderr.write(`call error: ${err.message}\n`); await new Promise(r => setTimeout(r, 30000)) }
  }
  return null
}

/** Run fn over items with at most `jobs` calls at once. */
async function pool(items, fn) {
  let next = 0
  await Promise.all(Array.from({length: jobs}, async () => { while (next < items.length) { const k = next++; await fn(items[k], k) } }))
}

const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t
const contextBlock = context => {
  const ms = messagesOf(context)
  return ms.length ? ms.map((m, k) => `[message ${k + 1}, ${m.role === 'request' ? 'user' : m.role}] ${clip(m.text, 3000)}`).join('\n') : '(none: the input is the first message)'
}
// The rules of the form, then the settled cases on references (form.md 10, 14, 17; owner 2026-12-06).
// --rules <file> judges under another text of the rules (as the six-type rules of step 1, to compare runs judged before).
const RULES = readFileSync(named.rules ? resolve(named.rules) : join(here, 'judge-rules.md'), 'utf8') + `
References not found in the text (owner, 2026-12-06): a pronoun or "the X"/"this X"/"your X" whose thing is not in the
shown messages (an earlier reply the row does not hold, the situation, the world) is written as an undecided reference,
a query wire for the word itself (\`@q1 semantic-goal.query concept="suggestion" possessor=assistant\`; "it" alone:
\`concept="it"\`). It is never bound to some other thing of the text by guess. Binding it to a wrong thing is an error
(cause reference). A role whose word is left out is filled only when the context names the thing clearly.
`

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
function wirePrompt(row, batch) {
  return `You check goal circuits of the semantic-goal layer, WIRE BY WIRE. The RULES of the form come first (the same in every call), then the session, then the goal circuits written for the input.

RULES:
${RULES}
HOW TO ANSWER. Judge each wire of each goal by itself: is this wire a plausible part of what the user meant, under the RULES? Check its type, its concept, each key and value, and every reference: a $id, or a value that stands for a pronoun or "the X". A reference must be the thing the user meant; a thing the shown text does not hold must stay an undecided query, not be bound to something else. A linking word written as a key (for=, in=, of=, with=, …) is cause form. A reasonable reading is acceptable even if you would write it differently. Judge only what the wire itself says; a problem of another wire is reported on that wire. In a goal, the wires after its own wires are copies of linked goals: do not judge them, but judge on @g1 whether its given/depends links are right (cause link). Goals are judged each by itself.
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
${batch.map((b, k) => `--- goal ${k + 1} (wires to judge: ${b.ids.join(' ')})\n${shortText(b.goal)}`).join('\n')}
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
const doneKeys = new Set(existsSync(outFile) ? readFileSync(outFile, 'utf8').split('\n').filter(Boolean).map(l => { const v = JSON.parse(l); return JSON.stringify([v.context, v.input, v.goal ?? v.kind + v.word + v.piece + v.chosen]) }) : [])

if (mode === 'wires') {
  // Goal-level cache shared by every reader's run: a goal judged once (same context, input and circuit) is not judged again.
  // One goal cache per version of the judge's rules (the hash of RULES): a change of the rules judges every goal again.
  const goalCache = join(cacheDir, `goals.${createHash('sha256').update(RULES).digest('hex').slice(0, 12)}.jsonl`), cached = new Map()
  if (existsSync(goalCache)) for (const l of readFileSync(goalCache, 'utf8').split('\n').filter(Boolean)) { const v = JSON.parse(l); cached.set(JSON.stringify([v.context, v.input, v.goal]), v) }
  const calls = []
  let reused = 0
  rows.forEach((row, r) => {
    if (only && !only.has(r)) return
    const todo = []
    for (const goal of [...new Set(row.goals)]) {
      const key = JSON.stringify([row.context, row.input, goal])
      if (doneKeys.has(key)) continue
      if (cached.has(key)) { appendFileSync(outFile, JSON.stringify({...cached.get(key)}) + '\n'); reused++; continue }
      let wires
      try { wires = parseGoalCircuit(goal) } catch { wires = [] }
      const ids = ownIds(wires)
      if (!ids.length) { appendFileSync(outFile, JSON.stringify({context: row.context, input: row.input, goal, wires: [], goalOk: false, goalCause: 'form'}) + '\n'); continue }
      todo.push({goal, ids})
    }
    for (let k = 0; k < todo.length; k += PER_CALL) calls.push({row, batch: todo.slice(k, k + PER_CALL)})
  })
  let n = 0, goals = 0
  await pool(calls, async ({row, batch}) => {
    const answer = await ask(wirePrompt(row, batch), 400 + 60 * batch.reduce((s, b) => s + b.ids.length + 1, 0))
    if (answer === null) return
    readWires(answer, batch).forEach((v, k) => {
      const line = JSON.stringify({context: row.context, input: row.input, goal: batch[k].goal, ...v})
      appendFileSync(outFile, line + '\n')
      if (v.wires.every(w => w.ok !== null)) appendFileSync(goalCache, line + '\n')
      goals++
    })
    if (++n % 20 === 0) console.log(`${n} of ${calls.length} calls`)
  })
  console.log(`wires: ${goals} goals judged in ${n} calls; ${reused} reused from the goal cache`)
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
  const loc = !d.chosen ? 'nothing: it is left as an undecided reference (a query for the word itself, the thing is outside the text)'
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
  const todo = items.filter(({row, d}) => !doneKeys.has(JSON.stringify([row.context, row.input, d.kind + (d.word ?? null) + d.piece + d.chosen])))
  let n = 0
  await pool(todo, async ({row, d}) => {
    const [w, r] = [await ask(wherePrompt(row, d), 200), await ask(rightPrompt(row, d), 200)]
    if (w === null || r === null) return
    const wm = /WHERE\s+(\w+)[^|]*\|?\s*(.*)/iu.exec(w ?? ''), rm = /RIGHT\s+(yes|no)\b\s*\|?\s*(.*)/iu.exec(r ?? '')
    const where = WHERE.includes(wm?.[1]?.toLowerCase()) ? wm[1].toLowerCase() : null
    appendFileSync(outFile, JSON.stringify({context: row.context, input: row.input, kind: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen, at: d.at,
      count: d.count, where, means: wm?.[2]?.trim() ?? null, whereRaw: where ? undefined : w, right: rm ? rm[1].toLowerCase() === 'yes' : null, why: rm?.[2]?.trim() || null}) + '\n')
    if (++n % 50 === 0) console.log(`${n} of ${todo.length} references`)
  })
  console.log(`refs: ${n} decisions judged of ${todo.length} to do (${items.length} in all)`)
}
