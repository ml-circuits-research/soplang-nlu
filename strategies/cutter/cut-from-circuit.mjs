// The cut of a text computed from its SOP Lang syntax circuit: no model, no style. The same row format as
// webmeet-dataset/legacy/rephrasing (pieces, joints, attachments), so the tiny cutter can learn it.
//
// Definition (strategies/cutter/README.md has the long form):
// - A piece is one clause wire of the circuit (`syntax.clause`, any form: with a verb, nonfinite, or a fragment with
//   no verb), with its own words: the words placed on the clause, on its nominals (subject, complement), and on the
//   relations and coordinations inside it, down to the next clause. The words of a clause nested in it are not its
//   words: a clause interrupted by a nested clause has a gap.
// - A tie between two pieces is a relation whose end (`to`) is a clause or a coordination of clauses, or a
//   coordination of clauses itself (each conjunct after the first is tied to the conjunct before it).
//   The words of the tie are the joint of the child piece: the relation's `marker` (and `negation`), or the
//   coordination's `conjunction` that stands right before the conjunct. Relative words that the circuit holds as a
//   nominal of the clause ("which" as a subject) stay words of the piece; only what the circuit writes as a marker
//   or conjunction is a joint.
// - The attachment of a child piece is a word of the wire the tie starts from: the verb of a clause (or its first
//   own word), the head of a nominal. For a coordination, the verb of the conjunct before.
// - kind: `main` = a clause tied to nothing, or a later conjunct of a coordination of clauses; `sub` = tied by a
//   relation that starts at a clause; `rel` = tied by a relation that starts at a nominal; `nonfinite` = a tied
//   clause whose form is nonfinite; `paren` = a tied piece that stands inside brackets. `literal` is never made.
// - Discourse words follow the circuit: a word in a clause's `discourse` is a word of that clause's piece.
// - Clauses that the circuit links by more than one tie stay one piece, so the join can rebuild them: clauses that
//   share a wire (a subject shared by two verbs), a fragment with `ellipsis` and the clause whose verb it shares, a
//   clause that is the `subject`/`complement` of another clause, a relation coordinated with other relations.
// - Fallbacks, each one merging the child piece into its parent piece (the tie and its words become part of the
//   merged piece): a tie whose words are not one run right before the child's first word; a piece that crosses the
//   gap of another piece; a piece with two ties; a cycle of ties. A group of wires with no clause (a nominal tied
//   to nothing) joins the piece of the word before it (or after it).
import {wordsOf, validateSyntax, parseCircuit, writeCircuit, coreOf} from '../../lib/syntax.mjs'
import {checkCut, pieceText, join, cutLines} from '../cut-then-read/core.mjs'

export const stripFlag = sop => sop.replace(/"(?:[^"\\]|\\.)*"|[ \t]+attachment=ambiguous(?=\s|$)/gu, t => t.startsWith('"') ? t : '')

/** The whole circuit as wires with spans (0-based word positions). null when the circuit is invalid for the text. */
export function wiresOf(text, sop) {
  const check = validateSyntax(text, sop)
  if (!check.valid) return null
  const parsed = parseCircuit(sop), byId = new Map()
  const wires = parsed.map(x => {
    const w = {id: x.id, type: x.type, slots: [], words: new Set()}
    for (const [key, raw] of x.slots) if (!raw.startsWith('"')) w.slots.push(raw.startsWith('$') ? {key, ref: raw.slice(1)} : {key, value: raw})
    byId.set(x.id, w); return w
  })
  for (const {wire, key, first, last} of check.placements) {
    const w = byId.get(wire); w.slots.push({key, span: [first, last]})
    for (let k = first; k <= last; k++) w.words.add(k)
  }
  return {wires, byId}
}
const refsOf = w => w.slots.filter(s => s.ref !== undefined)

/**
 * The cut of a text from its circuit.
 * @returns null when the circuit is invalid, else {pieces: [{id, kind, joint, words}] (1-based word numbers),
 *          attach: Map(pieceId -> word number), merges: {why: count}, clauses: number of clause wires}
 */
