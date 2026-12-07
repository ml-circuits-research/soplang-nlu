// Write a goal as a circuit (docs/semantic-goal/goals.md, "A goal circuit"): the goal wire @g1, the wires of its
// things, then the goals it names in `given` and `depends` (in the order they were said), each with its things and
// without links of its own. A thing that one word names is written as that word; keys in schema order.
import {goalSchema} from '../../lib/semantic-goal.mjs'
import {expand} from './links.mjs'
import {count} from './decisions.mjs'

const LETTER = {info: 'i', query: 'q', task: 't', constraint: 'c', expressive: 'e', attachment: 'a', profile: 'p', preference: 'f', desire: 'w',
  intention: 'n', opinion: 'o', suggestion: 's', commitment: 'm', declaration: 'd', answer: 'r', correction: 'x', agreement: 'y',
  disagreement: 'z', acknowledgement: 'k', topic: 'h'}
const rank = key => { const i = goalSchema.order.indexOf(key); return i < 0 ? 1e6 : i }

// The unseen reply (settled case 24): the assistant's reply, which no text of the session holds; both values come from
// the session, not from words of the text.
const REPLY_SLOTS = [['concept', JSON.stringify('reply')], ['possessor', 'assistant'], ['inferred', 'concept'], ['inferred', 'possessor']]
/** The criteria a pronoun or pointing word gives of the thing it stands for (its row of lexicon/en.goal): number
 * (quantity=1 or several), animacy (a person: human; a thing: nonhuman), gender. "it": quantity=1 animacy=nonhuman. */
export function criteriaOf(n) {
  const out = []
  if (n.number === 'singular') out.push(['quantity', '1'])
  else if (n.number === 'plural') out.push(['quantity', 'several'])
  if (n.referent === 'person') out.push(['animacy', 'human'])
  else if (n.referent === 'thing') out.push(['animacy', 'nonhuman'])
  if (n.gender) out.push(['gender', n.gender])
  return out
}
/** An event of the verb "be" that holds no description: its head word is "be" (a place, a time, what exists). */
const needsBe = n => n.kind === 'event' && (n.copula || n.be) && !n.names.length &&
  !n.slots.some(([k]) => k === 'topic' || k === 'either' || k === 'whole')

/** A thing that needs no wire: one word names it. */
export function oneWord(n) {
  if (n.isGoal || n.kind !== 'thing' || n.slots.length) return null
  if (n.undecided) return null
  // "the X", "this X", "that X": a thing that should already exist gets a query wire even when one word names it
  // (docs/semantic-goal/form.md, settled case 20).
  if (n.demonstrative || n.definite) return null
  // A plural with no number: quantity=several on a wire of its own (settled case 19).
  if (n.pluralOnly) return null
  if (n.concept && !n.names.length) return n.concept
  if (!n.concept && n.names.length === 1) return n.names[0]
  return null
}

