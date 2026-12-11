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
// With the switch ownlists (2026-12-11, settled case 39) the user's own lists and rules after a colon or a lead are not
// attachments: they are read item by item (ownContent below).
import {readerInput, wordsOf} from '../../lib/syntax.mjs'
import {grammarWord, isVerbLemma, knownLemma, nounBase, usageOf, verbBase} from '../../lib/goal-words.mjs'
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

// blank (2026-12-10): a gap to fill after a space ("the capital of france is ____") is no code mark
const codeMarks = text => ((stackOn('blank') ? text.replace(/(^|\s)_{2,}(?=\s|[.?!]?$)/gu, '$1') : text).match(/[{}()[\];=<>_#$\\|]/gu) ?? []).length
function looksLikeCode(text) {
  const lines = text.split('\n')
  if (lines.length > 1 && lines.slice(1).some(line => /^(?: {2,}|\t)\S/u.test(line))) return true
  const letters = (text.match(/\p{L}/gu) ?? []).length
  return codeMarks(text) >= 4 && codeMarks(text) > letters * 0.12
}
// Goal segmentation (switch segmaterial, 2026-12-09). Code found line by line: a line of code ends with ";", "{" or
// "}", opens with a comment mark ("#", "//", "%", "/*"), assigns ("x = …", "dt = 0.01;"), imports a module
// ("import os", "from x import y") or is a call or a header ending with a colon after brackets ("for i in range(3):").
// The marks and words are those of programming languages (layout), never nouns of a particular thing.
const CODE_LINE = [/[;{}]\s*$/u, /^\s*(?:#|\/\/|%|\/\*|\*\/)/u, /^\s*[\p{L}_][\w.[\]'"]*\s*[-+*/%]?=(?!=)\s*\S/u,
  /^\s*import\s+[\w.]+(?:\s+as\s+\w+)?\s*;?\s*$/u, /^\s*from\s+[\w.]+\s+import\s/u, /\)\s*:?\s*$/u, /^\s*(?:def|class|function|return|var|let|const|public|private|elif|else)\b.*[(){}:;=]/u]
export const codeLine = text => text.trim() !== '' && !/^\s*[-*•]\s/u.test(text) && CODE_LINE.some(r => r.test(text)) && !(/\)\s*$/u.test(text) && /[.!?]\s/u.test(text) && !/[=;{]/u.test(text))
/** A block of code by its lines: at least two lines, most of them (60%) lines of code. */
function codeBlock(text) {
  const lines = text.split('\n').filter(l => l.trim())
  return lines.length >= 2 && lines.filter(codeLine).length >= 0.6 * lines.length
}
/** A block of code by its lines with prose lines before or after it ("is it possible to … ?\nusing System;\n…"): the
 * prose lines are a block of their own. */
function splitCode(block) {
  if (block.fenced || !codeBlock(block.text) && !looksLikeCode(block.text)) return [block]
  const marked = l => { const m = codeMarks(l); return m >= 2 && m > (l.match(/\p{L}/gu) ?? []).length * 0.12 }
  const lines = block.text.split('\n'), code = lines.map(l => !l.trim() || codeLine(l) || marked(l) || /^\s*[{}()[\]]/u.test(l) || /^\s{2,}\S/u.test(l))
  const first = code.indexOf(true), last = code.lastIndexOf(true)
  const head = lines.slice(0, first).join('\n'), tail = lines.slice(last + 1).join('\n')
  return [head.trim() && {text: head}, {text: lines.slice(first, last + 1).join('\n')}, tail.trim() && {text: tail}].filter(Boolean)
}
/** Code blocks next to each other (an empty line between them) are one attachment; so is a short block between two
 * code blocks or right after one whose lines are code or comments. */
function joinCode(blocks) {
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i], prev = blocks[i - 1]
    if (!b.cue && prev && /^code/u.test(prev.cue ?? '') && b.text.split('\n').filter(l => l.trim()).every(codeLine)) b.cue = 'code'
    // a short line between two code blocks with no sentence end ("namespace HWID_FORM_VIEWER")
    else if (!b.cue && prev?.cue === 'code' && blocks[i + 1] && (blocks[i + 1].cue === 'code' || codeBlock(blocks[i + 1].text)) && wordsIn(b.text).length <= 6 && !/[.!?]\s*$/u.test(b.text)) b.cue = 'code'
  }
  for (let i = blocks.length - 1; i > 0; i--) {
    const b = blocks[i], prev = blocks[i - 1]
    if (b.cue === 'code' && prev.cue === 'code' && !b.fenced && !prev.fenced) { prev.text += '\n\n' + b.text; blocks.splice(i, 1) }
  }
}
/** The colon that introduces what follows: followed by a space or the end; with the switch also a colon with no space
 * after it between a word and a letter ("english:Dear", "code :import"), never in "http://", a time or "C:\\". */
function colonIn(text, atEnd = false) {
  const spaced = (atEnd ? /:(?=\s|$)/u : /:(?=\s)/u).exec(text)
  if (!stackOn('segmaterial')) return spaced
  const tight = /(?<=\p{L}{2}\s?):(?=\p{L})|(?<=\p{L}\s?)：/u.exec(text)
  return tight && (!spaced || tight.index < spaced.index) ? tight : spaced
}
// segoptions (goal segmentation, 2026-12-09): answer options labelled with letters ("A. a solar eclipse", "b) …") are a
// list too, when the labels follow each other (A, B, C …)
// Material before a closing instruction (switch segmaterial): a long text (60 words or more, three sentences or more,
// no question) followed by a short last line or last sentence (15 words or fewer, no question) that opens with a verb
// that works on a given text ("Correct the above text.", "cehck the grammar" after a pasted article is not caught: a
// misspelled verb is no cue). The verbs are common verbs of editing, the openers politeness words.
const EDIT = new Set(['rewrite', 'paraphrase', 'rephrase', 'reword', 'summarize', 'summarise', 'translate', 'correct', 'check', 'proofread',
  'polish', 'improve', 'edit', 'revise', 'shorten', 'perfect', 'fix', 'simplify', 'expand', 'continue', 'analyze', 'analyse', 'explain'])
const OPENERS = new Set(['please', 'now', 'can', 'could', 'would', 'will', 'you', 'kindly', 'pls', 'plz', 'and', 'then'])
function closingMaterial(text) {
  const t = text.trimEnd(), lineAt = t.lastIndexOf('\n') + 1
  let at = lineAt, instruction = t.slice(lineAt)
  if (!lineAt || wordsIn(instruction).length > 15) {
    const sentences = sentencesOf(instruction), last = sentences.at(-1) ?? ''
    if (sentences.length < 2) return null
    at = lineAt + instruction.lastIndexOf(last); instruction = last
  }
  const words = wordsIn(instruction), verb = words.find(w => !OPENERS.has(w))
  if (!words.length || words.length > 15 || /\?\s*$/u.test(instruction) || !EDIT.has(verb)) return null
  const before = t.slice(0, at)
  if (wordsIn(before).length < 60 || sentencesOf(before).length < 3 || /\?/u.test(before)) return null
  return at
}
const isList = text => {
  const lines = text.split('\n').filter(l => l.trim())
  if (lines.length >= 2 && lines.every(l => /^\s*(?:[-*•]|\d+[.)])\s+/u.test(l))) return true
  if (!stackOn('segoptions') || lines.length < 2) return false
  const labels = lines.map(l => /^\s*\(?([A-Za-z])[.)]\s+\S/u.exec(l)?.[1]?.toLowerCase())
  return labels.every((c, i) => c && c.charCodeAt(0) === labels[0].charCodeAt(0) + i)
}
const quotedWhole = text => /^\s*(?:"[^"]+"|“[^”]+”|'[^']+')\s*$/u.test(text)
const unquote = text => text.trim().replace(/^(?:"([\s\S]*)"|“([\s\S]*)”|'([\s\S]*)')$/u, (m, a, b, c) => a ?? b ?? c)