export function cutFromCircuit(text, sop) {
  const whole = wiresOf(text, stripFlag(sop))
  if (!whole) return null
  const {wires, byId} = whole, n = wordsOf(text).length
  const type = id => byId.get(id)?.type
  const conjuncts = w => refsOf(w).filter(s => s.key === 'conjunct').map(s => s.ref)
  const clauseCoord = id => type(id) === 'syntax.coordination' && conjuncts(byId.get(id)).every(c => type(c) === 'syntax.clause')
  const clauseLike = id => type(id) === 'syntax.clause' || clauseCoord(id)
  // relations that are conjuncts of a coordination, and coordinations referenced by a clause slot: never ties
  const inCoord = new Set(wires.filter(w => w.type === 'syntax.coordination').flatMap(conjuncts))
  const slotRef = new Set(wires.filter(w => w.type === 'syntax.clause').flatMap(w => refsOf(w).filter(s => s.key !== 'ellipsis').map(s => s.ref)))
  const tieRel = w => w.type === 'syntax.relation' && !inCoord.has(w.id) && clauseLike(refsOf(w).find(s => s.key === 'to')?.ref)
  const tieCoord = w => clauseCoord(w.id) && !slotRef.has(w.id)

  // ---- union-find over wire ids: the groups of wires that form one piece ----
  const parent = new Map(wires.map(w => [w.id, w.id]))
  const find = id => { let r = id; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(id) !== r) { const nx = parent.get(id); parent.set(id, r); id = nx } return r }
  const union = (a, b) => { if (a === 'none' || b === 'none') return; const x = find(a), y = find(b); if (x !== y) parent.set(y, x) }
  // a wire that points to a coordination of clauses which is a tie (a shared "On Sunday," before "A and B") joins the
  // conjunct nearest to it, so the coordination stays a tie between pieces
  const near = (k, w) => {
    const at = Math.min(...[...w.words, ...refsOf(w).filter(s => s.ref !== k).flatMap(s => [...(byId.get(s.ref)?.words ?? [])])], Infinity)
    const cs = conjuncts(byId.get(k)), pos = c => Math.min(...byId.get(c).words, Infinity)
    return [...cs].sort((a, b) => Math.abs(pos(a) - at) - Math.abs(pos(b) - at))[0]
  }
  for (const w of wires) {
    if (tieRel(w) || tieCoord(w)) continue
    for (const s of refsOf(w)) if (byId.has(s.ref)) union(w.id, tieCoord(byId.get(s.ref)) ? near(s.ref, w) : s.ref)
  }
  // a wire shared by two clause groups: the union above already joins them (one wire, one group)

  // ---- positions: the first word of every wire's group, for ordering conjuncts ----
  const groupMin = () => { const m = new Map(); for (const w of wires) for (const k of w.words) { const g = find(w.id); if (!(m.get(g) <= k)) m.set(g, k) } return m }
  let gmin = groupMin()
  const firstClause = id => {
    if (type(id) === 'syntax.clause') return id
    const cs = conjuncts(byId.get(id)); return cs.sort((a, b) => (gmin.get(find(a)) ?? 1e9) - (gmin.get(find(b)) ?? 1e9))[0]
  }

  // ---- the ties ----
  const ties = []   // {wire, child (wire id), anchor (wire id), words: [positions], kind: 'rel' | 'coord'}
  for (const w of wires) {
    if (tieRel(w)) {
      const to = refsOf(w).find(s => s.key === 'to').ref, from = refsOf(w).find(s => s.key === 'from')?.ref
      const anchor = from && clauseCoord(from) ? firstClause(from) : from
      ties.push({wire: w.id, child: firstClause(to), anchor, words: [...w.words].sort((a, b) => a - b), kind: 'rel'})
    } else if (tieCoord(w)) {
      const cs = [...conjuncts(w)].sort((a, b) => (gmin.get(find(a)) ?? 1e9) - (gmin.get(find(b)) ?? 1e9))
      const spans = w.slots.filter(s => s.key === 'conjunction').map(s => s.span)
      const own = cs.map(() => [])
      for (const [a, b] of spans) {
        // the conjunct right after the conjunction word
        let k = cs.findIndex(c => (gmin.get(find(c)) ?? -1) > b)
        if (k < 1) k = cs.length - 1
        for (let x = a; x <= b; x++) own[k].push(x)
      }
      for (let k = 1; k < cs.length; k++) ties.push({wire: w.id, child: cs[k], anchor: cs[k - 1], words: own[k], kind: 'coord'})
    }
  }
  const tieWords = new Set(ties.flatMap(t => t.words))
  const tieWire = new Set(ties.map(t => t.wire))
  // a tie coordination with a word not given to any conjunct (cannot happen with the code above, kept as a guard)
  const merges = {}
  const note = why => { merges[why] = (merges[why] ?? 0) + 1 }

  // ---- groups with no clause join the piece of the word before (or after) them ----
  const wireOfWord = new Array(n).fill(null)
  for (const w of wires) for (const k of w.words) wireOfWord[k] = w.id
  const hasClause = g => wires.some(w => w.type === 'syntax.clause' && find(w.id) === g)
  for (let changed = true; changed;) {
    changed = false
    for (const w of wires) {
      if (tieWire.has(w.id) || !w.words.size || hasClause(find(w.id))) continue
      const ks = [...w.words].sort((a, b) => a - b)
      let other = null
      for (let k = ks[0] - 1; k >= 0 && !other; k--) { const v = wireOfWord[k]; if (v && !tieWire.has(v) && find(v) !== find(w.id)) other = v }
      for (let k = ks.at(-1) + 1; k < n && !other; k++) { const v = wireOfWord[k]; if (v && !tieWire.has(v) && find(v) !== find(w.id)) other = v }
      if (other) { union(other, w.id); note('a group with no clause joins its neighbour'); changed = true }
    }
  }

  // ---- fix until the cut is valid ----
  for (let round = 0; round < 500; round++) {
    gmin = groupMin()
    // pieces: groups that hold a clause
    const groups = new Map()   // g -> {words: Set, ties: [incoming ties], internal: []}
    for (const w of wires) {
      if (tieWire.has(w.id)) continue
      const g = find(w.id); if (!groups.has(g)) groups.set(g, {words: new Set(), ties: []})
      for (const k of w.words) groups.get(g).words.add(k)
    }
    // a group with no words (an empty fragment clause that only starts a relation) is no piece: what it ties stands
    // alone (attachment "none"); a tie into such a group is dropped
    for (const [g, x] of groups) if (!x.words.size) groups.delete(g)
    const live = []
    for (const t of ties) {
      const c = find(t.child)
      let p = t.anchor ? find(t.anchor) : null
      if (p !== null && !groups.has(p)) p = 'none'
      if (!groups.has(c)) { if (p !== 'none' && p !== null) for (const k of t.words) groups.get(p).words.add(k); continue }
      if (!p || p === c) { for (const k of t.words) groups.get(c).words.add(k); continue }   // internal
      live.push({...t, c, p})
    }
    for (const t of live) groups.get(t.c)?.ties.push(t)
    for (const x of groups.values()) if (x.ties.length > 1) x.ties = x.ties.filter(t => t.p !== 'none')
    let fixed = false
    // two ties into one piece: merge the piece with the parent of the later tie
    for (const [g, x] of groups) if (x.ties.length > 1) { const t = x.ties.find(y => y.kind === 'rel') ?? x.ties[0]; const extra = x.ties.find(y => y !== t); union(extra.p, g); note('two ties into one piece'); fixed = true; break }
    if (fixed) continue
    // cycles
    const up = new Map([...groups].filter(([, x]) => x.ties.length && x.ties[0].p !== 'none').map(([g, x]) => [g, x.ties[0].p]))
    for (const g of up.keys()) { let a = up.get(g), steps = 0; while (a && a !== g && steps++ < 100) a = up.get(a); if (a === g) { union(up.get(g), g); note('a cycle of ties'); fixed = true; break } }
    if (fixed) continue
    // the joint: one run right before the child's first word
    for (const [g, x] of groups) {
      const t = x.ties[0]; if (!t || !t.words.length) continue
      const first = Math.min(...x.words), w = t.words
      if (w.some((k, i) => i && k !== w[i - 1] + 1) || w.at(-1) !== first - 1) {
        note('the tie words are not a run right before the piece'); fixed = true
        if (t.p === 'none') { const k = ties.find(y => y.wire === t.wire && y.child === t.child); k.anchor = t.child; break }   // the words join the piece
        union(t.p, g); break
      }
    }
    if (fixed) continue
    // the cut as pieces, checked by checkCut (gaps)
    const order = [...groups.keys()].sort((a, b) => Math.min(...groups.get(a).words, ...(groups.get(a).ties[0]?.words ?? [])) - Math.min(...groups.get(b).words, ...(groups.get(b).ties[0]?.words ?? [])))
    const pieces = order.map((g, i) => ({id: 'P' + (i + 1), g, joint: (groups.get(g).ties[0]?.words ?? []).map(k => k + 1), words: [...groups.get(g).words].sort((a, b) => a - b).map(k => k + 1)}))
    const problems = checkCut(text, pieces.map(p => ({...p, kind: 'main'})))
    const cross = problems.map(s => /^(P\d+) crosses the gap .* of (P\d+)$/u.exec(s)).find(Boolean)
    if (cross) {
      const q = pieces.find(p => p.id === cross[1]), p = pieces.find(p => p.id === cross[2])
      const depth = g => { let d = 0, a = g; while (up.has(a) && d < 100) { a = up.get(a); d++ } return d }
      const [deep, other] = depth(q.g) >= depth(p.g) ? [q, p] : [p, q]
      union(up.get(deep.g) ?? other.g, deep.g); note('a piece crosses the gap of another'); continue
    }
    if (problems.length) {
      // anything else (should not happen): fall back to one piece
      note('other: ' + problems[0].replace(/\d+/gu, '#'))
      for (const w of wires) union(wires[0].id, w.id)
      continue
    }
    // ---- done: kinds and attachments ----
    const pieceOfWord = new Map(); for (const p of pieces) for (const k of [...p.words, ...p.joint]) pieceOfWord.set(k, p)
    const wordOf = (id, depth = 0) => {
      const w = byId.get(id); if (!w || depth > 8) return null
      if (w.type === 'syntax.clause') {
        const own = w.slots.filter(s => s.span), verb = own.find(s => s.key === 'verb')
        if (verb) return verb.span[0]
        if (own.length) return Math.min(...own.map(s => s.span[0]))
        for (const s of refsOf(w)) if (s.key === 'subject' || s.key === 'complement') { const k = wordOf(s.ref, depth + 1); if (k !== null) return k }
        return null
      }
      if (w.type === 'syntax.nominal') return w.slots.find(s => s.key === 'head')?.span[0] ?? null
      // a coordination: its conjunction word stands for it (the join starts the relation at the coordination)
      const conjunction = w.slots.find(s => s.key === 'conjunction')
      if (conjunction) return conjunction.span[0]
      for (const c of conjuncts(w)) { const k = wordOf(c, depth + 1); if (k !== null) return k }
      return null
    }
    const attach = new Map(), out = []
    for (const p of pieces) {
      const t = groups.get(p.g).ties[0]
      let kind = 'main'
      if (t) {
        if (t.kind === 'rel') {
          const childForm = byId.get(t.child)?.slots.find(s => s.key === 'form')?.value
          kind = childForm === 'nonfinite' ? 'nonfinite' : type(t.anchor) === 'syntax.clause' ? 'sub' : 'rel'
          const all = [...p.joint, ...p.words], ws = wordsOf(text)
          const before = text.slice(0, ws[Math.min(...all) - 1].start).trimEnd().slice(-1), after = text.slice(ws[Math.max(...all) - 1].end).trimStart()[0]
          if ((before === '(' && after === ')') || (before === '[' && after === ']')) kind = 'paren'
        }
        if (t.p === 'none') { attach.set(p.id, 'none'); out.push({id: p.id, kind, joint: p.joint, words: p.words}); continue }
        let k = wordOf(t.anchor)
        const parentPiece = pieces.find(x => x.g === t.p)
        if (k === null || pieceOfWord.get(k + 1) !== parentPiece) {
          // the anchor wire's own words in the parent piece
          const w = byId.get(t.anchor), inParent = [...(w?.words ?? [])].filter(x => pieceOfWord.get(x + 1) === parentPiece)
          k = inParent.length ? Math.min(...inParent) : Math.min(...parentPiece.words) - 1
        }
        attach.set(p.id, k + 1)
      }
      out.push({id: p.id, kind, joint: p.joint, words: p.words})
    }
    return {pieces: out, attach, merges, clauses: wires.filter(w => w.type === 'syntax.clause').length}
  }
  return null
}

