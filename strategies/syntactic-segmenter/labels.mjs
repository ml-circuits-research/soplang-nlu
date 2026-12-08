// The per-word labels of syntacticSegmenter, computed by code from a text's gold SOP Lang syntax circuit (no model, no
// style), and the reverse: a circuit rebuilt from per-word labels (the encodability check, encodability.mjs).
//
// Labels per word (0-based word positions of lib/syntax.mjs wordsOf / readerInput):
// - tag, start: the word role of the contextual role tagger (strategies/brainvss/ctxrole): the wire type and key of the
//   value that holds the word ("nominal.head", "relation.marker", ...), a verb with its clause form
//   ("clause.verb.nonfinite"); start = 1 when the word is the first word of a value.
// - np: noun-phrase boundaries, one tag per word: 0 = outside any nominal, 1 = begins a nominal (B), 2 = inside the
//   nominal of the word before it (I). A nominal is one `syntax.nominal` wire (its head and dependents).
// - tf, tt (the tie of a linking word): at the first word of a relation's `marker`, the word that stands for the
//   relation's `from` wire and the word that stands for its `to` wire; at the first word of a coordination's
//   `conjunction`, the word that stands for the first conjunct and the word that stands for the conjunct right after the
//   conjunction; for a relation with no marker, at the word that stands for its `to` wire, tf = the word that stands
//   for its `from` wire. The word that stands for a wire: the verb of a clause (or its first own word), the head of a nominal,
//   the conjunction of a coordination (as cut-from-circuit.mjs). -2 = no label (other words, or no such word).
// - cut: the clause cut of strategies/cutter/cut-from-circuit.mjs (pieces with kind, joint words, words; the word each
//   piece attaches to), in the row format of the tiny cutter (1-based word numbers).
// - slot: at the word that stands for a nominal, a clause or a coordination, the key by which another wire points to
//   it: 0 none (a top wire), 1 subject, 2 complement (of a clause), 3 to (the end of a relation), 4 conjunct (of a
//   coordination), 5 other (ellipsis, or only the start of a relation). -2 = no label (other words).
import {readFileSync, readdirSync, statSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {readerInput, validateSyntax, parseCircuit, writeCircuit, coreOf, wordsOf} from '../../lib/syntax.mjs'
import {cutFromCircuit, stripFlag} from '../cutter/cut-from-circuit.mjs'
import {pieceText, join as joinPieces} from '../cut-then-read/core.mjs'
import {heldOutPlaces, releasedNorms} from '../../lib/dataset-paths.mjs'   // every eval folder of the dataset and the held-out run folders (SOP_NLU_RUNS)

const nlu = join(import.meta.dirname, '../..'), data = join(nlu, '../webmeet-dataset')
export const norm = s => ' ' + s.toLowerCase().replace(/\\n|\\t/gu, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '
export function files(dir) { if (statSync(dir).isFile()) return [dir]; const o = []; for (const f of readdirSync(dir)) { const p = join(dir, f), s = statSync(p); if (s.isDirectory()) o.push(...files(p)); else o.push(p) } return o }

/** The normalised texts that the contextual role tagger's data leaves out (strategies/brainvss/ctxrole/build-data.mjs):
 * every string of webmeet-dataset nlu/ and of the official benchmarks, the qa-formaliser measure/dev rows. The data
 * builds also apply strategies/cutter/eval-texts.mjs (public prompts, benchmark folders, near duplicates). */
export function loadExcluded() {
  const excluded = new Set()
  for (const d of heldOutPlaces().dirs)
    for (const f of files(d)) { if (!/\.(json|jsonl|csv|gz|tsv)$/u.test(f)) continue; let c = readFileSync(f); if (f.endsWith('.gz')) { try { c = gunzipSync(c) } catch { continue } } const t = c.toString('utf8'); for (const m of t.matchAll(/"((?:[^"\\]|\\.)*)"/gu)) excluded.add(norm(m[1])); for (const line of t.split('\n')) excluded.add(norm(line)); for (const row of readCsv(t)) { excluded.add(norm(row[0] ?? '')); excluded.add(norm(row[1] ?? '')) } }
  for (const f of ['measure.jsonl', 'dev.jsonl']) for (const l of readFileSync(join(RUNS, '2026-12-05-qa-formaliser', f), 'utf8').split('\n').filter(Boolean)) excluded.add(norm(JSON.parse(l).text))
  for (const n of releasedNorms(norm)) excluded.delete(n)   // released texts (lib/dataset-paths.mjs releasedTexts: the old eval rows moved to training on 2026-12-08) are not excluded
  return excluded
}

export const KINDS = ['main', 'sub', 'rel', 'nonfinite', 'paren', 'literal']
export const SLOTS = ['none', 'subject', 'complement', 'to', 'conjunct', 'other']

/** The role tag of every word and whether it starts a value (the ctxrole labels). null when the circuit is invalid. */
export function roleTags(text, sop, check = validateSyntax(text, sop)) {
  const n = check.words
  if (!check.valid) return null
  const wires = new Map(parseCircuit(sop).map(x => [x.id, x]))
  const tags = new Array(n).fill(null), starts = new Array(n).fill(0)
  for (const p of check.placements) {
    const w = wires.get(p.wire), type = w.type.replace('syntax.', '')
    let tag = `${type}.${p.key}`
    if (type === 'clause' && p.key === 'verb') tag += '.' + (w.slots.find(s => s[0] === 'form')?.[1] ?? 'declarative')
    for (let i = p.first; i <= p.last; i++) tags[i] = tag
    starts[p.first] = 1
  }
  if (tags.some(t => t === null)) return null
  return {tags, starts}
}

/** All labels of a text. null when the circuit is invalid for the text or a word has no role. */
export function wordLabels(text, sop) {
  sop = stripFlag(sop)
  const check = validateSyntax(text, sop)
  if (!check.valid) return null
  const inp = readerInput(text), n = inp.words.length
  if (check.words !== n) return null
  const rt = roleTags(text, sop, check); if (!rt) return null
  const parsed = parseCircuit(sop), byId = new Map(parsed.map(x => [x.id, {id: x.id, type: x.type, refs: [], vals: [], spans: []}]))
  for (const x of parsed) for (const [key, raw] of x.slots) if (raw.startsWith('$')) byId.get(x.id).refs.push({key, ref: raw.slice(1)}); else if (!raw.startsWith('"')) byId.get(x.id).vals.push({key, value: raw})
  for (const {wire, key, first, last} of check.placements) byId.get(wire).spans.push({key, first, last})
  const own = w => w.spans.flatMap(s => Array.from({length: s.last - s.first + 1}, (_, k) => s.first + k))
  // noun-phrase boundaries
  const np = new Array(n).fill(0)
  for (const w of byId.values()) if (w.type === 'syntax.nominal') { const ks = new Set(own(w)); for (const k of ks) np[k] = ks.has(k - 1) ? 2 : 1 }
  // the word that stands for a wire
  const rep = (id, depth = 0) => {
    const w = byId.get(id); if (!w || depth > 8) return -2
    if (w.type === 'syntax.clause') {
      const v = w.spans.find(s => s.key === 'verb'); if (v) return v.first
      if (w.spans.length) return Math.min(...w.spans.map(s => s.first))
      for (const s of w.refs) if (s.key === 'subject' || s.key === 'complement') { const k = rep(s.ref, depth + 1); if (k >= 0) return k }
      return -2
    }
    if (w.type === 'syntax.nominal') return w.spans.find(s => s.key === 'head')?.first ?? -2
    if (w.type === 'syntax.coordination') {
      const c = w.spans.find(s => s.key === 'conjunction'); if (c) return c.first
      for (const s of w.refs) if (s.key === 'conjunct') { const k = rep(s.ref, depth + 1); if (k >= 0) return k }
      return -2
    }
    return -2
  }
  const pos = id => { const w = byId.get(id); const o = w ? own(w) : []; return o.length ? Math.min(...o) : rep(id) }
  const tf = new Array(n).fill(-2), tt = new Array(n).fill(-2)
  for (const w of byId.values()) {
    if (w.type === 'syntax.relation') {
      const from = w.refs.find(s => s.key === 'from')?.ref, to = w.refs.find(s => s.key === 'to')?.ref
      for (const s of w.spans) if (s.key === 'marker') { tf[s.first] = from ? rep(from) : -2; tt[s.first] = to ? rep(to) : -2 }
    } else if (w.type === 'syntax.coordination') {
      const cs = w.refs.filter(s => s.key === 'conjunct').map(s => s.ref).sort((a, b) => pos(a) - pos(b))
      for (const s of w.spans) if (s.key === 'conjunction') {
        const next = cs.find(c => pos(c) > s.last) ?? cs.at(-1)
        tf[s.first] = cs.length ? rep(cs[0]) : -2; tt[s.first] = next ? rep(next) : -2
      }
    }
  }
  // a relation with no marker: the tie label sits at the word that stands for its `to` wire (tf = the word that stands
  // for its `from` wire), unless that word already carries a tie (a conjunction)
  for (const w of byId.values()) if (w.type === 'syntax.relation' && !w.spans.some(s => s.key === 'marker')) {
    const from = w.refs.find(s => s.key === 'from')?.ref, to = w.refs.find(s => s.key === 'to')?.ref
    const k = to ? rep(to) : -2
    if (k >= 0 && tf[k] === -2 && rt.tags[k] !== 'coordination.conjunction' && from) tf[k] = rep(from)
  }
  // how each wire is pointed to, at the word that stands for it
  const slot = new Array(n).fill(-2), keyOf = new Map()
  const rank = {subject: 1, complement: 2, conjunct: 4, to: 3}
  for (const w of byId.values()) for (const s of w.refs) {
    const k = w.type === 'syntax.clause' && (s.key === 'subject' || s.key === 'complement') ? s.key : w.type === 'syntax.coordination' && s.key === 'conjunct' ? 'conjunct' : w.type === 'syntax.relation' && s.key === 'to' ? 'to' : 'other'
    const old = keyOf.get(s.ref)
    if (!old || (old === 'other' && k !== 'other') || (rank[k] && rank[old] && rank[k] < rank[old])) keyOf.set(s.ref, k)
  }
  for (const w of byId.values()) if (w.type !== 'syntax.relation') { const k = rep(w.id); if (k >= 0 && slot[k] === -2) slot[k] = SLOTS.indexOf(keyOf.get(w.id) ?? 'none') }
  const c = cutFromCircuit(text, sop)
  const cut = c && c.pieces.map(p => ({k: p.kind, j: p.joint, w: p.words, ...(c.attach.has(p.id) ? {a: c.attach.get(p.id)} : {})}))
  return {words: inp.words, gaps: inp.gaps.map(g => g.slice(0, 3)), tags: rt.tags, starts: rt.starts, np, tf, tt, slot, cut}
}

// ---------- the reverse: a circuit from per-word labels (the encodability check) ----------
/**
 * The circuit of one piece built from per-word labels alone. L: {tags, starts, np, tf, tt} over the whole text (0-based);
 * piece: {words, joint} (1-based). Returns the piece circuit (sop of pieceText) or null.
 * Rules: a value is a run of words with the same tag and no start inside it; a nominal is a run of nominal words that
 * np keeps together; every verb value makes a clause of the form its tag names; the clause's auxiliary, negation,
 * modifier and discourse values join the clause whose verb is nearest (an auxiliary or negation before a verb joins the
 * verb after it); with no verb, one fragment clause. A marker makes a relation from the wire of its tf word to the wire
 * of its tt word (a relation negation joins the relation of the next marker); conjunctions whose tf words are the same
 * make one coordination, from the tf wire to the tt wire, with the wires of the same type between them. Nominals and
 * coordinations that are no relation's end and no conjunct join the clause nearest to them by the key their slot label
 * names (subject or complement; a top wire joins no clause; a subject joins the nearest clause whose verb follows it, a
 * complement the nearest whose verb precedes it, when there is one); a word whose slot says "to" and whose tie points to
 * another wire makes a relation with no marker; with no slot label: before an imperative's verb or after
 * the verb as complement, before the verb as subject; in a fragment as complement.
 */
export function pieceCircuit(text, piece, L) {
  const {text: ptext, map} = pieceText(text, piece)
  const m = map.length, g = map.map(t => t - 1), local = new Map(g.map((x, i) => [x, i]))
  const tag = k => L.tags[g[k]]
  // values
  const vals = []
  for (let k = 0; k < m; k++) {
    const last = vals.at(-1)
    if (last && last.tag === tag(k) && !L.starts[g[k]] && g[k] === g[k - 1] + 1) last.last = k
    else vals.push({tag: tag(k), first: k, last: k})
  }
  const wires = [], wireOfWord = new Array(m).fill(null)
  const add = (type, slots, prefix) => { const w = {id: prefix + (wires.filter(x => x.id.startsWith(prefix)).length + 1), type, slots}; wires.push(w); return w }
  const place = (w, v, key) => { w.slots.push({key, span: [v.first, v.last]}); for (let k = v.first; k <= v.last; k++) wireOfWord[k] = w }
  // nominals
  let cur = null
  for (const v of vals) {
    if (!v.tag.startsWith('nominal.')) { cur = null; continue }
    const keep = cur && L.np[g[v.first]] === 2 && g[v.first] === g[v.first - 1] + 1 && wireOfWord[v.first - 1] === cur
    if (!keep) cur = add('syntax.nominal', [], 'n')
    place(cur, v, v.tag.slice(8))
  }
  // clauses
  const clauses = []
  for (const v of vals) if (v.tag.startsWith('clause.verb.')) { const c = add('syntax.clause', [{key: 'form', value: v.tag.slice(12)}], 'c'); place(c, v, 'verb'); c.at = v.first; clauses.push(c) }
  const clauseVals = vals.filter(v => /^clause\.(auxiliary|negation|modifier|discourse)$/u.test(v.tag))
  if (!clauses.length) { const c = add('syntax.clause', [{key: 'form', value: 'fragment'}], 'c'); c.at = -1; clauses.push(c) }
  const nearest = (k, preferNext) => {
    if (clauses.length === 1 || clauses[0].at < 0) return clauses[0]
    if (preferNext) { const nx = clauses.find(c => c.at > k); const pv = [...clauses].reverse().find(c => c.at < k); if (nx && (!pv || nx.at - k <= k - pv.at + 0)) return nx }
    return [...clauses].sort((a, b) => Math.abs(a.at - k) - Math.abs(b.at - k))[0]
  }
  for (const v of clauseVals) place(nearest(v.first, /auxiliary|negation/u.test(v.tag)), v, v.tag.slice(7))
  // coordinations (the wire of a conjunction word) and relations (the wire of a marker word)
  const coordVals = vals.filter(v => v.tag === 'coordination.conjunction'), coords = []
  for (const v of coordVals) {
    const f = L.tf[g[v.first]], key = f >= 0 && local.has(f) ? f : 'x' + v.first
    let k = coords.find(c => c.key === key)
    if (!k) { k = add('syntax.coordination', [], 'k'); k.key = key; k.t = L.tt[g[v.first]]; coords.push(k) }
    place(k, v, 'conjunction')
    if (L.tt[g[v.first]] !== f) k.t = L.tt[g[v.first]]
  }
  const rels = []
  for (const v of vals.filter(v => v.tag === 'relation.marker')) { const r = add('syntax.relation', [], 'r'); place(r, v, 'marker'); r.at = v.first; r.f = L.tf[g[v.first]]; r.t = L.tt[g[v.first]]; rels.push(r) }
  for (const v of vals.filter(v => v.tag === 'relation.negation')) {
    const r = rels.find(x => x.at > v.first) ?? rels.at(-1)
    if (!r) return null
    place(r, v, 'negation')
  }
  const wireAt = t => (t >= 0 && local.has(t) ? wireOfWord[local.get(t)] : null)
  const firstOf = w => Math.min(...w.slots.filter(s => s.span).map(s => s.span[0]), w.at >= 0 ? w.at : Infinity)
  // conjuncts: the tf wire, the tt wire, and the top wires of the same type between them
  const conjunctOf = new Map()
  for (const k of coords) {
    const a = typeof k.key === 'number' ? wireAt(k.key) : null, b = wireAt(k.t)
    if (!a || !b || a === b) return null
    const lo = firstOf(a), hi = firstOf(b)
    const mid = wires.filter(w => w !== a && w !== b && w.type === a.type && firstOf(w) > lo && firstOf(w) < hi)
    for (const w of [a, ...mid, b]) { k.slots.push({key: 'conjunct', ref: w.id}); conjunctOf.set(w, k) }
  }
  const relTo = new Set()
  for (const r of rels) {
    let from = wireAt(r.f), to = wireAt(r.t)
    if (from?.type === 'syntax.relation' || to?.type === 'syntax.relation') return null
    if (!to) to = wires.find(w => w.type === 'syntax.nominal' && firstOf(w) > r.at) ?? null
    if (!from) from = nearest(r.at, false)
    if (!to || !from) return null
    // a conjunct stands for its coordination when the relation ties to the coordination's word
    r.slots.push({key: 'from', ref: from.id}, {key: 'to', ref: to.id}); relTo.add(to)
  }
  // relations with no marker: at a word whose slot says "to" and whose tf points elsewhere (not a marker or conjunction)
  for (let k = 0; k < m; k++) {
    const t = L.tf[g[k]]
    if (!L.slot || L.slot[g[k]] !== 3 || t < 0 || /^(relation|coordination)\./u.test(tag(k))) continue
    const to = wireOfWord[k], from = wireAt(t)
    if (!to || !from || from === to || relTo.has(to)) continue
    add('syntax.relation', [{key: 'from', ref: from.id}, {key: 'to', ref: to.id}], 'r'); relTo.add(to)
  }
  // clause slots
  for (const w of wires) {
    if (!(w.type === 'syntax.nominal' || (w.type === 'syntax.coordination' && w.slots.some(s => s.ref && wires.find(x => x.id === s.ref)?.type !== 'syntax.clause')))) continue
    if (relTo.has(w) || conjunctOf.has(w)) continue
    const at = firstOf(w)
    const head = w.type === 'syntax.nominal' ? w.slots.find(s => s.key === 'head')?.span[0] : w.slots.find(s => s.key === 'conjunction')?.span[0]
    const said = head === undefined || !L.slot ? -2 : L.slot[g[head]]
    if (said === 0 || said === 5) continue
    // a subject joins the nearest clause whose verb follows it, a complement the nearest whose verb precedes it
    const side = clauses.filter(x => x.at >= 0 && (said === 1 ? x.at > at : said === 2 ? x.at < at : false))
    const c = side.length ? side.sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0] : nearest(at, false), form = c.slots.find(s => s.key === 'form').value
    c.slots.push({key: said === 1 ? 'subject' : said === 2 ? 'complement' : form === 'fragment' || form === 'imperative' || at > c.at ? 'complement' : 'subject', ref: w.id})
  }
  // a "to" nonfinite piece that starts with its verb is read as a command, as derivePiece gives the readers their pieces
  // (the join sets nonfinite back)
  const jw = piece.joint.length ? wordsOf(text)[Math.max(...piece.joint) - 1].text : ''
  if (piece.kind === 'nonfinite' && /^to$/iu.test(jw)) for (const c of clauses) {
    const form = c.slots.find(s => s.key === 'form')
    if (form.value === 'nonfinite' && c.at === 0 && !c.slots.some(s => s.key === 'subject')) form.value = 'imperative'
  }
  for (const w of wires) { delete w.at; delete w.f; delete w.t; delete w.key }
  let sop
  try { sop = writeCircuit(ptext, wires) } catch { return null }
  return validateSyntax(ptext, sop).valid ? sop : null
}

/** The whole circuit rebuilt from labels: each piece's circuit from its words' labels (pieceCircuit), the pieces joined
 * along the cut's attachments (cut-then-read join). Returns {sop, pieces: Map(id -> sop | null)} or null. */
export function rebuild(text, L) {
  if (!L.cut) return null
  const pieces = L.cut.map((p, i) => ({id: 'P' + (i + 1), kind: p.k, joint: p.j, words: p.w}))
  const readings = new Map(pieces.map(p => [p.id, pieceCircuit(text, p, L)]))
  const attach = new Map(); L.cut.forEach((p, i) => { if (p.a !== undefined) attach.set('P' + (i + 1), p.a) })
  const r = joinPieces(text, pieces, readings, attach)
  return {sop: r.valid ? r.sop : null, pieces, readings}
}

export {coreOf, wordsOf, stripFlag}

import {RUNS} from '../../lib/local-paths.mjs'