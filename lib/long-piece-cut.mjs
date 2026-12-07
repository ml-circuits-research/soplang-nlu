// Long pieces (more than 20 words) are read in smaller parts (2026-12-06, docs/results/2026-12-06-long-piece-cuts/).
// Only punctuation decides a cut:
//   - a quoted passage of 3+ words ("…", “…”, '…', ‘…’) is read by itself; in its host it is replaced by the
//     placeholder word X, so the host keeps its grammar ('include the phrase "…"', 'he said, "…"');
//   - a passage of 3+ words in round brackets is read by itself and left out of its host (it is an aside);
//   - the host is cut after a colon followed by a space (when 3+ words stand before it) and at a line break.
// The circuits are joined in code: the passage's circuit takes the place of the placeholder (a nominal passage stands
// where X stood; a clause passage is tied to the wire that held X by a relation without a marker); a bracketed passage
// is tied by a relation without a marker to the wire that holds the word before the bracket, as a list label is tied
// to its item. Parts cut at a colon or a line break stand side by side in order, like sentences.
//
// Short pieces (20 words or fewer, 2026-12-06, docs/results/2026-12-06-short-cuts-abbr/) are cut only when the reader
// asks for it (option `short`, a list of the cuts to use): 'paren' (a passage of 3+ words in round brackets), 'colon'
// (a colon followed by a space with 3+ words before it on its line) and 'line' (a line break before a line that is
// wholly in square brackets, such as a placeholder "[put details here]" below a heading). Quotes and other line
// breaks are not cut in a short piece.
import {parseCircuit, schema, validateSyntax, wordsOf, writeCircuit} from './syntax.mjs'

export const LONG_PIECE_WORDS = 20
export const SHORT_CUTS = ['paren', 'colon', 'line']
const PLACEHOLDER = 'X'
const MIN_PASSAGE_WORDS = 3, MIN_BEFORE_COLON = 3
// A line that is wholly one passage in square brackets.
const BRACKET_LINE = /^[ \t]*\[[^\[\]\n]*\][ \t]*(?:\r?\n|$)/u
const QUOTED = /“[^”]+”|«[^»]+»|"[^"\n]+"|‘[^’]+’|(?<![\p{L}\p{N}])'[^'\n]+'(?![\p{L}\p{N}])/gu
const BRACKETED = /\([^()\n]*\)/gu

const countWords = s => wordsOf(s).length

/**
 * The parts of a long piece, or null when it is not cut.
 * @returns {hosts: [{spans: [[a, b]], holes: [{at, passage}]}], passages: [{start, end, outer: [a, b], kind, host}]}
 *   spans and holes are UTF-16 offsets into text; a passage's start/end are its words without the marks.
 */
export function longPieceParts(text, {maxWords = LONG_PIECE_WORDS, short = [], minBeforeColon = MIN_BEFORE_COLON} = {}) {
  const long = countWords(text) > maxWords
  if (!long && !short.length) return null
  const use = kind => long || short.includes(kind)
  const code = [...text.matchAll(/(`+)[^`]*?\1/gu)].map(m => [m.index, m.index + m[0].length])
  const inCode = (a, b) => code.some(([x, y]) => a < y && x < b)
  const found = []
  for (const [re, kind] of [[QUOTED, 'quote'], [BRACKETED, 'paren']]) {
    if (!use(kind)) continue
    for (const m of text.matchAll(re)) {
      const outer = [m.index, m.index + m[0].length], start = outer[0] + 1, end = outer[1] - 1
      if (inCode(...outer) || countWords(text.slice(start, end)) < MIN_PASSAGE_WORDS) continue
      found.push({start, end, outer, kind})
    }
  }
  found.sort((a, b) => a.outer[0] - b.outer[0])
  let passages = []
  for (const p of found) if (!passages.some(q => p.outer[0] < q.outer[1] && q.outer[0] < p.outer[1])) passages.push(p)
  const inPassage = at => passages.some(p => p.outer[0] <= at && at < p.outer[1])
  // Cuts of the host: after ": " with 3+ words before it on its line, and at a line break.
  const cuts = new Set()
  for (const m of text.matchAll(/:[ \t]+(?=\S)|[ \t]*\r?\n\s*/gu)) {
    if (inPassage(m.index) || inCode(m.index, m.index + 1)) continue
    const at = m.index + m[0].length
    if (m[0][0] === ':') {
      if (!use('colon')) continue
      const lineStart = text.lastIndexOf('\n', m.index) + 1
      const before = text.slice(lineStart, m.index).replace(/["“”'‘’«»(][^"“”'‘’«»()]*["“”'‘’«»)]/gu, ' ')
      if (countWords(before) < minBeforeColon) continue
    } else if (!long && !(short.includes('line') && BRACKET_LINE.test(text.slice(at)) && text.slice(0, m.index).trim())) continue
    cuts.add(at)
  }
  const bounds = [0, ...[...cuts].sort((a, b) => a - b), text.length]
  // A host with no words of its own outside its passages keeps them: a passage is cut out of a host, never left alone.
  for (;;) {
    const empty = []
    for (let i = 0; i + 1 < bounds.length; i++) {
      const [a, b] = [bounds[i], bounds[i + 1]]
      const inside = passages.filter(p => p.outer[0] >= a && p.outer[1] <= b)
      if (!inside.length) continue
      let rest = text.slice(a, b)
      for (const p of [...inside].reverse()) rest = rest.slice(0, p.outer[0] - a) + ' ' + rest.slice(p.outer[1] - a)
      if (countWords(rest) < 2) empty.push(...inside)
    }
    if (!empty.length) break
    passages = passages.filter(p => !empty.includes(p))
  }
  const hosts = []
  for (let i = 0; i + 1 < bounds.length; i++) {
    const [a, b] = [bounds[i], bounds[i + 1]]
    const inside = passages.filter(p => p.outer[0] >= a && p.outer[1] <= b)
    const spans = [], holes = []
    let at = a
    for (const p of inside) { spans.push([at, p.outer[0]]); holes.push({at: p.outer[0], passage: passages.indexOf(p)}); at = p.outer[1] }
    spans.push([at, b])
    if (!spans.some(([x, y]) => countWords(text.slice(x, y)))) continue
    for (const p of inside) p.host = hosts.length
    hosts.push({spans, holes})
  }
  if (passages.some(p => p.host === undefined)) return null
  if (hosts.length === 1 && !passages.length) return null
  return {hosts, passages}
}

