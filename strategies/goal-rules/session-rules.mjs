// Session rules of goal-rules (step 3): what a backward goal does to the goals of earlier turns. Each rule is one
// explainable step on the session's memory; every choice goes through decide() and is logged.
//   answer       fills the open question of the earlier turn: the value takes the role the question asked for
//                (`asked`), on the answer's own wire ("Which day?" … "Tuesday": `@g1 answer time="Tuesday" topic=$q1`);
//                "yes"/"no" to a yes-or-no question gives the answer with `polarity=negative` for "no". The question in
//                memory is filled, so later turns see the value.
//   correction   replaces a value: the new value takes the role of the value of the same kind (a number, a time word,
//                a name, a thing with the same concept) in the latest earlier goal that holds one; the correction's
//                wire carries the new value in that role, `topic` the goal corrected, and memory holds the new value.
//   agreement, disagreement   attach to the last proposal: the latest goal of the response that asks or offers (a
//                question, a suggestion, a commitment), else its latest goal (acts.mjs, finish()).
//   continuation a thing said alone after "and", "also", "same", "plus", "now", "again" ("And a red one.") re-uses
//                the user's last request of an earlier turn, with the thing in the place of its theme; a fragment with a
//                role ("And for tomorrow?") is continued by references.mjs (continueFragment) with only what is said
//                changed. Profile, preference and constraint are carried forward by links.mjs (memory.standing, given).
import {isClass} from '../../lib/goal-words.mjs'
import {count, decide, node, put, resolved} from './decisions.mjs'

const ROLE_KEYS = ['time', 'quantity', 'location', 'destination', 'source', 'theme', 'recipient', 'beneficiary', 'agent', 'manner', 'duration', 'frequency']
const YES = new Set(['yes', 'yeah', 'yep', 'sure', 'correct', 'right', 'exactly', 'ok', 'okay'])
const NO = new Set(['no', 'nope', 'nah'])

/** The kind of a value, for matching a new value to an old one. */
function valueKind(v) {
  const r = resolved(v) ?? v
  if (r.num !== undefined) return 'number'
  if (r.word) return isClass(r.word, 'time_adverb') ? 'time' : 'word'
  const n = r.node
  if (!n) return null
  if (n.kind === 'thing' && n.names.length && !n.concept) return 'name'
  if (n.kind === 'thing' && n.concept) return 'thing:' + n.concept
  if (n.kind === 'thing' && n.slots.some(([, x]) => x.num !== undefined)) return 'number'
  return null
}

/** The slots that hold a value: those of the goal wire, then those of its things one level down: [{owner, index, key, value}]. */
function slotsOf(root) {
  const out = []
  const visit = (n, depth) => {
    n.slots.forEach(([key, value], index) => {
      if (!ROLE_KEYS.includes(key) && key !== 'property') return
      out.push({owner: n, index, key, value})
      const r = resolved(value)
      if (depth === 0 && r?.node && r.node.kind === 'thing') visit(r.node, 1)
    })
  }
  visit(root, 0)
  return out
}

/** A role value that is a noun asked about (identity=asked, form.md case 31): "Which day?" asks the role of its wire. */
export const askedNoun = value => !!value?.node?.slots?.some(([k, v]) => k === 'identity' && v.atom === 'asked')
/** The open question of a goal: the first slot whose value is `asked` (or polarity=asked). */
function askedSlot(root) {
  const queue = [root], seen = new Set()
  while (queue.length) {
    const n = queue.shift()
    if (!n || seen.has(n)) continue
    seen.add(n)
    for (const [index, [key, value]] of n.slots.entries()) {
      if (value.atom === 'asked' || askedNoun(value)) return {owner: n, index, key}
      const r = resolved(value)
      if (r?.node) queue.push(r.node)
    }
    if (n.polarity === 'asked') return {owner: n, key: 'polarity'}
  }
  return null
}

/** A new goal wire that carries one value in one role (the answer or the correction itself). */
function valueWire(goal, key, value) {
  const w = node('event', {concept: null, part: goal.unit.part.index, position: goal.unit.position, isGoal: goal, type: goal.kind})
  if (key && key !== 'polarity') put(w, key, value)
  return w
}

