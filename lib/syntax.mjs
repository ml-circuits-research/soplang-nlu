// The syntax contract: parse, check and write circuits of the `syntax` schema.
// Self-contained: it reads only schemas/syntax/schema.sop of this package. No knowledge
// repository, no other schema.
import {readFileSync} from 'node:fs'

const WORD = /[0-9]{4}-[0-9]{2}-[0-9]{2}(?![\p{L}\p{M}\p{N}_])|[0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?(?![\p{L}\p{M}\p{N}_])|[+-]?(?:[0-9]+\.[0-9]+|\.[0-9]+)(?![\p{L}\p{M}\p{N}_])|[\p{L}\p{M}\p{N}_]+(?:['’][\p{L}\p{M}\p{N}_]+)*|[^\s]/gu
const CLITIC = /(?:n[’']t|[’'](?:s|d|m|re|ve|ll))$/iu
// Punctuation marks are not words: no value covers them.
const MARK = /^[.,;:!?()[\]{}"'“”‘’«»—–\-…/\\]+$/u

/**
 * How a contraction is cut. Both ways cut "can't" in two words with the same places in the text.
 *   'split'  — the letters as they stand, as in the Penn Treebank: "ca" + "n't", "it" + "'s", "I" + "'m";
 *   'expand' — the full words the contraction stands for: "can" + "not", "it" + "is", "I" + "am".
 * This constant is the default of every function below that takes `{contractions}`.
 */
export const CONTRACTIONS = 'split'

// The full words of the contractions. These lists name function words only: auxiliaries and pronouns.
// "n't" is "not" after an auxiliary; three auxiliaries lose letters in front of it.
const BEFORE_NOT = new Map([['ca', 'can'], ['wo', 'will'], ['sha', 'shall'],
  ...['do', 'does', 'did', 'is', 'are', 'was', 'were', 'have', 'has', 'had', 'would', 'could', 'should', 'must', 'need', 'might', 'may', 'dare', 'ought'].map(word => [word, word])])
// "'m", "'re", "'ve", "'ll" have one reading each.
const ONE_READING = new Map([['m', 'am'], ['re', 'are'], ['ve', 'have'], ['ll', 'will']])
// "'s" is "is" or "has" after these words, which take no possessive "'s"; after any other word (a noun,
// a name, "someone") it may be the possessive, so it stays "'s". "'d" is "would", "had" or "did" after these
// words and after the personal pronouns; after any other word ("RSVP'd") it stays "'d".
const ASKING = ['what', 'who', 'where', 'how', 'when', 'why']
const SUBJECTS = ['i', 'you', 'he', 'she', 'it', 'we', 'they']
const BEFORE_IS = new Set(['it', 'that', 'this', 'he', 'she', 'there', 'here', ...ASKING, 'everything', 'something', 'nothing', 'anything', 'whatever', 'whoever'])
const BEFORE_WOULD = new Set([...BEFORE_IS, ...SUBJECTS])
const AFTER_HAS = new Set(['been', 'got'])               // "it's been", "he's got"
const AFTER_HAD = new Set(['better', 'been', 'got'])     // "you'd better", "I'd been"

/**
 * The full words of a contraction cut as `stem` + `clitic` ("ca" + "n't"), given the word that follows it.
 * @returns [stem, clitic] as full words; null when the pieces stay as they are (a possessive "'s");
 *   [] when the contraction is no macro at all and stays one word ("ain't").
 * Case: letters that are restored are capitals when the letters they stand for are all capitals
 * ("CAN'T" is "CAN" + "NOT", "I'M" is "I" + "AM"), and a stem keeps its first capital ("Won't" is "Will" + "not").
 */
function fullWords(stem, clitic, next) {
  const host = stem.toLowerCase(), letters = clitic.replace(/[’']/u, '').toLowerCase(), after = next?.toLowerCase()
  const capitals = model => !/\p{Ll}/u.test(model) && /\p{Lu}/u.test(model)
  const like = (word, model) => capitals(model) ? word.toUpperCase() : /^\p{Lu}/u.test(model) ? word[0].toUpperCase() + word.slice(1) : word
  const second = word => [stem, capitals(clitic) ? word.toUpperCase() : word]
  if (letters === 'nt') {
    const full = BEFORE_NOT.get(host)
    return !full ? [] : [full === host ? stem : like(full, stem), second('not')[1]]
  }
  if (ONE_READING.has(letters)) return second(ONE_READING.get(letters))
  if (letters === 's') return host === 'let' ? second('us') : BEFORE_IS.has(host) ? second(AFTER_HAS.has(after) ? 'has' : 'is') : null
  if (!BEFORE_WOULD.has(host)) return null
  return second(AFTER_HAD.has(after) ? 'had' : ASKING.includes(host) && SUBJECTS.includes(after) ? 'did' : 'would')
}

/**
 * The words of a text, in order: [{text, start, end}]. Punctuation marks are left out.
 * A contraction is two words. With `contractions: 'expand'` they are its full words: each keeps the place
 * of its own letters in the text ("can't" at 2-7: "can" at 2-4, "not" at 4-7), and a word whose text is
 * not the letters at its place carries `expanded: true`. So `text.slice(word.start, word.end)` is always
 * what the message says, and `word.text` is the word that is meant.
 */
export function wordsOf(text, {contractions = CONTRACTIONS} = {}) {
  const pieces = [...text.matchAll(WORD)].filter(match => !MARK.test(match[0]))
  const words = []
  pieces.forEach((match, at) => {
    const surface = match[0], start = match.index, end = start + surface.length
    const cut = CLITIC.exec(surface)
    const full = cut?.index > 0 && contractions === 'expand' ? fullWords(surface.slice(0, cut.index), surface.slice(cut.index), pieces[at + 1]?.[0]) : null
    if (!(cut?.index > 0) || full?.length === 0) { words.push({text: surface, start, end}); return }
    const middle = start + cut.index
    for (const [from, to, word] of [[start, middle, full?.[0]], [middle, end, full?.[1]]]) {
      const letters = text.slice(from, to)
      words.push(word === undefined || word === letters ? {text: letters, start: from, end: to} : {text: word, start: from, end: to, expanded: true})
    }
  })
  return words
}

// The words of a quoted value. A value may be a clitic by itself ("'s", "'re"), which in a
// message only ever follows a word.
const LONE_CLITIC = /^[’'](?:s|d|m|re|ve|ll)$/iu
function wordsOfValue(surface, options) {
  const parts = []
  for (const piece of String(surface).trim().split(/\s+/u)) {
    if (LONE_CLITIC.test(piece)) parts.push(piece)
    else parts.push(...wordsOf(piece, options).map(word => word.text))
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
 * Alignment: a quoted value covers one word or a run of adjacent words. Values claim
 * occurrences in the order the circuit is written; each takes the earliest occurrence whose
 * words are all still free. Every word of the message must be covered exactly once.
 * @param options {contractions}: how the message and the values are cut into words (see CONTRACTIONS)
 * @returns {valid, findings: [{code, ...}], placements: [{wire, key, first, last}], words}
 */
export function validateSyntax(text, sop, options) {
  const findings = [], placements = []
  const words = wordsOf(text, options)
  const fail = () => ({valid: false, findings, placements, words: words.length})
  let wires
  try { wires = parseCircuit(sop) } catch (error) { findings.push({code: 'not-a-circuit', message: error.message}); return fail() }
  if (!wires.length) { findings.push({code: 'empty-circuit'}); return fail() }
  const byId = new Map()
  for (const wire of wires) {
    if (byId.has(wire.id)) findings.push({code: 'duplicate-id', wire: wire.id})
    byId.set(wire.id, wire)
  }
  for (const wire of wires) {
    const keys = schema[wire.type]
    if (!keys) { findings.push({code: 'unknown-type', wire: wire.id, type: wire.type}); continue }
    const seen = new Map()
    for (const [key, raw] of wire.slots) {
      const slot = keys[key]
      if (!slot) { findings.push({code: 'unknown-key', wire: wire.id, key}); continue }
      seen.set(key, (seen.get(key) ?? 0) + 1)
      if (seen.get(key) > 1 && !slot.many) findings.push({code: 'repeated-key', wire: wire.id, key})
      if (slot.kind === 'enum') { if (!slot.options.includes(raw)) findings.push({code: 'unknown-value', wire: wire.id, key, value: raw}) }
      else if (slot.kind === 'ref') {
        const target = raw.startsWith('$') ? byId.get(raw.slice(1)) : null
        if (!target) findings.push({code: 'missing-wire', wire: wire.id, key, value: raw})
        else if (!slot.targets.includes(target.type)) findings.push({code: 'wrong-wire-type', wire: wire.id, key, value: raw})
        else if (target === wire) findings.push({code: 'refers-to-itself', wire: wire.id, key})
      } else if (!raw.startsWith('"')) findings.push({code: 'expected-quoted-words', wire: wire.id, key, value: raw})
    }
    for (const [key, slot] of Object.entries(keys)) if (slot.required && !seen.has(key)) findings.push({code: 'missing-key', wire: wire.id, key})
    const has = key => seen.has(key)
    const value = key => wire.slots.find(slot => slot[0] === key)?.[1]
    if (wire.type === 'syntax.clause') {
      if (value('form') === 'fragment' && has('verb')) findings.push({code: 'fragment-with-verb', wire: wire.id})
      if (has('form') && value('form') !== 'fragment' && !has('verb')) findings.push({code: 'clause-without-verb', wire: wire.id})
      if (has('ellipsis') && value('form') !== 'fragment') findings.push({code: 'ellipsis-outside-fragment', wire: wire.id})
      if (has('ellipsis') && !byId.get(value('ellipsis').slice(1))?.slots.some(slot => slot[0] === 'verb')) findings.push({code: 'ellipsis-of-a-clause-without-verb', wire: wire.id})
    }
    if (wire.type === 'syntax.coordination') {
      const members = wire.slots.filter(slot => slot[0] === 'conjunct').map(slot => slot[1])
      if (members.length < 2 || new Set(members).size !== members.length) findings.push({code: 'coordination-needs-two-conjuncts', wire: wire.id})
      if (new Set(members.map(member => byId.get(member.slice(1))?.type)).size > 1) findings.push({code: 'mixed-conjuncts', wire: wire.id})
    }
  }
  if (!wires.some(wire => wire.type === 'syntax.clause')) findings.push({code: 'no-clause'})
  // alignment, in the order the circuit is written
  const taken = new Array(words.length).fill(false)
  for (const wire of wires) for (const [key, raw] of wire.slots) {
    if (!raw.startsWith('"') || schema[wire.type]?.[key]?.kind !== 'string') continue
    let surface
    try { surface = JSON.parse(raw) } catch { findings.push({code: 'bad-quote', wire: wire.id, key}); continue }
    const wanted = wordsOfValue(surface, options)
    if (!wanted.length) { findings.push({code: 'value-without-words', wire: wire.id, key, value: surface}); continue }
    let at = -1
    for (let start = 0; start + wanted.length <= words.length && at < 0; start++) {
      if (wanted.every((word, k) => !taken[start + k] && words[start + k].text === word)) at = start
    }
    if (at < 0) { findings.push({code: 'words-not-in-message', wire: wire.id, key, value: surface}); continue }
    for (let k = 0; k < wanted.length; k++) taken[at + k] = true
    placements.push({wire: wire.id, key, first: at, last: at + wanted.length - 1})
  }
  const uncovered = words.filter((_, index) => !taken[index]).map(word => word.text)
  if (uncovered.length) findings.push({code: 'uncovered-words', words: uncovered})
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
 * A value is written as the message has it, from its first word to its last; when one of its words is
 * the full word of a contraction (`expanded`), the value is its words with one space between them.
 */
export function writeCircuit(text, wires, options) {
  const words = wordsOf(text, options)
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
  const quote = slot => JSON.stringify(words.slice(slot.span[0], slot.span[1] + 1).some(word => word.expanded) ? sequence(slot).join(' ')
    : text.slice(words[slot.span[0]].start, words[slot.span[1]].end))
  const sop = ordered.map(wire => {
    const atoms = wire.slots.filter(slot => slot.value !== undefined).map(slot => `${slot.key}=${slot.value}`)
    const quoted = wire.slots.filter(slot => slot.span).sort((a, b) => a.span[0] - b.span[0]).map(slot => `${slot.key}=${quote(slot)}`)
    const refs = wire.slots.filter(slot => slot.ref !== undefined).map(slot => `${slot.key}=$${slot.ref}`)
    return [`@${wire.id} ${wire.type}`, ...atoms, ...quoted, ...refs].join(' ')
  }).join('\n')
  if (crossing && validateSyntax(text, sop, options).findings.some(finding => ['words-not-in-message', 'uncovered-words'].includes(finding.code)))
    throw new Error('Repeated words cross between wires: no order of the wires aligns them (' + crossing.join(', ') + ')')
  return sop
}

/**
 * What a circuit says, with wire names set aside: equal for two circuits that place every
 * word alike and tie the same wires. null for an invalid circuit.
 */
export function coreOf(text, sop, options) {
  const check = validateSyntax(text, sop, options)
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