/** The reading string of a host and, for each of its words, the word index in text (-1 for a placeholder). */
function hostReading(text, host, passages, textWords) {
  const chunks = []   // [readingStart, source start or -1, length]
  let reading = ''
  const add = (piece, source) => { chunks.push([reading.length, source, piece.length]); reading += piece }
  for (const [k, [a, b]] of host.spans.entries()) {
    add(text.slice(a, b), a)
    const hole = host.holes[k]
    if (hole) {
      if (passages[hole.passage].kind === 'quote') { add(' ', -2); add(PLACEHOLDER, -1); add(' ', -2) }
      else add(' ', -2)
    }
  }
  const byStart = new Map(textWords.map((w, i) => [w.start, i]))
  const map = []
  for (const w of wordsOf(reading)) {
    const chunk = chunks.findLast(([s]) => s <= w.start)
    if (!chunk || w.end > chunk[0] + chunk[2]) return null
    if (chunk[1] === -1) { map.push(-1); continue }
    if (chunk[1] < 0) return null
    const index = byStart.get(chunk[1] + w.start - chunk[0])
    if (index === undefined || textWords[index].text !== w.text) return null
    map.push(index)
  }
  return {reading: reading.trim() ? reading : '', map}
}

/** A part's circuit as wires with spans of text word indexes; null when a value cannot be placed. */
function wiresOf(reading, sop, map, prefix) {
  const check = validateSyntax(reading, sop)
  if (!check.valid) return null
  const placements = [...check.placements]
  const wires = parseCircuit(sop).map(w => ({id: prefix + w.id, type: w.type, slots: []}))
  const placeholders = []
  for (const [k, w] of parseCircuit(sop).entries()) {
    for (const [key, raw] of w.slots) {
      const slot = schema[w.type][key]
      if (slot.kind === 'string') {
        const {first, last} = placements.shift()
        const runs = []
        for (let r = first; r <= last; r++) {
          const index = map[r]
          if (index === -1) { placeholders.push({wire: wires[k], key, at: r}); continue }
          if (runs.length && runs.at(-1)[1] === index - 1 && map[r - 1] !== -1) runs.at(-1)[1] = index
          else runs.push([index, index])
        }
        if (runs.length > 1 && !slot.many) return null
        for (const span of runs) wires[k].slots.push({key, span})
      } else if (slot.kind === 'ref') wires[k].slots.push({key, ref: prefix + raw.slice(1)})
      else wires[k].slots.push({key, value: raw})
    }
  }
  placeholders.sort((a, b) => a.at - b.at)
  return {wires, placeholders}
}

const hasKey = (wire, key) => wire.slots.some(s => s.key === key)
function complete(wire) {
  if (wire.type === 'syntax.nominal') return hasKey(wire, 'head')
  if (wire.type === 'syntax.clause') {
    const form = wire.slots.find(s => s.key === 'form')?.value
    return form === 'fragment' ? !hasKey(wire, 'verb') : hasKey(wire, 'verb')
  }
  return true
}

