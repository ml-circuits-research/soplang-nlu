// The link question of cut-then-read: one narrow question, asked only for a text that was cut, after each piece was
// formalised alone. The engine sees the whole text, the numbered pieces and each piece's items (its clauses, noun
// phrases and coordinations, as short ids such as P2.C1), and answers only how the pieces link: which piece (or item)
// attaches to which item, through which marker word, and which items form each coordination across pieces. Code
// applies the answer to the join in place of the attachment chosen when the text was cut. The pieces' own circuits
// stay as they are; the only change inside a piece is a linking word the piece held as a modifier or a discourse
// word, when the answer names it as the marker or the conjunction, and a no-verb part made only to hold a noun phrase
// that the answer ties elsewhere.
//
// Answer lines (one text: a line "T<k>", then):
//   <X> to=<Y> via=<word numbers>|-   X attaches to Y: a relation from Y to X, marked by the words (or by no word)
//   K<n> joins=<X>,<X>,... word=<word numbers>|-   a coordination across pieces, with its conjunction (or none)
//   <C> shares=<C>                     a no-verb part that shares the verb of a clause of another piece (ellipsis)
//   P<n> alone                         the piece stands alone (a new sentence); nothing ties it
// X: a piece (P2 = its top), an item (P2.N1) or a coordination of this answer (K1). Y: an item, a piece or a K.
import {createHash} from 'node:crypto'
import {wordsOf, validateSyntax, writeCircuit} from '../../lib/syntax.mjs'
import {pieceWires, nonfiniteAfterTo, numbered} from './core.mjs'

const list = s => (s ?? '').split(/[,\s]+/u).flatMap(p => { const r = /^w?(\d+)-w?(\d+)$/u.exec(p); if (r) { const out = []; for (let i = +r[1]; i <= +r[2] && out.length < 50; i++) out.push(i); return out } const m = /^w?(\d+)$/u.exec(p); return m ? [+m[1]] : [] })
const runs = ns => { const out = []; for (const n of [...new Set(ns)].sort((a, b) => a - b)) { const last = out.at(-1); if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]) } return out }

/**
 * The pieces' wires and the items shown to the engine.
 * @returns {base: pieceWires result, items: Map(short id -> wire id), shortOf: Map(wire id -> short id), tops: Map(piece id -> wire id),
 *   free: [word number] (joint words, in no piece), loose: [word number] (a piece's first word held as a modifier or discourse word), display}
 */