export const CONTINUING = new Set(['and', 'also', 'same', 'plus', 'now', 'again'])
const firstWord = text => (text.toLowerCase().match(/[\p{L}']+/u) ?? [''])[0]

export function applySessionRules(memory, text, goal) {
  if (goal.unit.kind === 'thing' && CONTINUING.has(firstWord(goal.unit.part.text)) && text.role === 'request') return continueRequest(memory, text, goal)
  if (goal.kind === 'answer' && goal.back?.node) return fillAnswer(memory, goal)
  if (goal.kind === 'correction') return replaceValue(memory, text, goal)
}

function fillAnswer(memory, goal) {
  const question = goal.back.node, slot = askedSlot(question)
  const word = (goal.node.concept ?? '').toLowerCase()
  decide(memory, 'answer-slot', slot ? [{label: slot.key, value: slot}] : [], {rule: 'first', part: goal.unit.part})
  if (!slot) return
  if (slot.key === 'polarity') {
    if (!YES.has(word) && !NO.has(word)) return
    const w = valueWire(goal, null)
    if (NO.has(word)) w.polarity = 'negative'
    goal.node = w; count(memory, 'answersFilled')
    return
  }
  if (YES.has(word) || NO.has(word) || goal.node.kind === 'event') return
  const value = {node: goal.node}
  goal.node.type = null; goal.node.isGoal = null
  goal.node = valueWire(goal, slot.key, value)
  // The question is filled in memory: later turns see the value in its place.
  if (slot.index !== undefined) (memory.updates ??= []).push(() => { slot.owner.slots[slot.index] = [slot.key, value] })
  count(memory, 'answersFilled')
}

function replaceValue(memory, text, goal) {
  // The new value: the thing said alone ("No, Tuesday"), or what "I meant" means ("I meant Tuesday").
  const root = goal.node
  const value = root.kind === 'thing' ? {node: root} : root.kind === 'event' && root.concept === 'mean'
    ? root.slots.find(([k]) => k === 'theme')?.[1] : null
  const kind = value && valueKind(value)
  if (!kind) return
  // The goals it may correct: the response before this text, then the user's earlier requests, latest first.
  const earlier = memory.goals.filter(g => g.turn < text.turn && g.kind !== 'expressive' && g.kind !== 'attachment' && g.node.kind === 'event').reverse()
  const candidates = []
  for (const g of earlier) for (const s of slotsOf(g.node)) if (valueKind(s.value) === kind) candidates.push({label: `${g.node.concept ?? '?'}.${s.key}`, value: {goal: g, slot: s}})
  const choice = decide(memory, 'correction-slot', candidates, {rule: 'first', part: goal.unit.part})
  if (!choice) return
  const {goal: corrected, slot} = choice.value
  if (root.kind === 'thing') { root.type = null; root.isGoal = null }
  goal.node = valueWire(goal, slot.key, value)
  goal.back = corrected
  // Memory holds the new value: a later "and for tomorrow" or "it" sees the corrected goal.
  ;(memory.updates ??= []).push(() => { slot.owner.slots[slot.index] = [slot.key, value] })
  count(memory, 'valuesCorrected')
}

function continueRequest(memory, text, goal) {
  const earlier = memory.goals.filter(g => g.turn < text.turn && g.role === 'request' && (g.kind === 'query' || g.kind === 'task') && g.node.kind === 'event')
  const choice = decide(memory, 'continuation', earlier.map(g => ({label: g.node.concept ?? '?', value: g})), {rule: 'latest', part: goal.unit.part})
  if (!choice) return
  const source = choice.value.node, thing = goal.node
  const copy = node('event', {concept: source.concept, names: [...source.names], part: goal.unit.part.index, position: goal.unit.position,
    tense: source.tense, aspect: source.aspect, modality: source.modality, polarity: source.polarity, sign: source.sign, flags: source.flags})
  copy.slots = source.slots.map(([k, v]) => [k, k === 'theme' ? {node: thing} : v])
  if (!copy.slots.some(([k]) => k === 'theme')) put(copy, 'theme', {node: thing})
  thing.type = null; thing.isGoal = null
  copy.isGoal = goal; copy.type = choice.value.kind
  goal.node = copy; goal.kind = choice.value.kind; goal.mood = choice.value.mood; goal.back = null; goal.continues = choice.value
  count(memory, 'continuations')
}
