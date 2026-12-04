// The semantic-goal contract: parse, check and compare goal circuits (docs/semantic-goal/README.md).
// A goal circuit holds one goal wire, the syntax wires of its clause (the own part), the syntax wires copied from
// other clauses of the session (the copied part) and anaphora wires. Every check here needs no language model.
import {readFileSync} from 'node:fs'
import {readSchema, readerInput, schema as syntaxSchema, validateSyntax, wordsOf} from './syntax.mjs'

export const goalSchema = {...syntaxSchema,
  ...readSchema(readFileSync(new URL('../schemas/semantic-goal/schema.sop', import.meta.url), 'utf8'))}
export const GOAL_KINDS = ['info', 'constraint', 'material', 'query', 'task']
const ANAPHORA = 'semantic-goal.anaphora'
export const isGoalType = type => GOAL_KINDS.some(kind => type === 'semantic-goal.' + kind)

// Third-person pronouns and demonstratives: as the head of a nominal they need an antecedent (No free reference).
export const THIRD_PERSON = new Set(['he', 'him', 'his', 'himself', 'she', 'her', 'hers', 'herself', 'it', 'its', 'itself',
  'they', 'them', 'their', 'theirs', 'themselves', 'this', 'that', 'these', 'those'])
// Number from function words only (Agreement): determiners, pronouns and cardinal numbers.
const SINGULAR = new Set(['a', 'an', 'this', 'that', 'each', 'every', 'another', 'one', '1', 'he', 'him', 'she', 'her', 'it'])
const PLURAL = new Set(['these', 'those', 'many', 'several', 'few', 'both', 'they', 'them', 'we', 'us', 'two', 'three', 'four',
  'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'twenty', 'thirty', 'forty', 'fifty', 'hundred', 'thousand'])
// Interjections that only address the listener; used to recognise a listener-only part when no syntax is given.
const INTERJECTION = new Set(['thanks', 'thank', 'you', 'hi', 'hello', 'hey', 'bye', 'goodbye', 'please', 'ok', 'okay', 'cheers', 'sorry'])
const CONJUNCTION = new Set(['and', 'or', 'but', 'then'])

/** One wire per line: [{id, type, slots: [[key, raw]]}]. Like parseCircuit of lib/syntax.mjs, but a type may hold "-". */
export function parseGoalCircuit(sop) {
  return sop.split('\n').filter(line => line.trim()).map((line, number) => {
    const head = /^@([A-Za-z0-9_.-]+)\s+([a-z][a-z.-]*)(?=\s|$)/u.exec(line)
    if (!head) throw new SyntaxError(`Line ${number + 1} is not a wire: ${line.slice(0, 40)}`)
    const rest = line.slice(head[0].length)
    const slots = [...rest.matchAll(/\s+([a-z_]+)=("(?:[^"\\]|\\.)*"|[^\s"]+)/gu)]
    if (slots.reduce((sum, match) => sum + match[0].length, 0) !== rest.trimEnd().length) throw new SyntaxError(`Line ${number + 1} has text that is no key=value pair`)
    return {id: head[1], type: head[2], slots: slots.map(match => [match[1], match[2]])}
  })
}

