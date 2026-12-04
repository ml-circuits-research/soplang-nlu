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

/** The pieces of a message, in order: [{text}] read by the syntax reader, or [{text, attachment: true, cue}]. */
export function piecesOf(text) {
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
    pieces.push(...colonPieces(block.text))
  }
  return pieces
}

// A colon inside a block: the words before it stay a sentence to read, what follows is an attachment when the words
// before point forward or when what follows is long.
function colonPieces(text) {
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
  const forward = leadWords.some(w => FORWARD.has(w))
  const long = after.includes('\n') || sentencesOf(after).length > 1 || quotedWhole(after) || afterWords.length >= LONG
  if (!after || !leadWords.length || !afterWords.length || !(forward || long) || leadWords.length > SHORT && !forward) {
    return [sentencesOf(text).map(s => ({text: s}))]
  }
  return [earlier.map(s => ({text: s})), [{text: quotedWhole(after) ? unquote(after) : after, attachment: true, cue: 'colon'}]]
}
