// rvss writer: the pilot's tree of wires (or the tree read back from its stars) -> one circuit of the syntax
// schema, with writeCircuit. The same rules as replay() in hierarchy-checks/v2/oracle2.mjs: adjacent words at
// the same head / verb / marker / conjunction are joined into one value (the join rule, declared not VSA);
// a relation held at `rel` writes its `from`; a relation gathered into a coordination writes the coordination's
// holder as its `from`.
import {writeCircuit} from '../../lib/syntax.mjs'

const NOJOIN = ['dependent', 'modifier', 'auxiliary', 'negation', 'discourse']

// Constrain the predicted structure without reading words. A fragment may
// inherit an explicit verb only through the model's own ellipsis chain.
// Leave competing or unrelated attachments for the validator to reject.
function constrainRoles(wires, byId) {
  const hasVerb = w => w.type === 'syntax.clause' && w.slots.some(s => s.key === 'verb' && s.span)
  const form = w => w.slots.find(s => s.key === 'form')
  const links = w => w.slots.filter(s => s.key === 'ellipsis' && s.ref)
  const resolve = (source, ref) => {
    const seen = new Set([source.id])
    while (ref && !seen.has(ref)) {
      seen.add(ref)
      const next = byId.get(ref)
      if (!next || next.type !== 'syntax.clause') break
      if (hasVerb(next)) return ref
      const candidates = links(next)
      if (candidates.length !== 1) break
      ref = candidates[0].ref
    }
  }
  // Resolve against the intact graph before changing any link.
  const changes = []
  for (const w of wires) {
    if (w.type === 'syntax.nominal' && w.slots.length === 1 &&
        w.slots[0].key === 'dependent' && w.slots[0].span) {
      w.slots[0].key = 'head'
    }
    if (w.type !== 'syntax.clause') continue
    const kind = form(w)
    if (!kind) continue
    if (!hasVerb(w)) kind.value = 'fragment'
    const candidates = links(w)
    if (candidates.length !== 1) continue
    const link = candidates[0]
    const target = kind.value === 'fragment' && resolve(w, link.ref)
    changes.push({w, link, target})
  }
  for (const {w, link, target} of changes) {
    if (target) link.ref = target
    else w.slots = w.slots.filter(s => s !== link)
  }
}

/** nodes: {h: {type, words: [[p, key]], atoms: [[k, v]], refs: [[key, h]], parent: 'M' | h, key}} */
export function writeNodes(text, nodes) {
  const id = h => 'x' + h
  const entries = Object.entries(nodes)
  const built = entries.map(([h, nd]) => ({id: id(h), type: 'syntax.' + nd.type, slots: []}))
  const B = new Map(built.map(b => [b.id, b]))
  for (const [h, nd] of entries) {
    const slots = B.get(id(h)).slots
    for (const [i, key] of [...nd.words].sort((a, b) => a[0] - b[0])) {
      const last = slots.at(-1)
      if (last?.span && last.key === key && last.span[1] === i - 1 && !NOJOIN.includes(key)) last.span[1] = i
      else slots.push({key, span: [i, i]})
    }
    for (const [k, v] of nd.atoms) slots.push({key: k, value: v})
  }
  for (const [h, nd] of entries) {
    if (nd.parent === 'M' || nd.parent === null) continue
    const parent = nodes[String(nd.parent)]
    if (nd.type === 'relation' && nd.key === 'rel') B.get(id(h)).slots.unshift({key: 'from', ref: id(nd.parent)})
    else if (nd.type === 'relation' && nd.key === 'conjunct') {
      B.get(id(nd.parent)).slots.push({key: 'conjunct', ref: id(h)})
      B.get(id(h)).slots.unshift({key: 'from', ref: id(parent.parent)})
    } else if (nd.key === 'rel') { /* a coordination of relations held by their common from */ }
    else B.get(id(nd.parent)).slots.push({key: nd.key, ref: id(h)})
  }
  for (const [h, nd] of entries) for (const [k, t] of nd.refs) B.get(id(h)).slots.push({key: k, ref: id(t)})
  constrainRoles(built, B)
  return writeCircuit(text, built)
}