export const refsOf = (wire, key) => wire.slots.filter(([k, raw]) => raw.startsWith('$') && (!key || k === key)).map(([, raw]) => raw.slice(1))
export const valuesOf = wire => wire.slots.filter(([, raw]) => raw.startsWith('"')).map(([key, raw]) => [key, JSON.parse(raw)])
// The words of a value, as validateSyntax of lib/syntax.mjs splits it: a clitic written alone ("'s", "’re") is one word.
const LONE_CLITIC = /^[’'](?:s|d|m|re|ve|ll)$/iu
const wordsOfValue = surface => String(surface).trim().split(/\s+/u)
  .flatMap(piece => LONE_CLITIC.test(piece) ? [piece] : wordsOf(piece).map(word => word.text))

/** The ids of the syntax wires reached from the roots: through the references of the wires reached, and every
 * relation whose `from` is reached (a relation belongs to the part of its `from` wire). */
export function closure(wires, roots) {
  const byId = new Map(wires.map(wire => [wire.id, wire])), reached = new Set()
  const queue = [...roots]
  while (queue.length) {
    const id = queue.pop()
    const wire = byId.get(id)
    if (!wire || reached.has(id) || !wire.type.startsWith('syntax.')) continue
    reached.add(id)
    queue.push(...refsOf(wire))
    for (const other of wires) if (other.type === 'syntax.relation' && refsOf(other, 'from').includes(id)) queue.push(other.id)
  }
  return reached
}

/** The parts of a goal circuit: {goals, own, copied, anaphora: [{wire, own}]}. own and copied are sets of ids. */
export function partsOfGoal(wires) {
  const goals = wires.filter(wire => isGoalType(wire.type))
  const goal = goals[0]
  const own = closure(wires, goal ? refsOf(goal, 'content') : [])
  const anaphora = wires.filter(wire => wire.type === ANAPHORA)
  const copiedRoots = [...(goal ? refsOf(goal, 'given') : []), ...anaphora.flatMap(wire => refsOf(wire, 'antecedent'))]
  const copied = closure(wires, copiedRoots)
  return {goals, goal, own, copied, copiedRoots,
    anaphora: anaphora.map(wire => ({wire, own: own.has(refsOf(wire, 'anaphor')[0])}))}
}

// Schema and references: the same checks as validateSyntax, on both schemas.
function checkSchema(wires, findings, goal) {
  const byId = new Map()
  for (const wire of wires) {
    if (byId.has(wire.id)) findings.push({code: 'duplicate-id', goal, wire: wire.id})
    byId.set(wire.id, wire)
  }
  for (const wire of wires) {
    const keys = goalSchema[wire.type]
    if (!keys) { findings.push({code: 'unknown-type', goal, wire: wire.id, type: wire.type}); continue }
    const seen = new Map()
    for (const [key, raw] of wire.slots) {
      const slot = keys[key]
      if (!slot) { findings.push({code: 'unknown-key', goal, wire: wire.id, key}); continue }
      seen.set(key, (seen.get(key) ?? 0) + 1)
      if (seen.get(key) > 1 && !slot.many) findings.push({code: 'repeated-key', goal, wire: wire.id, key})
      if (slot.kind === 'enum') { if (!slot.options.includes(raw)) findings.push({code: 'unknown-value', goal, wire: wire.id, key, value: raw}) }
      else if (slot.kind === 'ref') {
        const target = raw.startsWith('$') ? byId.get(raw.slice(1)) : null
        if (!target) findings.push({code: 'missing-wire', goal, wire: wire.id, key, value: raw})
        else if (!slot.targets.includes(target.type)) findings.push({code: 'wrong-wire-type', goal, wire: wire.id, key, value: raw})
        else if (target === wire) findings.push({code: 'refers-to-itself', goal, wire: wire.id, key})
      } else if (!raw.startsWith('"')) findings.push({code: 'expected-quoted-words', goal, wire: wire.id, key, value: raw})
      else try { JSON.parse(raw) } catch { findings.push({code: 'bad-quote', goal, wire: wire.id, key}) }
    }
    for (const [key, slot] of Object.entries(keys)) if (slot.required && !seen.has(key)) findings.push({code: 'missing-key', goal, wire: wire.id, key})
  }
}

// Claim, in the order the wires are written, the earliest free run of words for every value of the wires
// (the alignment rule of validateSyntax). Returns the placements, or the values that found no place.
function align(wires, words, taken) {
  const placements = [], missing = []
  for (const wire of wires) for (const [key, surface] of valuesOf(wire)) {
    const wanted = wordsOfValue(surface)
    let at = -1
    for (let start = 0; start + wanted.length <= words.length && at < 0; start++) {
      if (wanted.every((word, k) => !taken[start + k] && words[start + k].text === word)) at = start
    }
    if (at < 0) { missing.push({wire: wire.id, key, value: surface}); continue }
    for (let k = 0; k < wanted.length; k++) taken[at + k] = true
    placements.push({wire: wire.id, key, first: at, last: at + wanted.length - 1})
  }
  return {placements, missing}
}

// A goal's own part sits in consecutive parts of the input: align it in the shortest, earliest run of parts that
// holds all its words, so that a word repeated elsewhere in a long input is not taken from the wrong sentence.
function alignInParts(wires, words, parts, taken) {
  for (let length = 1; length <= parts.length; length++) for (let i = 0; i + length <= parts.length; i++) {
    const from = parts[i].first, to = i + length < parts.length ? parts[i + length].first : words.length
    const window = taken.map((t, k) => t || k < from || k >= to)
    const result = align(wires, words, window)
    if (!result.missing.length) {
      for (const {first, last} of result.placements) for (let k = first; k <= last; k++) taken[k] = true
      return result
    }
  }
  return align(wires, words, taken)
}

/** The parts (sentences and layout parts) of a text with the index of their first word in wordsOf(text). */
export function partsOf(text) {
  if (!text?.trim()) return []
  const all = wordsOf(text)
  return readerInput(text, {segments: true}).segments.map(({start, end}) => {
    const first = all.findIndex(word => word.start >= start)
    const part = text.slice(start, end).trim()
    return {text: part, first, words: wordsOf(part)}
  })
}

// A wire's name in a canonical form: the first word it places, or, for a wire that places none, the names of the
// wires it ties (as coreOf of lib/syntax.mjs). Lines that two equal circuits share.
function positionCore(wires, placements) {
  const byId = new Map(wires.map(wire => [wire.id, wire])), firstOf = new Map()
  for (const {wire, first} of placements) firstOf.set(wire, Math.min(firstOf.get(wire) ?? Infinity, first))
  const name = (id, depth = 0) => {
    const wire = byId.get(id)
    if (!wire) return '?'
    if (firstOf.has(id) && wire.type !== 'syntax.relation' && wire.type !== 'syntax.coordination') return String(firstOf.get(id))
    const refs = refsOf(wire).map(ref => depth > 6 ? '?' : name(ref, depth + 1))
    return wire.type === 'syntax.coordination' ? '[' + refs.sort().join('+') + ']' : '(' + refs.join('>') + ')'
  }
  const lines = placements.filter(p => byId.has(p.wire)).map(({wire, key, first, last}) => `${first}-${last} ${key} @${name(wire)}`)
  for (const wire of wires) for (const [key, raw] of wire.slots) {
    if (raw.startsWith('"')) continue
    lines.push(`${wire.type} ${name(wire.id)} ${key} ${raw.startsWith('$') ? name(raw.slice(1)) : raw}`)
  }
  return {lines: [...new Set(lines)].sort().join('\n'), name}
}

const headOf = wire => valuesOf(wire).find(([key]) => key === 'head')?.[1] ?? ''
/** 'singular', 'plural' or null, from the function words of a nominal wire. */
export function numberOf(wire) {
  for (const word of [headOf(wire), ...valuesOf(wire).filter(([key]) => key === 'dependent').map(([, v]) => v)].flatMap(wordsOfValue)) {
    const lower = word.toLowerCase()
    if (PLURAL.has(lower) || /^\d+$/u.test(lower) && Number(lower) > 1) return 'plural'
    if (SINGULAR.has(lower)) return 'singular'
  }
  return null
}

/**
 * Check the goal circuits of one input. context and input are plain text; goals is a list of circuits (sop);
 * syntax, optional, holds the syntax circuit (sop) of each part of the input, in the order partsOf(input) gives them.
 * @returns {valid, findings: [{code, goal, ...}]}; a finding with severity 'warning' does not make it invalid.
 */
export function validateGoals({context = '', input, goals, syntax}) {
  const findings = []
  const inputWords = wordsOf(input), taken = new Array(inputWords.length).fill(false), owner = new Array(inputWords.length).fill(-1)
  const inputParts = partsOf(input)
  const sentences = [...partsOf(context), ...inputParts]
  const ownPlacements = []
  goals.forEach((sop, goal) => {
    let wires
    try { wires = parseGoalCircuit(sop) } catch (error) { findings.push({code: 'not-a-circuit', goal, message: error.message}); return }
    checkSchema(wires, findings, goal)
    const parts = partsOfGoal(wires)
    if (parts.goals.length !== 1) { findings.push({code: 'goal-wire-count', goal, count: parts.goals.length}); return }
    const kind = parts.goal.type.slice('semantic-goal.'.length)
    // Own part and copied part.
    for (const id of parts.own) if (parts.copied.has(id)) findings.push({code: 'wire-in-own-and-copied-part', goal, wire: id})
    for (const wire of wires) {
      if (wire === parts.goal || wire.type === ANAPHORA || parts.own.has(wire.id) || parts.copied.has(wire.id)) continue
      findings.push({code: 'loose-wire', goal, wire: wire.id})
    }
    for (const {wire} of parts.anaphora) {
      const [anaphor] = refsOf(wire, 'anaphor')
      if (!parts.own.has(anaphor) && !parts.copied.has(anaphor)) findings.push({code: 'loose-wire', goal, wire: wire.id})
      for (const antecedent of refsOf(wire, 'antecedent')) if (parts.own.has(antecedent)) findings.push({code: 'antecedent-in-own-part', goal, wire: wire.id})
    }
    if (kind === 'material' && parts.anaphora.length) findings.push({code: 'anaphora-in-material', goal})
    // Coverage: the own part claims words of the input.
    const ownWires = wires.filter(wire => parts.own.has(wire.id))
    const {placements, missing} = alignInParts(ownWires, inputWords, inputParts, taken)
    for (const m of missing) findings.push({code: 'own-words-not-in-input', goal, ...m})
    for (const p of placements) for (let i = p.first; i <= p.last; i++) owner[i] = goal
    ownPlacements.push({goal, wires: ownWires, placements, contents: refsOf(parts.goal, 'content')})
    // Provenance: every copied root repeats words of one sentence of the session.
    for (const root of new Set(parts.copiedRoots)) {
      const copy = wires.filter(wire => closure(wires, [root]).has(wire.id))
      const from = sentences.find(s => !align(copy, s.words, new Array(s.words.length).fill(false)).missing.length)
      if (!from) findings.push({code: 'copy-not-from-one-sentence', goal, wire: root})
    }
    // No free reference, and Agreement.
    const byId = new Map(wires.map(wire => [wire.id, wire]))
    const anaphors = new Set(parts.anaphora.flatMap(({wire}) => refsOf(wire, 'anaphor')))
    const unresolved = new Set(refsOf(parts.goal, 'unresolved'))
    if (kind !== 'material') for (const wire of ownWires) {
      if (wire.type !== 'syntax.nominal' || !THIRD_PERSON.has(headOf(wire).toLowerCase())) continue
      if (!anaphors.has(wire.id) && !unresolved.has(wire.id)) findings.push({code: 'free-reference', goal, wire: wire.id, word: headOf(wire)})
    }
    for (const {wire} of parts.anaphora) {
      const anaphor = byId.get(refsOf(wire, 'anaphor')[0])
      const antecedents = refsOf(wire, 'antecedent').map(id => byId.get(id)).filter(Boolean)
      if (anaphor?.type !== 'syntax.nominal' || !antecedents.length || antecedents.some(a => a.type !== 'syntax.nominal')) continue
      const want = numberOf(anaphor), have = antecedents.length > 1 ? 'plural' : numberOf(antecedents[0])
      if (want && have && want !== have) findings.push({code: 'number-disagreement', severity: 'warning', goal, wire: wire.id})
    }
  })
  coverage(input, inputWords, owner, findings, syntax)
  if (syntax) sameSyntax(input, syntax, ownPlacements, findings)
  return {valid: !findings.some(f => f.severity !== 'warning'), findings}
}

// Every word of the input sits in the own part of exactly one goal (alignment already gave each word at most one
// owner). Left out: the words of a part that only addresses the listener, and the joining word of split clauses.
function coverage(input, words, owner, findings, syntax) {
  const parts = partsOf(input)
  const excused = new Set()
  parts.forEach((part, p) => {
    const range = [...part.words.keys()].map(k => part.first + k)
    if (syntax?.[p]) {
      // With syntax: words placed in a fragment that holds only discourse words, and the conjunction of a
      // coordination that no goal kept.
      const wires = parseGoalCircuit(syntax[p])
      const check = validateSyntax(part.text, syntax[p])
      const listener = new Set(wires.filter(w => w.type === 'syntax.clause' && w.slots.every(([k, raw]) => k === 'discourse' || k === 'form' && raw === 'fragment')
        && !wires.some(o => o.type === 'syntax.relation' && refsOf(o, 'from').includes(w.id))).map(w => w.id))
      for (const {wire, key, first, last} of check.placements) {
        if (!listener.has(wire) && !(key === 'conjunction')) continue
        for (let i = first; i <= last; i++) excused.add(part.first + i)
      }
      return
    }
    if (range.every(i => owner[i] < 0) && part.words.every(w => INTERJECTION.has(w.text.toLowerCase()))) range.forEach(i => excused.add(i))
    for (const i of range) {
      if (owner[i] >= 0 || !CONJUNCTION.has(words[i].text.toLowerCase())) continue
      const before = range.filter(j => j < i && owner[j] >= 0).at(-1), after = range.find(j => j > i && owner[j] >= 0)
      if (before !== undefined && after !== undefined && owner[before] !== owner[after]) excused.add(i)
    }
  })
  words.forEach((word, i) => { if (owner[i] < 0 && !excused.has(i)) findings.push({code: 'uncovered-word', word: word.text, at: i}) })
}

// Same syntax: the own part of each goal equals what the syntax circuit of its part has under the same root.
function sameSyntax(input, syntax, ownPlacements, findings) {
  const parts = partsOf(input)
  const read = parts.map((part, p) => {
    if (!syntax[p]) return null
    const wires = parseGoalCircuit(syntax[p])
    const placements = validateSyntax(part.text, syntax[p]).placements.map(pl => ({...pl, first: pl.first + part.first, last: pl.last + part.first}))
    return {wires, placements, core: positionCore(wires, placements)}
  }).filter(Boolean)
  for (const {goal, wires, placements, contents} of ownPlacements) {
    const own = positionCore(wires, placements)
    for (const content of contents) {
      const name = own.name(content)
      const source = read.find(r => r.wires.some(w => w.type.startsWith('syntax.') && r.core.name(w.id) === name &&
        w.type === wires.find(o => o.id === content)?.type))
      const root = source?.wires.find(w => source.core.name(w.id) === name)
      const ids = root && closure(source.wires, [root.id])
      const expected = ids && positionCore(source.wires.filter(w => ids.has(w.id)), source.placements).lines
      const got = positionCore(wires.filter(w => closure(wires, [content]).has(w.id)), placements).lines
      if (expected !== got) findings.push({code: 'not-the-syntax-of-its-clause', goal, wire: content})
    }
  }
}

/**
 * A canonical form of a goal circuit that ignores wire names and the order of wires and of references: two goal
 * circuits with the same kind, the same words in the same wires and the same ties have the same core. Lines start
 * with the role: `kind`, `content`, `given`, `unresolved`, `anaphora`, so a measure can compare one role alone.
 */
export function goalCore(sop) {
  const wires = parseGoalCircuit(sop), byId = new Map(wires.map(wire => [wire.id, wire]))
  const describe = (id, path = []) => {
    const wire = byId.get(id)
    if (!wire) return '?'
    if (path.includes(id)) return '^'
    const inner = [...path, id]
    const keys = [...new Set(wire.slots.map(([key]) => key))].sort()
    const slots = keys.map(key => {
      const raws = wire.slots.filter(([k]) => k === key).map(([, raw]) => raw)
      const refs = raws.filter(raw => raw.startsWith('$')).map(raw => describe(raw.slice(1), inner)).sort()
      return key + '=' + [...raws.filter(raw => !raw.startsWith('$')), ...refs].join(',')
    })
    const relations = wire.type === 'syntax.relation' ? [] : wires.filter(w => w.type === 'syntax.relation' && refsOf(w, 'from').includes(id))
      .map(w => describe(w.id, inner)).sort()
    return wire.type.replace(/^syntax\./u, '') + '{' + [...slots, ...relations.map(r => '<' + r)].join(' ') + '}'
  }
  const lines = []
  for (const goal of wires.filter(wire => isGoalType(wire.type))) {
    lines.push('kind ' + goal.type.slice('semantic-goal.'.length))
    for (const key of ['content', 'given', 'unresolved']) for (const id of refsOf(goal, key)) lines.push(key + ' ' + describe(id))
  }
  for (const wire of wires.filter(w => w.type === ANAPHORA)) {
    lines.push('anaphora ' + refsOf(wire, 'anaphor').map(id => describe(id)) + ' -> ' + refsOf(wire, 'antecedent').map(id => describe(id)).sort().join(' + '))
  }
  return lines.sort().join('\n')
}
