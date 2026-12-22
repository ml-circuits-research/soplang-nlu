// The syntax contract: parse, check and write circuits of the `syntax` schema.
// Self-contained: it reads only schemas/syntax/schema.sop of this package, checked through the generic
// checker of lib/schema.mjs (which reads schemas/core/schema.sop). No knowledge repository.
import {readFileSync} from 'node:fs'
import {checkCircuit, loadSchema} from './schema.mjs'

// Keep standalone signed integers whole, in sync with station-model/tokens.mjs.
const WORD = /[0-9]{4}-[0-9]{2}-[0-9]{2}(?![\p{L}\p{M}\p{N}_])|[0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?(?![\p{L}\p{M}\p{N}_])|(?<![\p{L}\p{M}\p{N}_+\-])[+-][0-9]+(?![\p{L}\p{M}\p{N}_]|[.:]\d)|[+-]?(?:[0-9]+\.[0-9]+|\.[0-9]+)(?![\p{L}\p{M}\p{N}_])|[\p{L}\p{M}\p{N}_]+(?:['’][\p{L}\p{M}\p{N}_]+)*|[^\s]/gu
const CLITIC = /(?:n[’']t|[’'](?:s|d|m|re|ve|ll))$/iu
// Punctuation marks are not words: no value covers them.
const MARK = /^[.,;:!?()[\]{}"'“”‘’«»—–\-…/\\]+$/u

/** The words of a text, in order: [{text, start, end}]. Punctuation marks are left out. */
export function wordsOf(text) {
  const words = []
  for (const match of text.matchAll(WORD)) {
    const surface = match[0]
    if (MARK.test(surface)) continue
    const cut = CLITIC.exec(surface)
    if (cut?.index > 0) {
      words.push({text: surface.slice(0, cut.index), start: match.index, end: match.index + cut.index},
        {text: surface.slice(cut.index), start: match.index + cut.index, end: match.index + surface.length})
    } else words.push({text: surface, start: match.index, end: match.index + surface.length})
  }
  return words
}

// A "." that belongs to an abbreviation, not a sentence end (readerInput). Closed lists only: name titles and the
// "versus" short forms that stand before a name, and the function words that open a sentence (after a "." followed by
// one of these, the "." stays a sentence end). Two cases are decided by shape, with no list: a lower-case letter before
// a number ("p. 12", "c. 1608"), and a capital with one to three lower-case letters that does not start its sentence
// and stands before a word in lower case ("King Jr. gave", "Acme Inc. in Boston", "in Feb. since"). Other short forms
// before a number ("fig. 3") would need statistics learned from text (Kiss and Strunk 2006); they are not handled.
const TITLE = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'mt', 'vs', 'v'])
const OPENER = new Set(('i the a an this that these those it its he she we they you there here then and but so or if ' +
  'when what who whom whose where why how which please thanks thank is are was were can could would will should shall ' +
  'do does did let also now ok okay yes no hi hey hello my our your his her their in on at for with from to by of as ' +
  'after before not just well oh').split(' '))
const LETTER = /^\p{L}$/u, UPPER = /^\p{Lu}/u, LOWER = /^\p{Ll}/u, SHORT_FORM = /^\p{Lu}\p{Ll}{1,3}$/u
function abbreviationDot(words, gaps, i) {
  const w = words[i], next = words[i + 1], prev = words[i - 1]
  const opener = OPENER.has(next.toLowerCase())
  if (LETTER.test(w)) {
    if (LETTER.test(next) && gaps[i + 2] === '.') return true                 // inside a run of letters: "c. n. n.", "U.S."
    const inRun = prev !== undefined && LETTER.test(prev) && gaps[i] === '.'     // the last of a run: "f. m. ninety"
    if (LOWER.test(w)) return next !== 'i' && (LOWER.test(next) || next === '&' || /^\d/u.test(next))   // "o. zaalima", "f. m. ninety", "p. 12" (not "p.m. Sounds")
    if (inRun) return !opener                                                  // "H. P. Lovecraft"
    return prev !== undefined && prev.length > 1 && UPPER.test(prev) && next.length > 1 && UPPER.test(next) && !opener   // "Oma Y. Ayoub"
  }
  if (TITLE.has(w.toLowerCase()) && !opener) return true                       // "Mr. Ross", "High St. Kensington"
  return SHORT_FORM.test(w) && prev !== undefined && !/[.!?…:;]/u.test(gaps[i]) && LOWER.test(next) && next !== 'i'   // "King Jr. gave"
}

// A ":" with a space beside it inside a clock time ("10: 30 am", "15 :30"; "10:30" is one word already), not a list
// ("Series 2: 19, 21"): hours 0-24, minutes 00-59, and no "," after the minutes.
function clockColon(words, gaps, i) {
  const h = words[i], m = words[i + 1]
  return /^\d{1,2}$/u.test(h) && +h <= 24 && /^[0-5]\d$/u.test(m) && gaps[i + 2] !== ','
}

// A run of consecutively labelled lines is an enumeration. Its separator belongs before
// the next item, while the dot or parenthesis after its label introduces that item's text.
function listGaps(text, tokens, gaps) {
  if (!text.includes('\n')) return
  const labels = new Set()
  let previous
  for (const match of text.matchAll(/^([ \t]*)([A-Z]|[a-z]|[0-9]{1,3})([.)])[ \t]+\S[^\r\n]*/gmu)) {
    const [, indent, label, mark] = match
    const number = /^\d/u.test(label)
    const item = {start: match.index + indent.length, end: match.index + match[0].length,
      style: indent + mark + (number ? 'number' : label === label.toUpperCase() ? 'upper' : 'lower'),
      ordinal: number ? Number(label) : label.charCodeAt(0)}
    if (previous && item.style === previous.style && item.ordinal === previous.ordinal + 1 &&
        /^\r?\n$/u.test(text.slice(previous.end, match.index))) {
      labels.add(previous.start)
      labels.add(item.start)
    }
    previous = item
  }
  for (let i = 0; i < tokens.length; i++) {
    if (!labels.has(tokens[i].start)) continue
    gaps[i + 1] = gaps[i + 1].replace(/^[.)]/u, '')
    if (i && !gaps[i]) gaps[i] = ';'
  }
}

