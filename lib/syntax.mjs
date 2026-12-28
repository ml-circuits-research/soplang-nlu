// The syntax contract: parse, check and write circuits of the `syntax` schema.
// Self-contained: it reads only schemas/syntax/schema.sop of this package, checked through the generic
// checker of lib/schema.mjs (which reads schemas/core/schema.sop). No knowledge repository.
import {readFileSync} from 'node:fs'
import {checkCircuit, loadSchema} from './schema.mjs'
import {readerInput, wordsOf} from './reader-input.mjs'
export {readerInput, wordsOf}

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
