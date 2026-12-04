// goal-rules: the deterministic baseline of the semantic-goal layer (docs/semantic-goal/README.md, "Planned
// strategies"). It reads the syntax circuits of a session's parts and writes one goal circuit per independent clause.
//   Kind: from the clause form and function words (words.mjs).
//   Antecedent: by recency, number agreement and grammatical role, the salience approach of Lappin and Leass (1994):
//     a candidate's weight is its role (subject 80, complement 50, end of a relation 40), halved for every part
//     (sentence) between it and the pronoun; a pronoun takes the heaviest candidate that agrees with it.
//     Nominals joined by "and" ("Tom and Maria") are also one plural candidate; "or" offers a choice, not a group.
//   Definite phrases: "the X" and "this X" take up an earlier nominal with the head X whose descriptive dependents
//     include all of their own ("the jar" after "the cookie jar"; not "the green chairs" after "10 blue chairs").
//   Givens: the clauses that hold an antecedent, the clauses that share a referent with those (coreference), the
//     statements made earlier in the same text (for a question or a request), the constraints of the same text, and
//     the standing constraints of the session.
// The strategy keeps its memory in the object the session passes in: parts, units (one per goal) and referents.
import {closure, numberOf, parseGoalCircuit, refsOf, THIRD_PERSON, valuesOf} from '../../lib/semantic-goal.mjs'
import {readerInput, validateSyntax} from '../../lib/syntax.mjs'
import {CARDINAL, DEMONSTRATIVE, DETERMINER, FIRST_SECOND, FUNCTION, LIMIT, MODAL, NEUTER, NOT_REFERRING, PERSONAL, POSSESSIVE, QUESTION,
  SCOPE, SHOW, WORKED_OUT} from './words.mjs'

const ROLE = {subject: 80, complement: 50, relation: 40, other: 30}
const PERSON_CUE = 30
const LETTER = {'syntax.clause': 'c', 'syntax.nominal': 'n', 'syntax.relation': 'r', 'syntax.coordination': 'k'}
const keyOf = ref => ref.part.index + ':' + ref.id
const value = (wire, key) => valuesOf(wire).find(([k]) => k === key)?.[1]
const values = (wire, key) => valuesOf(wire).filter(([k]) => k === key).map(([, v]) => v)
const lower = text => (text ?? '').toLowerCase()

// ---- a part: its wires, where their words stand, and the marks between the words
function readPart(memory, turn, {text, sop}) {
  const part = {index: memory.parts.length, turn, text, wires: sop ? parseGoalCircuit(sop) : [], first: new Map(), last: new Map(),
    owner: [], words: [], gaps: readerInput(text).gaps}
  part.byId = new Map(part.wires.map(wire => [wire.id, wire]))
  if (sop) for (const {wire, first, last} of validateSyntax(text, sop).placements) {
    part.first.set(wire, Math.min(part.first.get(wire) ?? Infinity, first))
    part.last.set(wire, Math.max(part.last.get(wire) ?? -1, last))
    for (let i = first; i <= last; i++) part.owner[i] = wire
  }
  part.words = readerInput(text).words
  // The wire that ties each wire in (its parent), and the role of each nominal.
  part.parent = new Map(), part.role = new Map()
  for (const wire of part.wires) {
    if (wire.type === 'syntax.relation') for (const to of refsOf(wire, 'to')) { part.parent.set(to, refsOf(wire, 'from')[0]); part.role.set(to, 'relation') }
    else for (const [key, raw] of wire.slots) if (raw.startsWith('$')) {
      part.parent.set(raw.slice(1), wire.id)
      if (key === 'subject' || key === 'complement') part.role.set(raw.slice(1), key)
    }
  }
  memory.parts.push(part)
  return part
}
const span = (part, ids) => {
  const firsts = [...ids].map(id => part.first.get(id)).filter(n => n !== undefined)
  return [Math.min(...firsts), Math.max(...[...ids].map(id => part.last.get(id) ?? -1))]
}
const clauseOf = (part, id) => {
  for (let at = id, guard = 0; at && guard < 50; at = part.parent.get(at), guard++) if (part.byId.get(at)?.type === 'syntax.clause') return part.byId.get(at)
  return null
}