export function linkItems(text, pieces, readings) {
  const w = wordsOf(text), base = pieceWires(text, pieces, readings)
  const items = new Map(), shortOf = new Map(), tops = new Map()
  const words = x => { const ns = x.slots.filter(s => s.span).flatMap(s => Array.from({length: s.span[1] - s.span[0] + 1}, (_, k) => s.span[0] + k)).sort((a, b) => a - b); return ns.map(i => w[i].text).join(' ') }
  const byId = new Map(base.wires.map(x => [x.id, x]))
  const lines = [], loose = []
  const free = pieces.flatMap(p => p.joint)
  for (const p of pieces) {
    const mine = base.wires.filter(x => x.id.startsWith(p.id) && /^[a-z]/u.test(x.id.slice(p.id.length)))
    const top = base.info.get(p.id)?.top
    if (top) tops.set(p.id, top)
    const count = {C: 0, N: 0, K: 0}, parts = []
    for (const x of mine) {
      const t = x.type === 'syntax.clause' ? 'C' : x.type === 'syntax.nominal' ? 'N' : x.type === 'syntax.coordination' ? 'K' : null
      if (!t) continue
      const id = `${p.id}.${t}${++count[t]}`
      items.set(id, x.id); shortOf.set(x.id, id)
    }
    for (const x of mine) {
      const id = shortOf.get(x.id)
      if (!id) continue
      let shown
      if (x.type === 'syntax.clause') {
        const form = x.slots.find(s => s.key === 'form')?.value
        const verb = x.slots.filter(s => s.key === 'verb' && s.span).map(s => w.slice(s.span[0], s.span[1] + 1).map(t => t.text).join(' ')).join(' ')
        shown = form === 'fragment' ? `no verb: ${x.slots.filter(s => s.ref).map(s => byId.get(s.ref)).filter(Boolean).map(r => `"${words(r)}"`).join(' ') || `"${words(x)}"`}` : `"${verb}" ${form}`
      } else if (x.type === 'syntax.nominal') shown = `"${words(x)}"`
      else shown = `joins ${x.slots.filter(s => s.ref).map(s => shortOf.get(s.ref) ?? '?').join(',')}`
      parts.push(`${id} ${shown}${x.id === top ? ' (top)' : ''}`)
    }
    // a linking word at the start of the piece that the piece's reading held as a modifier or a discourse word
    const first = Math.min(...p.words)
    for (const x of mine) for (const s of x.slots) if (s.span && (s.key === 'modifier' || s.key === 'discourse') && s.span[0] === first - 1 && s.span[1] === first - 1) loose.push(first)
    const joint = p.joint.length ? `, joint ${p.joint.map(i => `${i}:${w[i - 1].text}`).join(' ')}` : ''
    lines.push(`${p.id} (${p.kind}${joint}): ${[...p.words].sort((a, b) => a - b).map(i => `${i}:${w[i - 1].text}`).join(' ')}\n   items: ${parts.join('; ') || '(none)'}`)
  }
  const linking = [...free, ...loose].sort((a, b) => a - b)
  const display = `${lines.join('\n')}\nlinking words: ${linking.length ? linking.map(i => `${i}:${w[i - 1].text}`).join(' ') : '(none)'}`
  return {base, items, shortOf, tops, free, loose, display}
}

/** Read the answer lines of one text. @returns {ties: [{x, y, via}], coords: [{k, joins, word}], shares: [{x, y}], alone: [pieceId], bad: [line]} */
export function readLinks(lines) {
  const out = {ties: [], coords: [], shares: [], alone: [], bad: []}
  for (const raw of lines) {
    const line = raw.trim().replace(/^[-*]\s*/u, '')
    if (!line || /^T\d+$/u.test(line)) continue
    let m
    if ((m = /^(K\d+)\s+joins\s*=\s*([\w.,\s]+?)(?:\s+word\s*=\s*([\w,\s-]+))?$/u.exec(line))) out.coords.push({k: m[1], joins: m[2].split(/[,\s]+/u).filter(Boolean), word: m[3]?.trim() === '-' ? [] : list(m[3])})
    else if ((m = /^((?:P\d+(?:\.[CNK]\d+)?)|K\d+)\s+to\s*=\s*((?:P\d+(?:\.[CNK]\d+)?)|K\d+)(?:\s+via\s*=\s*([\w,\s-]+))?$/u.exec(line))) out.ties.push({x: m[1], y: m[2], via: !m[3] || m[3].trim() === '-' ? [] : list(m[3])})
    else if ((m = /^(P\d+\.C\d+)\s+shares\s*=\s*(P\d+\.C\d+)$/u.exec(line))) out.shares.push({x: m[1], y: m[2]})
    else if ((m = /^(P\d+)\s+alone$/u.exec(line))) out.alone.push(m[1])
    else out.bad.push(line)
  }
  return out
}

/**
 * Join the pieces with the link answer. Returns {sop, valid, findings, problems}; valid false (with the reason in
 * problems) when the answer cannot be applied, so the caller keeps the old join.
 */