export function writeGoal(memory, goal) {
  const ids = new Map(), counters = {}, order = []
  let goalNumber = 0
  const name = n => {
    if (ids.has(n)) return ids.get(n)
    const t = n.kind === 'ref' ? 'query' : n.type
    const id = n.isGoal ? 'g' + ++goalNumber : (LETTER[t] ?? 'i') + (counters[t] = (counters[t] ?? 0) + 1)
    ids.set(n, id); order.push(n)
    return id
  }
  const render = (n, withLinks) => {
    const slots = []
    // A reference nothing in the text fits: an unresolved thing, written as the criteria the pronoun gives, never the
    // pronoun itself (owner, 2026-12-07; form.md, "Unresolved things"). A pointing word at the unseen reply is that
    // reply (settled case 24).
    if (n.kind === 'ref') return n.outsideOf === 'reply' ? REPLY_SLOTS : criteriaOf(n)
    if (n.concept) slots.push(['concept', JSON.stringify(n.concept)])
    // Copula with no description: the verb "be" (owner, 2026-12-07: every statement has a verb).
    else if (needsBe(n)) slots.push(['concept', JSON.stringify('be')])
    for (const w of n.names) slots.push(['name', JSON.stringify(w)])
    if (n.kind === 'attachment') slots.push(['text', JSON.stringify(n.text)])
    if (n.tense) slots.push(['tense', n.tense])
    if (n.aspect) slots.push(['aspect', n.aspect])
    if (n.modality) slots.push(['modality', n.modality])
    if (n.polarity) slots.push(['polarity', n.polarity])
    if (n.speaker) slots.push(['speaker', n.speaker])
    // Reported speech: who said it (acts.mjs); a person gets a wire, never a plain word.
    if (n.speakerValue) slots.push(['speaker', n.speakerValue.atom ?? '$' + name(n.speakerValue.node)])
    if (n.hypothetical) slots.push(['mood', 'hypothetical'])
    if (n.pluralOnly && n.kind === 'thing' && !n.slots.some(([k]) => k === 'quantity')) slots.push(['quantity', 'several'])
    // "the red one" with nothing before: an unresolved thing with its number (and what is said of it).
    else if (n.undecided && n.kind === 'thing' && !n.concept && !n.slots.some(([k]) => k === 'quantity')) slots.push(...criteriaOf(n).filter(([k]) => k === 'quantity'))
    for (const [key, value] of n.slots) for (const v of expand(value)) {
      const kinds = goalSchema.slots[key]?.kinds ?? []
      if (v.atom) slots.push([key, v.atom])
      else if (v.num !== undefined) slots.push([key, kinds.includes('integer') ? String(v.num) : JSON.stringify(String(v.num))])
      else if (v.word) slots.push([key, JSON.stringify(v.word)])
      else if (v.node) {
        if (v.node.kind === 'ref' && v.node.none) continue      // "it" with no referent (the segmenter's hint): no value
        // A thing bound to the wire that holds it ("UK to UK"): written by its own word, or left out.
        const self = v.node === n
        const word = oneWord(v.node) ?? (self ? value.node && oneWord({...value.node, target: undefined, slots: []}) : null)
        if (self && !word) { count(memory, 'selfReferencesDropped'); continue }
        slots.push([key, word ? JSON.stringify(word) : '$' + name(v.node)])
      }
    }
    // Said or inferred: the keys whose values the rules inferred from the context (fill.mjs), written last.
    const inferredKeys = [...(n.inferred ?? [])].filter(key => slots.some(([k]) => k === key))
    if (withLinks) {
      for (const g of goal.given) slots.push(['given', '$' + name(g.node)])
      for (const g of goal.depends) slots.push(['depends', '$' + name(g.node)])
    }
    // A key that holds one value keeps the first one written.
    const seen = new Set()
    const kept = slots.filter(([key, v]) => {
      if (goalSchema.slots[key]?.many) return true
      if (seen.has(key)) { count(memory, 'repeatedValuesDropped'); return false }
      seen.add(key); return true
    })
    return [...kept.map((s, i) => [...s, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[2] - b[2]).map(([k, v]) => [k, v]),
      ...inferredKeys.map(key => ['inferred', key])]
  }
  const lines = new Map()
  const emit = (n, withLinks, own = true) => {
    const id = name(n)
    if (lines.has(id)) return
    lines.set(id, null)
    const slots = render(n, withLinks)
    // A thing of the goal itself that was said in an earlier turn is found, whatever its type there (session rule).
    // An unresolved reference is a thing to find (query), wherever it stands (also as the speaker of reported speech).
    const type = own && n.kind !== 'attachment' && n.home && n.home !== goal && n.home.turn < goal.turn || n.kind === 'ref' ? 'query' : n.type ?? 'info'
    lines.set(id, ['@' + id + ' semantic-goal.' + type, ...slots.map(([k, v]) => k + '=' + v)].join(' '))
    for (const [, v] of slots) if (v.startsWith('$')) {
      const target = [...ids].find(([, i]) => i === v.slice(1))?.[0]
      if (target && !(target.isGoal && (goal.given.includes(target.isGoal) || goal.depends.includes(target.isGoal)))) emit(target, false, own)
    }
  }
  emit(goal.node, true)
  for (const g of [...goal.given, ...goal.depends].sort((a, b) => a.index - b.index)) emit(g.node, false, false)
  // Wires in the order: the goal, its things, then each linked goal with its things.
  return [...lines.values()].join('\n')
}