// ---- units: the independent clauses of a part, one goal each
const hasRelationFrom = (part, id) => part.wires.some(w => w.type === 'syntax.relation' && refsOf(w, 'from').includes(id))
function listenerOnly(part, wire) {
  if (wire.type === 'syntax.coordination') return refsOf(wire, 'conjunct').every(id => listenerOnly(part, part.byId.get(id)))
  return wire.type === 'syntax.clause' && !hasRelationFrom(part, wire.id) &&
    wire.slots.every(([key, raw]) => key === 'discourse' || key === 'form' && raw === 'fragment')
}
const formOf = wire => wire?.slots.find(([key]) => key === 'form')?.[1]
const standsAlone = wire => wire.type === 'syntax.clause' && (formOf(wire) === 'imperative' || refsOf(wire, 'subject').length > 0)

function unitsOf(part) {
  const tied = new Set(part.wires.flatMap(w => w.type === 'syntax.relation' ? refsOf(w, 'to') : refsOf(w)))
  const roots = part.wires.filter(w => (w.type === 'syntax.clause' || w.type === 'syntax.coordination') && !tied.has(w.id))
  const out = []
  for (const root of roots) {
    if (listenerOnly(part, root)) continue
    const conjuncts = root.type === 'syntax.coordination' ? refsOf(root, 'conjunct').map(id => part.byId.get(id)) : []
    // Clauses joined side by side become separate goals when each could stand alone.
    if (conjuncts.length && !hasRelationFrom(part, root.id) && conjuncts.every(c => listenerOnly(part, c) || standsAlone(c))) {
      out.push(...conjuncts.filter(c => !listenerOnly(part, c)).map(c => c.id))
    } else out.push(root.id)
  }
  return out.map(root => ({members: [{part, root, ids: closure(part.wires, [root])}]}))
    .sort((a, b) => span(part, a.members[0].ids)[0] - span(part, b.members[0].ids)[0])
}
const rootWire = unit => unit.members[0].part.byId.get(unit.members[0].root)
const ownWords = member => member.part.words.map((word, i) => member.ids.has(member.part.owner[i]) ? lower(word) : null).filter(Boolean)
const hasSequence = (words, sequences) => sequences.some(seq => words.some((_, i) => seq.every((w, k) => words[i + k] === w)))

// A command, or a question that asks the listener to do something ("Can you fix it?").
function instruction(unit) {
  const root = rootWire(unit), form = formOf(root)
  if (form === 'imperative' || form === 'nonfinite') return true
  if (form !== 'interrogative') return false
  const {part} = unit.members[0]
  const subject = refsOf(root, 'subject').map(id => part.byId.get(id))[0]
  return lower(subject && value(subject, 'head')) === 'you' && MODAL.has(lower(values(root, 'auxiliary')[0]))
}

// ---- referents
function find(memory, key) { while (memory.same.get(key) !== key && memory.same.has(key)) key = memory.same.get(key); return key }
function join(memory, a, b) {
  for (const key of [a, b]) if (!memory.same.has(key)) memory.same.set(key, key)
  memory.same.set(find(memory, a), find(memory, b))
}
const isName = head => /^\p{Lu}/u.test(head) && !FUNCTION.has(lower(head)) && !FIRST_SECOND.has(lower(head)) && !THIRD_PERSON.has(lower(head))
const personLike = wire => isName(value(wire, 'head') ?? '') || POSSESSIVE.has(lower(values(wire, 'dependent')[0])) && !NEUTER.has(lower(values(wire, 'dependent')[0]))

// The nominals of earlier units that a pronoun or a definite phrase can take up, each as the referent it stands for:
// a mention that was itself resolved stands for its antecedent.
function mentions(memory, unit) {
  const out = []
  for (const earlier of memory.units) {
    if (earlier === unit || earlier.kind === 'material' || earlier.index > unit.index) continue
    for (const member of earlier.members) out.push(...mentionsIn(memory, member))
  }
  return out
}
// The mentions of one member (one clause of a unit): its nominals, and its nominals joined by "and" as one plural thing.
const isNominalCoordination = (part, wire) => wire.type === 'syntax.coordination' && lower(value(wire, 'conjunction')) === 'and' &&
  refsOf(wire, 'conjunct').every(id => part.byId.get(id)?.type === 'syntax.nominal')
