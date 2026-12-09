// Cut a message into pieces before any syntax reading: the pieces the syntax reader reads (sentences and layout
// parts, as readerInput cuts them) and the attachments, which are kept whole and never read
// (docs/semantic-goal/README.md, "Attachments"). An attachment is recognised by flexible cues:
//   a fenced code block; a block of code (an indented line after the first, or a high share of code marks);
//   the text after a colon when the words before it point forward ("the following", "below", "this", "these")
//   or when what follows is long (more than one sentence, several lines, or a quotation);
//   a block of text in quotation marks; a list after a line that ends with a colon;
//   a long block (40 words or more) next to a short instruction that says "this", "it", "these", "the following",
//   "below" or "above".
// The rule is meant to be flexible and will sometimes be wrong (see the page).
import {readerInput, wordsOf} from '../../lib/syntax.mjs'
import {stackOn} from './switches.mjs'

const POINTING = new Set(['following', 'below', 'above', 'this', 'these', 'it', 'them', 'that', 'those'])
const FORWARD = new Set(['following', 'below', 'this', 'these'])
const LONG = 40, SHORT = 30
const lower = text => text.toLowerCase()
const wordsIn = text => wordsOf(text).map(w => lower(w.text))

/** The sentences of a text as readerInput cuts them: [text]. */
export const sentencesOf = text => readerInput(text, {segments: true}).segments.map(({start, end}) => text.slice(start, end).trim()).filter(Boolean)

// Blocks: runs of lines separated by an empty line; a fenced block is one block whatever it holds.
function blocksOf(text) {
  const blocks = []
  const fence = /```[^\n]*\n[\s\S]*?(?:\n```|$)/gu
  let at = 0
  for (const m of text.matchAll(fence)) {
    blocks.push(...plainBlocks(text.slice(at, m.index)))
    blocks.push({text: m[0].replace(/^```[^\n]*\n/u, '').replace(/\n?```$/u, ''), fenced: true})
    at = m.index + m[0].length
  }
  blocks.push(...plainBlocks(text.slice(at)))
  return blocks
}
const plainBlocks = text => text.split(/\n[ \t]*\n/u).map(b => b.replace(/^\s*\n|\s+$/gu, '')).filter(b => b.trim()).map(b => ({text: b}))

