// cut-then-read, its pure part: show a text with numbered words, ask where it is cut into clause pieces (the cut
// question) and what each piece attaches to (the attach question), read and check the answers, and join the circuits
// of the pieces into one circuit of the whole text. No model call and no reader here (see run.mjs).
//
// A cut: [{id: 'P1', kind, joint: [n], words: [n]}], word numbers from 1 over wordsOf of lib/syntax.mjs.
//   kind   main | sub (finite subordinate clause) | rel (relative clause) | nonfinite | paren (parenthetical) | literal
//   joint  the linking words that open the piece and stand in no piece ("that", "in which", "and then", the "to" of an
//          infinitive); they become the marker of the relation, or the conjunction of the coordination, that ties the
//          piece to the rest.
//   words  the piece's own words. A piece may have gaps: a main clause interrupted by a relative clause or a
//          parenthetical keeps the words on both sides; the words in the gap belong to the pieces inside it.
// Every word of the text is in exactly one piece or one joint. The words of a piece are the original words: the
// reader reads the piece's slices of the original text, joined by a space.
import {wordsOf, validateSyntax, parseCircuit, writeCircuit} from '../../lib/syntax.mjs'
import {EXAMPLES, WRONG} from './examples.mjs'

export const KINDS = ['main', 'sub', 'rel', 'nonfinite', 'paren', 'literal']
const list = s => (s ?? '').split(/[,\s]+/u).flatMap(p => { const r = /^(\d+)-(\d+)$/u.exec(p); if (r) { const out = []; for (let i = +r[1]; i <= +r[2] && out.length < 2000; i++) out.push(i); return out } return /^\d+$/u.test(p) ? [+p] : [] })
const ranges = ns => { const out = []; for (const n of [...ns].sort((a, b) => a - b)) { const last = out.at(-1); if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]) } return out.map(([a, b]) => a === b ? `${a}` : `${a}-${b}`).join(',') }

/** The text with numbered words: "1:The 2:parcel 3:that ...", punctuation kept between words, line breaks as ⏎. */
export function numbered(text) {
  const w = wordsOf(text); let prev = 0, out = ''
  w.forEach((x, i) => { out += text.slice(prev, x.start).replace(/\s*\n\s*/gu, ' ⏎ ').replace(/[ \t]+/gu, ' ') + (i + 1) + ':' + x.text; prev = x.end })
  return (out + text.slice(prev).replace(/\s+/gu, ' ')).trim()
}

// ---------- the cut question ----------
export const CUT_RULES = `You cut texts into clause pieces. Each word of a text has a number. For each text, list its pieces.

A piece is one of:
- main: a sentence or main clause; also a heading, a list item (with its item number), a greeting, or a part with no verb that stands by itself.
- sub: a finite subordinate clause, opened by a subordinator ("if", "because", "when", "while", "since", "although", "unless", "until", "before", "after", "whether", "that" after a verb or noun, "so that", "even though", "as if"), or a clause opened by a question word inside another clause ("how many keys she has", "what you said").
- rel: a relative clause, opened by "who", "which", "that", "where", "when", "whom" or a preposition with "which"/"whom" ("in which").
- nonfinite: a clause whose verb is an infinitive after "to", a participle ("trained in rescue", "called Lemon Rain") or a gerund after a preposition ("by sorting the cards").
- paren: a part in brackets or dashes that explains a word ("(now a small museum)").
- literal: code, a formula, a table, a path or a URL block: kept whole as one piece.

Rules:
1. Cut only before a clause with its own verb (or before a heading, an item, a sentence, a bracketed part, a literal). Never cut a noun phrase off its verb or preposition, never cut off a part with no verb that shares a verb ("Make the title bold and the subtitle grey" is one piece).
2. Cut at "and"/"but"/"or"/"so"/"then" between two clauses only when the clause after it has its own subject, or when both clauses are commands. "She opened the window and let the cat out" is one piece.
3. joint: the linking words that open a sub, rel or nonfinite piece, or the "and"/"but"/"then"/"and then" that opens a main piece joined to an earlier clause. The joint is no part of the piece. Subordinators, relative words, the "to" of an infinitive and a preposition before a gerund are joints. A sentence-opening "And"/"But"/"So" before a subordinator is no part of the joint: it stays a word of the piece ("But if he calls" is: words=1,3-4 with joint=2). Question words ("how", "what", "which", "whose", "why") stay inside their piece; they are no joint. A piece may have no joint.
4. A piece that interrupts another (a relative clause or a bracketed part in the middle of a main clause) leaves a gap: the outer piece lists the words on both sides, e.g. words=1-2,8-9.
5. A short quoted name or title stays whole inside its piece. A passage presented for reading after a colon is a piece of its own.
6. Every word is in exactly one piece or one joint. Keep pieces in the order of their first word.

Answer format, for each text: a line "T<k>", then one line per piece:
P<n> <kind> [joint=<numbers>] words=<numbers>
Numbers are single numbers or ranges, separated by commas: words=1-2,8-9. Write nothing else.`