/** The wire that stands for a passage: the nominal of a bare nominal fragment, else its first clause that no wire refers to. */
function topOf(wires) {
  const referred = new Set(wires.flatMap(w => w.slots.filter(s => s.ref).map(s => s.ref)))
  const clauses = wires.filter(w => w.type === 'syntax.clause')
  const roots = wires.filter(w => !referred.has(w.id) && w.type !== 'syntax.relation' && w.type !== 'syntax.nominal')
  if (clauses.length === 1 && roots.length === 1 && roots[0] === clauses[0]) {
    const c = clauses[0]
    const others = c.slots.filter(s => s.key !== 'form')
    if (c.slots.find(s => s.key === 'form')?.value === 'fragment' && others.length === 1 && others[0].key === 'complement') {
      return {top: wires.find(w => w.id === others[0].ref), drop: c}
    }
  }
  return {top: roots[0] ?? clauses[0] ?? wires[0], drop: null}
}

let relationCount = 0
const relation = (from, to) => ({id: 'cut_r' + (++relationCount), type: 'syntax.relation', slots: [{key: 'from', ref: from}, {key: 'to', ref: to}]})

/**
 * Read a long piece part by part and join the circuits. Returns a valid circuit of text, or null (the caller then reads
 * the piece whole).
 */
export async function analyseLong(engine, text, options = {}) {
  const parts = longPieceParts(text, options)
  if (!parts) return null
  const textWords = wordsOf(text)
  const read = async reading => {
    const {analyses = []} = await engine.analyse(reading)
    return analyses.find(a => validateSyntax(reading, a.sop).valid)?.sop ?? null
  }
  relationCount = 0
  const all = [], extra = [], hostWires = []
  const passageTops = []
  for (const [k, p] of parts.passages.entries()) {
    const reading = text.slice(p.start, p.end)
    const map = wordsOf(reading).map(w => textWords.findIndex(t => t.start === p.start + w.start))
    if (map.some(i => i < 0)) return null
    const sop = await read(reading)
    if (!sop) return null
    const part = wiresOf(reading, sop, map, `q${k}_`)
    if (!part) return null
    const {top, drop} = topOf(part.wires)
    passageTops.push(top)
    all.push(...part.wires.filter(w => w !== drop))
  }
  for (const [k, host] of parts.hosts.entries()) {
    const r = hostReading(text, host, parts.passages, textWords)
    if (!r) return null
    if (!r.map.length) return null
    const sop = await read(r.reading)
    if (!sop) return null
    const part = wiresOf(r.reading, sop, r.map, `h${k}_`)
    if (!part) return null
    const quotes = host.holes.filter(h => parts.passages[h.passage].kind === 'quote')
    if (part.placeholders.length !== quotes.length) return null
    let wires = part.wires
    for (const [j, hole] of quotes.entries()) {
      const {wire} = part.placeholders[j], top = passageTops[hole.passage]
      if (complete(wire)) {
        if (wire.type === 'syntax.relation') return null
        extra.push(relation(wire.id, top.id)); continue
      }
      if (wire.type !== 'syntax.nominal' || wire.slots.some(s => s.span)) return null
      // The nominal held only the placeholder: the passage takes its place.
      for (const w of wires) {
        for (const s of [...w.slots]) {
          if (s.ref !== wire.id) continue
          if (w.type === 'syntax.relation') s.ref = top.id
          else if (w.type === 'syntax.clause' && (s.key === 'subject' || s.key === 'complement')) {
            if (top.type === 'syntax.nominal' || top.type === 'syntax.coordination') s.ref = top.id
            else { w.slots.splice(w.slots.indexOf(s), 1); extra.push(relation(w.id, top.id)) }
          } else if (w.type === 'syntax.coordination') {
            const kinds = new Set(w.slots.filter(c => c.ref && c.ref !== wire.id).map(c => wires.find(x => x.id === c.ref)?.type))
            if (kinds.size === 1 && kinds.has(top.type)) s.ref = top.id
            else return null
          } else return null
        }
      }
      wires = wires.filter(w => w !== wire)
    }
    hostWires.push(wires)
    all.push(...wires)
  }
  // A bracketed passage is tied to the host wire that holds the word before the bracket.
  for (const [k, p] of parts.passages.entries()) {
    if (p.kind !== 'paren') continue
    const before = textWords.findLastIndex(w => w.end <= p.outer[0])
    const wires = hostWires[p.host]
    let anchor = before < 0 ? null : wires.find(w => w.slots.some(s => s.span && s.span[0] <= before && before <= s.span[1]))
    if (!anchor || anchor.type === 'syntax.relation') anchor = topOf(wires).top
    if (!anchor || anchor.type === 'syntax.relation') return null
    extra.push(relation(anchor.id, passageTops[k].id))
  }
  try {
    const sop = writeCircuit(text, [...all, ...extra])
    return validateSyntax(text, sop).valid ? sop : null
  } catch { return null }
}
