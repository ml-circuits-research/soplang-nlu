// The semantic-goal contract: parse, check and compare goal circuits (docs/semantic-goal/README.md and the
// pages beside it). A goal circuit holds one goal wire (the first wire), the wires of its things, and copies of the
// goals it names in `given` and `depends`, each with its things. No wire of syntax and no word of grammar.
// Every check here needs no language model (docs/semantic-goal/checks.md, "What a program can check").
import {readFileSync} from 'node:fs'
import {wordsOf} from './syntax.mjs'
import {messagesOf} from './goal-session.mjs'
import {checkCircuit, loadSchema, valueKind} from './schema.mjs'
import {baseForms, framesOf, grammarWord, isClass, isVerbLemma, numberOf, one, sequencesIn, tables, usageOf, vagueWord} from './goal-words.mjs'

// ---- the schema
const schemaSource = readFileSync(new URL('../schemas/semantic-goal/schema.sop', import.meta.url), 'utf8')
/** The schema as lib/schema.mjs loads it, for checkCircuit. */
export const goalSchemaChecked = loadSchema(schemaSource)
/** The goal types, the keys of a wire in schema order, and each key's slot {kinds, options, targets, many}. */
export const goalSchema = (() => {
  const types = [], slots = {}, order = []
  for (const line of schemaSource.split('\n')) {
    if (!line.startsWith('@')) continue
    const all = name => [...line.matchAll(new RegExp(`\\s${name}=(\\S+)`, 'gu'))].map(m => m[1])
    if (line.includes(' core.type ') && all('extends')[0] === 'semantic-goal.wire') types.push(all('of')[0])
    if (line.includes(' core.slot ')) {
      const [key] = all('key')
      order.push(key)
      slots[key] = {kinds: all('kind'), options: all('enum'), targets: all('type'), many: all('many')[0] === 'true'}
    }
  }
  return {types, slots, order}
})()
export const GOAL_KINDS = goalSchema.types.map(type => type.slice('semantic-goal.'.length))
const ROLE_ATOMS = ['user', 'assistant', 'asked']
const QUANTITY_ATOMS = ['all', 'some', 'none', 'several', 'more', 'less', 'asked']
// speaker: who said it when the user did not (a text of the session, or a reported statement said by the user).
const SPEAKER_ATOMS = ['assistant', 'system', 'user']
const atomsOf = key => key === 'quantity' ? QUANTITY_ATOMS : key === 'speaker' ? SPEAKER_ATOMS : key === 'inferred' ? null : ROLE_ATOMS
const LINK_KEYS = new Set(['given', 'depends'])
/** A linking word (lexicon/en.goal/linking.sop, or a word of class linking), written as a key where a role belongs. */
export const isLinkingWord = key => tables.linking.has(key) || grammarWord(key)?.kind === 'linking'
/** Keys whose repeated values keep their written order on every wire (the words of a name). */
const ORDERED_KEYS = new Set(['name'])
/**
 * The order policy of repeated values per operator and key (M1 of the evaluation audit, 2026-12-11): on a wire whose
 * concept is one of these operators, the values of the key are ordered operands ("12 minus 37" is not "37 minus 12").
 * Arithmetic (strategies/goal-rules/arith.mjs writes the operands as ordered themes): subtract and divide keep the
 * order; add and multiply are commutative, so their operands stay a set (sorted, as every other repeated key). The
 * schema has no other ordered sequence: alternatives (`either`), the two ends of `relation=between`, properties,
 * aspects and the roles of several things are sets. A new ordered operator or sequence key is added here, with
 * CORE_VERSION raised.
 */
export const ORDERED_OPERANDS = Object.freeze({subtract: ['theme'], divide: ['theme']})
/** The version of goalCore. 2 (2026-12-11): the ordered operands of ORDERED_OPERANDS keep their order and are written
 * with their position (`theme#1=12 theme#2=37`), so no core of version 1 (sorted operands) equals a core of version 2
 * of an ordered operator; every other core is unchanged. A stored core of another version is computed again. */
export const CORE_VERSION = 2
const conceptOf = wire => { const raw = wire.slots.find(([k]) => k === 'concept')?.[1]; try { return raw ? JSON.parse(raw) : null } catch { return null } }
/** Whether the repeated values of `key` on `wire` are ordered operands (ORDERED_OPERANDS). */
export const orderedOperands = (wire, key) => !!ORDERED_OPERANDS[String(conceptOf(wire) ?? '').toLowerCase()]?.includes(key)

// ---- parsing
/** One wire per line: [{id, type, slots: [[key, raw]]}]. raw is "…" (a word), a whole number, an atom or $id. */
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
/** The kind of a raw value: string, integer, ref or atom. */
export {valueKind}
export const refsOf = (wire, key) => wire.slots.filter(([k, raw]) => raw.startsWith('$') && (!key || k === key)).map(([, raw]) => raw.slice(1))
/** [key, word] for every quoted value of a wire. */
export const valuesOf = wire => wire.slots.filter(([, raw]) => raw.startsWith('"')).map(([key, raw]) => {
  try { return [key, JSON.parse(raw)] } catch { return [key, raw.slice(1, -1)] }
})
const kindOfType = type => type.startsWith('semantic-goal.') ? type.slice('semantic-goal.'.length) : type