// Source offsets are UTF-16 offsets, as in wordsOf. Preserve the actual punctuation on
// each side of a cut, so the engine still sees the question mark of an interrogative.
function documentSegments(text, tokens, gaps) {
  const starts = new Map([[0, {}]])
  const protectedSpans = []
  let fence, previousLine, quotedLineEnd
  for (const line of text.matchAll(/^[^\r\n]+/gmu)) {
    const at = line.index, end = at + line[0].length
    const prior = previousLine
    previousLine = {at, end, surface: line[0]}
    const adjacent = prior && /^\r?\n$/u.test(text.slice(prior.end, at))
    const marker = /^[ \t]*(`{3,}|~{3,})(.*)$/u.exec(line[0])
    if (fence) {
      if (marker && marker[1][0] === fence.mark[0] && marker[1].length >= fence.mark.length && !marker[2].trim()) {
        protectedSpans.push([fence.start, end]); starts.set(end, {}); fence = null
      }
      continue
    }
    if (marker && !(marker[1][0] === '`' && marker[2].includes('`'))) {
      fence = {mark: marker[1], start: at}; starts.set(at, {literal: true}); continue
    }
    // An underline is a heading only when it follows text immediately.
    if (adjacent && prior.surface.trim() && /^[ \t]*(?:={2,}|-{3,})[ \t]*$/u.test(line[0])) {
      if (!starts.has(prior.at) && !protectedSpans.some(([a, b]) => a <= prior.at && prior.at < b)) starts.set(prior.at, {})
      starts.set(at, {literal: true}); starts.set(end, {}); continue
    }
    if (/^[ \t]*(?:(?:\*[ \t]*){3,}|(?:_[ \t]*){3,}|(?:-[ \t]*){3,})$/u.test(line[0])) {
      starts.set(at, {literal: true}); starts.set(end, {}); continue
    }
    const prefix = /^[ \t]*(#{1,6}(?=[ \t])|>[ \t]?|[-+*](?=[ \t])|•)[ \t]*/u.exec(line[0])
    if (prefix && line[0].slice(prefix[0].length).trim()) {
      const quote = prefix[1].startsWith('>')
      if (!quote || !adjacent || quotedLineEnd !== prior.end) starts.set(at, {body: at + prefix[0].length})
      if (quote) quotedLineEnd = end
      if (prefix[1].startsWith('#')) starts.set(end, {})
    } else if (adjacent && quotedLineEnd === prior.end) starts.set(at, {})
  }
  if (fence) protectedSpans.push([fence.start, text.length])
  for (const code of text.matchAll(/(?<!`)(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/gu)) protectedSpans.push([code.index, code.index + code[0].length])
  const protectedAt = at => protectedSpans.some(([a, b]) => a <= at && at < b)
  const cut = at => {
    // A preceding gap may end inside the indentation of a labelled block.
    if (!protectedAt(at) && !starts.has(at) && ![...starts].some(([start, s]) => start < at && at <= s.body)) starts.set(at, {})
  }
  for (const m of text.matchAll(/(?:\r?\n[ \t]*){2,}|:[ \t]*\r?\n[ \t]*/gu)) cut(m.index + m[0].length)

  // A run starts at a line or after introducing punctuation. Consecutive numbers
  // or initials inside prose can otherwise turn sentence-final words into labels.
  let previous
  for (const m of text.matchAll(/(?<!\S)(\(?)([A-Za-z]|\d{1,3})([.)])[ \t]+(?=\S)/gu)) {
    if (protectedAt(m.index)) continue
    const [, open, label, delimiter] = m
    if (open && delimiter !== ')') continue
    const numeric = /^\d/u.test(label)
    const lineBefore = text.slice(text.lastIndexOf('\n', m.index - 1) + 1, m.index)
    const lineStart = !lineBefore.trim()
    const item = {start: m.index, body: m.index + m[0].length,
      style: open + delimiter + (numeric ? 'n' : UPPER.test(label) ? 'A' : 'a'),
      ordinal: numeric ? Number(label) : label.charCodeAt(0),
      eligible: lineStart || /[.!?…:;][”’»"')\]]*\s*$/u.test(lineBefore)}
    if (previous?.eligible && previous.style === item.style && previous.ordinal + 1 === item.ordinal) {
      const between = text.slice(previous.body, item.start)
      if (between.trim() && (lineStart || (!/\n[ \t]*\r?\n/u.test(between) && !/\b(?:and|or)[ \t]+$/iu.test(between)))) {
        starts.set(previous.start, {body: previous.body})
        starts.set(item.start, {body: item.body})
        item.eligible = true
      }
    }
    previous = item
  }

  // A quote after a colon can introduce a separately presented passage. Inside an
  // embedded quotation keep the host sentence together, including a reporting tail.
  const quoted = []
  for (const m of text.matchAll(/“[^”]+”|«[^»]+»|"[^"\n]+"|‘[^’]+’|(?<![\p{L}\p{N}])'[^'\n]+'(?![\p{L}\p{N}])/gu)) {
    if (protectedAt(m.index)) continue
    if (/:\s*$/u.test(text.slice(0, m.index))) cut(m.index)
    else if (text.slice(0, m.index).trim() && !/[.!?]\s*$/u.test(text.slice(0, m.index)) && !/\n\s*\n\s*$/u.test(text.slice(0, m.index))) {
      quoted.push([m.index, m.index + m[0].length - 1])
    }
  }
  // So does a sentence end inside round brackets that stand within a host sentence.
  for (const m of text.matchAll(/\([^()\n]*[.!?…][^()\n]*\)/gu)) {
    const before = text.slice(0, m.index)
    if (!protectedAt(m.index) && before.trim() && !/[.!?…:]\s*$/u.test(before) && !/\n\s*$/u.test(before)) quoted.push([m.index, m.index + m[0].length - 1])
  }
  const bodies = new Set([...starts.values()].map(s => s.body).filter(v => v !== undefined))
  for (let i = 1; i < tokens.length; i++) {
    if (!/[.!?…]/u.test(gaps[i]) || bodies.has(tokens[i].start)) continue
    const left = tokens[i - 1].end, raw = text.slice(left, tokens[i].start)
    const end = /^([.!?…]+[”’»"')\]]*)(\s+)(?=[“‘«"'(\[]*$)/u.exec(raw)
    if (!end || protectedAt(left) || quoted.some(([a, b]) => a < left && left + end[1].length <= b)) continue
    if (/[”’»"']$/u.test(end[1]) && LOWER.test(tokens[i].text)) continue
    // On one line, a closing bracket or an ellipsis before a word in lower case does not end the sentence:
    // "(coffee, tea, etc.) and how", "Wait... what happened?".
    if (!/[\r\n]/u.test(end[2]) && /(?:[)\]]|^(?:\.{2,}|…)[.…]*)$/u.test(end[1]) && LOWER.test(tokens[i].text)) continue
    cut(left + end[1].length + end[2].length)
  }
  const bounds = [...starts.keys()].sort((a, b) => a - b)
  const parts = []
  for (const [i, start] of bounds.entries()) {
    const end = bounds[i + 1] ?? text.length
    const meta = starts.get(start)
    if (end <= start || !wordsOf(text.slice(start, end)).length) continue
    parts.push({start, end, body: meta.body ?? start, literal: meta.literal ?? false})
  }
  return parts
}

/** A reader's input: the words of a text (wordsOf) and the marks between them, one more gap than words; gaps[i] is
 * before words[i], with no whitespace. A "." after a single letter or a name title that is part of an abbreviation
 * ("c. n. n.", "Oma Y. Ayoub", "High St. Kensington") is left out of its gap: it is no sentence end; so is the ":" of a
 * clock time written with a space ("10: 30 am"). The words are unchanged, as the labels write them (a label's value
 * "c. n. n." is the words c, n, n; "10: 30 am" the words 10, 30, am). Consecutively labelled
 * lines keep their labels as words, with a semicolon gap before an item whose boundary had no mark.
 * With segments:true, also return ordered source slices {start, body, end, literal}; body skips an item prefix.
 * Set listBoundaries to false for the original label punctuation when retrying a failed read. */
export function readerInput(text, {listBoundaries = true, segments = false} = {}) {
  const ws = wordsOf(text); let prev = 0; const gaps = []
  for (const w of ws) { gaps.push(text.slice(prev, w.start).replace(/\s+/gu, '')); prev = w.end }
  gaps.push(text.slice(prev).replace(/\s+/gu, ''))
  const words = ws.map(w => w.text)
  const inside = words.map((w, i) => i + 1 < words.length && (gaps[i + 1] === '.' && abbreviationDot(words, gaps, i) ||
    gaps[i + 1] === ':' && clockColon(words, gaps, i)))
  inside.forEach((no, i) => { if (no) gaps[i + 1] = '' })
  if (listBoundaries) listGaps(text, ws, gaps)
  return segments ? {words, gaps, segments: documentSegments(text, ws, gaps)} : {words, gaps}
}

// The words of a quoted value. A value may be a clitic by itself ("'s", "'re"), which in a
// message only ever follows a word.
const LONE_CLITIC = /^[’'](?:s|d|m|re|ve|ll)$/iu
function wordsOfValue(surface) {
  const parts = []
  for (const piece of String(surface).trim().split(/\s+/u)) {
    if (LONE_CLITIC.test(piece)) parts.push(piece)
    else parts.push(...wordsOf(piece).map(word => word.text))
  }
  return parts
}

/** The schema as {type: {key: {kind, many, required, options, targets}}}. */
export function readSchema(source) {
  const types = {}
  for (const line of source.split('\n')) {
    if (!line.startsWith('@') || !line.includes(' core.slot ')) continue
    const attrs = [...line.matchAll(/([a-z_]+)=(\S+)/gu)].map(match => [match[1], match[2]])
    const all = name => attrs.filter(pair => pair[0] === name).map(pair => pair[1])
    const [of] = all('of'), [key] = all('key')
    const options = all('enum')
    ;(types[of] ??= {})[key] = {kind: options.length ? 'enum' : all('kind')[0], many: all('many')[0] === 'true',
      required: all('required')[0] === 'true', options, targets: all('type')}
  }
  return types
}
const schemaText = readFileSync(new URL('../schemas/syntax/schema.sop', import.meta.url), 'utf8')
export const schema = readSchema(schemaText)
/** The syntax schema as lib/schema.mjs loads it, for checkCircuit. */
export const schemaChecked = loadSchema(schemaText)

/** One wire per line: [{id, type, slots: [[key, raw]]}]. Throws on a line that is no wire. */
export function parseCircuit(sop) {
  return sop.split('\n').filter(line => line.trim()).map((line, number) => {
    const head = /^@([A-Za-z0-9_.-]+)\s+([a-z.]+)(?=\s|$)/u.exec(line)
    if (!head) throw new SyntaxError(`Line ${number + 1} is not a wire: ${line.slice(0, 40)}`)
    const rest = line.slice(head[0].length)
    const slots = [...rest.matchAll(/\s+([a-z_]+)=("(?:[^"\\]|\\.)*"|[^\s"]+)/gu)]
    if (slots.reduce((sum, match) => sum + match[0].length, 0) !== rest.trimEnd().length) throw new SyntaxError(`Line ${number + 1} has text that is no key=value pair`)
    return {id: head[1], type: head[2], slots: slots.map(match => [match[1], match[2]])}
  })
}

/**
 * Check one circuit against the schema and against its message.
 * The schema accepts attachment=ambiguous. Dataset labels omit it and choose a start
 * for each relation. A reader can express uncertainty across its one to three readings.
 * Alignment: a quoted value covers one word or a run of adjacent words. Values claim
 * occurrences in the order the circuit is written; each takes the earliest occurrence whose
 * words are all still free. If this fails because a single word has claimed
 * the inside of an exact hyphenated value, try the same allocation with those
 * compounds reserved first. Every word must still be covered exactly once.
 * @returns {valid, findings: [{code, ...}], placements: [{wire, key, first, last}], words}
 */
export function validateSyntax(text, sop) {
  const findings = [], placements = []
  const words = wordsOf(text)
  const fail = () => ({valid: false, findings, placements, words: words.length})
  let wires
  try { wires = parseCircuit(sop) } catch (error) { findings.push({code: 'not-a-circuit', message: error.message}); return fail() }
  if (!wires.length) { findings.push({code: 'empty-circuit'}); return fail() }
  const byId = new Map(wires.map(wire => [wire.id, wire]))
  // Types, keys, value kinds and references: the generic checker (lib/schema.mjs), with the codes this layer has
  // always published (a value of the wrong kind is expected-quoted-words, or missing-wire on a reference slot), then
  // the rules of clauses and coordinations on each wire.
  const generic = checkCircuit(wires, schemaChecked, {wire: (wire, {seen}, push) => {
    const has = key => seen.has(key)
    const value = key => wire.slots.find(slot => slot[0] === key)?.[1]
    if (wire.type === 'syntax.clause') {
      if (value('form') === 'fragment' && has('verb')) push({code: 'fragment-with-verb', wire: wire.id})
      if (has('form') && value('form') !== 'fragment' && !has('verb')) push({code: 'clause-without-verb', wire: wire.id})
      if (has('ellipsis') && value('form') !== 'fragment') push({code: 'ellipsis-outside-fragment', wire: wire.id})
      if (has('ellipsis') && !byId.get(value('ellipsis').slice(1))?.slots.some(slot => slot[0] === 'verb')) push({code: 'ellipsis-of-a-clause-without-verb', wire: wire.id})
    }
    if (wire.type === 'syntax.coordination') {
      const members = wire.slots.filter(slot => slot[0] === 'conjunct').map(slot => slot[1])
      if (members.length < 2 || new Set(members).size !== members.length) push({code: 'coordination-needs-two-conjuncts', wire: wire.id})
      if (new Set(members.map(member => byId.get(member.slice(1))?.type)).size > 1) push({code: 'mixed-conjuncts', wire: wire.id})
    }
  }})
  for (const finding of generic) {
    const slot = schema[byId.get(finding.wire)?.type]?.[finding.key]
    if (finding.code === 'wrong-namespace' || finding.code === 'unknown-type') findings.push({code: 'unknown-type', wire: finding.wire, type: finding.value})
    else if (finding.code === 'wrong-value-kind') findings.push({...finding, code: slot.kind === 'ref' ? 'missing-wire' : 'expected-quoted-words'})
    // a reference to its own wire, when that wire is not of a type the key accepts, is first a wrong type
    else if (finding.code === 'refers-to-itself' && !slot.targets.includes(byId.get(finding.wire).type)) {
      findings.push({code: 'wrong-wire-type', wire: finding.wire, key: finding.key, value: '$' + finding.wire})
    } else findings.push(finding)
  }
  if (!wires.some(wire => wire.type === 'syntax.clause')) findings.push({code: 'no-clause'})
  // Keep the historical alignment whenever it succeeds.
  const lexical = []
  for (const wire of wires) for (const [key, raw] of wire.slots) {
    if (raw.startsWith('"') && schema[wire.type]?.[key]?.kind === 'string')
      lexical.push({wire, key, raw, order: lexical.length})
  }
  function align(slots, reserve) {
    const findings = [], placements = []
    const taken = new Array(words.length).fill(false)
    for (const {wire, key, raw, order} of slots) {
      let surface
      try { surface = JSON.parse(raw) } catch { findings.push({code: 'bad-quote', wire: wire.id, key}); continue }
      const wanted = wordsOfValue(surface)
      if (!wanted.length) { findings.push({code: 'value-without-words', wire: wire.id, key, value: surface}); continue }
      let at = -1
      for (let start = 0; start + wanted.length <= words.length && at < 0; start++) {
        if (reserve && /[-‐‑]/u.test(surface) && text.slice(words[start].start, words[start+wanted.length-1].end) !== surface) continue
        if (wanted.every((word, k) => !taken[start + k] && words[start + k].text === word)) at = start
      }
      if (at < 0) { findings.push({code: 'words-not-in-message', wire: wire.id, key, value: surface}); continue }
      for (let k = 0; k < wanted.length; k++) taken[at + k] = true
      placements[order] = {wire: wire.id, key, first: at, last: at + wanted.length - 1}
    }
    const uncovered = words.filter((_, index) => !taken[index]).map(word => word.text)
    if (uncovered.length) findings.push({code: 'uncovered-words', words: uncovered})
    return {findings, placements: placements.filter(Boolean)}
  }
  let match = align(lexical, false)
  if (!findings.length && match.findings.some(f => f.code === 'words-not-in-message' && /[-‐‑]/u.test(f.value))) {
    const priority = s => Number(/[-‐‑]/u.test(s.raw))
    const next = align([...lexical].sort((a,b) => priority(b)-priority(a)), true)
    if (!next.findings.length) match = next
  }
  findings.push(...match.findings)
  placements.push(...match.placements)
  return {valid: findings.length === 0, findings, placements, words: words.length}
}

/**
 * Write a circuit from wires whose quoted values are given as spans of words.
 * @param wires [{id, type, slots: [{key, span: [first, last]} | {key, ref: id} | {key, value: atom}]}]
 * The wires are ordered so that the alignment rule gives every value its own span back. When
 * repeated words cross between wires no such order exists: the wires are then written in the
 * order of the message, and values that hold the same words may get each other's occurrence.
 * Throws when the spans do not cover every word exactly once, or when even that order leaves a
 * word uncovered.
 */
export function writeCircuit(text, wires) {
  const words = wordsOf(text)
  const owner = new Array(words.length).fill(null)
  for (const wire of wires) for (const slot of wire.slots) {
    if (!slot.span) continue
    const [first, last] = slot.span
    if (!(first >= 0 && last >= first && last < words.length)) throw new RangeError(`Wire ${wire.id} has a span outside the message`)
    for (let index = first; index <= last; index++) {
      if (owner[index]) throw new Error(`The word "${words[index].text}" is claimed twice (${owner[index].wire.id} and ${wire.id})`)
      owner[index] = {wire, slot}
    }
  }
  const missing = words.filter((_, index) => !owner[index]).map(word => word.text)
  if (missing.length) throw new Error('Words not covered: ' + missing.join(' '))
  const sequence = slot => words.slice(slot.span[0], slot.span[1] + 1).map(word => word.text)
  // a value must come after whatever covers an earlier occurrence of the same words
  const before = new Map(wires.map(wire => [wire, new Set()]))
  for (const wire of wires) for (const slot of wire.slots) {
    if (!slot.span) continue
    const wanted = sequence(slot)
    for (let start = 0; start < slot.span[0]; start++) {
      if (!wanted.every((word, k) => words[start + k]?.text === word)) continue
      const blocker = owner[start].wire
      if (blocker !== wire) before.get(wire).add(blocker)
    }
  }
  const firstWord = wire => Math.min(...wire.slots.filter(slot => slot.span).map(slot => slot.span[0]), Infinity)
  const pending = [...wires].sort((a, b) => firstWord(a) - firstWord(b)), ordered = []
  let crossing = null
  while (pending.length) {
    const next = pending.findIndex(wire => [...before.get(wire)].every(other => ordered.includes(other)))
    if (next < 0) {
      // Repeated words cross between wires: no order gives every value its own occurrence. The wires
      // are then written in the order of the message. Values that hold the same words cannot be told
      // apart in the circuit, so the rule may give two wires each other's occurrence; every word is
      // still covered once. This is checked below.
      crossing = pending.map(wire => wire.id)
      ordered.push(...pending.splice(0))
      break
    }
    ordered.push(...pending.splice(next, 1))
  }
  const quote = slot => {
    const start = words[slot.span[0]].start, end = words[slot.span[1]].end
    const surface = text.slice(start, end)
    // A closing bracket is not a word. Restore it only when this one slot
    // contains the corresponding opening mark inside a delimited quotation.
    if (!/[)\]}]/u.test(text[end] ?? '')) return JSON.stringify(surface)
    const close = {'"': '"', "'": "'", '“': '”', '‘': '’', '«': '»'}[text[start - 1]]
    if (!close || surface.includes(close)) return JSON.stringify(surface)
    const pairs = {'(': ')', '[': ']', '{': '}'}, pending = []
    for (const c of surface) {
      if (pairs[c]) pending.push(pairs[c])
      else if (/[)\]}]/u.test(c) && pending.pop() !== c) return JSON.stringify(surface)
    }
    const tail = pending.reverse().join('')
    if (!tail || !text.startsWith(tail, end)) return JSON.stringify(surface)
    const rest = text.slice(end + tail.length).match(/^[,.!?…]?[ \t]*/u)[0]
    return JSON.stringify(surface + (text[end + tail.length + rest.length] === close ? tail : ''))
  }
  const sop = ordered.map(wire => {
    const atoms = wire.slots.filter(slot => slot.value !== undefined).map(slot => `${slot.key}=${slot.value}`)
    const quoted = wire.slots.filter(slot => slot.span).sort((a, b) => a.span[0] - b.span[0]).map(slot => `${slot.key}=${quote(slot)}`)
    const refs = wire.slots.filter(slot => slot.ref !== undefined).map(slot => `${slot.key}=$${slot.ref}`)
    return [`@${wire.id} ${wire.type}`, ...atoms, ...quoted, ...refs].join(' ')
  }).join('\n')
  if (crossing && validateSyntax(text, sop).findings.some(finding => ['words-not-in-message', 'uncovered-words'].includes(finding.code)))
    throw new Error('Repeated words cross between wires: no order of the wires aligns them (' + crossing.join(', ') + ')')
  return sop
}