/** The pieces of a message, in order: [{text}] read by the syntax reader, or [{text, attachment: true, cue}]. Pasted
 * material found by layout (materialOf) is one attachment; the text around it is cut by blockPieces. */
export function piecesOf(text) {
  if (stackOn('segmaterial')) text = dedent(text)
  if (stackOn('typemarker')) text = isolateMarkers(text)
  afterMaterial = false
  roleGiven = stackOn('ownlists') && ROLE.test(sentencesOf(text)[0] ?? '')
  return markHeadings(text, examples(labels(cutPieces(text)), text))
}
/** typemarker (2026-12-09, docs/results/2026-12-09-goal-types): a marker in capitals between separator marks
 * ("—BEGIN RESPONSE—", "=== END OF TEXT ===", "[INST]") is a block of its own, also when text follows it on its line;
 * markHeadings marks it as a marker, and the rules make no goal of it. */
const MARKER_MARK = '(?:[-—–=*#~_]+|\\[)'
const MARKER_END = '(?:[-—–=*#~_]+|\\])'
const MARKER_WORDS = "\\p{Lu}[\\p{Lu}\\d'’]*(?:[ \\t_]+[\\p{Lu}\\d][\\p{Lu}\\d'’]*)*"
const MARKER = new RegExp(`(^|\\n|(?<=[.!?])[ \\t]+)[ \\t]*${MARKER_MARK}[ \\t]*(${MARKER_WORDS})[ \\t]*${MARKER_END}[ \\t]*`, 'gu')
const MARKER_WHOLE = new RegExp(`^\\s*${MARKER_MARK}[ \\t]*(${MARKER_WORDS})[ \\t]*${MARKER_END}\\s*$`, 'u')
const isMarker = text => { const m = MARKER_WHOLE.exec(text); return !!m && /\p{Lu}{3}/u.test(m[1]) }
function isolateMarkers(text) {
  const before = text
  for (let i = 0; i < 8; i++) {
    const next = text.replace(MARKER, (all, lead, words) => /\p{Lu}{3}/u.test(words) && !/^\n\n/u.test(all) ? `\n\n${all.slice(lead.length).trim()}\n\n` : all)
    if (next === text) break
    text = next
  }
  return text === before ? text : text.trim()
}
/** segmaterial (2026-12-09): a message whose every line is indented alike (a template pasted with its indentation,
 * "                            Do not use the words …") loses the common indentation; before, the indented lines
 * looked like a block of code and the user's instructions became an attachment. */
