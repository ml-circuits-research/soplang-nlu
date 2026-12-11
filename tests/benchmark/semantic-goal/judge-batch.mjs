// The batched request of the wire judge for `pworker job batch --model judge` (many goals of several rows in one call)
// and the reading of its answers: the same rules and answer format as local-wire-judge.mjs wires. Shared by
// judge-differing.mjs (paired comparison of two rule versions) and good-readings.mjs (a run judges only the goals that
// differ from a good reading); taken out of judge-differing.mjs on 2026-12-11 with byte-identical requests.
//   items: [{context, input, goal, ids}] (ids: the goal's own wires, ownIds), in row order
//   buildCalls(items, {per, chars}) -> calls [{groups: [{context, input, goals: [{goal, ids}]}], goals, chars}]
//   requestLines(calls, rules) -> the lines of requests.jsonl; itemLines(calls) -> the lines of items.jsonl
//   readWires(answer, batch) -> per goal of the call {wires: [{id, ok, cause, words, why}], goalOk, goalCause}
import {checkComplete} from '../../../lib/semantic-goal.mjs'
import {messagesOf} from '../../../lib/goal-session.mjs'

export const rowKey = r => JSON.stringify([r.context ?? '', r.input])

/** The goal's own wires: @g1 and the wires it reaches through roles (not through given/depends: those are copies). */
export function ownIds(wires) {
  const byId = new Map(wires.map(w => [w.id, w])), seen = new Set(), queue = [wires[0]?.id]
  while (queue.length) {
    const id = queue.shift()
    if (!id || seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    for (const [k, raw] of byId.get(id).slots) if (raw.startsWith('$') && k !== 'given' && k !== 'depends') queue.push(raw.slice(1))
  }
  return wires.filter(w => seen.has(w.id)).map(w => w.id)
}

// ---- the prompt: several items (a session and an input each) in one call; goals are numbered across the call.
const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t
const contextBlock = context => {
  const ms = messagesOf(context)
  return ms.length ? ms.map((m, k) => `[message ${k + 1}, ${m.role === 'request' ? 'user' : m.role}] ${clip(m.text, 3000)}`).join('\n') : '(none: the input is the first message)'
}
const GAP_TEXT = {fragment: 'holds no content word (a fragment)', 'no-verb': 'a statement or question with no verb', 'no-content': 'holds no content word',
  'missing-doer': 'its verb needs a doer and has none', 'missing-object': 'its verb needs an object and has none',
  'dangling-reference': 'refers to no wire', 'undecided-reference': 'a pronoun or pointing word left as the content word'}
const checkerLines = (goal, ids) => [...new Map(checkComplete(goal).filter(f => ids.includes(f.wire)).map(f => [f.wire + f.gap, f])).values()].map(f => `checker: ${f.wire} ${GAP_TEXT[f.gap] ?? f.gap}`).join('\n')
const shortText = sop => sop.replace(/text=("(?:[^"\\]|\\.)*")/gu, (all, raw) => {
  let t; try { t = JSON.parse(raw) } catch { return all }
  return t.length < 120 ? all : `text=«${t.slice(0, 50).replace(/\n/gu, ' ')}…${t.slice(-40).replace(/\n/gu, ' ')}» (${t.length} characters)`
})
// The paragraph on how to judge of rules v2 and older; a complete rules file (judge-rules.mjs, v3) brings its own.
const HOW_V2 = "HOW TO ANSWER. Judge each goal only against its own item (its session and input). Judge each wire of each goal by itself: is this wire a plausible part of what the user meant, under the RULES? Check its type, its concept, each key and value, and every reference: a $id, or a value that stands for a pronoun or \"the X\". A reference must be the thing the user meant; a thing the shown text does not hold must stay an undecided query, not be bound to something else. A linking word written as a key (for=, in=, of=, with=, …) is cause form. A reasonable reading is acceptable even if you would write it differently. Judge only what the wire itself says; a problem of another wire is reported on that wire. In a goal, the wires after its own wires are copies of linked goals: do not judge them, but judge on @g1 whether its given/depends links are right (cause link). Goals are judged each by itself."
export const CAUSES = ['type', 'role', 'reference', 'missing', 'invented', 'grammar', 'form', 'link']
/** The text of one call. rules: {text, answer} of judgeRules(). */
export function prompt(groups, {text: RULES, answer: ANSWER}) {
  let k = 0
  const items = groups.map((g, i) => `=== ITEM ${i + 1}
SESSION. Earlier messages (context):
${contextBlock(g.context)}

INPUT (the user's new message):
${clip(g.input, 6000)}

GOAL CIRCUITS of item ${i + 1}:
${g.goals.map(b => { k++; const c = checkerLines(b.goal, b.ids); return `--- goal ${k} (wires to judge: ${b.ids.join(' ')})\n${shortText(b.goal)}${c ? '\n' + c : ''}` }).join('\n')}`)
  return `You check goal circuits of the semantic-goal layer, WIRE BY WIRE. The RULES of the form come first (the same in every call), then several ITEMS: each item is a session and an input of its own, with goal circuits written for that input.

RULES:
${RULES}
${ANSWER ? 'HOW TO ANSWER. Judge each goal only against its own item (its session and input). ' + ANSWER.replace(/^HOW TO ANSWER\.\s*/u, '') : HOW_V2}
Answer with lines only, nothing else: no headings, and do not copy the wire, write only its id. Goals are numbered across the items. For goal <k>, one line per wire listed for it, in that order:
<k> <wire> ok
<k> <wire> wrong <cause> «<the words of the input concerned>» <at most 12 words why>
cause is one of: ${CAUSES.join(', ')}
Example of the start of an answer: "1 g1 ok", "1 q1 wrong reference «it» the thing meant is the report", "1 GOAL ok", "2 g1 ok".
Then one line for goal <k> as a whole:
<k> GOAL ok                       (it is one goal of the input: not several merged, not a piece of one)
<k> GOAL wrong merged|split|none  <at most 12 words why>   (none: the input states or asks no such thing)

${items.join('\n\n')}
`
}

