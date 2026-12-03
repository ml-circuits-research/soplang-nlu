import {parseCircuit} from '../../../../lib/syntax.mjs'
import {alignedWires, normalForm} from '../lib.mjs'
import {indexGraph, form, ref} from './representations.mjs'
import {serialize} from './repair.mjs'
import {specificNames as N, specifics} from './probe-specific.mjs'
import {nameFeatures, taggedName, subtypes} from './name-context.mjs'

export const quoted = N.named + ' | quoted',
  named = N.named + ' | naming verb'
const priorities = [quoted, named, N.city, taggedName, N.fullGreeting, N.greeting]
export function sites(text, g, names) {
  const found = new Map()
  function emit(name, i, value) {
    if (name === N.fullGreeting) {
      const a = g.tokens[i - 1],
        b = g.tokens[i]
      // A fragment such as “Hi assistant, quick question” has its own content.
      // Its discourse slots can still be normalized without moving that content.
      if (
        a.wire === b.wire &&
        form(a.wire) === 'fragment' &&
        (g.incoming.get(a.wire.id).length || a.wire.slots.some((s) => s.key !== 'form' && (!s.span || s.span[1] > i)))
      )
        return
    }
    const rank = priorities.indexOf(name)
    if (rank < 0 || (found.has(i) && rank >= found.get(i).rank)) return
    found.set(i, {name, i, value, rank})
  }
  specifics(text, g, emit)
  subtypes(text, g, emit)
  nameFeatures(text, g, names, emit)
  return [...found.values()]
}
export function choose(group) {
  const sorted = Object.entries(group.forms).sort((a, b) => b[1].votes - a[1].votes)
  const [[winner, first], ...rest] = sorted
  const conflict = first.votes > group.votes / 2 && rest.some(([, f]) => f.rows >= 20 && f.rows >= 0.05 * group.rows)
  return {winner, conflict}
}
function fix(g, site, to) {
  const {i, name} = site,
    a = g.tokens[i - 1],
    b = g.tokens[i]
  if ([N.city, taggedName, named, quoted].includes(name)) {
    // A head-first nominal can distinguish a title, rank or person plus an
    // identifying suffix. Only the two encodings of one name alternate here.
    if (!['one head span', 'dependent + head'].includes(site.value)) return false
    if (to === 'dependent + head')
      a.wire.slots = [
        {key: 'dependent', span: [i - 1, i - 1]},
        {key: 'head', span: [i, i]}
      ]
    else if (to === 'one head span') a.wire.slots = [{key: 'head', span: [i - 1, i]}]
    else return false
    return true
  }
  if ((name === N.greeting && to === 'discourse') || (name === N.fullGreeting && to === 'first verb / discourse')) {
    if (a.wire === b.wire && b.key === 'modifier' && (name === N.greeting || site.value === 'first verb / modifier')) {
      if (b.s.span[0] !== i || b.s.span[1] !== i) return false
      b.s.key = 'discourse'
      return true
    }
    if (name === N.greeting) return false
    const finite = g.tokens.find((t) => t.key === 'verb').wire,
      next = g.tokens[2].wire
    const beginsClause =
      next === finite ||
      finite.slots.some((s) => ['subject', 'complement'].includes(s.key) && s.ref === next.id) ||
      g.incoming.get(next.id).some(({wire, s}) => s.key === 'to' && ref(wire, 'from') === finite.id)
    if (!beginsClause) return false
    const target = a.wire
    // A private vocative nominal may be the only complement of its own greeting
    // fragment. Keep any independent references or other grammatical functions.
    const remove = []
    if (a.wire !== b.wire) {
      const refs = g.incoming.get(b.wire.id)
      if (
        b.wire.type !== 'syntax.nominal' ||
        b.wire.slots.length !== 1 ||
        b.s.span[0] !== i ||
        b.s.span[1] !== i ||
        refs.length !== 1
      )
        return false
      const [{wire, s}] = refs
      if (target !== finite && wire === target && s.key === 'complement') {
        target.slots = target.slots.filter((other) => other !== s)
      } else if (
        wire.type === 'syntax.relation' &&
        s.key === 'to' &&
        ref(wire, 'from') === target.id &&
        wire.slots.length === 2 &&
        !g.incoming.get(wire.id).length
      ) {
        remove.push(wire)
      } else return false
      remove.push(b.wire)
    } else if (!['discourse', 'modifier'].includes(b.key)) return false
    if (target !== finite) {
      if (
        form(target) !== 'fragment' ||
        g.incoming.get(target.id).length ||
        target.slots.some(
          (s) => s.key !== 'form' && (!s.span || s.span[1] > i || !['modifier', 'discourse'].includes(s.key))
        )
      )
        return false
      remove.push(target)
    } else {
      target.slots = target.slots.filter((s) => s !== a.s && s !== b.s)
    }
    finite.slots.unshift({key: 'discourse', span: [0, 0]}, {key: 'discourse', span: [1, 1]})
    g.wires = g.wires.filter((w) => !remove.includes(w))
    return true
  }
  return false
}
export function revise(text, sop, names, policy) {
  const edits = [],
    retained = []
  let graph = indexGraph(alignedWires(text, sop))
  const initial = sites(text, graph, names)
  for (const {i} of initial) {
    const site = sites(text, graph, names).find((s) => s.i === i)
    if (!site || !policy[site.name]?.active || site.value === policy[site.name].winner) continue
    const to = policy[site.name].winner
    const raw = new Map(),
      parsed = parseCircuit(sop)
    for (const [n, w] of graph.wires.entries())
      for (const [j, s] of w.slots.entries()) if (s.span) raw.set(s.span.join(':'), parsed[n].slots[j][1])
    let candidate
    if (fix(graph, site, to)) candidate = serialize(text, graph, raw)
    if (candidate) {
      const fresh = indexGraph(alignedWires(text, candidate))
      if (sites(text, fresh, names).some((s) => s.name === site.name && s.i === i && s.value === to)) {
        edits.push({name: site.name, i, from: site.value, to})
        sop = candidate
        graph = fresh
        continue
      }
    }
    retained.push({name: site.name, i, from: site.value, to})
    graph = indexGraph(alignedWires(text, sop))
  }
  if (edits.length && !normalForm(text, sop)?.core) throw Error('Invalid revised circuit for ' + text)
  return {sop, edits, retained}
}
