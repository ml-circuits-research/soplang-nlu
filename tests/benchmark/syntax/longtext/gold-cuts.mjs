// Safe cuts of a circuit (owner, 2026-11-29). A cut is a position between two words: cut `at` = c lies between
// word c-1 and word c (1 <= c <= n-1). A wire is cut when its own words lie on both sides of the position, or when
// any reference spans it: a relation's from / to, a clause's subject / complement pointing to another wire, a
// coordination's conjuncts, an ellipsis or a second pointer to a wire already held. A cut is safe when nothing is cut.
// The wire order of the whole circuit is the text order: parts are concatenated in order (concatCircuits).
//
//   import {circuitWires, goldCuts, concatCircuits, crossingAt} from './gold-cuts.mjs'
//   node tests/benchmark/syntax/longtext/gold-cuts.mjs <text> <circuit>   -> the cuts as JSON
import {parseCircuit, validateSyntax} from '../../../../lib/syntax.mjs'

/** The kind a reference of `key` crosses with. */
export function kindOfKey(key) {
  if (key === 'from' || key === 'to') return 'relation'
  if (key === 'conjunct') return 'coordination'
  if (key === 'ellipsis') return 'pointer'
  return 'other'
}
export const KINDS = ['own words', 'relation', 'coordination', 'pointer', 'other']

/**
 * The wires of a circuit with their own word positions and their references.
 * @returns {valid, n, findings, wires: [{id, type, own: [word index], refs: [{key, to, kind}]}]}
 * A reference to a wire that is already held by an earlier holding reference (subject, complement, to, conjunct)
 * is a pointer: the later of two holders (by first word) points back.
 */
export function circuitWires(text, sop) {
  const check = validateSyntax(text, sop)
  if (!check.valid) return {valid: false, n: check.words, findings: check.findings, wires: []}
  const parsed = parseCircuit(sop)
  const wires = parsed.map(w => ({id: w.id, type: w.type, own: [], refs: []}))
  const byId = new Map(wires.map(w => [w.id, w]))
  for (const {wire, first, last} of check.placements) for (let i = first; i <= last; i++) byId.get(wire).own.push(i)
  for (const w of wires) w.own.sort((a, b) => a - b)
  for (const [i, w] of parsed.entries()) for (const [key, raw] of w.slots) {
    if (raw.startsWith('$')) wires[i].refs.push({key, to: raw.slice(1), kind: kindOfKey(key)})
  }
  // a wire held twice: the later holder points
  const ext = extents(wires, byId)
  const holders = new Map()
  for (const w of wires) for (const r of w.refs) if (r.key !== 'from' && r.key !== 'ellipsis') {
    if (!holders.has(r.to)) holders.set(r.to, [])
    holders.get(r.to).push({w, r})
  }
  for (const list of holders.values()) {
    if (list.length < 2) continue
    list.sort((a, b) => (ext.get(a.w.id)?.[0] ?? Infinity) - (ext.get(b.w.id)?.[0] ?? Infinity))
    for (const {r} of list.slice(1)) r.kind = 'pointer'
  }
  return {valid: true, n: check.words, findings: [], wires}
}

/** Word extent of each wire: its own words, else (a relation or coordination with no word) the extents of the wires it refers to. */
function extents(wires, byId) {
  const memo = new Map()
  const words = (id, seen = new Set()) => {
    if (memo.has(id)) return memo.get(id)
    const w = byId.get(id)
    if (!w || seen.has(id)) return []
    seen.add(id)
    let out = w.own
    if (!out.length) out = [...new Set(w.refs.flatMap(r => words(r.to, seen)))].sort((a, b) => a - b)
    memo.set(id, out)
    return out
  }
  const ext = new Map()
  for (const w of wires) ext.set(w.id, words(w.id))
  return ext
}

