// Write a goal as a circuit (docs/semantic-goal/goals.md, "A goal circuit"): the goal wire @g1, the wires of its
// things, then the goals it names in `given` and `depends` (in the order they were said), each with its things and
// without links of its own. A thing that one word names is written as that word; keys in schema order.
import {goalSchema} from '../../lib/semantic-goal.mjs'
import {expand} from './links.mjs'
import {count} from './decisions.mjs'
import {stackOn} from './switches.mjs'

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
  // A value the thing's wire would carry besides its word ("not to Alice", "without sugar": polarity=negative) keeps the
  // wire (meaning conservation B4, 2026-12-11); before, the word was written alone and the value lost.
  if (stackOn('linkneg') && (n.polarity || n.tense || n.aspect || n.modality || n.speaker || n.speakerValue || n.hypothetical)) return null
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
  // identity (meaning conservation B2, 2026-12-11): how many slots of this circuit point at each node. A thing pointed at
  // more than once is one referent said several times ("A dog bit itself": agent and theme are the same dog) and keeps
  // its wire, so that agent=$i1 theme=$i1 differs from "A dog bit a dog" (two mentions, two words). Before, oneWord()
  // wrote both as the word "dog" and the identity the references had found was lost.
  const uses = new Map()
  if (stackOn('identity')) {
    const seen = new Set()
    const walk = n => {
      if (!n || seen.has(n)) return
      seen.add(n)
      const targets = [...n.slots.flatMap(([, value]) => expand(value)), ...(n.speakerValue?.node ? [n.speakerValue] : [])]
      for (const v of targets) if (v.node && !(v.node.kind === 'ref' && v.node.none) && v.node !== n) { uses.set(v.node, (uses.get(v.node) ?? 0) + 1); walk(v.node) }
    }
    walk(goal.node)
    for (const g of [...goal.given, ...goal.depends, ...(goal.alternatives ?? [])]) walk(g.node)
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
    if (n.aspect) for (const a of n.aspect.split(' ')) slots.push(['aspect', a])   // "perfect progressive": both (B9)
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
      // validwires (2026-12-10): a describing word is never an atom. "the lost dutchman's mine" read with "mine" as a
      // pronoun: user/assistant is whose the thing is (possessor); `asked` there is left out (the question keeps its
      // answer slot elsewhere, or the reader did not find one). Before: property=user, an invalid circuit.
      if (v.atom && key === 'property' && stackOn('validwires') && ['user', 'assistant', 'asked'].includes(v.atom)) {
        count(memory, 'atomPropertiesRepaired')
        if (v.atom !== 'asked') slots.push(['possessor', v.atom])
        continue
      }
      if (v.atom) slots.push([key, v.atom])
      else if (v.num !== undefined) slots.push([key, kinds.includes(Number.isInteger(v.num) ? 'integer' : 'decimal') ? String(v.num) : JSON.stringify(String(v.num))])
      else if (v.word) slots.push([key, JSON.stringify(v.word)])
      else if (v.node) {
        if (v.node.kind === 'ref' && v.node.none) continue      // "it" with no referent (the segmenter's hint): no value
        // A thing bound to the wire that holds it ("UK to UK"): written by its own word, or left out.
        const self = v.node === n
        const word = !self && (uses.get(v.node) ?? 0) > 1 ? null : oneWord(v.node) ?? (self ? value.node && oneWord({...value.node, target: undefined, slots: []}) : null)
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
    // A key that holds one value: the same value said twice is written once. Two different values are a conflict of
    // meaning (meaning conservation B5, 2026-12-11; switch quantneg): both are written, so that the checker reports the
    // repeated key, and the conflict is counted (valueConflicts); the writer never decides the meaning by keeping the
    // first. Before, the first value was kept and the other dropped silently (repeatedValuesDropped).
    const seen = new Map()
    const kept = slots.filter(([key, v]) => {
      if (goalSchema.slots[key]?.many) return true
      if (!seen.has(key)) { seen.set(key, v); return true }
      if (seen.get(key) === v) { count(memory, 'repeatedValuesSame'); return false }
      if (stackOn('quantneg')) { count(memory, 'valueConflicts'); return true }
      count(memory, 'repeatedValuesDropped'); return false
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
  const ownIds = new Set(lines.keys())
  for (const g of [...goal.given, ...goal.depends].sort((a, b) => a.index - b.index)) emit(g.node, false, false)
  if (stackOn('validwires')) repairWires(memory, lines, ownIds, name(goal.node))
  // Wires in the order: the goal, its things, then each linked goal with its things.
  return [...lines.values()].filter(Boolean).join('\n')
}

/** validwires (2026-12-10): two forms the checker rejects, repaired after writing. A thing of the goal that points back
 * at the goal ("the first woman to be canonized": the clause's gap filled with the goal itself) loses that slot: the
 * gap's role is left out (settled case 2). A wire with nothing in it (a word the rules could not read) is left out, with
 * the slots that point at it. Before: goal-referred, empty-wire. */
function repairWires(memory, lines, ownIds, goalId) {
  // the goal's own things: reached from the goal through slots other than given=/depends= (a wish wire beside the goal,
  // "I want X", has the goal as theme by design; the checker does not count it either)
  const own = new Set([goalId])
  for (const queue = [goalId]; queue.length;) {
    for (const m of (lines.get(queue.pop()) ?? '').matchAll(/ (\w+)=\$(\w+)/gu)) {
      if (['given', 'depends'].includes(m[1]) || own.has(m[2]) || !ownIds.has(m[2])) continue
      own.add(m[2]); queue.push(m[2])
    }
  }
  // relgap (2026-12-11): the clause under the goal's property keeps its gap role pointing back to the goal (a cycle by design)
  const clause = new Set()
  if (stackOn('relgap')) for (const queue = [...(lines.get(goalId) ?? '').matchAll(/ property=\$(\w+)/gu)].map(m => m[1]); queue.length;) {
    const id = queue.pop()
    if (clause.has(id) || id === goalId || !ownIds.has(id)) continue
    clause.add(id)
    for (const m of (lines.get(id) ?? '').matchAll(/ (\w+)=\$(\w+)/gu)) if (!['given', 'depends'].includes(m[1])) queue.push(m[2])
  }
  for (const [id, line] of lines) {
    if (id === goalId || !own.has(id) || !line || clause.has(id)) continue
    const back = new RegExp(String.raw` (\w+)=\$${goalId}(?=\s|$)`, 'gu'), keys = [...line.matchAll(back)].map(m => m[1])
    if (!keys.length) continue
    let out = line.replace(back, '')
    for (const k of keys) if (!new RegExp(String.raw` ${k}=`, 'u').test(out)) out = out.replace(new RegExp(String.raw` inferred=${k}(?=\s|$)`, 'u'), '')
    lines.set(id, out); count(memory, 'backReferencesDropped')
    // the clause that had the goal in its gap describes the goal's thing ("the first woman to be canonized"): property
    const g = lines.get(goalId)
    if (g) lines.set(goalId, g.replace(new RegExp(String.raw` purpose=\$${id}(?=\s|$)`, 'u'), ` property=$${id}`))
  }
  for (let changed = true; changed;) {
    changed = false
    for (const [id, line] of [...lines]) {
      if (id === goalId || !line || / \S+=/u.test(line)) continue
      lines.set(id, null); changed = true; count(memory, 'emptyWiresDropped')
      for (const [other, l] of lines) if (l) lines.set(other, l.replace(new RegExp(String.raw` (\w+)=\$${id}(?=\s|$)`, 'gu'), ''))
    }
  }
}