/**
 * The circuit of one piece, derived from the whole circuit. @returns {sop, text, toImperative, fragmentAdded} or {why}
 * Rules (as strategies/cutter/derive-pieces.mjs states them): a wire whose words all lie in the piece is kept; values
 * in the joint are dropped; a value elsewhere makes the piece unclean; wordless wires are kept when what they tie is
 * kept; pointers to dropped wires are dropped; a piece with no clause becomes a fragment; a "to" nonfinite piece that
 * starts with its verb is read as a command (the join sets nonfinite back).
 */
export function derivePiece(text, whole, piece) {
  const W = new Set(piece.words.map(n => n - 1)), J = new Set(piece.joint.map(n => n - 1))
  const {wires} = whole, kept = new Map()
  let fragmentAdded = false
  for (const w of wires) {
    if (!w.words.size) continue
    const inW = [...w.words].filter(k => W.has(k)).length
    if (!inW) continue
    const slots = []
    for (const s of w.slots) {
      if (!s.span) { slots.push(s); continue }
      const pos = []; for (let k = s.span[0]; k <= s.span[1]; k++) pos.push(k)
      if (pos.every(k => W.has(k))) slots.push(s)
      else if (pos.every(k => J.has(k))) continue
      else return {why: pos.some(k => W.has(k)) ? 'a value crosses the edge of the piece' : 'the cut splits a wire'}
    }
    kept.set(w.id, slots)
  }
  for (let changed = true; changed;) {
    changed = false
    for (const w of wires) {
      if (w.words.size || kept.has(w.id)) continue
      const refs = refsOf(w)
      const ok = w.type === 'syntax.coordination' ? refs.filter(s => s.key === 'conjunct' && kept.has(s.ref)).length >= 2
        : w.type === 'syntax.relation' ? refs.filter(s => s.key === 'from' || s.key === 'to').every(s => kept.has(s.ref)) && refs.length >= 2
        : w.type === 'syntax.clause' ? refs.some(s => s.key !== 'ellipsis' && kept.has(s.ref))   // a fragment whose words are all in its nominals
        : false
      if (ok) { kept.set(w.id, [...w.slots]); changed = true }
    }
  }
  const out = []
  for (const w of wires) {
    if (!kept.has(w.id)) continue
    const slots = kept.get(w.id).filter(s => s.ref === undefined || kept.has(s.ref))
    if (w.type === 'syntax.relation' && !(slots.some(s => s.key === 'from') && slots.some(s => s.key === 'to'))) return {why: 'a relation with a word in the piece ties outside it'}
    if (w.type === 'syntax.coordination' && slots.filter(s => s.key === 'conjunct').length < 2) return {why: 'a coordination with a word in the piece has its conjuncts outside'}
    out.push({id: w.id, type: w.type, slots})
  }
  if (!out.length) return {why: 'nothing kept'}
  if (!out.some(w => w.type === 'syntax.clause')) {
    const pointed = new Set(out.flatMap(w => w.slots.filter(s => s.ref && (w.type === 'syntax.coordination' || s.key === 'to')).map(s => s.ref)))
    const tops = out.filter(w => (w.type === 'syntax.nominal' || w.type === 'syntax.coordination') && !pointed.has(w.id))
    if (!tops.length) return {why: 'no clause and no top nominal'}
    let id = 'f'; while (out.some(w => w.id === id)) id += 'x'
    out.unshift({id, type: 'syntax.clause', slots: [{key: 'form', value: 'fragment'}, ...tops.map(w => ({key: 'complement', ref: w.id}))]})
    fragmentAdded = true
  }
  const {text: ptext, map} = pieceText(text, piece), local = new Map(map.map((t, i) => [t - 1, i]))
  for (const w of out) w.slots = w.slots.map(s => s.span ? {key: s.key, span: [local.get(s.span[0]), local.get(s.span[1])]} : {...s})
  for (const w of out) for (const s of w.slots) if (s.span && s.span.some(x => x === undefined)) return {why: 'a value outside the reader text'}
  let toImperative = false
  if (piece.kind === 'nonfinite' && piece.joint.length && /^to$/iu.test(wordsOf(text)[Math.max(...piece.joint) - 1].text)) {
    for (const w of out) {
      if (w.type !== 'syntax.clause') continue
      const form = w.slots.find(s => s.key === 'form'), verb = w.slots.find(s => s.key === 'verb')
      const first = Math.min(...w.slots.filter(s => s.span).map(s => s.span[0]))
      if (form?.value === 'nonfinite' && verb && !w.slots.some(s => s.key === 'subject') && verb.span[0] === 0 && first === 0) { form.value = 'imperative'; toImperative = true }
    }
  }
  let sop
  try { sop = writeCircuit(ptext, out) } catch (e) { return {why: 'write failed: ' + e.message.slice(0, 40)} }
  const check = validateSyntax(ptext, sop)
  if (!check.valid) return {why: 'invalid: ' + check.findings.map(f => f.code).join(',')}
  return {sop, text: ptext, toImperative, fragmentAdded}
}

