// Pure-JS message tokenization for Node and the browser: wordsOf and readerInput (extracted from lib/syntax.mjs
// with no Node imports, so syntacticChunker and browser bundles can share the exact same input splitting).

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