function mentionsIn(memory, {part, ids}) {
  const out = []
  for (const id of ids) {
    const wire = part.byId.get(id)
    if (clauseOf(part, id)?.slots.some(([key]) => key === 'negation')) continue   // nothing under "not" is introduced
    const ref = {part, id}
    if (isNominalCoordination(part, wire)) { out.push({mention: ref, wire, referent: ref, number: 'plural'}); continue }
    if (wire.type !== 'syntax.nominal') continue
    const head = lower(value(wire, 'head'))
    if (FIRST_SECOND.has(head) || QUESTION.has(head) || NOT_REFERRING.has(head) || CARDINAL.test(head)) continue
    const referent = memory.antecedentOf.get(keyOf(ref)) ?? (THIRD_PERSON.has(head) ? null : ref)
    if (referent) out.push({mention: ref, wire, referent, number: memory.numberOf.get(keyOf(referent)) ?? numberOf(wire)})
  }
  return out
}

function resolvePronoun(memory, unit, part, wire) {
  const head = lower(value(wire, 'head')), number = numberOf(wire)
  let best = null
  for (const {mention, wire: candidate, referent, number: theirs} of mentions(memory, unit)) {
    if (number && theirs && number !== theirs) continue
    let weight = ROLE[mention.part.role.get(mention.id)] ?? ROLE.other
    if (PERSONAL.has(head)) weight += personLike(candidate) ? PERSON_CUE : 0
    if (NEUTER.has(head)) weight -= personLike(candidate) ? PERSON_CUE : 0
    weight /= 2 ** (part.index - mention.part.index)
    const at = [mention.part.index, mention.part.first.get(mention.id) ?? 0]
    if (!best || weight > best.weight || weight === best.weight && (at[0] > best.at[0] || at[0] === best.at[0] && at[1] > best.at[1])) best = {weight, referent, at}
  }
  return best?.referent ?? null
}

// "the party" after "a birthday party", "this jar" after "the cookie jar": a nominal opened by "the" or a
// demonstrative whose head repeats the head of an earlier nominal, and whose descriptive dependents (all but
// determiners) are all among the earlier nominal's: "the green chairs" or "the second bush" names another thing.
const descriptive = wire => values(wire, 'dependent').map(lower).filter(word => !DETERMINER.has(word))
function resolveDefinite(memory, unit, wire) {
  const opener = lower(values(wire, 'dependent')[0])
  if (opener !== 'the' && !DEMONSTRATIVE.has(opener)) return null
  const head = lower(value(wire, 'head')), own = descriptive(wire)
  return mentions(memory, unit).filter(m => m.wire.type === 'syntax.nominal' && lower(value(m.wire, 'head')) === head &&
    own.every(word => descriptive(m.wire).includes(word))).at(-1)?.referent ?? null
}

function resolve(memory, unit) {
  unit.anaphora = [], unit.unresolved = []
  const member = unit.members[0], {part} = member
  const bind = (anaphor, antecedents) => {
    unit.anaphora.push({anaphor, antecedents})
    if (antecedents.length === 1 && part.byId.get(anaphor.id).type === 'syntax.nominal') {
      memory.antecedentOf.set(keyOf(anaphor), antecedents[0]); join(memory, keyOf(anaphor), keyOf(antecedents[0]))
      if (antecedents[0].part.byId.get(antecedents[0].id).type === 'syntax.coordination') memory.numberOf.set(keyOf(antecedents[0]), 'plural')
    }
  }
  const done = new Set()
  if (unit.cataphor) {
    // The instruction before a colon: its first complement stands for the material after the colon.
    const [complement] = refsOf(rootWire(unit), 'complement')
    if (complement) { bind({part, id: complement}, unit.cataphor.members.map(m => ({part: m.part, id: m.root}))); done.add(complement) }
  }
  const root = rootWire(unit)
  if (formOf(root) === 'fragment') {
    // A fragment leaves words out: it continues the latest clause that has a verb.
    const earlier = memory.units.filter(u => u.index < unit.index && u.kind !== 'material' && formOf(rootWire(u)) !== 'fragment').at(-1)
    if (earlier) { bind({part, id: root.id}, earlier.members.map(m => ({part: m.part, id: m.root}))); unit.continues = earlier }
    else unit.unresolved.push({part, id: root.id})
  }
  const nominals = [...member.ids].map(id => part.byId.get(id)).filter(w => w.type === 'syntax.nominal' && !done.has(w.id))
    .sort((a, b) => (part.first.get(a.id) ?? 0) - (part.first.get(b.id) ?? 0))
  for (const wire of nominals) {
    const head = lower(value(wire, 'head'))
    if (THIRD_PERSON.has(head)) {
      const referent = resolvePronoun(memory, unit, part, wire)
      if (referent) bind({part, id: wire.id}, [referent]); else unit.unresolved.push({part, id: wire.id})
    } else {
      const referent = resolveDefinite(memory, unit, wire)
      if (referent) bind({part, id: wire.id}, [referent])
    }
    // The same name names the same referent.
    if (isName(value(wire, 'head') ?? '') && !values(wire, 'dependent').length) {
      const name = 'name:' + value(wire, 'head')
      if (memory.names.has(name)) join(memory, keyOf({part, id: wire.id}), memory.names.get(name)); else memory.names.set(name, keyOf({part, id: wire.id}))
    }
  }
}