/** The wires reached from a wire through its references; links (given, depends) are followed only when asked. */
export function reachable(wires, rootId, {links = true} = {}) {
  const byId = new Map(wires.map(w => [w.id, w])), seen = new Set(), queue = [rootId]
  while (queue.length) {
    const id = queue.shift()
    if (seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    for (const [key, raw] of byId.get(id).slots) if (raw.startsWith('$') && (links || !LINK_KEYS.has(key))) queue.push(raw.slice(1))
  }
  return seen
}

// ---- form
/** The form checks of one goal circuit: [{code, wire, key, value}]. */
export function checkForm(sop) {
  const findings = []
  let wires
  try { wires = parseGoalCircuit(sop) } catch (error) { return [{code: 'not-a-circuit', message: error.message}] }
  if (!wires.length) return [{code: 'empty-circuit'}]
  const goal = wires[0]
  // Types, keys, key order, value kinds, atoms and references: the generic checker (lib/schema.mjs). A key that
  // accepts any wire (type=semantic-goal.wire) accepts a reference to a wire of an unknown type too; that wire is
  // reported by itself. Then one word per value, and the rules of attachments and of copied goals, on each wire.
  const generic = checkCircuit(wires, goalSchemaChecked, {
    order: true,
    unknownKey: key => isLinkingWord(key) ? 'linking-word-key' : 'unknown-key',
    atoms: atomsOf,
    value: (wire, key, raw, slot, push) => {
      if (valueKind(raw) !== 'string') return
      let text
      try { text = JSON.parse(raw) } catch { push({code: 'bad-quote', wire: wire.id, key}); return }
      if (key !== 'text' && /\s/u.test(text.trim())) push({code: 'several-words', wire: wire.id, key, value: text})
      if (!text.trim()) push({code: 'empty-value', wire: wire.id, key})
    },
    wire: (wire, {seen}, push) => {
      if (wire.type === 'semantic-goal.attachment' && !seen.has('text')) push({code: 'attachment-without-text', wire: wire.id})
      if (wire.type !== 'semantic-goal.attachment' && seen.has('text')) push({code: 'text-outside-attachment', wire: wire.id})
      if (!wire.slots.length) push({code: 'empty-wire', wire: wire.id})
      if (wire !== goal && wire.slots.some(([key]) => LINK_KEYS.has(key))) push({code: 'links-on-a-copy', wire: wire.id})
      // inferred names keys of this wire (said or inferred, form.md "Said or inferred"): a role, never itself or a link.
      for (const [key, raw] of wire.slots) if (key === 'inferred' && (!seen.has(raw) || raw === 'inferred' || LINK_KEYS.has(raw))) push({code: 'inferred-key-absent', wire: wire.id, key, value: raw})
    },
  })
  for (const finding of generic) {
    if (finding.code === 'wrong-namespace') findings.push({...finding, code: 'unknown-type'})
    else if (finding.code === 'wrong-wire-type' && goalSchema.slots[finding.key].targets.includes('semantic-goal.wire')) continue
    else findings.push(finding)
  }
  // The first wire is the goal: nothing of its own refers to it (a linked goal may: the desire beside a request said
  // as a wish has the request as theme). The circuit is complete: every wire is reached from it.
  const own = reachable(wires, goal.id, {links: false})
  // The gap of a relative clause under the goal's property ("which books did Tolkien write": theme=$g1 in the clause) points back
  // to the thing that holds the clause: a cycle by design (form.md settled case 2, 2026-12-11), not goal-referred.
  const clause = new Set()
  for (const start of refsOf(goal, 'property')) for (const id of reachable(wires, start, {links: false})) if (id !== goal.id) clause.add(id)
  if (wires.some(w => own.has(w.id) && !clause.has(w.id) && refsOf(w).includes(goal.id))) findings.push({code: 'goal-referred', wire: goal.id})
  const reached = reachable(wires, goal.id)
  for (const wire of wires) if (!reached.has(wire.id)) findings.push({code: 'loose-wire', wire: wire.id})
  return findings
}

// ---- complete wires (owner, 2026-12-07; docs/semantic-goal/form.md, "Complete wires")
// The schema says which keys give a wire content (content=) and which slots fill which argument of the head word
// (argument=); the valency table (lexicon/en.valency) says which arguments a head word needs. Here: when a wire's head
// word is an action or a state, and which of its arguments it needs. Function of the circuit alone, no word list.
const OBJECT_FREE_FRAMES = new Set(['intransitive', 'oblique', 'predicative'])
const VERBAL_KEYS = ['tense', 'aspect', 'modality', 'mood']
// Keys only a thing holds: a wire with one of them is a described thing, whatever its word.
const THING_KEYS = ['quantity', 'minimum', 'maximum', 'possessor', 'property', 'most', 'more', 'less', 'least', 'whole', 'unit', 'rate', 'name']
// Dialogue acts and handed-over text need no action of their own: they point back or hold the text.
const NO_VERB_KINDS = new Set(['expressive', 'acknowledgement', 'agreement', 'disagreement', 'answer', 'topic', 'attachment'])
export const ROLE_KEYS = ['agent', 'theme', 'recipient', 'possessor', 'whole', 'location', 'time', 'source', 'destination', 'beneficiary',
  'instrument', 'manner', 'cause', 'concession', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier', 'standard', 'exception']
/** The lemma of a head word in the valency table: itself, or a phrasal verb written with hyphens ("find-out"). */
const lemmaOf = head => { const w = head.toLowerCase(); return isVerbLemma(w) ? w : isVerbLemma(w.replace(/-/gu, ' ')) ? w.replace(/-/gu, ' ') : w.split('-')[0] }
/**
 * Whether the head word of a wire is an action, a state, or neither: 'action', 'state' or null. An action: a verb of the
 * valency table on a wire that holds a verbal key or a doer, or whose word is used mostly as a verb (en.valency pos
 * counts). A state: a describing word (used mostly as an adjective) with a verbal key and no doer ("is slow").
 */
export function headKind(wire, head, seen) {
  if (!head) return null
  const has = key => seen.has(key), lemma = lemmaOf(head), usage = usageOf(lemma)
  if (THING_KEYS.some(has)) return null
  const adjective = (usage.adjective ?? 0) > (usage.noun ?? 0) + (usage.verb ?? 0)
  if (adjective && !has('agent') && VERBAL_KEYS.some(has)) return 'state'
  // With no verbal key and no doer, a word used mostly as a verb is an action only when it has a role ("eat now"), not
  // when it stands alone ("the curl").
  const verbUse = (usage.verb ?? 0) > (usage.noun ?? 0) + (usage.adjective ?? 0) && ROLE_KEYS.some(has)
  if (isVerbLemma(lemma) && (VERBAL_KEYS.some(has) || has('agent') || verbUse)) return 'action'
  return null
}
/** The arguments a wire's head word needs (the needs option of checkCircuit). */
export function argumentsNeeded(wire, {seen, referrers, head}) {
  if (NO_VERB_KINDS.has(kindOfType(wire.type))) return []
  // A clause that describes a thing (a relative clause, a property): the thing it describes fills its gap.
  if ((referrers.get(wire.id) ?? []).some(([, key]) => key === 'property')) return []
  const kind = headKind(wire, head, seen)
  if (kind === 'state') return ['holder']
  if (kind !== 'action') return []
  // A statement with no doer and a theme: a passive or a change of state ("the data were selected"); its theme is the
  // thing it is said of.
  const needs = [seen.has('tense') && !seen.has('agent') && seen.has('theme') ? 'holder' : 'subject']
  const frames = framesOf(lemmaOf(head))
  if (frames.size && [...frames].every(f => !OBJECT_FREE_FRAMES.has(f))) needs.push('object')
  return needs
}
/** The kind of gap of a completeness finding: fragment, no-verb, no-content, missing-doer, missing-object,
 * dangling-reference, undecided-reference. */
function gapOf(finding, byId) {
  if (finding.code === 'missing-argument') return finding.key === 'object' ? 'missing-object' : 'missing-doer'
  if (finding.code === 'missing-wire') return 'dangling-reference'
  if (finding.code === 'undecided-reference') return 'undecided-reference'
  const wire = byId.get(finding.wire), keys = new Set(wire?.slots.map(([k]) => k) ?? [])
  if (['tense', 'aspect', 'modality'].some(k => keys.has(k)) || wire?.slots.some(([k, v]) => k === 'polarity' && v === 'asked')) return 'no-verb'
  return ROLE_KEYS.some(k => keys.has(k)) ? 'no-content' : 'fragment'
}
// Unresolved things (owner, 2026-12-07; docs/semantic-goal/form.md, "Unresolved things"): a query wire with no content
// key that holds criteria (its number, animacy, gender, a property, a possessor, a role) is the thing the text does not
// identify, to be found from the context first and then from a knowledge base. Not criteria: `asked` (the answer slot),
// the keys of an action or a statement (tense, aspect, modality, polarity, mood), the speaker's nuances, the links.
const NOT_CRITERIA = new Set(['tense', 'aspect', 'modality', 'polarity', 'mood', 'speaker', 'focus', 'certainty', 'emphasis', 'attitude',
  'degree', 'inferred', 'given', 'depends'])
/** Head words that stand for a function word, not for a word of the text: "be" (a copula with only a place, a time or
 * what exists), "amount" (what "how much" asks when no noun says what is measured). */
export const STANDARD_HEADS = new Set(['be', 'amount'])
/** Whether a wire is an unresolved thing: a query with no content key and at least one criterion. */
export function unresolvedThing(wire) {
  if (kindOfType(wire.type) !== 'query') return false
  if (wire.slots.some(([k]) => VERBAL_KEYS.includes(k) || k === 'polarity')) return false
  return wire.slots.some(([k, v]) => !NOT_CRITERIA.has(k) && v !== 'asked')
}
/** A pronoun, pointing word or other word that stands for a thing (lexicon/en.goal: its outcome is a reference). */
const pointsAway = word => grammarWord(word)?.outcomes.includes('reference') || isClass(word, 'pronoun') || isClass(word, 'demonstrative')
/**
 * The completeness check of one goal circuit (docs/semantic-goal/form.md, "Complete wires"): [{code, gap, wire, key}].
 * A query wire with criteria and no head word is an unresolved thing, complete (unresolvedThing).
 * Codes: missing-content (no content word, name, text, alternatives or topic), missing-argument (key subject, holder
 * or object), missing-wire (a reference to no wire of the circuit), undecided-reference (a pronoun or pointing word left
 * as the content word: a reference to nothing found). gap: the kind (gapOf). [] when every wire is complete.
 */
export function checkComplete(sop) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch (error) { return [{code: 'not-a-circuit', gap: 'form', message: error.message}] }
  const byId = new Map(wires.map(w => [w.id, w]))
  const findings = checkCircuit(wires, goalSchemaChecked, {complete: true, needs: argumentsNeeded, atoms: atomsOf})
    .filter(f => ['missing-content', 'missing-argument', 'missing-wire'].includes(f.code))
    .filter(f => !(f.code === 'missing-content' && byId.has(f.wire) && unresolvedThing(byId.get(f.wire))))
  for (const wire of wires) for (const [key, raw] of wire.slots) {
    if (key === 'concept' && valueKind(raw) === 'string' && pointsAway(JSON.parse(raw))) findings.push({code: 'undecided-reference', wire: wire.id, key, value: JSON.parse(raw)})
  }
  return findings.map(f => ({...f, gap: gapOf(f, byId)}))
}

// ---- comparing
const keyRank = key => { const i = goalSchema.order.indexOf(key); return i < 0 ? 1e6 : i }
/**
 * A normal form of a goal circuit: wire ids renamed in a canonical order (from the goal, through the keys in schema
 * order; repeated values of a key ordered by what they hold), keys in schema order. Two circuits that say the same
 * thing with other wire names, another order of wires or of repeated values have the same core. Exceptions, where the
 * order is part of the meaning: the words of a name, and the operands of an ordered operator (ORDERED_OPERANDS:
 * `subtract theme=12 theme=37` is not `subtract theme=37 theme=12`). Version: CORE_VERSION.
 */
export function goalCore(sop) {
  const wires = parseGoalCircuit(sop), byId = new Map(wires.map(w => [w.id, w]))
  const memo = new Map()
  const signature = (id, path = []) => {
    if (path.includes(id)) return '^'
    if (memo.has(id) && !path.length) return memo.get(id)
    const wire = byId.get(id)
    if (!wire) return '?'
    const inner = [...path, id]
    const text = wire.type + '{' + sortedSlots(wire, path).map(([key, raw]) => key + '=' + (raw.startsWith('$') ? signature(raw.slice(1), inner) : raw)).join(' ') + '}'
    if (!path.length) memo.set(id, text)
    return text
  }
  // path: the wires above (2026-12-09, cycle bug): the labels that sort several values of one key follow the same path,
  // so a link back to a wire above ("@g1 given=$w1 given=$g2", "@w1 theme=$g1") ends in '^' instead of looping
  const sortedSlots = (wire, path = []) => {
    const keys = [...new Set(wire.slots.map(([key]) => key))].sort((a, b) => keyRank(a) - keyRank(b) || a.localeCompare(b))
    return keys.flatMap(key => {
      const values = wire.slots.filter(([k]) => k === key)
      if (ORDERED_KEYS.has(key)) return values
      // ordered operands (CORE_VERSION 2): kept in order and written with their position
      if (values.length > 1 && orderedOperands(wire, key)) return values.map(([k, raw], i) => [`${k}#${i + 1}`, raw])
      const label = raw => raw.startsWith('$') ? signature(raw.slice(1), [...path, wire.id]) : raw
      return values.sort((a, b) => label(a[1]) < label(b[1]) ? -1 : label(a[1]) > label(b[1]) ? 1 : 0)
    })
  }
  const order = [], seen = new Set(), queue = wires.length ? [wires[0].id] : []
  while (queue.length) {
    const id = queue.shift()
    if (seen.has(id) || !byId.has(id)) continue
    seen.add(id); order.push(id)
    for (const [, raw] of sortedSlots(byId.get(id))) if (raw.startsWith('$')) queue.push(raw.slice(1))
  }
  const rest = wires.filter(w => !seen.has(w.id)).sort((a, b) => signature(a.id) < signature(b.id) ? -1 : 1)
  const name = new Map([...order, ...rest.map(w => w.id)].map((id, i) => [id, 'w' + (i + 1)]))
  return [...name.keys()].map(id => {
    const wire = byId.get(id)
    return ['@' + name.get(id) + ' ' + wire.type, ...sortedSlots(wire).map(([key, raw]) => key + '=' + (raw.startsWith('$') ? '$' + (name.get(raw.slice(1)) ?? '?') : raw))].join(' ')
  }).join('\n')
}

/** The goal wire of a circuit with its things, without its links and the linked goals: the core of what it says. */
export function ownCore(sop) {
  const wires = parseGoalCircuit(sop)
  if (!wires.length) return ''
  const keep = reachable(wires, wires[0].id, {links: false})
  return goalCore(wires.filter(w => keep.has(w.id)).map(w => ['@' + w.id + ' ' + w.type,
    ...w.slots.filter(([key]) => !LINK_KEYS.has(key)).map(([k, raw]) => k + '=' + raw)].join(' ')).join('\n'))
}
/** The copies of linked goals inside a goal circuit: [{key, sop}] (each with its things, as ownCore takes it). */
export function linkedGoals(sop) {
  const wires = parseGoalCircuit(sop), byId = new Map(wires.map(w => [w.id, w]))
  if (!wires.length) return []
  return wires[0].slots.filter(([key, raw]) => LINK_KEYS.has(key) && raw.startsWith('$') && byId.has(raw.slice(1))).map(([key, raw]) => {
    const keep = reachable(wires, raw.slice(1), {links: false})
    return {key, sop: [raw.slice(1), ...[...keep].filter(id => id !== raw.slice(1))].map(id => byId.get(id))
      .map(w => ['@' + w.id + ' ' + w.type, ...w.slots.map(([k, r]) => k + '=' + r)].join(' ')).join('\n')}
  })
}

// ---- the checks of a dataset row
// The words of an attachment text, found in the input, are covered by the attachment.
function attachmentCover(inputWords, texts) {
  const covered = new Array(inputWords.length).fill(false)
  for (const text of texts) {
    const wanted = wordsOf(text).map(w => w.text)
    if (!wanted.length) continue
    for (let start = 0; start + wanted.length <= inputWords.length; start++) {
      if (wanted.every((w, k) => inputWords[start + k].text === w)) { for (let k = 0; k < wanted.length; k++) covered[start + k] = true; break }
    }
  }
  return covered
}

/** What the goals of a row hold, for the grammar-word check: the outcomes present. */
/** Settled case 30 (owner 2026-12-08) as a program check: the wires of a goal that use the unseen-reply stand-in (a
 * wire `concept="reply"`, "response" or "answer" with `possessor=assistant`, with or without inferred marks) while the
 * session shows the reply (the last context message is a response), unless the input itself says that word: [wire id].
 * (Moved here from lib/train-filter.mjs, which re-exports it; bug batch B14.) */
const REPLY_STANDIN = {reply: /\brepl(?:y|ies|ied)\b/iu, response: /\brespon(?:se|ses)\b/iu, answer: /\banswer(?:s|ed)?\b/iu}
export function shownReplyStandIns(context, input, sop) {
  if (messagesOf(context ?? '').at(-1)?.role !== 'response') return []
  let wires; try { wires = parseGoalCircuit(sop) } catch { return [] }
  return wires.filter(w => {
    if (!w.slots.some(([k, v]) => k === 'possessor' && v === 'assistant')) return false
    const concept = w.slots.find(([k]) => k === 'concept')?.[1]?.replace(/^"|"$/gu, '')
    return concept in REPLY_STANDIN && !REPLY_STANDIN[concept].test(input ?? '')
  }).map(w => w.id)
}

function outcomesPresent(parsed, hasContext) {
  const present = new Set(['nothing'])
  for (const wires of parsed) {
    if (wires.length) present.add('type')
    for (const wire of wires) present.add('type:' + kindOfType(wire.type))
    for (const wire of wires) for (const [key, raw] of wire.slots) {
      present.add('key:' + key)
      const kind = valueKind(raw)
      if (kind === 'atom') { present.add('atom:' + raw); present.add(`value:${key}=${raw}`) }
      if (kind === 'string') present.add(`value:${key}=${valuesOf({slots: [[key, raw]]})[0][1]}`)
      if (kind === 'ref' && !LINK_KEYS.has(key)) present.add('reference')
      if (key === 'concept' && wire.type === 'semantic-goal.query' && kind === 'string' && vagueWord(JSON.parse(raw))) present.add('reference')
    }
  }
  // A thing taken up from the context: before 2026-12-09 any context made every reference accounted (bug batch B14);
  // now only a goal that has a value said in the context (hasContext: the context's words in base form, or true).
  if (hasContext === true) present.add('reference')
  else if (hasContext instanceof Set && parsed.some(wires => wires.some(w => valuesOf(w).some(([key, v]) => key !== 'text' && hasContext.has(v.toLowerCase()))))) present.add('reference')
  return present
}

/** What a circuit holds, as the outcomes of grammar words (lib/goal-words.mjs grammarWord): 'type', 'key:<k>',
 * 'value:<k>=<v>', 'atom:<a>', 'reference' (no context). For a provenance test of a grammar word ("not" is in a circuit
 * that holds polarity=negative). */
export function circuitOutcomes(sop) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return new Set() }
  return outcomesPresent([wires], false)
}