export function joinWithLinks(text, pieces, readings, answer) {
  const w = wordsOf(text)
  const {base, items, tops} = linkItems(text, pieces, readings)
  const {wires} = base, problems = [...base.problems]
  const fail = why => ({sop: null, valid: false, findings: [], problems: [...problems, why]})
  const byId = new Map(wires.map(x => [x.id, x]))
  const pieceOfWire = id => pieces.find(p => id.startsWith(p.id) && /^[a-z]/u.test(id.slice(p.id.length)))?.id
  if (answer.bad.length) return fail(`unreadable answer line "${answer.bad[0].slice(0, 60)}"`)
  const made = new Map()   // K id of the answer -> wire
  const resolve = (ref, pieceTop) => {
    if (/^K\d+$/u.test(ref)) return made.get(ref)?.id ?? null
    if (/^P\d+$/u.test(ref)) return pieceTop ? tops.get(ref) ?? null : tops.get(ref) ?? null
    return items.get(ref) ?? null
  }
  const piecesOf = ref => {
    if (/^K\d+$/u.test(ref)) return made.get(ref)?.pieces ?? new Set()
    return new Set([ref.split('.')[0]])
  }
  // words the answer uses as markers or conjunctions: free joint words, or loose words taken out of their piece slot
  const used = new Set(), freeSet = new Set(pieces.flatMap(p => p.joint))
  const take = nums => {
    for (const n of nums) {
      if (used.has(n)) return `word ${n} used twice`
      if (freeSet.has(n)) { used.add(n); continue }
      let found = null
      for (const x of wires) for (const s of x.slots) if (s.span && s.span[0] <= n - 1 && n - 1 <= s.span[1]) found = {x, s}
      if (!found || !['modifier', 'discourse'].includes(found.s.key)) return `word ${n} ("${w[n - 1]?.text}") is not a free linking word`
      const covered = Array.from({length: found.s.span[1] - found.s.span[0] + 1}, (_, k) => found.s.span[0] + k + 1)
      if (!covered.every(c => nums.includes(c))) return `word ${n} is part of a longer ${found.s.key}`
      found.x.slots.splice(found.x.slots.indexOf(found.s), 1)
      for (const c of covered) used.add(c)
    }
    return null
  }
  let k = 0
  const linked = new Set()   // wire ids the answer ties (as conjunct or as the attached end)
  // a K may join a K the answer defines on a later line: take the coordinations in an order where each one's Ks exist
  const order = [], pending = [...answer.coords]
  while (pending.length) {
    const i = pending.findIndex(c => c.joins.every(r => !/^K\d+$/u.test(r) || order.some(o => o.k === r)))
    order.push(...pending.splice(i < 0 ? 0 : i, 1))
  }
  for (const c of order) {
    const refs = c.joins.map(r => resolve(r))
    if (refs.some(r => !r)) return fail(`${c.k}: unknown item in ${c.joins.join(',')}`)
    if (new Set(refs).size < 2) return fail(`${c.k}: fewer than two items`)
    const ps = new Set(c.joins.flatMap(r => [...piecesOf(r)]))
    if (ps.size < 2) return fail(`${c.k}: all items in one piece`)
    const why = take(c.word); if (why) return fail(`${c.k}: ${why}`)
    const wire = {id: 'lk' + (++k), type: 'syntax.coordination', slots: []}
    const conj = runs(c.word).map(([a, b]) => ({key: 'conjunction', span: [a - 1, b - 1]}))
    // a conjunct that is itself a coordination (a piece's own, or a K of this answer) is opened: "A, B and C" is one
    // coordination of three, and what pointed to the inner coordination now points to the new one
    const absorbed = []
    refs.forEach((r, i) => {
      if (i === refs.length - 1) wire.slots.push(...conj)
      const inner = byId.get(r)
      if (inner?.type === 'syntax.coordination') { wire.slots.push(...inner.slots); absorbed.push(inner) } else wire.slots.push({key: 'conjunct', ref: r})
    })
    for (const inner of absorbed) {
      wires.splice(wires.indexOf(inner), 1); byId.delete(inner.id)
      for (const x of wires) for (const z of x.slots) if (z.ref === inner.id) z.ref = wire.id
      for (const [p, t] of tops) if (t === inner.id) tops.set(p, wire.id)
      for (const m of made.values()) if (m.id === inner.id) { m.id = wire.id; for (const q of m.pieces) ps.add(q) }
    }
    wires.push(wire); byId.set(wire.id, wire); made.set(c.k, {id: wire.id, pieces: ps})
    wire.slots.filter(z => z.key === 'conjunct').forEach(z => linked.add(z.ref))
  }
  let r = 0
  for (const t of answer.ties) {
    const x = resolve(t.x), y = resolve(t.y)
    if (!x || !y) return fail(`${t.x} to=${t.y}: unknown item`)
    const px = piecesOf(t.x), py = piecesOf(t.y)
    if ([...py].some(p => px.has(p)) && !/^K/u.test(t.y)) return fail(`${t.x} to=${t.y}: both in one piece`)
    if (x === y) return fail(`${t.x} to=${t.y}: an item tied to itself`)
    const why = take(t.via); if (why) return fail(`${t.x} to=${t.y}: ${why}`)
    const wire = {id: 'lr' + (++r), type: 'syntax.relation', slots: [{key: 'from', ref: y}, {key: 'to', ref: x}, ...runs(t.via).map(([a, b]) => ({key: 'marker', span: [a - 1, b - 1]}))]}
    wires.push(wire); byId.set(wire.id, wire); linked.add(x)
  }
  for (const s of answer.shares) {
    const x = byId.get(items.get(s.x)), y = byId.get(items.get(s.y))
    if (!x || !y) return fail(`${s.x} shares=${s.y}: unknown item`)
    if (pieceOfWire(x.id) === pieceOfWire(y.id)) return fail(`${s.x} shares=${s.y}: both in one piece`)
    if (x.slots.find(z => z.key === 'form')?.value !== 'fragment' || !y.slots.some(z => z.key === 'verb')) return fail(`${s.x} shares=${s.y}: not a no-verb part and a clause with a verb`)
    if (!x.slots.some(z => z.key === 'ellipsis')) x.slots.push({key: 'ellipsis', ref: y.id})
  }
  // every piece must be answered: named by a line, or alone
  const named = new Set([...answer.alone, ...answer.ties.flatMap(t => [t.x, t.y]), ...answer.coords.flatMap(c => c.joins), ...answer.shares.flatMap(s => [s.x, s.y])].filter(x => /^P/u.test(x)).map(x => x.split('.')[0]))
  const missing = pieces.filter(p => !named.has(p.id)).map(p => p.id)
  if (missing.length) return fail(`no answer for ${missing.join(',')}`)
  // a no-verb part that only held noun phrases now tied elsewhere is dropped
  for (const p of pieces) {
    const top = byId.get(tops.get(p.id))
    if (!top || top.type !== 'syntax.clause' || top.slots.find(s => s.key === 'form')?.value !== 'fragment' || linked.has(top.id)) continue
    const rest = top.slots.filter(s => s.key !== 'form')
    if (rest.length && rest.every(s => s.key === 'complement' && linked.has(s.ref)) && !wires.some(x => x !== top && x.slots.some(s => s.ref === top.id))) {
      wires.splice(wires.indexOf(top), 1); byId.delete(top.id)
    }
  }
  // free joint words the answer did not use: a word said to the listener on the piece's clause, as join does
  for (const p of pieces) {
    const left = p.joint.filter(n => !used.has(n))
    if (!left.length) continue
    const c = [byId.get(tops.get(p.id)), ...wires.filter(x => pieceOfWire(x.id) === p.id)].find(x => x?.type === 'syntax.clause')
    if (!c) return fail(`${p.id}: no clause to hold the joint`)
    for (const [a, b] of runs(left)) c.slots.push({key: 'discourse', span: [a - 1, b - 1]})
    problems.push(`${p.id}: joint not used by the answer; held as discourse`)
  }
  // no cycle through the new wires (a relation or coordination that ends inside what holds it)
  const edges = new Map(wires.map(x => [x.id, x.slots.filter(s => s.ref && !(x.type === 'syntax.relation' && s.key === 'from')).map(s => s.ref)]))
  for (const x of wires) if (x.type === 'syntax.relation') { const f = x.slots.find(s => s.key === 'from')?.ref; if (f) edges.get(f)?.push(x.id) }
  const returns = start => { const seen = new Set(), todo = [...(edges.get(start) ?? [])]; while (todo.length) { const n = todo.pop(); if (n === start) return true; if (seen.has(n)) continue; seen.add(n); todo.push(...(edges.get(n) ?? [])) } return false }
  if (wires.some(x => /^l[kr]\d+$/u.test(x.id) && returns(x.id))) return fail('the links make a cycle')
  nonfiniteAfterTo(w, wires, problems)
  let sop
  try { sop = writeCircuit(text, wires) } catch (error) { return fail(`write failed: ${error.message}`) }
  const check = validateSyntax(text, sop)
  if (!check.valid) return {sop: null, valid: false, findings: check.findings, problems: [...problems, `invalid: ${check.findings.map(f => f.code).join(',')}`]}
  return {sop, valid: true, findings: [], problems}
}