function dedent(text) {
  const lines = text.split('\n'), filled = lines.filter(l => l.trim())
  if (filled.length < 2) return text
  const common = Math.min(...filled.map(l => /^[ \t]*/u.exec(l)[0].length))
  return common ? lines.map(l => l.trim() ? l.slice(common) : '').join('\n') : text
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
  if (!material && stackOn('segmaterial')) {
    const closing = closingMaterial(text)
    if (closing) return [{text: text.slice(0, closing).trim(), attachment: true, cue: 'before an instruction'}, ...blockPieces(text.slice(closing))]
  }
  if (!material) return blockPieces(text)
  const {cut, start, end, cue, lead} = material
  // ownlists: after a lead, the user's own instructions or rules are read item by item, not handed over
  const before = blockPieces(text.slice(0, cut))
  if (cue === 'lead' && ownContent(lead, text.slice(start, end))) return [...before, ...ownPieces(text.slice(start, end)), ...cutPieces(text.slice(end))]
  // a lead that hands material over to be worked on: the lists and rules later in the message belong to that material
  if (cue === 'lead' && stackOn('ownlists') && editLead(lead)) afterMaterial = true
  return [...before, {text: text.slice(start, end).trim(), attachment: true, cue}, ...cutPieces(text.slice(end))]
}

// ---- headings and labels (fix 4). A piece of at most HEADING words with no closing punctuation that stands before a
// colon or at the end of its line ("Task:", "PERFORMANCE EVALUATION", "Additional Instructions"), or that is
// bracketed whole ("[Slide 3]"), or a list label ("b)"), is marked heading: the rules drop it when it has no verb.
const HEADING = 5
function markHeadings(text, pieces) {
  let from = 0
  return pieces.map(piece => {
    if (piece.attachment || piece.own) return piece
    if (stackOn('typemarker') && isMarker(piece.text)) return {...piece, heading: true, marker: true}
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
  const scriptLine = l => OPENS_LINE.test(l.text) || SPEAKER_LINE.test(l.text)
  if (filled.length >= 6 && filled.filter(scriptLine).length >= filled.length * 0.6) {
    // segmaterial (2026-12-09): the lines before the first line of the script ("Please polish the abstract below") are
    // the user's own words, not the script
    const first = stackOn('segmaterial') ? filled.findIndex(scriptLine) : 0
    if (first > 0 && first <= 3) return {cut: filled[first].start, start: filled[first].start, end: text.length, cue: 'script layout'}
    return {cut: 0, start: 0, end: text.length, cue: 'script layout'}
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], words = wordsIn(line.text)
    if (!words.length && !SEPARATOR.test(line.text)) continue
    if (words.some(w => COMPLY.has(w))) continue
    const rank = filled.indexOf(line), blockEnd = !lines[i + 1]?.text.trim()
    const colonAtEnd = /:\s*$/u.test(line.text)
    const lastSentence = t => wordsIn(sentencesOf(t).at(-1) ?? '')
    const colon = colonIn(line.text)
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
    if (!colonAtEnd && start === line.end) while (j < lines.length && lines[j].text.trim() && !(stackOn('segmaterial') && codeLine(lines[j].text)) && wordsIn(lines[j].text).length <= 12 && sentencesOf(lines[j].text).length === 1 && !OPENS_LINE.test(lines[j].text) && !/^\s*(?:[-*•]|\w[.)])\s/u.test(lines[j].text)) { start = lines[j].end; j++ }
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
    const lead = inLine && start === line.start + colon.index + 1 ? line.text.slice(0, colon.index) : line.text
    return {cut, start, end, cue: SEPARATOR.test(line.text) ? 'separator' : 'lead', lead}
  }
  return null
}