/**
 * Check the goal circuits of one dataset row. context and input are plain text; goals is the list of circuits (sop).
 * syntax, optional: the syntax circuits (sop) of the parts of the input that were read, for the check against syntax.
 * @returns {valid, findings: [{check, code, goal, ...}]}. Checks: form, content, grammar, invented, vague, order, syntax.
 */
export function validateGoals({context = '', input, goals, syntax}) {
  const findings = []
  const add = (check, finding) => findings.push({check, ...finding})
  const parsed = goals.map((sop, goal) => {
    for (const f of checkForm(sop)) add('form', {goal, ...f})
    try { return parseGoalCircuit(sop) } catch { return [] }
  })
  const allWires = parsed.flat()
  const strings = allWires.flatMap(w => valuesOf(w).filter(([key]) => key !== 'text').map(([key, v]) => ({wire: w, key, value: v})))
  const valueSet = new Set([...strings.map(s => s.value.toLowerCase()),
    ...allWires.flatMap(w => w.slots.filter(([, raw]) => ['integer', 'decimal'].includes(valueKind(raw))).map(([, raw]) => raw)),
    ...strings.flatMap(s => s.value.match(/\d+/gu) ?? []),   // the numbers inside a written value ("1/4")
    ...strings.flatMap(s => s.value.includes('-') ? s.value.toLowerCase().split('-') : []),   // a phrasal verb or idiom joined by hyphens ("find-out")
    // 2026-12-09 (coordinator, owner delegated): a head word that is an inflected or derived form of a said word
    // ("thanks" for "thank you") accounts for that word
    ...strings.filter(s => s.key === 'concept').flatMap(s => [...baseForms(s.value)].map(f => f.toLowerCase()))])
  const texts = allWires.flatMap(w => valuesOf(w).filter(([key]) => key === 'text').map(([, v]) => v))
  const inputWords = wordsOf(input), covered = attachmentCover(inputWords, texts)

  // Content words: every content word of the input is a value of some goal, in base form.
  // Grammar words: every grammar word of the input became something its row allows.
  const contextForms = context.trim() ? new Set(wordsOf(context).flatMap(w => [...baseForms(w.text)].map(f => f.toLowerCase()))) : false
  const present = outcomesPresent(parsed, contextForms)
  // Bug batch B14: grammar outcomes per goal. A grammar word is checked against the goal that holds the content word
  // next to it (the nearest within three words, the right first; one goal only); with no such goal, against all goals.
  const presentOf = parsed.map(wires => outcomesPresent([wires], contextForms))
  const goalValues = parsed.map(wires => new Set(wires.flatMap(w => valuesOf(w).filter(([key]) => key !== 'text').map(([, v]) => v.toLowerCase()))))
  const ownerAt = at => {
    if (at < 0 || at >= inputWords.length || grammarWord(inputWords[at].text)) return null
    const forms = [...baseForms(inputWords[at].text)].map(f => f.toLowerCase())
    const owners = goalValues.map((vs, i) => forms.some(f => vs.has(f)) ? i : -1).filter(i => i >= 0)
    return owners.length === 1 ? owners[0] : null
  }
  const ownerNear = at => { for (const d of [1, -1, 2, -2, 3, -3]) { const o = ownerAt(at + d); if (o !== null) return o } return null }
  // A run of sequences.sop ("at most", "from now on") is accounted together: by its key, or by a constraint.
  const lower = inputWords.map(w => w.text.toLowerCase()), inRun = new Array(lower.length).fill(false)
  // A run that stands for a word in a role ("right now": time="now"; "so far": time=$t concept="now" relation=until,
  // 2026-12-11) is accounted by that role, and its standard word is no invented word.
  const runValues = new Set()
  for (const {row, at} of sequencesIn(lower)) {
    const key = one(row, 'key'), mark = one(row, 'mark'), role = one(row, 'role')
    if (role && one(row, 'value') && present.has('key:' + role)) runValues.add(one(row, 'value').toLowerCase())
    if (key && present.has('key:' + key) || (mark === 'scope' || mark === 'limit') && present.has('type:constraint') || role && present.has('key:' + role)) {
      for (let k = 0; k < row.words.length; k++) inRun[at + k] = true
    }
  }
  // A wrapper that gives the speaker's nuance ("I think", "make sure", lexicon/en.goal/wrappers.sop; settled case 21)
  // is accounted by that value: its verb, its modifier and its subject become nothing.
  const nuanceWords = new Map()
  for (const row of tables.wrappers) for (const key of ['certainty', 'emphasis', 'attitude', 'focus']) {
    if (one(row, key) && present.has(`value:${key}=${one(row, key)}`)) for (const w of [one(row, 'verb'), one(row, 'modifier')]) if (w) nuanceWords.set(w, one(row, 'speaker'))
  }
  const nuanceWord = at => at >= 0 && at < inputWords.length && [...baseForms(inputWords[at].text)].some(f => nuanceWords.has(f.toLowerCase()))
  let contentWords = 0
  inputWords.forEach((word, at) => {
    if (nuanceWord(at)) return
    // The subject a nuance wrapper requires ("I" of "I think"), right before its verb.
    if (nuanceWord(at + 1) && [...nuanceWords.values()].includes(word.text.toLowerCase())) return
    if (covered[at] || inRun[at] || !/[\p{L}\p{N}]/u.test(word.text)) return
    const number = numberOf(word.text), grammar = grammarWord(word.text)
    const isNumber = number && (number.kind === 'numeral' || number.kind === 'cardinal')
    const numberFound = isNumber && (valueSet.has(String(number.value)) || valueSet.has(word.text.toLowerCase()) ||
      number.kind === 'numeral' && [...valueSet].some(v => /^\d+$/u.test(v) && v.includes(word.text)))   // "3,000" read as 3 and 000
    if (grammar) {
      const owner = goals.length > 1 ? ownerNear(at) : null
      if (!numberFound && !grammar.outcomes.some(o => present.has(o))) add('grammar', {code: 'grammar-word-unaccounted', word: word.text, at, may: grammar.outcomes})
      else if (!numberFound && owner !== null && !grammar.outcomes.some(o => presentOf[owner].has(o))) add('grammar', {code: 'grammar-word-unaccounted-in-goal', word: word.text, at, goal: owner, may: grammar.outcomes})
      return
    }
    contentWords++
    if (isNumber) {
      if (!numberFound) add('content', {code: 'content-word-missing', word: word.text, at})
      return
    }
    // The whole token a word was cut from ("t-shirts" for "t") may be the value.
    const token = input.slice(input.lastIndexOf(' ', word.start) + 1).split(/\s/u)[0].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    const forms = [...baseForms(word.text), ...(token !== word.text ? baseForms(token) : [])].map(f => f.toLowerCase())
    // A content word may name the role of a question ("what time": time=asked).
    if (forms.some(f => valueSet.has(f) || goalSchema.slots[f] && present.has(`atom:asked`) && present.has('key:' + f))) return
    add('content', {code: 'content-word-missing', word: word.text, at})
  })

  // Nothing invented: every word value is a base form of a word of the session.
  const raw = (context + '\n' + input).split(/\s+/u).map(t => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%+]+$/gu, '')).filter(Boolean)
  const session = new Set([...wordsOf(context + '\n' + input).map(w => w.text), ...raw].flatMap(w => [...baseForms(w)].map(f => f.toLowerCase())))
  for (const {wire, key, value} of strings) {
    // A value inferred from the context is not a word of the text (`inferred`), nor is the standard head word of a
    // function word: "be" of a copula, "amount" of "how much" with no noun (form.md, "Unresolved things").
    if (wire.slots.some(([k, v]) => k === 'inferred' && v === key) || key === 'concept' && STANDARD_HEADS.has(value) || runValues.has(value.toLowerCase())) continue
    const parts = value.toLowerCase().split('-').filter(Boolean)   // "find-out": each part is a word of the session
    // A head word that is an inflected or derived form of a said word ("thanks" for "thank you") is not invented (2026-12-09).
    if (key === 'concept' && [...baseForms(value)].some(f => session.has(f.toLowerCase()))) continue
    if (!session.has(value.toLowerCase()) && !(parts.length > 1 && parts.every(p => session.has(p)))) add('invented', {code: 'invented-word', goal: parsed.findIndex(ws => ws.includes(wire)), wire: wire.id, key, value})
  }
  // No vague word: no pronoun, article, auxiliary or question word is a value. (Before 2026-12-07 the concept of a
  // query for an undecided reference could be the pronoun; that form is now written as criteria, and checkComplete
  // reports the pronoun kept as content.)
  for (const {wire, key, value} of strings) {
    if (!vagueWord(value)) continue
    if (key === 'concept' && wire.type === 'semantic-goal.query' && grammarWord(value)?.outcomes.includes('reference')) continue
    add('vague', {code: 'vague-word', goal: parsed.findIndex(ws => ws.includes(wire)), wire: wire.id, key, value})
  }

  // Order. A constraint of the row stays in force: every later query and task of the row names it in `given`. A goal
  // named in `depends` that is a goal of the row was stated before. A goal named in `given` may come before or after the
  // request in the same text (goals.md: a statement, rule or attachment after the request is also taken into account).
  const own = goals.map(sop => { try { return ownCore(sop) } catch { return null } })
  parsed.forEach((wires, i) => {
    if (!wires.length) return
    const kind = kindOfType(wires[0].type)
    const linked = (() => { try { return linkedGoals(goals[i]).map(l => ({...l, core: ownCore(l.sop)})) } catch { return [] } })()
    for (const link of linked) {
      const index = own.indexOf(link.core)
      if (index > i && link.key === 'depends') add('order', {code: 'depends-on-a-later-goal', goal: i, on: index})
    }
    if (kind !== 'query' && kind !== 'task') return
    parsed.forEach((other, j) => {
      if (j >= i || !other.length || other[0].type !== 'semantic-goal.constraint') return
      if (!linked.some(l => l.key === 'given' && l.core === own[j])) add('order', {code: 'standing-constraint-missing', goal: i, constraint: j})
    })
  })

  // Settled case 30: the unseen-reply stand-in while the session shows the reply (bug batch B14).
  goals.forEach((sop, goal) => { for (const wire of shownReplyStandIns(context, input, sop)) add('form', {goal, code: 'shown-reply-stand-in', wire}) })

  // Against syntax: the content words of one clause or nominal of the syntax circuit sit on one wire here.
  if (syntax) for (const sop of syntax.filter(Boolean)) {
    let syntaxWires
    try { syntaxWires = parseGoalCircuit(sop) } catch { continue }
    for (const sw of syntaxWires) {
      if (sw.type === 'syntax.relation' || sw.type === 'syntax.coordination') continue
      const words = valuesOf(sw).filter(([key]) => key !== 'discourse').flatMap(([, v]) => v.split(/\s+/u))
        .filter(w => !grammarWord(w) && !numberOf(w) && [...baseForms(w)].some(f => valueSet.has(f.toLowerCase())))
      if (words.length < 2) continue
      const holds = allWires.some(gw => {
        const own = new Set(valuesOf(gw).map(([, v]) => v.toLowerCase()))
        return words.every(w => [...baseForms(w)].some(f => own.has(f.toLowerCase())))
      })
      if (!holds) add('syntax', {code: 'split-from-syntax', words})
    }
  }
  // Whole-message coverage (evaluation audit M2, 2026-12-11): the content words of the input (not grammar words, not
  // the words of an attachment, of a run of sequences.sop or of a nuance wrapper) and how many no goal holds.
  const missing = findings.filter(f => f.code === 'content-word-missing').length
  return {valid: !findings.length, findings, coverage: {contentWords, missing, covered: contentWords - missing}}
}