// ---------- the prompt ----------
export const LINK_RULES = `A text was cut into pieces, and each piece was analysed alone. Your only job: say how the pieces link to each other.

For each text you get its numbered words, then each piece: its kind (main, sub = finite subordinate clause, rel = relative clause, nonfinite, paren, literal), its joint (the linking words that opened it and belong to no piece), its words, and its items with short ids: clauses (C, with the verb and the form, or "no verb" for a part without a verb), noun phrases (N) and coordinations inside the piece (K). "(top)" marks the piece's top clause. "linking words" lists the words free to serve as a marker or a conjunction.

Answer lines:
- "<X> to=<Y> via=<word numbers>" : X attaches to Y through the marker words ("via=-" when no word marks it). Y is the clause or noun phrase that X depends on. A subordinate clause ("if", "when", "because") attaches to the verb of the clause it modifies; a relative clause to the noun it describes; a noun phrase or no-verb part of time, place or manner ("every day", "in the end") to the clause it modifies.
- "K<n> joins=<X>,<X>,... word=<word numbers>" : these items, from different pieces, are coordinated, joined by the conjunction ("word=-" when there is none, e.g. a list with commas only). List ALL conjuncts: "A, B and C" is one coordination of three, with "and" as the word. Conjuncts are of one kind: all clauses or all noun phrases.
- "<C> shares=<C>" : a no-verb part that leaves out the verb of a clause of another piece ("and Mary the tea" after "Tom poured the coffee").
- "P<n> alone" : the piece is a sentence of its own; nothing ties it.
X may be a piece (P2 means its top clause), an item (P2.N1) or a coordination of your answer (K1). Y may be an item, a piece or a K.

Rules:
1. Give every piece at least one line (as X, Y, a conjunct or "alone").
2. Never link two items of the same piece; the inside of each piece is already done.
3. A word in "linking words" that opens a coordination ("and", "but", "or", "then") is the word of the K; a subordinator ("if", "when", "because", "that", "to") is the "via" of the piece it opens. Use each word once.
4. One subordinator before several coordinated clauses ("If A, B and C, ...") ties the whole coordination: first make the K of the conditions, then "K1 to=<the main clause> via=<the subordinator>".
5. A piece that only finishes an earlier clause (an elliptical part, a noun phrase that is a further conjunct) must be tied to it, never left alone.

Answer format, for each text: a line "T<k>", then the lines. Write nothing else.`