// ---- givens and kind
const unitKeys = (memory, unit) => unit.members.flatMap(({part, ids}) => [...ids].map(id => find(memory, keyOf({part, id}))))
function bearing(memory, unit) {
  const holders = memory.units.filter(u => u !== unit && u.kind !== 'material' && u.kind !== 'query' && u.index < unit.index)
  const contains = (u, ref) => u.members.some(m => m.part === ref.part && m.ids.has(ref.id))
  const givens = new Set(holders.filter(u => unit.anaphora.some(a => a.antecedents.some(ref => contains(u, ref)) &&
    unit.members[0].part.byId.get(a.anaphor.id).type === 'syntax.nominal')))
  const referents = new Set([...unitKeys(memory, unit), ...[...givens].flatMap(u => unitKeys(memory, u))])
  for (let grown = true; grown;) {
    grown = false
    for (const u of holders) if (!givens.has(u) && unitKeys(memory, u).some(key => referents.has(key))) {
      givens.add(u); unitKeys(memory, u).forEach(key => referents.add(key)); grown = true
    }
  }
  return [...givens]
}

function kindOf(unit) {
  const root = rootWire(unit), form = formOf(root), member = unit.members[0]
  if (form === 'fragment') return unit.continues?.kind ?? (member.part.gaps.at(-1).includes('?') ? 'query' : 'info')
  if (instruction(unit)) {
    const words = ownWords(member)
    if (root.slots.some(([key]) => key === 'negation') && form === 'imperative' || hasSequence(words, LIMIT) || hasSequence(words, SCOPE)) return 'constraint'
    return SHOW.has(lower(value(root, 'verb'))) ? 'query' : 'task'
  }
  if (form === 'interrogative') {
    if (!unit.givens.length) return 'query'
    const asks = ownWords(member).filter(word => QUESTION.has(word))
    return asks.some(word => WORKED_OUT.has(word)) ? 'task' : 'query'
  }
  return 'info'
}