/** Clause coverage of a reading (evaluation audit M2, 2026-12-11): each clause of the syntax circuits (syntax.clause)
 * by its content word (the verb, or for an auxiliary or copula verb the head of its complement), covered when some goal
 * holds that word as a value (any base form). -> {clauses, covered, uncovered: [word]}; a clause with no content word
 * is not counted. */
export function clauseCoverage({goals, syntax}) {
  const values = new Set()
  for (const sop of goals) {
    let ws
    try { ws = parseGoalCircuit(sop) } catch { continue }
    for (const w of ws) for (const [, v] of valuesOf(w)) { const l = v.toLowerCase(); values.add(l); for (const p of l.split(/[-\s]+/u)) values.add(p) }
  }
  const held = word => values.has(word.toLowerCase()) || [...baseForms(word)].some(f => values.has(f.toLowerCase()))
  const content = text => (text ?? '').split(/\s+/u).filter(w => /[\p{L}\p{N}]/u.test(w) && !grammarWord(w))
  const out = {clauses: 0, covered: 0, uncovered: []}
  for (const sop of (syntax ?? []).filter(Boolean)) {
    let ws
    try { ws = parseGoalCircuit(sop) } catch { continue }
    const byId = new Map(ws.map(w => [w.id, w]))
    for (const w of ws) {
      if (w.type !== 'syntax.clause') continue
      let words = content(valuesOf(w).find(([k]) => k === 'verb')?.[1])
      if (!words.length) for (const [k, raw] of w.slots) {
        if (k !== 'complement') continue
        const t = raw.startsWith('$') ? byId.get(raw.slice(1)) : null
        words = content(t ? valuesOf(t).find(([q]) => q === 'head' || q === 'verb')?.[1] : raw.startsWith('"') ? JSON.parse(raw) : null)
        if (words.length) break
      }
      if (!words.length) continue
      out.clauses++
      if (words.some(held)) out.covered++; else out.uncovered.push(words.join(' '))
    }
  }
  return out
}