/**
 * Round trip: derive each piece's circuit from the whole circuit, join them back with the cut's attachments
 * (cut-then-read join) and compare the core with the whole circuit.
 * @returns {exact, valid, why, sop}
 */
export function roundTrip(text, sop, cut) {
  sop = stripFlag(sop)
  const whole = wiresOf(text, sop)
  if (!whole) return {exact: false, valid: false, why: 'gold invalid'}
  const readings = new Map()
  for (const p of cut.pieces) {
    const d = derivePiece(text, whole, p)
    if (!d.sop) return {exact: false, valid: false, why: 'piece: ' + d.why}
    readings.set(p.id, d.sop)
  }
  const r = join(text, cut.pieces, readings, cut.attach)
  if (!r.valid) return {exact: false, valid: false, why: 'join invalid', sop: r.sop}
  const exact = coreOf(text, r.sop) === coreOf(text, sop)
  return {exact, valid: true, why: exact ? null : 'core differs', sop: r.sop}
}

/** A dataset row in the format of webmeet-dataset/legacy/rephrasing (writer "circuit"). */
export function rowOf(r, cut) {
  const w = wordsOf(r.text)
  return {
    id: r.id, text: r.text, words: w.map(v => v.text), spans: w.map(v => [v.start, v.end]),
    pieces: cut.pieces.map(p => ({id: p.id, kind: p.kind, joint: p.joint, words: p.words, text: pieceText(r.text, p).text})),
    joints: cut.pieces.filter(p => p.joint.length).map(p => ({piece: p.id, words: p.joint, text: p.joint.map(i => w[i - 1].text).join(' ')})),
    attachments: Object.fromEntries(cut.attach), writer: 'circuit',
    source: r.source, source_id: r.source_id, turn: r.turn ?? null, segment_row: r.segment_row, licence: r.licence ?? null, bucket: r.bucket,
  }
}

export {cutLines}
