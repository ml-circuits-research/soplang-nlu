// brainVSS B3r: every one-edit variant of a circuit, made by a program (no model), kept only when it passes
// validateSyntax (lib/syntax.mjs) and differs from the circuit by its core (tests/benchmark/syntax/lib.mjs normalForm).
// Four kinds of edit, the grouping and attachment errors spaCy and rVSS make most:
//   boundary   the word (value) at the edge of a wire moves to the wire that holds the next word in the text
//              (into a nominal as dependent, a clause as modifier, a relation as marker); a nominal that gives away
//              its head takes its rightmost remaining word as head
//   merge      two nominals that stand side by side in the text become one (the head of the right one, or of the
//              left one, stays head); a relation without marker between them is dropped
//   split      a nominal of two or more values is cut between two of them; the part without the head becomes a
//              nominal of its own (head = its rightmost value), tied by a relation without marker to the old one or
//              made a complement of the clause that holds the old one
//   attach     a relation starts at another clause, nominal or coordination; or its attachment=ambiguous mark is
//              added or removed
//   import {variantsOf} from './variants.mjs';  variantsOf(text, sop) -> [{sop, core, edit}]
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {parseCircuit, validateSyntax, writeCircuit, schema} = await import(root + 'lib/syntax.mjs')
const {normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')

/** The circuit as wires whose quoted values are spans of words (writeCircuit's input), or null. */
export function toWires(text, sop) {
  const check = validateSyntax(text, sop)
  if (!check.valid) return null
  let place = 0
  return parseCircuit(sop).map(wire => ({id: wire.id, type: wire.type, slots: wire.slots.map(([key, raw]) => {
    const kind = schema[wire.type][key].kind
    if (kind === 'ref') return {key, ref: raw.slice(1)}
    if (kind !== 'string') return {key, value: raw}
    const p = check.placements[place++]
    return {key, span: [p.first, p.last]}
  })}))
}

const clone = wires => wires.map(w => ({id: w.id, type: w.type, slots: w.slots.map(s => ({...s, span: s.span && [...s.span]}))}))
const pieces = wire => wire.slots.filter(s => s.span).sort((a, b) => a.span[0] - b.span[0])
const newId = (wires, letter) => { let n = wires.length + 1; while (wires.some(w => w.id === letter + n)) n++; return letter + n }
const RECEIVE = {'syntax.nominal': 'dependent', 'syntax.clause': 'modifier', 'syntax.relation': 'marker'}
const holders = (wires, id) => wires.flatMap(w => w.slots.filter(s => s.ref === id).map(slot => ({wire: w, slot})))

/** take value `slot` out of `wire`; false when the wire cannot lose it */
function takeOut(wire, slot) {
  if (wire.type === 'syntax.clause' && slot.key === 'verb') return false
  if (wire.type === 'syntax.coordination') return false
  wire.slots.splice(wire.slots.indexOf(slot), 1)
  if (wire.type === 'syntax.nominal' && slot.key === 'head') {
    const rest = pieces(wire)
    if (!rest.length) return false
    rest.at(-1).key = 'head'
  }
  return true
}

function* boundaryEdits(wires, n) {
  const owner = new Array(n).fill(null)
  wires.forEach((w, wi) => w.slots.forEach((s, si) => { if (s.span) for (let i = s.span[0]; i <= s.span[1]; i++) owner[i] = [wi, si] }))
  for (let i = 0; i + 1 < n; i++) {
    const [lw, ls] = owner[i], [rw, rs] = owner[i + 1]
    if (lw === rw) continue
    for (const [from, slotAt, to, side] of [[lw, ls, rw, 'right'], [rw, rs, lw, 'left']]) {
      const ws = clone(wires), src = ws[from], dst = ws[to], slot = src.slots[slotAt]
      const key = RECEIVE[dst.type]
      if (!key) continue
      if (!takeOut(src, slot)) continue
      dst.slots.push({key, span: slot.span})
      if (src.type === 'syntax.relation' && !pieces(src).length && holders(ws, src.id).length) continue
      yield [ws, `boundary: ${slot.key} of ${src.type.slice(7)} -> ${dst.type.slice(7)} ${key} (${side})`]
    }
  }
}

function* mergeEdits(wires) {
  const noms = wires.filter(w => w.type === 'syntax.nominal')
  const range = w => { const p = pieces(w); return [p[0].span[0], p.at(-1).span[1]] }
  for (const a of noms) for (const b of noms) {
    if (a === b || range(a)[1] + 1 !== range(b)[0]) continue
    for (const keepRight of [true, false]) {
      const ws = clone(wires), A = ws.find(w => w.id === a.id), B = ws.find(w => w.id === b.id)
      const [keep, gone] = keepRight ? [B, A] : [A, B]
      for (const s of gone.slots) if (s.span) keep.slots.push({key: s.key === 'head' ? 'dependent' : s.key, span: s.span})
      let ok = true
      for (const w of [...ws]) {
        if (w === gone) continue
        const isPair = w.type === 'syntax.relation' && !w.slots.some(s => s.span) && w.slots.some(s => s.ref === keep.id) && w.slots.some(s => s.ref === gone.id)
        if (isPair) { if (holders(ws, w.id).length) { ok = false; break } ws.splice(ws.indexOf(w), 1); continue }
        for (const s of [...w.slots]) {
          if (s.ref !== gone.id) continue
          if (w.slots.some(t => t.ref === keep.id)) { w.slots.splice(w.slots.indexOf(s), 1); continue }
          s.ref = keep.id
        }
      }
      if (!ok) continue
      ws.splice(ws.indexOf(gone), 1)
      yield [ws, `merge nominals (head of the ${keepRight ? 'right' : 'left'} one)`]
    }
  }
}

function* splitEdits(wires) {
  for (const n of wires.filter(w => w.type === 'syntax.nominal')) {
    const ps = pieces(n)
    for (let cut = 1; cut < ps.length; cut++) {
      const left = ps.slice(0, cut), right = ps.slice(cut)
      const headLeft = left.some(s => s.key === 'head')
      const moving = headLeft ? right : left
      const clause = holders(wires, n.id).find(h => h.wire.type === 'syntax.clause')?.wire
      for (const how of ['relation', 'complement']) {
        if (how === 'complement' && !clause) continue
        const ws = clone(wires), N = ws.find(w => w.id === n.id), id = newId(ws, 'n')
        const spans = new Set(moving.map(s => s.span[0]))
        N.slots = N.slots.filter(s => !(s.span && spans.has(s.span[0])))
        const mv = [...moving].sort((a, b) => a.span[0] - b.span[0])
        ws.push({id, type: 'syntax.nominal', slots: mv.map((s, i) => ({key: i === mv.length - 1 ? 'head' : 'dependent', span: [...s.span]}))})
        if (how === 'relation') ws.push({id: newId(ws, 'r'), type: 'syntax.relation', slots: [{key: 'from', ref: n.id}, {key: 'to', ref: id}]})
        else ws.find(w => w.id === clause.id).slots.push({key: 'complement', ref: id})
        yield [ws, `split nominal (${how})`]
      }
    }
  }
}

function* attachEdits(wires) {
  for (const r of wires.filter(w => w.type === 'syntax.relation')) {
    const from = r.slots.find(s => s.key === 'from'), to = r.slots.find(s => s.key === 'to')
    for (const y of wires) {
      if (y.type === 'syntax.relation' || y.id === from.ref || y.id === to.ref) continue
      const ws = clone(wires), R = ws.find(w => w.id === r.id)
      R.slots.find(s => s.key === 'from').ref = y.id
      R.slots = R.slots.filter(s => s.key !== 'attachment')
      yield [ws, `attach: relation from ${y.type.slice(7)}`]
    }
    const ws = clone(wires), R = ws.find(w => w.id === r.id)
    if (R.slots.some(s => s.key === 'attachment')) { R.slots = R.slots.filter(s => s.key !== 'attachment'); yield [ws, 'attach: ambiguous mark removed'] }
    else { R.slots.unshift({key: 'attachment', value: 'ambiguous'}); yield [ws, 'attach: ambiguous mark added'] }
  }
}

/** every valid one-edit variant of the circuit, one per core (the core of the circuit itself left out) */
export function variantsOf(text, sop, kinds = ['boundary', 'merge', 'split', 'attach']) {
  const wires = toWires(text, sop)
  if (!wires) return []
  const own = normalForm(text, sop)?.core, n = validateSyntax(text, sop).words
  const seen = new Set([own]), out = []
  const gens = {boundary: () => boundaryEdits(wires, n), merge: () => mergeEdits(wires), split: () => splitEdits(wires), attach: () => attachEdits(wires)}
  for (const kind of kinds) for (const [ws, edit] of gens[kind]()) {
    let written
    try { written = writeCircuit(text, ws) } catch { continue }
    if (!validateSyntax(text, written).valid) continue
    const normal = normalForm(text, written)
    if (!normal?.core || seen.has(normal.core)) continue
    seen.add(normal.core)
    out.push({sop: normal.sop, core: normal.core, edit})
  }
  return out
}