const codeMarks = text => (text.match(/[{}()[\];=<>_#$\\|]/gu) ?? []).length
function looksLikeCode(text) {
  const lines = text.split('\n')
  if (lines.length > 1 && lines.slice(1).some(line => /^(?: {2,}|\t)\S/u.test(line))) return true
  const letters = (text.match(/\p{L}/gu) ?? []).length
  return codeMarks(text) >= 4 && codeMarks(text) > letters * 0.12
}
const isList = text => { const lines = text.split('\n').filter(l => l.trim()); return lines.length >= 2 && lines.every(l => /^\s*(?:[-*•]|\d+[.)])\s+/u.test(l)) }
const quotedWhole = text => /^\s*(?:"[^"]+"|“[^”]+”|'[^']+')\s*$/u.test(text)
const unquote = text => text.trim().replace(/^(?:"([\s\S]*)"|“([\s\S]*)”|'([\s\S]*)')$/u, (m, a, b, c) => a ?? b ?? c)

/** The pieces of a message, in order: [{text}] read by the syntax reader, or [{text, attachment: true, cue}]. Pasted
 * material found by layout (materialOf) is one attachment; the text around it is cut by blockPieces. */
export function piecesOf(text) {
  return markHeadings(text, examples(labels(cutPieces(text)), text))
}

// ---- list labels and examples (official semantic-goal run 2026-12-07: "b)" read as a thing of the goal; "such as:
// * This is point 1" and "i.e. *italic text section*" read as the user's statements).
// A sentence that opens with a list label ("b) Why is the sky blue?", "(3) Name two rivers") is cut in two: the label,
// which markHeadings marks as one, and the sentence.
const LABEL = /^\s*(\(?(?:\p{L}|\d{1,2})\))\s+(?=\S)/u
function labels(pieces) {
  return pieces.flatMap(p => {
    const m = !p.attachment && LABEL.exec(p.text)
    return m ? [{text: m[1]}, {...p, text: p.text.slice(m[0].length)}] : [p]
  })
}
// What follows a marker that introduces an example ("such as", "e.g.", "i.e.", "for example", "for instance", "like" at
// the end of a piece, with or without a colon) is an example of the form asked, handed over whole: an attachment.
const EXAMPLE_LEAD = /(?:\bsuch as|\be\.g\.|\bi\.e\.|\bfor example|\bfor instance|\blike)\s*[:,]?\s*$/iu
// Bug batch B9 (switch examplelayout): only when the piece after the marker is set apart: quoted, a list item, or on a
// line of its own ("I like it. It is quiet." is no example).
// ("e.g.", "i.e.", "for example" introduce an example inline: unchanged.)
const LOOSE_LEAD = /(?:\bsuch as|\blike)\s*[:,]?\s*$/iu
const LIST_ITEM = /^\s*(?:[-*•]|\d+[.)])\s+/u
export function examples(pieces, text = '') {
  let from = 0
  return pieces.map((p, i) => {
    const at = text.indexOf(p.text, from)
    if (at >= 0) from = at + p.text.length
    const before = pieces[i - 1]
    const apart = () => /^\s*["“'‘]/u.test(p.text) || LIST_ITEM.test(p.text) || at > 0 && /\n[ \t]*$/u.test(text.slice(0, at))
    return !p.attachment && before && !before.attachment && EXAMPLE_LEAD.test(before.text) && wordsIn(p.text).length < LONG &&
      (!stackOn('examplelayout') || !LOOSE_LEAD.test(before.text) || apart())
      ? {text: p.text, attachment: true, cue: 'example'} : p
  })
}
function cutPieces(text) {
  const material = materialOf(text)
  if (!material) return blockPieces(text)
  const {cut, start, end, cue} = material
  return [...blockPieces(text.slice(0, cut)), {text: text.slice(start, end).trim(), attachment: true, cue},
    ...cutPieces(text.slice(end))]
}

// ---- headings and labels (fix 4). A piece of at most HEADING words with no closing punctuation that stands before a
// colon or at the end of its line ("Task:", "PERFORMANCE EVALUATION", "Additional Instructions"), or that is
// bracketed whole ("[Slide 3]"), or a list label ("b)"), is marked heading: the rules drop it when it has no verb.
const HEADING = 5
function markHeadings(text, pieces) {
  let from = 0
  return pieces.map(piece => {
    if (piece.attachment) return piece
    const at = text.indexOf(piece.text, from)
    if (at < 0) return piece
    from = at + piece.text.length
    const after = text.slice(from).match(/^[ \t]*(\S|\n|$)/u)?.[1] ?? ''
    const words = wordsIn(piece.text)
    const label = /^\s*\[[^\]]*\]\s*$/u.test(piece.text) || /^\s*\w{1,2}\)\s*$/u.test(piece.text) ||
      words.length && words.length <= HEADING && !/[.!?]["”’)]*\s*$/u.test(piece.text) && (after === ':' || after === '\n' || after === '')  && pieces.length > 1 &&
      // Bug batch B8 (switch lastline): a short line with nothing after it ("No markdown", "JSON format", "5 bullet
      // points") is an instruction, not a heading: a heading needs content after it.
      !(stackOn('lastline') && after !== ':' && !text.slice(from).trim())
    return label ? {...piece, heading: true} : piece
  })
}

// ---- pasted material (docs/results/2026-12-07-semantic-goal-step2, fix 3). Material the user hands over (an essay,
// a story, a script, a table) is one attachment and is never read as the user's own statements. Only layout,
// punctuation and function words are used:
//   a lead that points forward: a line with "following" or "below" (among the first three lines of the message, or
//     the last line of its block), a line that ends with a colon after "this", "these", "here", or a separator line
//     ("===", "---"); the material is everything after it, when it is long (two sentences, several lines, or
//     LONG words);
//   a colon inside a line after words that point forward ("Improve this table …: Template 2 …"): the rest of the
//     message;
//   a message laid out as a script: most lines open with a quotation mark, a bracket or a parenthesis;
// the instruction lines that follow the lead directly (short single lines: "Output in JSON format.") and the short
// blocks at the end that speak to the assistant ("you", "your", "please", "above", or a question) are not material.
// A lead whose words ask to comply ("follow these guidelines:", "adhere to the structure below") introduces rules,
// not material.
const LEAD_FORWARD = new Set(['following', 'below'])
const LEAD_COLON = new Set(['this', 'these', 'here', 'following', 'below'])
const COMPLY = new Set(['follow', 'adhere', 'obey', 'observe', 'comply', 'respect'])
const BACK_TO_ASSISTANT = new Set(['you', 'your', 'please', 'above'])
const SEPARATOR = /^\s*([-=*_~#])\1{2,}\s*$/u
const OPENS_LINE = /^\s*["“”'‘(\[]/u
const SPEAKER_LINE = /^\s*[^\s:]+(?:\s[^\s:]+){0,2}\s*:\s*\S/u   // "Monika: …", a speaker's label and words
const linesOf = text => {
  const lines = []
  let at = 0
  for (const line of text.split('\n')) { lines.push({text: line, start: at, end: at + line.length}); at += line.length + 1 }
  return lines
}
const isLong = text => text.includes('\n') && text.trim().split('\n').filter(l => l.trim()).length >= 3 || sentencesOf(text).length >= 2 || wordsIn(text).length >= LONG

function materialOf(text) {
  if (/```/u.test(text)) return null   // fenced blocks keep their own rule
  const lines = linesOf(text), filled = lines.filter(l => l.text.trim())
  if (filled.length >= 6 && filled.filter(l => OPENS_LINE.test(l.text) || SPEAKER_LINE.test(l.text)).length >= filled.length * 0.6) return {cut: 0, start: 0, end: text.length, cue: 'script layout'}
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], words = wordsIn(line.text)
    if (!words.length && !SEPARATOR.test(line.text)) continue
    if (words.some(w => COMPLY.has(w))) continue
    const rank = filled.indexOf(line), blockEnd = !lines[i + 1]?.text.trim()
    const colonAtEnd = /:\s*$/u.test(line.text)
    const lastSentence = t => wordsIn(sentencesOf(t).at(-1) ?? '')
    const colon = /:(?=\s)/u.exec(line.text)
    const inLine = colon && wordsIn(line.text.slice(colon.index)).length ? lastSentence(line.text.slice(0, colon.index)) : null
    let start = null
    if (SEPARATOR.test(line.text)) start = line.end
    // A colon inside the line after a short sentence that points forward ("Improve this table …: Template 2 …"), or a
    // message that opens with a short instruction whose colon introduces several lines ("… for the keyword : [SLIDE 1] …").
    else if (inLine && inLine.length <= SHORT && inLine.some(w => LEAD_COLON.has(w))) start = line.start + colon.index + 1
    else if (inLine && rank === 0 && inLine.length <= SHORT && text.slice(line.start + colon.index + 1).trim().split('\n').filter(l => l.trim()).length >= 4) start = line.start + colon.index + 1
    else if (colonAtEnd && lastSentence(line.text).some(w => LEAD_COLON.has(w))) start = line.end
    else if (words.some(w => LEAD_FORWARD.has(w)) && (rank < 3 || blockEnd)) start = line.end
    if (start === null) continue
    // Short single-sentence instruction lines right after a lead that does not end with a colon stay instructions.
    let j = i + 1
    if (!colonAtEnd && start === line.end) while (j < lines.length && lines[j].text.trim() && wordsIn(lines[j].text).length <= 12 && sentencesOf(lines[j].text).length === 1 && !OPENS_LINE.test(lines[j].text) && !/^\s*(?:[-*•]|\w[.)])\s/u.test(lines[j].text)) { start = lines[j].end; j++ }
    let end = text.length
    // A new lead inside the material ends it: a short line after an empty line, ending with a colon, that speaks to
    // the assistant or points forward ("My first task for you is:"); what follows is cut again.
    for (let k = j; k < lines.length; k++) {
      const w = wordsIn(lines[k].text)
      if (lines[k].start > start && !lines[k - 1]?.text.trim() && /:\s*$/u.test(lines[k].text) && w.length && w.length <= SHORT &&
        w.some(x => BACK_TO_ASSISTANT.has(x) || LEAD_COLON.has(x)) && wordsIn(text.slice(start, lines[k].start)).length) { end = lines[k].start; break }
    }
    // Short blocks at the end that speak to the assistant again.
    const blocks = [...text.slice(start, end).matchAll(/(?:^|\n[ \t]*\n)([\s\S]*?)(?=\n[ \t]*\n|$)/gu)].map(m => ({text: m[1], start: start + m.index + m[0].length - m[1].length}))
      .filter(b => b.text.trim())
    while (blocks.length > 1) {
      const last = blocks.at(-1), w = wordsIn(last.text)
      if (w.length > 40 || !(w.some(x => BACK_TO_ASSISTANT.has(x)) || /\?\s*$/u.test(last.text))) break
      end = last.start; blocks.pop()
    }
    const material = text.slice(start, end)
    if (!wordsIn(material).length || !isLong(material)) continue
    // The colon that ends the lead is a mark of the cut, not a word of the lead.
    const lineColon = colonAtEnd ? line.start + line.text.lastIndexOf(':') : null
    const cut = text[start - 1] === ':' ? start - 1 : start === line.end && lineColon !== null ? lineColon : start
    return {cut, start, end, cue: SEPARATOR.test(line.text) ? 'separator' : 'lead'}
  }
  return null
}

/** The pieces of a text without pasted material: blocks, their cues, and sentences. */
function blockPieces(text) {
  if (!text.trim()) return []
  const blocks = blocksOf(text)
  // Which blocks are attachments.
  blocks.forEach((block, i) => {
    if (block.fenced) block.cue = 'code block'
    else if (looksLikeCode(block.text)) block.cue = 'code'
    else if (quotedWhole(block.text) && wordsIn(block.text).length >= 6) block.cue = 'quotation'
    else if (isList(block.text) && i > 0 && /:\s*$/u.test(blocks[i - 1].text)) block.cue = 'list after a colon'
  })
  blocks.forEach((block, i) => {
    if (block.cue || wordsIn(block.text).length < LONG) return
    const near = [blocks[i - 1], blocks[i + 1]].filter(b => b && !b.cue)
    if (near.some(b => wordsIn(b.text).length <= SHORT && wordsIn(b.text).some(w => POINTING.has(w)))) block.cue = 'long block next to an instruction'
  })
  const pieces = []
  for (const block of blocks) {
    if (block.cue) { pieces.push({text: block.cue === 'quotation' ? unquote(block.text) : block.text, attachment: true, cue: block.cue}); continue }
    // A long quotation inside the block (QUOTED words or more): the words around it are read, the quotation is handed over.
    const quote = /(?:"([^"]+)"|“([^”]+)”)/u.exec(block.text)
    const inner = quote && (quote[1] ?? quote[2])
    if (inner && wordsIn(inner).length >= QUOTED && wordsIn(block.text.slice(0, quote.index)).length) {
      pieces.push(...colonPieces(block.text.slice(0, quote.index)), {text: inner.trim(), attachment: true, cue: 'quotation'}, ...blockPieces(block.text.slice(quote.index + quote[0].length)))
      continue
    }
    pieces.push(...colonPieces(block.text))
  }
  return pieces
}
const QUOTED = 20

// A colon inside a block: the words before it stay a sentence to read, what follows is an attachment when the words
// before point forward or when what follows is long.
function colonPieces(text) {
  if (!text.trim()) return []
  const out = []
  for (const sentence of splitAtColon(text)) out.push(...sentence)
  return out
}
function splitAtColon(text) {
  const colon = /:(?=\s|$)/u.exec(text)
  if (!colon) return [sentencesOf(text).map(s => ({text: s}))]
  const before = text.slice(0, colon.index), after = text.slice(colon.index + 1).trim()
  // Only the last sentence before the colon introduces what follows.
  const earlier = sentencesOf(before), lead = earlier.at(-1) ?? ''
  const leadWords = wordsIn(lead), afterWords = wordsIn(after)
  const forward = leadWords.some(w => FORWARD.has(w)) || EXAMPLE_LEAD.test(lead)
  const long = after.includes('\n') || sentencesOf(after).length > 1 || quotedWhole(after) || afterWords.length >= LONG
  if (!after || !leadWords.length || !afterWords.length || !(forward || long) || leadWords.length > SHORT && !forward) {
    return [sentencesOf(text).map(s => ({text: s}))]
  }
  return [earlier.map(s => ({text: s})), [{text: quotedWhole(after) ? unquote(after) : after, attachment: true, cue: 'colon'}]]
}