/**
 * What a circuit says, with wire names set aside: equal for two circuits that place every
 * word alike and tie the same wires. null for an invalid circuit.
 */
export function coreOf(text, sop) {
  const check = validateSyntax(text, sop)
  if (!check.valid) return null
  const wires = parseCircuit(sop), byId = new Map(wires.map(wire => [wire.id, wire]))
  const firstOf = new Map()
  for (const {wire, first} of check.placements) firstOf.set(wire, Math.min(firstOf.get(wire) ?? Infinity, first))
  const name = (id, depth = 0) => {
    const wire = byId.get(id)
    if (firstOf.has(id) && wire.type !== 'syntax.relation' && wire.type !== 'syntax.coordination') return String(firstOf.get(id))
    const refs = wire.slots.filter(slot => slot[1].startsWith('$')).map(slot => depth > 6 ? '?' : name(slot[1].slice(1), depth + 1))
    return (wire.type === 'syntax.coordination' ? '[' + refs.sort().join('+') + ']' : '(' + refs.join('>') + ')')
  }
  const lines = check.placements.map(({wire, key, first, last}) => `${first}-${last} ${key} @${name(wire)}`)
  for (const wire of wires) for (const [key, raw] of wire.slots) {
    if (raw.startsWith('"')) continue
    lines.push(`${wire.type.slice(7)} ${name(wire.id)} ${key} ${raw.startsWith('$') ? name(raw.slice(1)) : raw}`)
  }
  return [...new Set(lines)].sort().join('\n')
}
