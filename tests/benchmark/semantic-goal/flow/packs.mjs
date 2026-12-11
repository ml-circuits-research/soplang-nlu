// The questions of the semantic-goal training flow (train-flow.mjs) for the local Qwen judge, written for pworker's
// batched phases with compact answers (calibrate format "lines": the model answers one line per request id; owner
// 2026-12-07: many questions in one call, each answered by one short line). For each kind:
//   PREFIX[kind]   the instructions, the same in every call; written to <prompts>/<kind>.txt and included by the
//                  workflows (`${{<kind>.txt}}`), so the batched template is constant text, then `${item}`; the last
//                  line ends with ":" (pworker places its batch rule before that data marker);
//   <kind>Item()   the text of one request (asked alone, the prompt is PREFIX + item);
//   parse<Kind>()  the host-side reading of one answer: the same closed set of values as the `### validate` block of the
//                  phase in workflows/pworker/*.md (a valid answer for the one is valid for the other).
// Kinds: judge (the goal circuits of one row, wire by wire: one verdict per goal on one line), rewrite (the rejected or
// incomplete goals of one row: one JSON object on one line), where (a reference word, blind: the place of its thing),
// right (the rules' decision on a reference word: yes or no), choose (numbered candidates of a rejected decision).
// The texts follow local-wire-judge.mjs and fix-rejected.mjs; only the answer form is compact.
import {mkdirSync, readFileSync, existsSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {checkComplete, parseGoalCircuit} from '../../../../lib/semantic-goal.mjs'
import {messagesOf} from '../../../../lib/goal-session.mjs'
import {judgeRules, V2_RULES_FILE} from '../judge-rules.mjs'
import {goalHead} from '../fix-rejected.mjs'

export const CAUSES = ['type', 'role', 'reference', 'missing', 'invented', 'grammar', 'form', 'link']
export const GOAL_CAUSES = ['merged', 'split', 'none']
export const PLACES = ['same', 'sentence', 'message', 'outside', 'none']

const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t
/** Token estimate (3.7 characters a token measured on the rules with Qwen's tokenizer; 3.4 to stay on the safe side). */
export const tokensOf = s => Math.ceil(String(s ?? '').length / 3.4)
const asText = a => typeof a === 'string' ? a : a === null || a === undefined ? '' : JSON.stringify(a)
/** An answer as pworker hands it over (batched: the text after the id, JSON when it parses; alone: the whole reply). */
const answerLine = a => asText(a).replace(/<think>[\s\S]*?<\/think>/gu, '').replace(/```\w*/gu, '').trim().split('\n').map(l => l.trim()).filter(Boolean).at(-1)?.replace(/^[-*]\s*/u, '').replace(/[.;]$/u, '') ?? ''

// ---- shared pieces (as local-wire-judge.mjs)
const contextBlock = (context, replyEnd = false) => {
  const ms = messagesOf(context ?? '')
  return ms.length ? ms.map((m, k) => `[message ${k + 1}, ${m.role === 'request' ? 'user' : m.role === 'response' && replyEnd ? 'assistant reply (its end only)' : m.role}] ${clip(m.text, 3000)}`).join('\n') : '(none: the input is the first message)'
}
const piecesBlock = pieces => pieces.map((p, k) => `[sentence ${k + 1}] ${clip(p, 600)}`).join('\n')
export const shortText = sop => sop.replace(/text=("(?:[^"\\]|\\.)*")/gu, (all, raw) => {
  let t; try { t = JSON.parse(raw) } catch { return all }
  return t.length < 120 ? all : `text=«${t.slice(0, 50).replace(/\n/gu, ' ')}…${t.slice(-40).replace(/\n/gu, ' ')}» (${t.length} characters)`
})
/** The wires of the goal itself and its things, not the copies of the goals named in given/depends. */
export function ownIds(goal) {
  let wires; try { wires = parseGoalCircuit(goal) } catch { return [] }
  const byId = new Map(wires.map(w => [w.id, w])), seen = new Set(), queue = [wires[0]?.id]
  while (queue.length) {
    const id = queue.shift()
    if (!id || seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    for (const [k, raw] of byId.get(id).slots) if (raw.startsWith('$') && k !== 'given' && k !== 'depends') queue.push(raw.slice(1))
  }
  return wires.filter(w => seen.has(w.id)).map(w => w.id)
}
const GAP_TEXT = {fragment: 'holds no content word (a fragment)', 'no-verb': 'a statement or question with no verb', 'no-content': 'holds no content word',
  'missing-doer': 'its verb needs a doer and has none', 'missing-object': 'its verb needs an object and has none',
  'dangling-reference': 'refers to no wire', 'undecided-reference': 'a pronoun or pointing word left as the content word'}
const checkerLines = (goal, ids) => [...new Map(checkComplete(goal).filter(f => ids.includes(f.wire)).map(f => [f.wire + f.gap, f])).values()]
  .map(f => `checker: ${f.wire} ${GAP_TEXT[f.gap] ?? f.gap}`).join('\n')

// The most frequent causes of the judge's rejections of rewrites in batch b0002 (role 40, missing 31, type 14, form 10,
// link 7, grammar 6), each with one wrong -> right example from the training rows of that batch, so the writer avoids
// them up front. Training rows only, never eval texts.
export const FREQUENT_FAULTS = `FREQUENT FAULTS (the judge rejected earlier rewrites for these; avoid them):
1. role: a word put in the wrong role, or cut short. "tell me more": wrong recipient as theme "@g1 semantic-goal.task concept=\\"tell\\" agent=assistant theme=user"; right "@g1 semantic-goal.task concept=\\"tell\\" agent=assistant recipient=user ...". "their inventory turnover ratios": wrong property="turn"; right property="turnover" (the written word in base form, never shortened).
2. missing: a said word or nuance dropped. "carbon brushes": wrong concept="carbon-brush" with no quantity; right concept="carbon-brush" quantity=several (a bare plural). "too far north and the commute would be longer": "too far north" must be on the wire it describes, not dropped.
3. type: the goal type does not fit what is said. "the content now is amazing": wrong "@g1 semantic-goal.info concept=\\"amazing\\" ..."; right "@g1 semantic-goal.opinion concept=\\"amazing\\" ..." (a judgement is an opinion). "it's an older laptop": a stated fact is info, not opinion.
4. form: a proper name as concept, or a misspelled word. "sintra sounds fun": wrong @q1 semantic-goal.query concept="Sintra"; right @q1 semantic-goal.query name="Sintra". "advancemet": write the corrected base form "advancement".
5. link: given names only an info, constraint or attachment goal the request needs. "That was a great summary. Can you tell me more about the Civilization games?": wrong given=$g2 where g2 is the opinion about the summary; right: no given to an opinion.
6. grammar: a clause read with the wrong function. "a product is even if either x or y is even": wrong polarity=asked (a yes-or-no question) on the "if" clause; right condition=$i2 with no polarity=asked (it is a condition).
CONTENT WORDS. Every content word (noun, verb, adjective, adverb, name, number) of the part of the input a goal covers must be a value of that goal or of another goal of the row, in base form. A word you leave out on purpose (its meaning is given by the goal's type or an atom value) goes in the key "absorbed" of the answer object: {"1": "<circuit>", "absorbed": {"1": ["<word>"]}}.`

// ---- the instructions (PREFIX: before the case, the same in every call) and the questions (QUESTION: after the case,
// pworker's `### question`): the layout of today's prompts (local-wire-judge.mjs, fix-rejected.mjs), case first and the
// question last; only the answer is compact (one line per request).
// SG_JUDGE_RULES: another rules file for the judge (rewrite-rejected.mjs: the training filter's judge-rules-filter.md)
// The flow's judge has its own compact check paragraph (HOW TO CHECK below), not the answer part of a complete rules
// file, so it stays on v2 (V2_RULES_FILE) when the judge's default moved to v3 (2026-12-11): its prompts and verdict
// names are unchanged until the flow is adapted to v3.
const RULES = judgeRules(process.env.SG_JUDGE_RULES || V2_RULES_FILE, {complete: true})
export const JUDGE_RULES_NAME = RULES.name
export const PREFIX = {
  judge: `You check goal circuits of the semantic-goal layer, WIRE BY WIRE. The RULES of the form come first (the same in every call), then the session, then the goal circuits written for the input.

RULES:
${RULES.text}
HOW TO CHECK. Judge each wire of each goal by itself: is this wire a plausible part of what the user meant, under the RULES? Check its type, its concept, each key and value, and every reference: a $id, or a value that stands for a pronoun or "the X". A reference must be the thing the user meant; a thing the shown text does not hold must stay an undecided query, not be bound to something else. A linking word written as a key (for=, in=, of=, with=, …) is cause form. A reasonable reading is acceptable even if you would write it differently. Judge only what the wire itself says; a problem of another wire is reported on that wire. In a goal, the wires after its own wires are copies of linked goals: do not judge them, but judge on its goal wire whether its given/depends links are right (cause link). Goals are judged each by itself. Then judge each goal as a whole: it is one goal of the input (not several merged, not a piece of one), and the input states or asks such a thing.

`,
  get rewrite() { return goalHead() + '\n' + FREQUENT_FAULTS + '\n\n' },
  where: `You read a user's message in a chat session and say what one word refers to.

`,
  right: `You read a user's message in a chat session and check what a program decided one word refers to.

`,
  choose: `You read a user's message in a chat session and choose what one word refers to.

`,
}
export const QUESTION = {
  judge: `
Judge every wire listed for each goal, then each goal as a whole. Answer with ONE line and nothing else (no headings, no explanations, no copies of wires): the verdicts of goal 1, goal 2, … in order, separated by " | ". The verdict of a goal names each wire listed for it, in order, as <wire> ok, or <wire> <cause> when it is wrong; then GOAL ok, or GOAL merged (several goals merged), GOAL split (a piece of one goal) or GOAL none (the input states or asks no such thing).
cause is one of: ${CAUSES.join(', ')}.
Examples, for one goal with wires g1 q1 q2: "g1 ok q1 reference q2 ok GOAL ok"; for two goals with wires g1 i1 and g1: "g1 type i1 ok GOAL ok | g1 ok GOAL none".
`,
  rewrite: `
Correct each circuit by itself, using the findings. Answer with ONE line holding one JSON object, and nothing else (no prose, no code fences): the goal numbers as keys (the numbers of the "--- goal N" headers of this input: every input starts again at goal 1), each corrected circuit as a string with its wires joined by \\n; optionally the key "absorbed" with the content words you left out on purpose, per goal number. Example: {"1": "@g1 semantic-goal.task concept=\\"write\\" agent=assistant theme=$t1\\n@t1 semantic-goal.task concept=\\"poem\\""}
`,
  where: `
Answer with exactly one line:
WHERE <place> | <the words it means, copied from the text, or a short description>
where <place> is one of:
same      the thing is named in the same sentence as the word
sentence  the thing is named in another sentence of the input (give its number: "sentence 2")
message   the thing is named in an earlier message (give its number: "message 1")
outside   the thing is not in the shown text: an earlier reply of the assistant that is not shown, the situation, the world
none      it is no reference: "it" in "it rains", a generic "you" or "they", or a new thing
`,
  right: `
A thing that is not in the shown text (an earlier reply not shown, the situation) should be left undecided, never bound to another thing by guess. A word that is no reference ("it" in "it rains", a generic "you") is right when left undecided.
Is the program's decision right? Answer with exactly one line:
RIGHT yes
RIGHT no | <at most 12 words: what it really means>
`,
  choose: `
Besides the numbered candidates:
NONE. It refers to nothing: "it" in "it rains" or "it is easy to", a generic "they", a word that introduces something new.
OUTSIDE. It refers to something that is not in the shown text: an earlier reply that is not shown, the situation, the world.
Resolve the word from the session whenever you can: the thing talked about, what an earlier message says, an ellipsis of the previous turn. Choose OUTSIDE only when the thing truly cannot be found in the shown text.
Answer with exactly one line and nothing else:
ANSWER <number>
or
ANSWER NONE
or
ANSWER OUTSIDE
`,
}

/** Writes the instructions to <dir>/<kind>.txt and the questions to <dir>/<kind>.q.txt (the workflows include them); a file is
 * rewritten only when it changed. */
export function writePrompts(dir) {
  mkdirSync(dir, {recursive: true})
  const files = Object.keys(PREFIX).flatMap(kind => [[`${kind}.txt`, PREFIX[kind]], [`${kind}.q.txt`, QUESTION[kind]]])
  for (const [name, text] of files) {
    const f = join(dir, name)
    if (/\$\{[A-Za-z_$]/u.test(text)) throw new Error(`${name} holds a \${…} placeholder; pworker refuses such an include`)
    if (!existsSync(f) || readFileSync(f, 'utf8') !== text) writeFileSync(f, text)
  }
  return dir
}

// ---- items
const session = row => `SESSION. Earlier messages (context):
${contextBlock(row.context)}

INPUT (the user's new message):
${clip(row.input, 6000)}
`
/** goals: [{goal, ids}] of one row. */
export const judgeItem = (row, goals) => session(row) + '\nGOAL CIRCUITS:\n' + goals.map((g, k) => {
  const c = checkerLines(g.goal, g.ids)
  return `--- goal ${k + 1} (wires to judge: ${g.ids.join(' ')})\n${shortText(g.goal)}${c ? '\n' + c : ''}`
}).join('\n') + '\n'

/** items: [{sop, findings, retry: {rewrite, form} | null}] of one row. */
export const rewriteItem = (row, items) => `SESSION. Earlier messages (context):
${contextBlock(row.context, true)}

INPUT (the user's new message):
${clip(row.input, 6000)}

CIRCUITS TO CORRECT:
${items.map((it, k) => `--- goal ${k + 1}
${shortText(it.sop)}
findings of the judges and of the completeness check:
${it.findings.map(f => `  ${f}`).join('\n')}${it.retry ? `\nyour earlier rewrite:\n${it.retry.rewrite}\n${it.retry.label ?? "the checker's findings on it (fix them)"}: ${JSON.stringify(it.retry.form)}` : ''}`).join('\n')}
`

/** One wire of one goal to repair (a child of the repair fork): the session, the goal as it was, its newest rewrite and
 * the judge's cause on that one wire (wire GOAL: the goal as a whole). The answer is the whole circuit, as in rewrite. */
export const wireItem = (row, {sop, rewrite, wire, cause}) => `SESSION. Earlier messages (context):
${contextBlock(row.context, true)}

INPUT (the user's new message):
${clip(row.input, 6000)}

CIRCUITS TO CORRECT:
--- goal 1
${shortText(sop)}
your earlier rewrite:
${rewrite}
${wire === 'GOAL' ? `the judge found the goal as a whole wrong: ${cause}. Write the goal again.` : `fix only wire ${wire}: the judge found it wrong: ${cause}. Keep every other wire exactly as in your earlier rewrite; add a wire only when the fix needs one.`}
`

const phrase = d => d.kind === 'reference' ? `the word «${d.word}»` : d.kind === 'definite' ? `the phrase with «${d.word}» ("the/this/that ${d.word}")`
  : d.kind === 'one-anaphora' ? 'the word «one» ("the last one", "that one")' : 'this short fragment (a phrase with no verb that continues something said before)'
const refSession = row => `SESSION. Earlier messages of the user (context; the assistant's replies are NOT shown):
${contextBlock(row.context)}

INPUT (the user's new message), cut in sentences:
${piecesBlock(row.pieces)}
`
export const whereItem = (row, d) => refSession(row) + `
QUESTION. In sentence ${row.pieces.indexOf(d.piece) + 1}, ${phrase(d)}: what does it refer to?
`
const decided = (row, d) => {
  const k = row.pieces.indexOf(d.piece) + 1
  return !d.chosen ? 'nothing: it is left unresolved, a query wire with the criteria the text gives (quantity=1 or several, animacy, gender, the noun if said), never the pronoun word'
    : d.chosen === 'the unseen reply' ? "the assistant's earlier reply, or something said in it, which is not shown (outside the text)"
    : `«${d.chosen}», ${d.at?.samePiece ? `named in the same sentence ${k}` : d.at?.sameTurn ? `named in sentence ${row.pieces.indexOf(d.at.piece) + 1} of the input` : `named in an earlier message («${clip(d.at?.piece ?? '', 160)}»)`}`
}
export const rightItem = (row, d) => refSession(row) + `
In sentence ${row.pieces.indexOf(d.piece) + 1}, ${phrase(d)}. The program decided that it means: ${decided(row, d)}.
`
export const chooseItem = (row, d, order) => `SESSION. Earlier messages (context):
${contextBlock(row.context, true)}

INPUT (the user's new message), cut in sentences:
${piecesBlock(row.pieces)}

QUESTION. In sentence ${row.pieces.indexOf(d.piece) + 1}, the word «${d.word}»: what does it refer to? Choose ONE of the candidates.
${order.map((c, i) => `${i + 1}. ${c.label}`).join('\n')}
`

// ---- answers (host side; the same closed sets as the `### validate` blocks of the workflows)
/** -> [{wires: [{id, ok, cause, words, why}], goalOk, goalCause}] (one per goal) or null. A goal's verdict is "ok", or its wrong
 * wires as <wire> <cause> (also <wire>:<cause>; a <wire> ok entry is allowed), then GOAL merged|split|none when the goal as a whole is
 * wrong. Goals separated by " | ". The same check as the judge's `### validate` (workflows/pworker/sg-goal.md). */
export function parseJudge(answer, idsList) {
  const parts = answerLine(answer).replace(/^\d+\s+(?=\S)/u, '').replace(/^ANSWER\s+/iu, '').split('|').map(s => s.trim().replace(/[.;,]$/u, ''))
  if (parts.length !== idsList.length) return null
  const out = []
  for (const [k, s] of parts.entries()) {
    const ids = idsList[k], toks = s.replace(/[:=,]/gu, ' ').replace(/@/gu, '').split(/\s+/u).filter(Boolean)
    const wrong = new Map(); let goal = 'ok'
    if (!(toks.length === 1 && /^ok$/iu.test(toks[0]))) {
      if (toks.length % 2) return null
      for (let i = 0; i < toks.length; i += 2) {
        const w = toks[i], v = toks[i + 1].toLowerCase()
        if (/^goal$/iu.test(w)) { if (!(v === 'ok' || GOAL_CAUSES.includes(v))) return null; goal = v; continue }
        if (!(v === 'ok' || CAUSES.includes(v))) return null
        if (!ids.includes(w)) { if (/^[a-z]+\d+$/iu.test(w)) continue; return null } // a wire of a linked goal's copy: not judged here
        if (v !== 'ok') wrong.set(w, v)
      }
    }
    out.push({wires: ids.map(id => wrong.has(id) ? {id, ok: false, cause: wrong.get(id), words: null, why: null} : {id, ok: true, cause: null, words: null, why: null}),
      goalOk: goal === 'ok', goalCause: goal === 'ok' ? null : goal})
  }
  return out
}
/** -> Map(goal index -> circuit) of the asked indexes, or null */
/** The content words the writer left out on purpose, per goal (key "absorbed" of the rewrite answer): Map(index -> [word]). */
export function parseAbsorbed(answer) {
  let v = answer
  if (typeof v === 'string') { const t = v.replace(/```\w*/gu, '').trim(), a = t.indexOf('{'), b = t.lastIndexOf('}'); try { v = JSON.parse(t.slice(a, b + 1)) } catch { return new Map() } }
  const ab = v && typeof v === 'object' ? v.absorbed : null
  return new Map(ab && typeof ab === 'object' ? Object.entries(ab).filter(([, w]) => Array.isArray(w)).map(([k, w]) => [Number(k) - 1, w.map(String)]) : [])
}
export function parseRewrite(answer, n) {
  let v = answer
  if (typeof v === 'string') {
    const s = v.replace(/```\w*/gu, '').trim(), a = s.indexOf('{'), b = s.lastIndexOf('}')
    try { v = JSON.parse(s.slice(a, b + 1)) } catch { return null }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const got = new Map()
  for (let k = 1; k <= n; k++) {
    const c = v[String(k)]
    if (typeof c !== 'string' || !c.trim()) return null
    got.set(k - 1, c.replace(/\r/gu, '').trim())
  }
  return got
}
/** -> {where, means} or null ("WHERE <place> [number] | <words>", today's answer form) */
export const parseWhere = a => {
  const m = /^(?:\d+\s+)?(?:WHERE\s+)?<?([a-z]+)>?[^|]*(?:\|\s*(.*))?$/iu.exec(answerLine(a))
  return m && PLACES.includes(m[1].toLowerCase()) ? {where: m[1].toLowerCase(), means: m[2]?.trim() || null} : null
}
/** -> {right, why} or null ("RIGHT yes" or "RIGHT no | <what it means>") */
export const parseRight = a => {
  const m = /^(?:\d+\s+)?(?:RIGHT\s+)?(yes|no)\b\s*(?:\|\s*(.*))?$/iu.exec(answerLine(a))
  return m ? {right: m[1].toLowerCase() === 'yes', why: m[2]?.trim() || null} : null
}
/** -> candidate id (index in the forward list), 'NONE', 'OUTSIDE' or null */
export function parseChoose(a, order) {
  const s = answerLine(a).toUpperCase().replace(/^ANSWER\s+/u, '')
  if (s === 'NONE' || s === 'OUTSIDE') return s
  if (!/^\d{1,3}$/u.test(s)) return null
  const c = order[Number(s) - 1]
  return c ? c.id : null
}
