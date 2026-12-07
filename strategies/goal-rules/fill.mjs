// Pass 2b of goal-rules: complete wires (owner, 2026-12-07; docs/semantic-goal/form.md, "Complete wires"). An action
// whose verb needs a doer or an object (lexicon/en.valency, through argumentsNeeded of lib/semantic-goal.mjs, the same
// definition the checker uses) and has none gets it from the context, nearest first:
//   1. the clause: a clause with no finite verb ("to eat", "collecting marbles") takes the doer of the action it hangs
//      on, through the things between them ("He buys a sandwich to eat": he eats; "The class plans to take a trip":
//      the class takes it). A clause that hangs on a thing and whose verb needs an object takes that thing ("a book to
//      read": read the book).
//   2. the turn: a request with no doer is done by the one addressed (already pass 1).
// Things with no content word (fragments):
//   3. a quantity said after a counted thing with no noun of its own ("60 pages each", "3 slices each"): the count is per
//      doer of the clause, a `rate` (settled case 4), not a thing of its own;
//   4. a number or quantity with no noun ("Jake baked twice as many", "she ate 4"): the noun left out is the one of the
//      latest earlier counted thing of the same turn (noun ellipsis); "each" alone takes a plural of its own sentence,
//      its subject first ("12 macaroons, each weighing 5 ounces").
// A role nothing fits stays open: the checker reports it, a later stage asks (no guess).
// SOP_GOAL_FILL_STEPS (a list of step numbers, default all) leaves the other steps out, for A/B measures.
// No word is named here; what a verb needs is lexicon data.
import {argumentsNeeded} from '../../lib/semantic-goal.mjs'
import {count, has, put} from './decisions.mjs'

/** Put a value the rules inferred from the context (not said): the key is named in the wire's `inferred`. */
const infer = (n, key, value) => { put(n, key, value); (n.inferred ??= new Set()).add(key) }

const LINKS = new Set(['given', 'depends'])
const STEPS = new Set((process.env.SOP_GOAL_FILL_STEPS ?? '1,3,4').split(',').map(Number))
const before = (a, b) => a.part < b.part || a.part === b.part && a.position < b.position
/** A thing with no content word whose only keys are quantities (and describing words). */
const contentless = n => n.kind === 'thing' && !n.concept && !n.names.length && !n.undecided && n.slots.length > 0 &&
  n.slots.every(([k]) => k === 'quantity' || k === 'property') && n.slots.some(([k]) => k === 'quantity')
const quantityOf = n => n.slots.find(([k]) => k === 'quantity')?.[1]
const DOER = new Set(['agent'])

/** The keys a node would write (write.mjs), as the checker's `seen` map. */
function seenOf(n) {
  const seen = new Map()
  const add = key => seen.set(key, (seen.get(key) ?? 0) + 1)
  if (n.concept) add('concept')
  for (const _ of n.names ?? []) add('name')
  for (const key of ['tense', 'aspect', 'modality', 'polarity']) if (n[key]) add(key)
  if (n.hypothetical) add('mood')
  if (n.pluralOnly && n.kind === 'thing' && !has(n, 'quantity')) add('quantity')
  for (const [key] of n.slots) add(key)
  return seen
}

/** What a node needs and lacks: a subset of ['subject', 'object'] (holder is filled by what the node already has). */
export function missingArguments(n, parents) {
  if (n.kind !== 'event' || !n.concept) return []
  const seen = seenOf(n)
  const referrers = new Map([[n.uid, (parents.get(n) ?? []).map(([p, key]) => [p, key])]])
  const needs = argumentsNeeded({id: n.uid, type: 'semantic-goal.' + (n.type ?? 'info')}, {seen, referrers, head: n.concept})
  return needs.filter(a => a === 'subject' ? !has(n, 'agent') : a === 'object' ? !has(n, 'theme') && !has(n, 'topic') : false)
}