/** What crosses position c: [{kind, wire, key?, to?}] (empty when the cut is safe). */
export function crossingAt(model, c, ext = null) {
  const byId = new Map(model.wires.map(w => [w.id, w]))
  ext ??= extents(model.wires, byId)
  const out = []
  const both = list => list.length && list[0] < c && list[list.length - 1] >= c
  for (const w of model.wires) {
    if (both(w.own)) out.push({kind: 'own words', wire: w.id})
    const a = ext.get(w.id)
    for (const r of w.refs) {
      const b = ext.get(r.to) ?? []
      const left = (a.length && a[0] < c) || (b.length && b[0] < c)
      const right = (a.length && a[a.length - 1] >= c) || (b.length && b[b.length - 1] >= c)
      // the reference spans c when the two wires together have words on both sides of it
      if (left && right) out.push({kind: r.kind, wire: w.id, key: r.key, to: r.to})
    }
  }
  return out
}

/**
 * Every position of the text, safe or not.
 * @returns {valid, n, cuts: [{at, safe, kinds: [..], first}], safe: [at], unsafe: [at]}
 * `first` is the leading kind by the order own words, relation, coordination, pointer, other.
 */
export function goldCuts(text, sop) {
  const model = circuitWires(text, sop)
  if (!model.valid) return {valid: false, n: model.n, findings: model.findings, cuts: [], safe: [], unsafe: []}
  const byId = new Map(model.wires.map(w => [w.id, w]))
  const ext = extents(model.wires, byId)
  // components: wires joined by references; a position is safe exactly when no component has words on both sides
  const parent = new Map(model.wires.map(w => [w.id, w.id]))
  const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x) } return x }
  for (const w of model.wires) for (const r of w.refs) if (byId.has(r.to)) parent.set(find(w.id), find(r.to))
  const span = new Map()
  for (const w of model.wires) for (const i of w.own) {
    const k = find(w.id), s = span.get(k) ?? [Infinity, -Infinity]
    span.set(k, [Math.min(s[0], i), Math.max(s[1], i)])
  }
  const blocked = new Array(model.n + 1).fill(false)
  for (const [lo, hi] of span.values()) for (let c = lo + 1; c <= hi; c++) blocked[c] = true
  const cuts = []
  for (let c = 1; c < model.n; c++) {
    const kinds = blocked[c] ? [...new Set(crossingAt(model, c, ext).map(x => x.kind))] : []
    if (blocked[c] && !kinds.length) kinds.push('other')
    kinds.sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b))
    cuts.push({at: c, safe: !blocked[c], kinds, first: kinds[0] ?? null})
  }
  return {valid: true, n: model.n, cuts, safe: cuts.filter(x => x.safe).map(x => x.at), unsafe: cuts.filter(x => !x.safe).map(x => x.at)}
}

/**
 * Concatenate the circuits of consecutive parts of a text, in order, with wire ids renamed (`w1`, `w2`, ... in the
 * order the wires are written; the order of the wires is kept).
 * @param parts [{sop}]  @returns sop
 */
export function concatCircuits(parts) {
  let next = 0
  const lines = []
  for (const part of parts) {
    if (!part.sop) continue
    const wires = parseCircuit(part.sop)
    const name = new Map(wires.map(w => [w.id, 'w' + (++next)]))
    for (const w of wires) {
      const slots = w.slots.map(([k, raw]) => `${k}=${raw.startsWith('$') ? '$' + (name.get(raw.slice(1)) ?? raw.slice(1)) : raw}`)
      lines.push([`@${name.get(w.id)} ${w.type}`, ...slots].join(' '))
    }
  }
  return lines.join('\n')
}

/**
 * The sub-circuit of the wires whose words lie in [a, b) (word positions of the whole text), in the order they are
 * written, or null when a wire or reference crosses a or b.
 */
export function subCircuit(text, sop, a, b) {
  const model = circuitWires(text, sop)
  if (!model.valid) return null
  const byId = new Map(model.wires.map(w => [w.id, w]))
  const ext = extents(model.wires, byId)
  if ((a > 0 && crossingAt(model, a, ext).length) || (b < model.n && crossingAt(model, b, ext).length)) return null
  const keep = new Set(model.wires.filter(w => { const e = ext.get(w.id); return e.length && e[0] >= a && e[e.length - 1] < b }).map(w => w.id))
  return sop.split('\n').filter(line => keep.has(/^@(\S+)/u.exec(line)?.[1])).join('\n')
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [text, sop] = process.argv.slice(2)
  console.log(JSON.stringify(goldCuts(text, sop), null, 1))
}