function exampleBlock(ex, k) {
  return `T${k} text: ${numbered(ex.text)}\nanswer:\nT${k}\n${ex.cut.join('\n')}\n(${ex.note})`
}

export function cutPrompt(texts) {
  return `${CUT_RULES}

Worked examples:

${EXAMPLES.map((ex, i) => exampleBlock(ex, i + 1)).join('\n\n')}

Wrong answers:
${WRONG.map(([a, why]) => `- ${a}: wrong, ${why}.`).join('\n')}

Now cut these texts.

${texts.map((t, i) => `T${i + 1} text: ${numbered(t)}`).join('\n\n')}
`
}

/** Blocks of an answer: Map(k -> [lines]). */
export function blocks(answer) {
  const out = new Map(); let current = null
  for (const raw of (answer ?? '').split('\n')) {
    const line = raw.replace(/[`*]/gu, '').trim()
    const t = /^T(\d+)\b\s*:?\s*$/u.exec(line)
    if (t) { current = +t[1]; out.set(current, []); continue }
    if (current !== null && line) out.get(current).push(line)
  }
  return out
}

/** Read cut lines into pieces; [] if none can be read. */
export function readCut(lines) {
  const pieces = []
  for (const line of lines) {
    const m = /^P(\d+)\s+([a-z]+)\b(.*)$/u.exec(line)
    if (!m || !KINDS.includes(m[2])) continue
    const joint = list(/joint=([\d,\s-]+?)(?=\s+[a-z]+=|$)/u.exec(m[3])?.[1]), words = list(/words=([\d,\s-]+?)(?=\s+[a-z]+=|$)/u.exec(m[3])?.[1])
    pieces.push({id: 'P' + m[1], kind: m[2], joint, words})
  }
  return pieces
}

/**
 * Check a cut against its text: every word in exactly one piece or joint; a joint is a run of words that ends right
 * before the piece's first word; a literal is one run; a piece's gap holds only words of pieces that lie inside it.
 * @returns [] when the cut is good, else the problems.
 */
export function checkCut(text, pieces) {
  const n = wordsOf(text).length, owner = new Array(n + 1).fill(null), problems = []
  if (!pieces.length) return ['no piece']
  for (const p of pieces) {
    if (!p.words.length) problems.push(`${p.id}: no words`)
    for (const i of [...p.joint, ...p.words]) {
      if (i < 1 || i > n) { problems.push(`${p.id}: word ${i} outside the text`); continue }
      if (owner[i]) problems.push(`word ${i} in ${owner[i]} and ${p.id}`)
      owner[i] = p.id
    }
    const j = [...p.joint].sort((a, b) => a - b), first = Math.min(...p.words)
    // the joint is a run right before the piece's first word, or right after an opening word of the piece ("But if")
    if (j.length && (!(j.at(-1) === first - 1 || (j[0] === first + 1 && p.words.includes(j.at(-1) + 1))) || j.some((x, k) => k && x !== j[k - 1] + 1))) problems.push(`${p.id}: the joint is not the run right before the piece`)
    if (p.kind === 'literal' && (p.joint.length || ranges(p.words).includes(','))) problems.push(`${p.id}: a literal must be one run with no joint`)
  }
  for (let i = 1; i <= n; i++) if (!owner[i]) problems.push(`word ${i} in no piece`)
  if (problems.length) return problems
  // gaps: the words between a piece's runs belong to pieces whose words all lie inside that gap
  for (const p of pieces) {
    const w = [...p.words].sort((a, b) => a - b)
    for (let k = 1; k < w.length; k++) if (w[k] !== w[k - 1] + 1) {
      const lo = w[k - 1] + 1, hi = w[k] - 1
      for (const q of pieces) if (q !== p) {
        const all = [...q.joint, ...q.words], inside = all.filter(i => i >= lo && i <= hi).length
        if (inside && inside !== all.length) problems.push(`${q.id} crosses the gap ${lo}-${hi} of ${p.id}`)
      }
    }
  }
  return problems
}

/** A cut of one piece holding the whole text: the fallback when no engine gives a good cut. */
export const wholeCut = text => [{id: 'P1', kind: 'main', joint: [], words: wordsOf(text).map((_, i) => i + 1)}]

/** The cut written back as answer lines (for the attach question and for logs). */
export const cutLines = pieces => pieces.map(p => `${p.id} ${p.kind}${p.joint.length ? ` joint=${ranges(p.joint)}` : ''} words=${ranges(p.words)}`)

// ---------- the attach question ----------
/** The pieces that get an attach item: every sub, rel, nonfinite and paren piece, and a main piece with a joint. */
export const attachItems = pieces => pieces.filter(p => ['sub', 'rel', 'nonfinite', 'paren'].includes(p.kind) || (p.kind === 'main' && p.joint.length))

export const ATTACH_RULES = `A text was cut into clause pieces. Each word has a number. For each piece listed under "items", say which word of another piece it attaches to.

- rel: the noun it describes (the head noun, e.g. "parcel" in "the parcel that Marta posted"); a "which" that comments on a whole clause attaches to that clause's verb.
- sub: the verb of the clause it depends on ("If the printer jams, open ..." attaches to "open"); a "that" clause after a noun attaches to that noun.
- nonfinite: the verb it completes ("wants to repaint" attaches to "wants"), or the noun it describes ("guides trained in rescue" attaches to "guides"); a clause before the main clause attaches to the main verb.
- paren: the word it explains.
- main with a joint ("and", "but", "then"): the verb of the earlier clause it joins: the clause that ends right before the joint, or the clause that holds it; answer "none" when there is no earlier clause to join (the joint opens the text or a new paragraph).

Answer format, for each text: a line "T<k>", then one line per item: "P<n> to=<word number>" or "P<n> none". The word must belong to another piece. Write nothing else.`

function showPieces(text, pieces) {
  const w = wordsOf(text)
  return pieces.map(p => `  ${p.id} ${p.kind}${p.joint.length ? `, joint "${p.joint.map(i => w[i - 1].text).join(' ')}"` : ''}: ${p.words.map(i => `${i}:${w[i - 1].text}`).join(' ')}`).join('\n')
}
function attachBlock(text, pieces, k, answer) {
  const items = attachItems(pieces)
  return `T${k} text: ${numbered(text)}\npieces:\n${showPieces(text, pieces)}\nitems: ${items.map(p => p.id + (p.kind === 'main' ? ' (to=<word> or none)' : ' (to=<word>)')).join(', ')}` +
    (answer ? `\nanswer:\nT${k}\n${answer.join('\n')}` : '')
}

export function attachPrompt(cases) {
  const shown = EXAMPLES.filter(ex => ex.attach.length)
  return `${ATTACH_RULES}

Worked examples:

${shown.map((ex, i) => attachBlock(ex.text, readCut(ex.cut), i + 1, ex.attach)).join('\n\n')}

Now answer for these texts.

${cases.map(({text, pieces}, i) => attachBlock(text, pieces, i + 1)).join('\n\n')}
`
}

/** Read attach lines: Map(pieceId -> word number | 'none'); answers naming a word of the piece itself are dropped. */
export function readAttach(lines, pieces) {
  const out = new Map(), byId = new Map(pieces.map(p => [p.id, p]))
  for (const line of lines) {
    const m = /^(P\d+)\s+(?:to\s*=\s*(\d+)|(none))/u.exec(line)
    if (!m || !byId.has(m[1])) continue
    const p = byId.get(m[1])
    if (m[3]) { out.set(m[1], 'none'); continue }
    const at = +m[2]
    if (![...p.words, ...p.joint].includes(at) && pieces.some(q => q.words.includes(at) || q.joint.includes(at))) out.set(m[1], at)
  }
  return out
}

// ---------- reading a piece ----------
/** The text a reader gets for a piece: its runs of the original text, joined by a space, each run followed by the
 *  sentence mark right after it, if any ("?", "!", "."), so a reader still sees a question; and map[i] = the text's word
 *  number (1-based) of the piece's word i (0-based). */
export function pieceText(text, piece) {
  const w = wordsOf(text), runs = []
  for (const n of [...piece.words].sort((a, b) => a - b)) { const last = runs.at(-1); if (last && n === last[1] + 1) last[1] = n; else runs.push([n, n]) }
  const parts = runs.map(([a, b]) => {
    const gap = text.slice(w[b - 1].end, b < w.length ? w[b].start : text.length)
    return text.slice(w[a - 1].start, w[b - 1].end) + (/^[\s"”’)\]]*([.?!…])/u.exec(gap)?.[1] ?? '')
  })
  let joined = parts.join(' ')
  const map = runs.flatMap(([a, b]) => Array.from({length: b - a + 1}, (_, k) => a + k))
  const check = wordsOf(joined).map(x => x.text)
  if (check.length !== map.length || check.some((t, i) => t !== w[map[i] - 1].text)) {
    // marks kept at the ends of a run changed the words (a quote glued to a word): fall back to the bare runs
    joined = runs.map(([a, b]) => text.slice(w[a - 1].start, w[b - 1].end)).join(' ')
  }
  return {text: joined, map}
}

// ---------- joining the circuits of the pieces ----------
/**
 * The wires of every piece, renamed with the piece id as prefix and placed on the text's word numbers (the first half
 * of join). A piece with no valid reading is held as one fragment.
 * @returns {wires, ownerWire: Map(text word number -> wire id), info: Map(piece id -> {top, byId}), problems}
 */
export function pieceWires(text, pieces, readings) {
  const problems = [], wires = []
  const ownerWire = new Map()   // text word number -> wire id
  const info = new Map()        // piece id -> {top, clauses: [...], byId}
  for (const p of pieces) {
    const pid = p.id
    if (p.kind === 'literal') {
      const span = [Math.min(...p.words) - 1, Math.max(...p.words) - 1]
      wires.push({id: pid + 'n', type: 'syntax.nominal', slots: [{key: 'head', span}]}, {id: pid + 'f', type: 'syntax.clause', slots: [{key: 'form', value: 'fragment'}, {key: 'complement', ref: pid + 'n'}]})
      for (const i of p.words) ownerWire.set(i, pid + 'n')
      info.set(pid, {top: pid + 'f', byId: new Map(wires.slice(-2).map(x => [x.id, x]))})
      continue
    }
    const {text: ptext, map} = pieceText(text, p)
    let sop = readings.get(pid)
    let check = sop ? validateSyntax(ptext, sop) : null
    if (!check?.valid) {
      problems.push(`${pid}: no valid reading of "${ptext.slice(0, 60)}"; held as one fragment`)
      sop = `@f syntax.clause form=fragment complement=$n\n@n syntax.nominal head=${JSON.stringify(ptext)}`
      check = validateSyntax(ptext, sop)
      if (!check.valid) { // the piece text itself cannot be one value (repeated words): one nominal per word
        sop = ['@f syntax.clause form=fragment' + wordsOf(ptext).map((_, i) => ` complement=$n${i}`).join(''), ...wordsOf(ptext).map((x, i) => `@n${i} syntax.nominal head=${JSON.stringify(x.text)}`)].join('\n')
        check = validateSyntax(ptext, sop)
      }
    }
    const parsed = parseCircuit(sop), rename = id => pid + id.replace(/[^A-Za-z0-9_]/gu, '_')
    const mine = parsed.map(x => ({id: rename(x.id), type: x.type, slots: []}))
    const byOld = new Map(parsed.map((x, i) => [x.id, mine[i]]))
    for (const [i, x] of parsed.entries()) for (const [key, raw] of x.slots) {
      if (raw.startsWith('$')) mine[i].slots.push({key, ref: rename(raw.slice(1))})
      else if (!raw.startsWith('"')) mine[i].slots.push({key, value: raw})
    }
    for (const {wire, key, first, last} of check.placements) {
      // piece word numbers -> text word numbers; a value that spans a gap of the piece is split at the gap
      let runs = [], cur = null
      for (let k = first; k <= last; k++) { const t = map[k]; if (cur && t === cur[1] + 1) cur[1] = t; else { cur = [t, t]; runs.push(cur) } }
      const target = byOld.get(wire)
      runs.forEach(([a, b], r) => {
        const k = r && (key === 'head' || key === 'verb') ? (key === 'head' ? 'dependent' : 'modifier') : key
        if (r) problems.push(`${pid}: the ${key} of ${wire} spans a gap; split`)
        target.slots.push({key: k, span: [a - 1, b - 1]})
        for (let t = a; t <= b; t++) ownerWire.set(t, target.id)
      })
    }
    const byId = new Map(mine.map(x => [x.id, x]))
    // the top of the piece: a clause or coordination of clauses that no other wire of the piece points to
    const pointed = new Set(mine.flatMap(x => x.slots.filter(s => s.ref && (x.type === 'syntax.coordination' || (x.type === 'syntax.relation' && s.key === 'to') ||
      (x.type === 'syntax.clause' && s.key !== 'ellipsis'))).map(s => s.ref)))
    const tops = mine.filter(x => (x.type === 'syntax.clause' || (x.type === 'syntax.coordination' && x.slots.some(s => s.ref && byId.get(s.ref)?.type === 'syntax.clause'))) && !pointed.has(x.id))
    const top = (tops.find(x => x.type === 'syntax.clause' && x.slots.some(s => s.key === 'verb')) ?? tops[0] ?? mine.find(x => x.type === 'syntax.clause'))?.id
    info.set(pid, {top, byId})
    // the form of an embedded piece: a nonfinite piece is nonfinite; a sub or rel piece states (rules: a clause opened
    // by a question word inside another clause is declarative)
    const topClauses = top ? (byId.get(top).type === 'syntax.coordination' ? byId.get(top).slots.filter(s => s.ref).map(s => byId.get(s.ref)) : [byId.get(top)]) : []
    for (const c of topClauses) {
      if (c?.type !== 'syntax.clause' || !c.slots.some(s => s.key === 'verb')) continue
      const form = c.slots.find(s => s.key === 'form')
      if (p.kind === 'nonfinite' && form.value !== 'nonfinite') form.value = 'nonfinite'
      if ((p.kind === 'sub' || p.kind === 'rel') && form.value !== 'declarative') form.value = 'declarative'
    }
    wires.push(...mine)
  }
  return {wires, ownerWire, info, problems}
}

/**
 * The circuit of the whole text.
 * @param text  the original text
 * @param pieces  the cut
 * @param readings  Map(pieceId -> sop of the piece's text (pieceText), or null when the reader failed)
 * @param attach  Map(pieceId -> word number | 'none'): the answers used
 * @param second  Map(pieceId -> word number | 'none'): a second engine's answers, only compared: an item is disputed
 *                when the two answers lead to different wires (a word of the same nominal or clause agrees)
 * @returns {sop, valid, findings, problems, disputed: [pieceId]}
 */
export function join(text, pieces, readings, attach, second = null) {
  const w = wordsOf(text)
  const {wires, ownerWire, info, problems} = pieceWires(text, pieces, readings)
  // the wire that holds a word, as the start of a relation or a conjunct
  const allById = new Map(wires.map(x => [x.id, x]))
  // seen: wires already on the path, so a cycle of references (a relation or coordination that leads back to itself)
  // ends with no clause instead of endless recursion
  const clauseOf = (id, seen = new Set()) => {
    const x = allById.get(id)
    if (!x || seen.has(id)) return null
    seen.add(id)
    if (x.type === 'syntax.clause') return id
    if (x.type === 'syntax.relation') { const f = x.slots.find(s => s.key === 'from')?.ref; return f ? clauseOf(f, seen) : null }
    for (const y of wires) {
      if (y.type === 'syntax.clause' && y.slots.some(s => s.ref === id)) return y.id
      if (y.type === 'syntax.relation' && y.slots.some(s => s.key === 'to' && s.ref === id)) return clauseOf(y.slots.find(s => s.key === 'from').ref, seen)
      if (y.type === 'syntax.coordination' && y.slots.some(s => s.ref === id)) return clauseOf(y.id, seen)
    }
    return null
  }
  const startAt = word => {
    const id = ownerWire.get(word)
    const x = allById.get(id)
    if (!x) return null
    if (x.type === 'syntax.relation') return x.slots.find(s => s.key === 'from')?.ref ?? null   // a word of a marker: the relation's start
    return id
  }
  const disputed = []
  if (second) for (const p of attachItems(pieces)) {
    const a = attach.get(p.id), b = second.get(p.id)
    const where = x => x === 'none' ? 'none' : typeof x === 'number' ? (p.kind === 'main' ? clauseOf(startAt(x)) : startAt(x)) : null
    if (where(a) === null || where(a) !== where(b)) disputed.push(p.id)
  }
  let tie = 0
  const madeCoord = new Map()   // clause id -> the coordination this join made with it as a conjunct
  for (const p of pieces) {
    const {top} = info.get(p.id) ?? {}
    const jointSpan = p.joint.length ? [Math.min(...p.joint) - 1, Math.max(...p.joint) - 1] : null
    const answer = attach.get(p.id)
    // a main piece without a joint is tied only when an attach word is given (a coordination with no conjunction)
    const isItem = attachItems(pieces).includes(p) || (p.kind === 'main' && typeof answer === 'number')
    if (!isItem) continue
    let target = typeof answer === 'number' ? startAt(answer) : null
    if (p.kind === 'main') {
      const conj = target ? clauseOf(target) : null
      if (answer !== 'none' && !conj) problems.push(`${p.id}: no usable attach answer; the joint is held as discourse`)
      if (conj && top && conj !== top && allById.get(top).type === 'syntax.coordination') {
        // the piece is itself a coordination of clauses ("describe X, then choose Y"): the earlier clause joins it
        const k = allById.get(top)
        if (!k.slots.some(s => s.ref === conj)) { k.slots.unshift({key: 'conjunct', ref: conj}); k.slots.push({key: 'conjunction', span: jointSpan}); continue }
      }
      if (conj && top && conj !== top && allById.get(top).type !== 'syntax.coordination') {
        const conjunction = jointSpan ? [{key: 'conjunction', span: jointSpan}] : []
        // the earlier clause is already a conjunct of a coordination made here ("A, B and C"): one coordination
        const had = madeCoord.get(conj)
        if (had) { had.slots.push(...conjunction, {key: 'conjunct', ref: top}); madeCoord.set(top, had); continue }
        const k = {id: 'k' + (++tie), type: 'syntax.coordination', slots: [{key: 'conjunct', ref: conj}, ...conjunction, {key: 'conjunct', ref: top}]}
        wires.push(k); allById.set(k.id, k); madeCoord.set(conj, k); madeCoord.set(top, k)
        // a relation made here that ends at the earlier clause now ends at the coordination: the two clauses stand
        // together inside it ("if A and B, ..."); rules.md: the earlier wire a coordination joins can be a wire
        // that holds it
        for (const r of wires) if (r.type === 'syntax.relation' && /^r\d+$/u.test(r.id)) { const to = r.slots.find(s => s.key === 'to'); if (to.ref === conj) to.ref = k.id }
        continue
      }
      // no earlier clause to join: the joint is a word said to the listener on the piece's clause ("And then ...")
      const c = top && allById.get(top)?.type === 'syntax.clause' ? allById.get(top) : wires.find(x => x.id.startsWith(p.id) && x.type === 'syntax.clause')
      if (c) c.slots.push({key: 'discourse', span: jointSpan})
      continue
    }
    if (!target) {
      // no usable answer: the top of the nearest piece before (or after) this one
      const k = pieces.indexOf(p), near = [...pieces.slice(0, k).reverse(), ...pieces.slice(k + 1)].find(q => info.get(q.id)?.top)
      target = near ? info.get(near.id).top : null
      problems.push(`${p.id}: no usable attach answer; tied to ${near?.id ?? 'nothing'}`)
    }
    if (!target || !top) { if (jointSpan) { const c = wires.find(x => x.id.startsWith(p.id) && x.type === 'syntax.clause'); c?.slots.push({key: 'discourse', span: jointSpan}) } continue }
    const rel = {id: 'r' + (++tie), type: 'syntax.relation', slots: [{key: 'from', ref: target}, {key: 'to', ref: top}]}
    if (jointSpan) rel.slots.push({key: 'marker', span: jointSpan})
    wires.push(rel)
  }
  nonfiniteAfterTo(w, wires, problems)
  let sop
  try { sop = writeCircuit(text, wires) } catch (error) { return {sop: null, valid: false, findings: [{code: 'write-failed', message: error.message}], problems, disputed} }
  const check = validateSyntax(text, sop)
  return {sop, valid: check.valid, findings: check.findings, problems, disputed}
}

/**
 * A clause opened by the infinitive marker "to", or a bare infinitive after "help", is nonfinite, never a command. A
 * short-text reader reads a piece alone and often writes the second verb of "to develop ideas and present them" or the
 * "rank" of "help rank" as imperative; the join sets them back (eval-results/2026-12-05-c18). Applies to the clause a
 * relation with the marker "to" ends at, to every clause conjunct of a coordination it ends at (recursively), and to
 * a clause tied without a marker to a clause whose verb is a form of "help". Each change is logged in problems.
 * Wires: the join's internal form ({id, type, slots: [{key, span|ref|value}]}); w: wordsOf(text).
 */
export function nonfiniteAfterTo(w, wires, problems = []) {
  const byId = new Map(wires.map(x => [x.id, x]))
  const words = (x, key) => x.slots.filter(s => s.key === key && s.span).map(s => w.slice(s.span[0], s.span[1] + 1).map(t => t.text.toLowerCase()).join(' '))
  const fix = (id, why, seen = new Set()) => {
    const x = byId.get(id)
    if (!x || seen.has(id)) return
    seen.add(id)
    if (x.type === 'syntax.coordination') { for (const s of x.slots) if (s.key === 'conjunct' && s.ref) fix(s.ref, why, seen); return }
    if (x.type !== 'syntax.clause') return
    const form = x.slots.find(s => s.key === 'form')
    if (form?.value === 'imperative' && x.slots.some(s => s.key === 'verb')) { form.value = 'nonfinite'; problems.push(`${id}: imperative after ${why} set to nonfinite`) }
  }
  for (const r of wires) {
    if (r.type !== 'syntax.relation') continue
    const to = r.slots.find(s => s.key === 'to')?.ref, from = byId.get(r.slots.find(s => s.key === 'from')?.ref)
    const marker = words(r, 'marker')
    if (marker.length === 1 && marker[0] === 'to') fix(to, '"to"')
    else if (!marker.length && from?.type === 'syntax.clause' && words(from, 'verb').some(v => /^help(s|ed|ing)?$/u.test(v))) fix(to, '"help"')
  }
  return wires
}

// ---------- merging short pieces back ----------
/**
 * Put pieces back together along their attachments while the result stays short: a piece is merged into the piece
 * it attaches to (its joint becomes words of the merged piece) when the two together have at most `max` words and
 * the merged cut still passes checkCut. Smallest pieces first. The short-text reader then reads the tie itself, with
 * the words around it. max 0 keeps the clause-level cut.
 * @returns {pieces, merged: [[into, from]]}
 */
export function mergePieces(text, pieces, attach, max) {
  let cut = pieces.map(p => ({...p, joint: [...p.joint], words: [...p.words]})), merged = []
  if (!max) return {pieces: cut, merged}
  for (let changed = true; changed;) {
    changed = false
    const order = attachItems(cut).sort((a, b) => (a.words.length + a.joint.length) - (b.words.length + b.joint.length))
    for (const q of order) {
      const at = [q.id, ...merged.filter(([into]) => into === q.id).map(([, from]) => from)].map(id => attach.get(id)).find(x => typeof x === 'number' && !q.words.includes(x) && !q.joint.includes(x))
      const p = typeof at === 'number' ? cut.find(x => x !== q && x.words.includes(at)) : null
      if (!p || p.kind === 'literal') continue
      const words = [...new Set([...p.words, ...q.joint, ...q.words])].sort((a, b) => a - b)
      const runs = ws => ws.filter((x, k) => !k || x !== ws[k - 1] + 1).length
      if (words.length + p.joint.length > max || runs(words) > runs([...p.words].sort((a, b) => a - b))) continue   // no new gap
      const next = cut.filter(x => x !== q).map(x => x === p ? {...p, words} : x)
      if (checkCut(text, next).length) continue
      cut = next; merged.push([p.id, q.id]); changed = true; break
    }
  }
  return {pieces: cut, merged}
}