// Worked examples: invented texts; the cut and each piece's reading are written here, the display is made by code
export const LINK_EXAMPLES = [
  {text: 'If the bus is late, the train leaves early and the taxi is booked, how many minutes will Ana wait?',
    pieces: [{id: 'P1', kind: 'sub', joint: [1], words: [2, 3, 4, 5]}, {id: 'P2', kind: 'main', joint: [], words: [6, 7, 8, 9]}, {id: 'P3', kind: 'main', joint: [10], words: [11, 12, 13, 14]}, {id: 'P4', kind: 'main', joint: [], words: [15, 16, 17, 18, 19, 20]}],
    sops: ['@n1 syntax.nominal dependent="the" head="bus"\n@c1 syntax.clause form=declarative verb="is" subject=$n1 modifier="late"',
      '@n1 syntax.nominal dependent="the" head="train"\n@c1 syntax.clause form=declarative verb="leaves" subject=$n1 modifier="early"',
      '@n1 syntax.nominal dependent="the" head="taxi"\n@c1 syntax.clause form=declarative auxiliary="is" verb="booked" subject=$n1',
      '@n1 syntax.nominal dependent="how" dependent="many" head="minutes"\n@n2 syntax.nominal head="Ana"\n@c1 syntax.clause form=interrogative auxiliary="will" verb="wait" subject=$n2 complement=$n1'],
    answer: ['K1 joins=P1,P2,P3 word=10', 'K1 to=P4.C1 via=1'],
    note: '"If" ties all three conditions to the question, not only the first; "and" joins the three'},
  {text: 'She packed a coat for the trip, and a scarf.',
    pieces: [{id: 'P1', kind: 'main', joint: [], words: [1, 2, 3, 4, 5, 6, 7]}, {id: 'P2', kind: 'main', joint: [8], words: [9, 10]}],
    sops: ['@n1 syntax.nominal head="She"\n@c1 syntax.clause form=declarative verb="packed" subject=$n1 complement=$n2\n@n2 syntax.nominal dependent="a" head="coat"\n@r1 syntax.relation marker="for" from=$c1 to=$n3\n@n3 syntax.nominal dependent="the" head="trip"',
      '@f1 syntax.clause form=fragment complement=$n1\n@n1 syntax.nominal dependent="a" head="scarf"'],
    answer: ['K1 joins=P1.N2,P2.N1 word=8'],
    note: 'the scarf is a second thing packed: a coordination of noun phrases across the pieces'},
  {text: 'The nurse checked the boxes that arrived on Monday, then signed the form.',
    pieces: [{id: 'P1', kind: 'main', joint: [], words: [1, 2, 3, 4, 5]}, {id: 'P2', kind: 'rel', joint: [6], words: [7, 8, 9]}, {id: 'P3', kind: 'main', joint: [10], words: [11, 12, 13]}],
    sops: ['@n1 syntax.nominal dependent="The" head="nurse"\n@c1 syntax.clause form=declarative verb="checked" subject=$n1 complement=$n2\n@n2 syntax.nominal dependent="the" head="boxes"',
      '@c1 syntax.clause form=declarative verb="arrived"\n@r1 syntax.relation marker="on" from=$c1 to=$n1\n@n1 syntax.nominal head="Monday"',
      '@c1 syntax.clause form=declarative verb="signed" complement=$n1\n@n1 syntax.nominal dependent="the" head="form"'],
    answer: ['P2 to=P1.N2 via=6', 'K1 joins=P1.C1,P3.C1 word=10'],
    note: 'the relative clause describes "the boxes"; "then" joins the two things the nurse did'},
  {text: 'Every morning Tom runs five miles. Bring water.',
    pieces: [{id: 'P1', kind: 'main', joint: [], words: [1, 2]}, {id: 'P2', kind: 'main', joint: [], words: [3, 4, 5, 6]}, {id: 'P3', kind: 'main', joint: [], words: [7, 8]}],
    sops: ['@f1 syntax.clause form=fragment complement=$n1\n@n1 syntax.nominal dependent="Every" head="morning"',
      '@n1 syntax.nominal head="Tom"\n@c1 syntax.clause form=declarative verb="runs" subject=$n1 complement=$n2\n@n2 syntax.nominal dependent="five" head="miles"',
      '@c1 syntax.clause form=imperative verb="Bring" complement=$n1\n@n1 syntax.nominal head="water"'],
    answer: ['P1.N1 to=P2.C1 via=-', 'P3 alone'],
    note: 'the time phrase modifies "runs"; "Bring water." is a new sentence'},
  {text: 'Harry bids $200 and a second bidder doubles it.',
    pieces: [{id: 'P1', kind: 'main', joint: [], words: [1, 2, 3, 4]}, {id: 'P2', kind: 'main', joint: [], words: [5, 6, 7, 8, 9, 10]}],
    sops: ['@n1 syntax.nominal head="Harry"\n@c1 syntax.clause form=declarative verb="bids" subject=$n1 complement=$n2\n@n2 syntax.nominal dependent="$" head="200"',
      '@c1 syntax.clause form=declarative modifier="and" verb="doubles" subject=$n1 complement=$n2\n@n1 syntax.nominal dependent="a" dependent="second" head="bidder"\n@n2 syntax.nominal head="it"'],
    answer: ['K1 joins=P1.C1,P2.C1 word=5'],
    note: 'the piece reading held "and" as a modifier; it is the conjunction that joins the two clauses'},
  {text: 'Tom poured the coffee and Mary the tea while we waited.',
    pieces: [{id: 'P1', kind: 'main', joint: [], words: [1, 2, 3, 4]}, {id: 'P2', kind: 'main', joint: [5], words: [6, 7, 8]}, {id: 'P3', kind: 'sub', joint: [9], words: [10, 11]}],
    sops: ['@n1 syntax.nominal head="Tom"\n@c1 syntax.clause form=declarative verb="poured" subject=$n1 complement=$n2\n@n2 syntax.nominal dependent="the" head="coffee"',
      '@f1 syntax.clause form=fragment complement=$n1 complement=$n2\n@n1 syntax.nominal head="Mary"\n@n2 syntax.nominal dependent="the" head="tea"',
      '@n1 syntax.nominal head="we"\n@c1 syntax.clause form=declarative verb="waited" subject=$n1'],
    answer: ['K1 joins=P1.C1,P2.C1 word=5', 'P2.C1 shares=P1.C1', 'P3 to=K1 via=9'],
    note: '"Mary the tea" leaves out "poured"; "while we waited" covers both pourings'},
]