/** Calls: whole rows in order, at most `per` goals and about `chars` characters of items each. */
export function buildCalls(items, {per = 10, chars: maxChars = 24000} = {}) {
  const calls = []
  let cur = null
  const size = it => (it.context?.length ?? 0) + Math.min(it.input.length, 6000) + it.goal.length
  for (const it of items) {
    const key = rowKey(it)
    if (!cur || cur.goals >= per || cur.chars + size(it) > maxChars && cur.goals) cur = calls[calls.push({groups: [], goals: 0, chars: 0}) - 1]
    let g = cur.groups.at(-1)
    if (!g || rowKey(g) !== key) { g = {context: it.context, input: it.input, goals: []}; cur.groups.push(g); cur.chars += (it.context?.length ?? 0) + Math.min(it.input.length, 6000) }
    g.goals.push({goal: it.goal, ids: it.ids}); cur.goals++; cur.chars += it.goal.length
  }
  return calls
}
/** The lines of items.jsonl (what each call asks about, for reading the answers back). */
export const itemLines = calls => calls.map((c, i) => JSON.stringify({id: 'c' + i, groups: c.groups}))
/** The lines of requests.jsonl: one chat request per call, for `pworker job batch`. */
export const requestLines = (calls, rules) => calls.map((c, i) => JSON.stringify({id: 'c' + i, messages: [{role: 'user', content: prompt(c.groups, rules)}],
  temperature: 0, reasoning_effort: 'none', max_tokens: 600 + 60 * c.groups.reduce((s, g) => s + g.goals.reduce((t, b) => t + b.ids.length + 1, 0), 0)}))

/** The answer lines of a call (as local-wire-judge.mjs readWires), for the goals of the call in order. */
export function readWires(answer, batch) {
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