// ---- writing a goal circuit
function writeGoal(memory, unit) {
  const ids = new Map(), count = {}, entries = []
  const fresh = letter => letter + (count[letter] = (count[letter] ?? 0) + 1)
  const copy = (part, keep) => {
    for (const wire of part.wires) if (keep.has(wire.id) && !ids.has(keyOf({part, id: wire.id}))) {
      ids.set(keyOf({part, id: wire.id}), fresh(LETTER[wire.type])); entries.push({part, wire})
    }
  }
  const anaphora = list => list.forEach(a => entries.push({anaphora: a, id: fresh('a')}))
  for (const member of unit.members) copy(member.part, member.ids)
  if (unit.kind !== 'material') anaphora(unit.anaphora)
  for (const given of unit.givens) {
    for (const member of given.members) copy(member.part, member.ids)
    anaphora(given.anaphora.filter(a => ids.has(keyOf(a.anaphor))))
  }
  // Antecedents that no given holds are copied with what hangs on them.
  for (let i = 0; i < entries.length; i++) for (const ref of entries[i].anaphora?.antecedents ?? []) {
    if (!ids.has(keyOf(ref))) copy(ref.part, closure(ref.part.wires, [ref.id]))
  }
  const to = ref => '$' + ids.get(keyOf(ref))
  const goal = [`@g1 semantic-goal.${unit.kind}`, ...unit.members.map(m => 'content=' + to({part: m.part, id: m.root})),
    ...unit.givens.flatMap(g => g.members.map(m => 'given=' + to({part: m.part, id: m.root}))),
    ...(unit.kind === 'material' ? [] : unit.unresolved.map(ref => 'unresolved=' + to(ref)))].join(' ')
  const lines = entries.map(entry => entry.anaphora
    ? `@${entry.id} semantic-goal.anaphora anaphor=${to(entry.anaphora.anaphor)} ` + entry.anaphora.antecedents.map(ref => 'antecedent=' + to(ref)).join(' ')
    : [`@${ids.get(keyOf({part: entry.part, id: entry.wire.id}))} ${entry.wire.type}`,
      ...entry.wire.slots.map(([key, raw]) => key + '=' + (raw.startsWith('$') ? to({part: entry.part, id: raw.slice(1)}) : raw))].join(' '))
  const unresolved = unit.kind === 'material' ? [] : unit.unresolved.map(ref => valuesOf(ref.part.byId.get(ref.id)).map(([, v]) => v).join(' '))
  return {kind: unit.kind, sop: [goal, ...lines].join('\n'), unresolved}
}

/** The strategy object the session (lib/goal-session.mjs) calls. read() takes the syntax circuits of the parts of one
 * new text ({text, sop} each, sop null when the reader failed) and returns the goals of that text only. */
export const goalRules = {
  name: 'goal-rules',
  schema: 'semantic-goal',
  read(memory, {turn, parts}) {
    memory.parts ??= []; memory.units ??= []; memory.same ??= new Map(); memory.names ??= new Map(); memory.antecedentOf ??= new Map(); memory.numberOf ??= new Map()
    let units = parts.map(p => readPart(memory, turn, p)).flatMap(part => part.wires.length ? unitsOf(part) : [])
    // Material: what follows an instruction that ends with a colon, to the end of the text, is one material goal.
    const opener = units.findIndex((unit, i) => i < units.length - 1 && instruction(unit) &&
      unit.members[0].part.gaps[span(unit.members[0].part, unit.members[0].ids)[1] + 1]?.includes(':'))
    if (opener >= 0) {
      const material = {members: units.slice(opener + 1).flatMap(u => u.members), kind: 'material', anaphora: [], unresolved: [], givens: []}
      units = [...units.slice(0, opener + 1), material]
      units[opener].cataphor = material
    }
    for (const unit of units) {
      unit.index = memory.units.length; unit.turn = turn
      memory.units.push(unit)
      if (unit.kind === 'material') continue
      resolve(memory, unit)
      unit.givens = bearing(memory, unit)
      // A question or a request takes the statements made before it in the same text.
      if (instruction(unit) || formOf(rootWire(unit)) === 'interrogative') {
        const stated = memory.units.filter(u => u.turn === turn && u.index < unit.index && u.kind === 'info')
        unit.givens = [...new Set([...unit.givens, ...stated])].sort((a, b) => a.index - b.index)
      }
      unit.kind = kindOf(unit)
      if (unit.kind === 'info' || unit.kind === 'constraint') unit.givens = []
    }
    // Constraints apply to the tasks of the same text; a constraint with no task there stands for the rest of the session.
    const tasks = units.filter(u => u.kind === 'task'), constraints = units.filter(u => u.kind === 'constraint')
    for (const c of constraints) { c.givens = tasks; c.standing = !tasks.length }
    for (const t of tasks) t.givens.push(...constraints)
    const standing = memory.units.filter(u => u.kind === 'constraint' && u.standing)
    for (const u of units) if (u.kind === 'task' || u.kind === 'query') u.givens = [...new Set([...u.givens, ...standing])].sort((a, b) => a.index - b.index)
    return units.map(unit => writeGoal(memory, unit))
  }
}