export const LINK_WRONG = [
  ['for the first example: "P1 to=P4.C1 via=1" and "K1 joins=P2,P3 word=10"', '"If" covers all three conditions, so the K joins P1, P2 and P3 and the K attaches to the question'],
  ['for the second example: "P2 alone"', '"and a scarf" finishes the earlier clause; it is a conjunct of "a coat"'],
  ['for the third example: "K1 joins=P2.C1,P3.C1 word=10"', 'the nurse signed the form: "then" joins "checked" and "signed", not the relative clause'],
  ['"K1 joins=P1.N2,P2.C1"', 'a coordination joins items of one kind: noun phrases with noun phrases, clauses with clauses'],
]

const readingsOf = ex => new Map(ex.pieces.map((p, i) => [p.id, ex.sops[i]]))
function linkBlock(text, display, k, answer) {
  return `T${k} text: ${numbered(text)}\n${display}` + (answer ? `\nanswer:\nT${k}\n${answer.join('\n')}` : '')
}

/** cases: [{text, pieces, readings}] */
export function linkPrompt(cases) {
  return `${LINK_RULES}

Worked examples:

${LINK_EXAMPLES.map((ex, i) => linkBlock(ex.text, linkItems(ex.text, ex.pieces, readingsOf(ex)).display, i + 1, ex.answer) + `\n(${ex.note})`).join('\n\n')}

Wrong answers:
${LINK_WRONG.map(([a, why]) => `- ${a}: wrong, ${why}.`).join('\n')}

Now answer for these texts.

${cases.map(({text, pieces, readings}, i) => linkBlock(text, linkItems(text, pieces, readings).display, i + 1)).join('\n\n')}
`
}

/** Self-check of the worked examples: each answer applies to a valid circuit. */
export function checkExamples() {
  return LINK_EXAMPLES.map(ex => ({text: ex.text, ...joinWithLinks(ex.text, ex.pieces, readingsOf(ex), readLinks(ex.answer))}))
}

/** The key a link answer is stored under: the text, the cut and the pieces' readings (an answer is applied only to the
 *  same pieces it was given). */
export function linkKey(text, pieces, readings) {
  return createHash('sha256').update(JSON.stringify([text, pieces.map(p => [p.id, p.kind, p.joint, p.words, readings.get(p.id) ?? null])])).digest('hex').slice(0, 24)
}