/** The pieces of a text without pasted material: blocks, their cues, and sentences. */
function blockPieces(text) {
  if (!text.trim()) return []
  const blocks = stackOn('segmaterial') ? blocksOf(text).flatMap(splitCode) : blocksOf(text)
  // Which blocks are attachments.
  blocks.forEach((block, i) => {
    if (block.fenced) block.cue = 'code block'
    else if (looksLikeCode(block.text)) block.cue = 'code'
    else if (stackOn('segmaterial') && codeBlock(block.text)) block.cue = 'code'
    else if (quotedWhole(block.text) && wordsIn(block.text).length >= 6) block.cue = 'quotation'
    else if (isList(block.text) && i > 0 && /:\s*$/u.test(blocks[i - 1].text)) {
      if (ownContent(blocks[i - 1].text, block.text)) block.own = true
      else block.cue = 'list after a colon'
    }
  })
  blocks.forEach((block, i) => {
    if (block.cue || wordsIn(block.text).length < LONG) return
    // segmaterial: a block of the user's questions (two or more) is no material handed over
    if (stackOn('segmaterial') && (block.text.match(/\?(?=\s|$)/gu) ?? []).length >= 2) return
    // segmaterial (2026-12-09): an instruction that ends with a colon points at what follows it, not at the block
    // before it; one whose words ask to comply ("follow these guidelines:") introduces rules, not material
    const seg = stackOn('segmaterial'), pointsHere = (b, after) => !seg || !(after && /:\s*$/u.test(b.text)) && !wordsIn(b.text).some(w => COMPLY.has(w))
    const near = [[blocks[i - 1], false], [blocks[i + 1], true]].filter(([b, after]) => b && !b.cue && pointsHere(b, after)).map(([b]) => b)
    const leads = near.filter(b => wordsIn(b.text).length <= SHORT && wordsIn(b.text).some(w => POINTING.has(w)))
    if (leads.length && ownContent(leads.map(b => b.text).join('\n'), block.text)) block.own = true
    else if (leads.length) block.cue = 'long block next to an instruction'
  })
  const pieces = []
  if (stackOn('segmaterial')) joinCode(blocks)
  for (const block of blocks) {
    if (block.cue) { pieces.push({text: block.cue === 'quotation' ? unquote(block.text) : block.text, attachment: true, cue: block.cue}); continue }
    if (block.own) { pieces.push(...ownPieces(block.text)); continue }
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
  // ownlists: a colon inside a quotation ("a guide on “Day 5: Enjoy …”") introduces nothing
  const masked = stackOn('ownlists') ? maskQuotes(text) : text
  const colon = stackOn('segmaterial') ? colonIn(masked, true) : /:(?=\s|$)/u.exec(masked)
  if (!colon) return [sentencesOf(text).map(s => ({text: s}))]
  const before = text.slice(0, colon.index), after = text.slice(colon.index + 1).trim()
  // Only the last sentence before the colon introduces what follows.
  const earlier = sentencesOf(before), lead = earlier.at(-1) ?? ''
  const leadWords = wordsIn(lead), afterWords = wordsIn(after)
  const forward = leadWords.some(w => FORWARD.has(w)) || EXAMPLE_LEAD.test(lead)
  // segmaterial: a lead that asks to comply ("follow these guidelines:") introduces rules to read, not material
  if (stackOn('segmaterial') && leadWords.some(w => COMPLY.has(w))) return [sentencesOf(text).map(s => ({text: s}))]
  const long = after.includes('\n') || sentencesOf(after).length > 1 || quotedWhole(after) || afterWords.length >= LONG
  if (!after || !leadWords.length || !afterWords.length || !(forward || long) || leadWords.length > SHORT && !forward) {
    return [sentencesOf(text).map(s => ({text: s}))]
  }
  if (ownContent(earlier.slice(-3).join(' '), after)) return [earlier.map(s => ({text: s})), ownPieces(after)]
  return [earlier.map(s => ({text: s})), [{text: quotedWhole(after) ? unquote(after) : after, attachment: true, cue: 'colon'}]]
}


// ---- the user's own content (switch ownlists, 2026-12-11; form.md settled case 39). Text the user writes to say what
// they want (a numbered list of instructions, rules for the assistant, a specification) is the user's own content: each
// item or rule is read as a piece of its own. Text given to be processed (to improve, translate, summarise, check, or
// quoted or pasted) is material and stays one attachment (settled cases 8 and 25). The cues are layout, function words
// and common verbs, never nouns:
//   material: the lead (the words before the colon or the line that points forward) holds a verb that works on a given
//     text (PROCESS: "improve", "translate", "summarize", "check", "rewrite", "what does this mean") and does not say
//     "as follows"; or the lead asks a question with a question word ("which of these …:"); or the block is quoted,
//     fenced or code;
//   own content: otherwise, when at least half of the block's items (list items with their markers dropped, lines,
//     sentences) speak to the assistant: an imperative (the first word a verb used mostly as a verb, or a verb before a
//     determiner or a particle: "Center the …"), a rule ("You are …", "Your …", "Always …", "Never …", "Only …",
//     "Don't …", "No …", a sentence with "must", "should" or "shall"), or a question;
//   a list whose items are only noun phrases ("1. Apples 2. Pears") is no goal of its own: it stays one attachment, a
//     theme of the request before the colon.
const PROCESS = new Set([...EDIT, 'clean', 'tidy', 'choose', 'pick', 'select', 'review', 'evaluate', 'assess', 'grade', 'classify', 'categorize', 'categorise', 'extract', 'convert',
  'reformat', 'interpret', 'mean', 'critique', 'debug', 'refactor', 'optimize', 'optimise', 'respond', 'reply', 'compare', 'parse',
  'transcribe', 'transform', 'restate', 'grammar-check'])
const WH = new Set(['what', 'which', 'who', 'whom', 'whose', 'why', 'how', 'where', 'when', 'whether'])
const ITEM_OPENERS = new Set(['please', 'also', 'then', 'and', 'now', 'just', 'kindly', 'first', 'next', 'finally', 'lastly',
  'additionally', 'so', 'but', 'or', 'pls', 'plz', 'firstly', 'secondly', 'thirdly'])
const RULE_OPENERS = new Set(['always', 'never', 'only', 'let'])
// "you"/"your" with a present or future verb is a rule to the assistant ("You are a tutor", "Your role is to …", "You will
// answer …"); in the past it is a story ("Your right-hand man was …")
const HEARER = new Set(['you', 'your', 'yourself'])
const NOW_VERBS = new Set(['are', 'is', 'will', "'ll", "'re", 'can', 'need', 'have', 'should', 'must', 'shall', 'may'])
const PAST_VERBS = new Set(['was', 'were', 'had', 'did'])
const TITLE_SMALL = new Set(['and', 'the', 'for', 'with', 'from', 'nor', 'but', 'into', 'onto', 'over', 'than', 'via'])
const RULE_MODALS = new Set(['must', 'should', 'shall'])
// what may follow an imperative verb: a determiner, a pronoun, a particle or a linking word
const AFTER_VERB = new Set(['the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their',
  'it', 'them', 'me', 'us', 'him', 'all', 'every', 'each', 'some', 'any', 'no', 'more', 'less', 'up', 'out', 'down', 'off',
  'in', 'on', 'to', 'with', 'for', 'about', 'into', 'over', 'back', 'away', 'as', 'at', 'from', 'what', 'how', 'why', 'if', 'whether', 'only', 'not'])
const LIST_MARK = /^\s*(?:[-*•–]|\(?\d{1,2}[.)]|\(?[a-zA-Z][)]|[a-z][.])\s+/u
// The sentences of the lead that may say what the block is: its last sentence, and those that point forward ("what does
// it mean the following message? they can …? I hope …"). A lead before a colon inside a block is its last three sentences.
const POINTS_ON = new Set(['following', 'follows', 'below', 'this', 'these', 'here', 'above'])
const leadSentences = lead => { const ss = sentencesOf(lead); return ss.filter((x, i) => i === ss.length - 1 || wordsIn(x).some(w => POINTS_ON.has(w))) }
/** The lead points at material to work on: a verb of processing (not "as follows"), "make" with a degree ("make it
 * shorter and more effective"), a text presented ("here is", "below is"), "of" + a pointing word, or a question word. */
const materialLead = lead => leadSentences(lead).some(materialSentence)
function materialSentence(lead) {
  const words = wordsIn(lead)
  if (words.includes('follows') || words.some(w => COMPLY.has(w))) return false
  if (words.some(w => PROCESS.has(w) || PROCESS.has(verbBase(w).lemma))) return true
  if (words.some(w => verbBase(w).lemma === 'make') && words.some(w => DEGREE.has(w))) return true
  if (keepsAs(words)) return true
  // "based on this/these …": the text is a source to work from
  if (/\bbased?\s+(?:up)?on\s+(?:the\s+following|this|these|that|those)\b/iu.test(lead)) return true
  // a lead in another language ("oversett til norsk:", "请协助修改英文文法:") says what to do with the text after it
  if (foreign(lead)) return true
  // a lead that ends with a linking word ("along the lines of:", "like:"): the block is its object, an example
  if (['of', 'like', 'as'].includes(words.at(-1))) return true
  if (words.includes('here') || words.includes('re') || /\b(?:below|above)\s+(?:is|are)\b/iu.test(lead)) return true
  // a text the speaker got or hands over: "I am getting this error", "I received the following", "I will give you …"
  const speaker = words.some(w => w === 'i' || w === 'we')
  if (speaker && words.some(w => POINTS_ON.has(w)) && words.some(w => GOT.has(verbBase(w).lemma))) return true
  if (speaker && words.some((w, k) => HAND.has(verbBase(w).lemma) && words[k + 1] === 'you')) return true
  // the pointing words as the complement of a noun ("a summary of the following", "the meaning of these"): the text is
  // what that noun is made from; not after a quantifier ("all of the following", "one of these")
  const of = /([\p{L}\d]+)\s+of\s+(?:the\s+following|this|these|that|those)\b/iu.exec(lead)
  if (of && !QUANT.has(of[1].toLowerCase()) && !/^\d+$/u.test(of[1])) return true
  // the pointing words as the object of a verb that writes out ("write in code the following article", "write this
  // as a poem"): the text is handed over to be written out again; not through a linking word ("with the following
  // plot") and not "make" ("make these changes")
  const at = words.findIndex(w => POINTS_ON.has(w) && w !== 'follows' && w !== 'here')
  if (at > 0 && !LINKING_BEFORE.has(words[at - 1]) && !(words[at - 1] === 'the' && LINKING_BEFORE.has(words[at - 2])) &&
    words.slice(0, at).some(w => CREATE.has(w) && w !== 'make' && w !== 'plan')) return true
  const first = words.find(w => !ITEM_OPENERS.has(w))
  return WH.has(first)
}
const DEGREE = new Set(['more', 'less', 'better', 'worse'])
// "make this concise", "keep it casual": a verb of making or keeping, a pointing word, a describing word (mostly an
// adjective in the lexicon): the text pointed at is to be edited
const keepsAs = words => words.some((w, k) => ['make', 'keep', 'get', 'turn'].includes(verbBase(w).lemma) && ['this', 'these', 'it', 'that'].includes(words[k + 1]) &&
  words[k + 2] && (usageOf(words[k + 2]).adjective ?? 0) > (usageOf(words[k + 2]).noun ?? 0))
/** A lead with words but few English ones (a lexicon lemma, a grammar word or a regular form of one). */
function foreign(lead) {
  const last = sentencesOf(lead).at(-1) ?? lead
  if (!/\S/u.test(last)) return false
  const words = wordsOf(last).map(w => w.text.toLowerCase()).filter(w => /\p{L}/u.test(w))
  if (!words.length) return /[^\p{P}\p{S}\s\d]/u.test(last)
  const known = words.filter(w => /^[a-z'’-]+$/u.test(w) && (knownLemma(w) || grammarWord(w) || verbBase(w).verified || nounBase(w).verified))
  return known.length < words.length * 0.5
}
const QUANT = new Set(['all', 'one', 'each', 'any', 'some', 'none', 'both', 'either', 'neither', 'most', 'many', 'several', 'few',
  'two', 'three', 'four', 'five', 'every', 'much', 'more', 'less', 'least'])
/** A lead that asks to edit the text that follows ("rewrite", "improve", "make it shorter"): the rest of the message,
 * lists and rules included, belongs to that text. */
const editLead = lead => leadSentences(lead).some(x => { const w = wordsIn(x); return !w.includes('follows') && (w.some(v => EDIT.has(v) || EDIT.has(verbBase(v).lemma)) || w.some(v => verbBase(v).lemma === 'make') && w.some(v => DEGREE.has(v))) })
// A message that opens by giving the assistant a role ("You are a …", "Act as …", "I want you to act as …") is a
// system prompt: what it says after a colon is its rules (settled case 8)
const ROLE = /^\s*(?:you\s+are|you're|act\s+as|act\s+like|pretend\s+(?:to\s+be|you\s+are)|i\s+want\s+you\s+to\s+(?:act|be|play|pretend)|you\s+will\s+(?:be|act|play))\b/iu
let roleGiven = false
const LINKING_BEFORE = new Set(['with', 'about', 'on', 'for', 'using', 'from', 'by', 'like', 'in', 'of', 'to', 'into'])
// A lead whose verb makes something new ("write a story with this plot:", "create an image of …:"): what follows says
// what to make, the user's own specification, also when it is said in statements
const CREATE = new Set(['write', 'create', 'generate', 'design', 'draw', 'make', 'compose', 'build', 'produce', 'develop', 'imagine',
  'paint', 'render', 'craft', 'invent', 'draft', 'plan', 'code', 'program', 'implement'])
const GOT = new Set(['get', 'receive', 'see', 'find', 'read', 'hear', 'encounter', 'copy', 'paste'])
const HAND = new Set(['give', 'send', 'show', 'paste', 'share', 'forward'])
/** The text with the inside of each quotation blanked (same length), so that marks inside quotes are not seen. */
const maskQuotes = text => text.replace(/“[^”]*”|‘[^’\n]*’|"[^"\n]*"/gu, m => m[0] + m.slice(1, -1).replace(/[^\n]/gu, ' ') + m.at(-1))
let afterMaterial = false
/** An item that speaks to the assistant: an imperative, a rule, or a question. */
export function directive(item) {
  const t = item.trim()
  // an item of the user's own text opens with a word (not "/imagine", "--ar", "[1] =")
  if (!/^\p{L}/u.test(t)) return false
  if (/\?["”’)\]]*\s*$/u.test(t)) return true
  // a label before a colon ("Alert Text: By clicking …", "Tone: friendly"): the words after it decide
  const label = /^[^:\n]{1,30}:\s+(?=\S)/u.exec(t)
  if (label && wordsIn(label[0]).length <= 3 && !/^\s*(?:always|never|only|please|do|don't)\b/iu.test(t)) return directive(t.slice(label[0].length))
  // a title: every word of three letters or more capitalised ("Print and Print Preview", "Save and Save As")
  // (two capitalised words or more after the first: "Answer in English" stays an instruction)
  const long = (t.match(/\p{L}[\p{L}'’-]{2,}/gu) ?? []).filter(w => !TITLE_SMALL.has(w)), caps = (t.match(/\p{L}[\p{L}'’-]+/gu) ?? []).slice(1).filter(w => /^\p{Lu}/u.test(w))
  if (long.length >= 2 && caps.length >= 2 && long.every(w => /^\p{Lu}/u.test(w)) && !/[.!]\s*$/u.test(t)) return false
  const all = wordsIn(maskQuotes(t).replace(/[“”"]/gu, ' ')), at = all.findIndex(w => !ITEM_OPENERS.has(w) && !(/ly$/u.test(w) && !isVerbLemma(w) && w.length > 4))
  if (at < 0) return false
  const words = all.slice(at), [w0, w1] = words
  if (RULE_OPENERS.has(w0)) return true
  if (HEARER.has(w0) && words.some(w => NOW_VERBS.has(w)) && !words.some(w => PAST_VERBS.has(w))) return true
  if (w0 === 'no' && words.length >= 2) return true
  if (w0 === 'do' && (w1 === "n't" || w1 === 'not')) return true
  if (words.some(w => RULE_MODALS.has(w))) return true
  if (isVerbLemma(w0)) {
    const u = usageOf(w0)
    if (!u.noun || (u.verb ?? 0) >= u.noun * 0.5) return true
    if (AFTER_VERB.has(w1)) return true
  }
  return false
}
/** The items of a block: its lines with list markers dropped, a line's inline numbered items ("1. … 2. … 3. …") cut
 * apart (the callers take the sentences of each). */
function itemsOf(text) {
  return text.split('\n').filter(l => l.trim()).flatMap(line => {
    // inline numbered items: "1. Be kind 2. Don't …": markers numbered one after another
    const marks = [...line.matchAll(/(?:^|\s)(\d{1,2})[.)]\s+(?=\S)/gu)]
    if (!(marks.length >= 2 && Number(marks[1][1]) === Number(marks[0][1]) + 1)) { line = line.replace(LIST_MARK, ''); marks.length = 0; marks.push(...line.matchAll(/(?:^|\s)(\d{1,2})[.)]\s+(?=\S)/gu)) }
    const run = []
    for (const m of marks) if (!run.length ? true : Number(m[1]) === Number(run.at(-1)[1]) + 1) run.push(m)
    const parts = run.length >= 2 ? [line.slice(0, run[0].index), ...run.map((m, k) => line.slice(m.index + m[0].length, run[k + 1]?.index ?? line.length))] : [line]
    return parts.filter(p => p.trim()).map(p => p.trim())
  })
}
/** The user's own content after a lead (switch ownlists): see above. SOP_GOAL_OWNLISTS_TRACE=1 prints each decision
 * and its reason on stderr (for reading the cutter's choices). */
function ownContent(lead, block) {
  const reason = ownReason(lead, block)
  if (process.env.SOP_GOAL_OWNLISTS_TRACE && reason !== 'off') console.error(`ownlists: ${reason} | ${JSON.stringify((lead ?? '').slice(-60))} | ${JSON.stringify(block.slice(0, 60))}`)
  return reason === 'own'
}
function ownReason(lead, block) {
  if (!stackOn('ownlists') || !block?.trim()) return 'off'
  if (afterMaterial) return 'after material'
  if (materialLead(lead ?? '')) return 'material lead'
  if (/```/u.test(block) || looksLikeCode(block) || codeBlock(block) || quotedWhole(block)) return 'code or quoted'
  // a block that opens with a quotation that runs past its first sentence is quoted text ("… that we say: “Hello
  // everyone! For …"); a quoted word ('"true" means …') is not
  const q = /^\s*(["“‘])/u.exec(block)
  if (q) {
    const close = block.indexOf({'"': '"', '“': '”', '‘': '’'}[q[1]], q[0].length)
    if (close < 0 || sentencesOf(block.slice(q[0].length, close)).length > 1 || block.slice(q[0].length, close).includes('\n')) return 'opens quoted'
  }
  // a quotation opened in the lead and not closed there: the block is inside it
  const lastLine = (lead ?? '').split('\n').at(-1)
  if ((lastLine.match(/“/gu) ?? []).length > (lastLine.match(/”/gu) ?? []).length || (lastLine.match(/"/gu) ?? []).length % 2) return 'open quotation'
  const own = ownPart(block).own
  // a script: a speaker's label that comes back ("Vegeta: …" … "Vegeta: …")
  const speakers = own.split('\n').map(l => /^\s*([^\s:]+(?:\s[^\s:]+){0,2})\s*:\s*\S/u.exec(l)?.[1]).filter(Boolean)
  if (speakers.length >= 2 && new Set(speakers).size < speakers.length) return 'script'
  const items = itemsOf(own).flatMap(sentencesOf)
  if (!items.length || items.every(i => /^\s*["“'‘]/u.test(i))) return 'quoted items'
  // one sentence after a lead stays with it ("Can you solve this clue: …?"): only lists and rules are read apart
  if (items.length < 2) return 'one item'
  // a story told in the past ("was", "were", "had" in a third of the sentences or more) is no list of rules
  if (items.filter(i => wordsIn(i).some(w => PAST_VERBS.has(w))).length >= items.length / 3) return 'past narrative'
  // the items that speak to the assistant or state the user's own situation ("I have one plug …")
  const strong = items.filter(i => directive(i) || firstPerson(i)).length
  if (strong >= 1 && strong >= items.length * 0.5) return 'own'
  // after a role given to the assistant or a lead that makes something new, statements count too
  // (when the lead points at the block, only through a linking word: "with the following plot", "about this"; "write
  // in code the following article" hands the article over)
  const create = leadSentences(lead ?? '').some(x => {
    const w = wordsIn(x).filter(v => !ITEM_OPENERS.has(v)), at = w.findIndex(v => POINTS_ON.has(v) && v !== 'follows')
    const pointsThrough = at < 0 || LINKING_BEFORE.has(w[at - 1]) || w[at - 1] === 'the' && LINKING_BEFORE.has(w[at - 2])
    return pointsThrough && (CREATE.has(w[0]) || w.some((v, k) => CREATE.has(v) && ['you', 'to', 'can', 'could', 'would', 'will', 'please'].includes(w[k - 1])))
  })
  const weak = items.filter(clause).length
  if ((roleGiven || create) && (strong >= 1 || create) && weak >= items.length * 0.5) return 'own'
  return `directive ${strong} of ${items.length}${roleGiven ? ', role' : ''}${create ? ', create' : ''}`
}
/** A block that opens inside brackets the user did not close in it ("… 4. The name is Dan ] Hello"): the own part ends
 * at the bracket, what follows is cut as plain text. */
function ownPart(block) {
  let depth = 0
  for (let i = 0; i < block.length; i++) {
    if (block[i] === '[') depth++
    else if (block[i] === ']' && --depth < 0) return {own: block.slice(0, i), rest: block.slice(i + 1)}
  }
  return {own: block, rest: ''}
}
const FINITE = new Set(['is', 'are', 'was', 'were', 'am', 'has', 'have', 'had', 'will', 'would', 'can', 'could', 'may', 'might',
  'must', 'should', 'shall', 'does', 'did', 'do', "n't", 'cannot', "'re", "'m", "'ll", "'ve"])
/** An item that is a clause (a request, a rule or a statement), not only a noun phrase ("olive oil", "Apples"). */
const clause = item => directive(item) || wordsIn(maskQuotes(item)).some(w => FINITE.has(w))
const FIRST = new Set(['i', 'my', 'me', 'we', 'our', 'us', 'mine', 'myself'])
/** An item in which the speaker states their own situation or wish ("I have one plug", "My budget is 500"). */
const firstPerson = item => /^\p{L}/u.test(item.trim()) && wordsIn(maskQuotes(item)).some(w => FIRST.has(w))
/** The pieces of the user's own content: each item, list markers dropped, read as the user's text; a run of items that
 * are only noun phrases stays one attachment (a theme of the request, not goals of its own). */
function ownPieces(block) {
  const {own, rest} = ownPart(block)
  const out = []
  let things = []
  const flush = () => { if (things.length) out.push({text: things.join('\n'), attachment: true, cue: 'list'}); things = [] }
  for (const item of itemsOf(own).flatMap(sentencesOf)) {
    if (!clause(item)) { things.push(item); continue }
    flush()
    out.push(...colonPieces(item).map(p => p.attachment ? p : {...p, own: true}))
  }
  flush()
  // the words right after the closing bracket, on its line, are the message itself, not a heading
  const after = blockPieces(rest).map((p, k) => k === 0 && !p.attachment && /^[ \t]*\S/u.test(rest) ? {...p, own: true} : p)
  return [...out, ...after]
}