/** Fill the missing doers and objects of the units of one text (after references are bound). */
export function fillRoles(memory, text) {
  const parents = new Map()
  const walk = (n, seen = new Set()) => {
    if (!n || seen.has(n)) return
    seen.add(n)
    for (const [key, v] of n.slots) if (v.node && !LINKS.has(key)) {
      const list = parents.get(v.node) ?? parents.set(v.node, []).get(v.node)
      if (!list.some(([p, k]) => p === n && k === key)) list.push([n, key])
      walk(v.node, seen)
    }
  }
  for (const unit of text.units) walk(unit.node)
  for (const unit of text.units) {
    if (unit.kind === 'expressive' || unit.kind === 'attachment') continue
    const nodes = [], seen = new Set(), queue = [unit.node]
    while (queue.length) {
      const n = queue.shift()
      if (!n || seen.has(n)) continue
      seen.add(n); nodes.push(n)
      for (const [key, v] of n.slots) if (v.node && !LINKS.has(key)) queue.push(v.node)
    }
    for (const n of nodes) {
      const missing = missingArguments(n, parents)
      if (!missing.length) continue
      // 1. A clause with no finite verb inside another: the doer of the nearest action above it.
      if (STEPS.has(1) && missing.includes('subject') && !n.tense) {
        const doer = nearestDoer(n, parents)
        if (doer) { for (const v of doer) infer(n, 'agent', v); count(memory, 'filled: doer from the clause above') }
      }
      // A clause hanging on a thing whose verb needs an object: the thing.
      if (STEPS.has(1) && missing.includes('object') && !n.tense) {
        const host = (parents.get(n) ?? []).find(([p, key]) => p.kind === 'thing' && key !== 'property')?.[0]
        if (host) { infer(n, 'theme', {node: host}); count(memory, 'filled: object from the thing it hangs on') }
      }
    }
  }
}

/** Steps 3 and 4: things with no content word. */
export function fillThings(memory, text) {
  const all = []
  for (const unit of text.units) {
    const seen = new Set(), queue = [unit.node]
    while (queue.length) {
      const n = queue.shift()
      if (!n || seen.has(n)) continue
      seen.add(n); all.push(n)
      for (const [key, v] of n.slots) if (v.node && !LINKS.has(key)) queue.push(v.node)
    }
  }
  const events = all.filter(n => n.kind === 'event')
  if (STEPS.has(3)) for (const t of all) {
    if (t.kind !== 'thing' || quantityOf(t)?.num === undefined) continue
    for (const slot of [...t.slots]) {
      const q = slot[0] === 'property' && slot[1].node
      if (!q || !contentless(q) || q.slots.length !== 1 || quantityOf(q)?.atom !== 'all') continue
      const holder = events.find(e => e.slots.some(([, v]) => v.node === t))
      const doer = holder?.slots.find(([k, v]) => k === 'agent' && (v.node || v.word))?.[1]
      if (!doer) continue
      t.slots = t.slots.filter(x => x !== slot)
      infer(t, 'rate', doer)
      count(memory, 'filled: per doer (rate)')
    }
  }
  if (STEPS.has(4)) {
    const counted = memory.mentions.filter(m => m.node?.kind === 'thing' && m.node.concept && m.turn === text.turn && quantityOf(m.node))
    for (const n of all) {
      const q = quantityOf(n)
      if (!contentless(n) || !q || q.atom === 'asked') continue
      const at = {part: n.part ?? Infinity, position: n.position ?? Infinity}
      const earlier = counted.filter(m => m.node !== n && before(m, at))
      // "each" alone (quantity all) distributes over a plural of its own sentence, its subject first ("Oranges … cost
      // $1.20 each"); another quantity takes the latest counted thing of the turn.
      const plural = earlier.filter(m => m.part === at.part && (quantityOf(m.node).atom === 'several' || quantityOf(m.node).num > 1))
      const source = q.atom === 'all' ? plural.filter(m => m.role === 'subject').at(-1) ?? plural.at(-1) : earlier.at(-1)
      if (!source) continue
      n.concept = source.node.concept; (n.inferred ??= new Set()).add('concept')
      count(memory, 'filled: noun left out (ellipsis)')
    }
  }
}

/** The doer values of the nearest action above a node (through things), or null. */
function nearestDoer(n, parents, guard = new Set()) {
  for (const [p] of parents.get(n) ?? []) {
    if (guard.has(p)) continue
    guard.add(p)
    if (p.kind === 'event') {
      const doer = p.slots.filter(([k]) => DOER.has(k)).map(([, v]) => v)
      if (doer.length) return doer
    }
    const up = nearestDoer(p, parents, guard)
    if (up) return up
  }
  return null
}
