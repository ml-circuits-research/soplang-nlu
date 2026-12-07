// Pass 2 of goal-rules: references bound within the text and the session.
//   Attachments: the phrase of an instruction that points at an attachment ("the following text", "this code") is
//     the attachment; the attachment takes its head as concept.
//   Names: the same name names the same thing.
//   Pronouns: by recency, agreement and grammatical role, the salience approach of Lappin and Leass (1994): a
//     candidate weighs by its role (subject 80, complement 50, end of a relation 40, other 30), halved for every part
//     (sentence) between it and the pronoun; a person pronoun adds 30 to a person-like candidate, "it" takes 30 from
//     one. A non-reflexive pronoun does not take the subject of its own clause; a reflexive takes only that.
//     Things joined by "and" are also one plural candidate. A candidate in the same role of an earlier action with
//     the same concept adds 60 (parallel predicates).
//   Definite phrases: "the X", "this X" take up the latest earlier thing with the concept X whose descriptions include
//     all of their own.
//   "one": "the last one" copies the latest earlier thing with a concept, without its quantity.
//   Fragments: "And in Paris?" continues the latest earlier goal, with the keys the fragment gives replaced.
// Every choice among several candidates goes through decide() (decisions.mjs) and is logged.
import {count, decide, get, node, put, resolved} from './decisions.mjs'

const ROLE = {subject: 80, attachment: 80, complement: 50, relation: 40, other: 30}
const PERSON_CUE = 30
const PARALLEL = 60
const DESCRIPTIVE = new Set(['property', 'most', 'more', 'less', 'least'])

/** The nodes of a node tree, in order of position (not following bindings). */
export function nodesOf(root) {
  const out = [], seen = new Set(), queue = [root]
  while (queue.length) {
    const n = queue.shift()
    if (!n || seen.has(n)) continue
    seen.add(n); out.push(n)
    for (const [, v] of n.slots) if (v.node) queue.push(v.node)
  }
  return out
}

const describe = n => {
  const r = resolved({node: n})?.node ?? n
  return r.kind === 'attachment' ? 'attachment:' + (r.concept ?? r.cue) : r.kind === 'ref' ? r.word : (r.concept ?? r.names.join(' ') ?? '?')
}
const before = (m, ref) => m.part < ref.part || m.part === ref.part && m.position < ref.position

const POINTING_ALONE = new Set(['this', 'that', 'these', 'those'])
// Fix 5: "this"/"that" said alone may mean a whole earlier clause; the latest clause before it weighs CLAUSE.
const CLAUSE = 100
// Fix 6: a singular name may be "they" (an organisation, a system, a person of unstated gender): weighs this less.
const SINGULAR_THEY = 40
// Fix 6: "he", "she" with no person candidate: the CANDIDATES heaviest things are kept as alternatives (`either`).
const CANDIDATES = 3
const nameOf = n => n?.kind === 'thing' && n.names.length > 0
const personValue = v => v.atom === 'user' || v.atom === 'assistant' || nameOf(v.node) || v.node?.kind === 'ref' && v.node.referent === 'person'

export function bindReferences(memory, text) {
  memory.currentText = text
  for (const unit of text.units.filter(u => u.kind === 'attachment')) bindAttachment(memory, text, unit)
  for (const unit of text.units) {
    if (unit.kind === 'fragment') continueFragment(memory, unit)
    const nodes = nodesOf(unit.node).sort((a, b) => (a.part - b.part) || ((a.position ?? 0) - (b.position ?? 0)))
    for (const n of nodes) {
      if (n.target) continue
      if (n.kind === 'ref') bindPronoun(memory, n)
      else if (n.kind === 'thing' && n.refKind === 'one') bindOne(memory, n)
      else if (n.kind === 'thing' && n.names.length && !n.concept) bindName(memory, n)
      else if (n.kind === 'thing' && n.sign === 'known' && n.concept && !n.slots.some(([k]) => k === 'possessor')) bindDefinite(memory, n)
    }
  }
}

function bindAttachment(memory, text, unit) {
  const a = unit.node, partIndex = unit.part.index
  const candidates = memory.mentions.filter(m => m.node?.kind === 'thing' && m.turn === text.turn && (m.node.pointing || m.node.demonstrative) &&
    Math.abs(m.part - partIndex) <= 1 && m.node.concept)
    .map(m => ({label: m.node.concept, weight: -Math.abs(m.part - partIndex) + (m.node.pointing ? 0.5 : 0), value: m.node}))
  const choice = decide(memory, 'attachment-target', candidates, {part: unit.part})
  if (choice) { a.concept = choice.value.concept; choice.value.target = {node: a} }
  // No phrase names it: the attachment has no concept (the user did not call it anything).
  else count(memory, 'attachmentsWithoutName')
}

function bindName(memory, n) {
  const key = n.names.join(' ')
  if (memory.names.has(key) && memory.names.get(key) !== n && n.slots.length === 0) n.target = {node: memory.names.get(key)}
  else if (!memory.names.has(key)) memory.names.set(key, n)
}

function bindPronoun(memory, ref) {
  const candidates = []
  for (const m of memory.mentions) {
    if (m.node === ref || !before(m, ref)) continue
    // A reference marked outside the text may be taken up again ("I tried this and it didn't help"): the same outside thing.
    if (m.node && m.node.kind === 'ref' && !m.node.target && !m.node.outside) continue
    const target = m.group ? null : resolved({node: m.node})
    if (target?.node?.kind === 'ref' && !target.node.target) continue
    if (target?.node === ref) continue
    if (ref.refKind === 'pronoun' && m.subjectOf && m.subjectOf === ref.clause) continue
    // Nor the subject its own clause takes from the clause above ("The principal wants to resolve this": not the principal).
    if (ref.refKind === 'pronoun' && m.node && memory.events.get(ref.clause)?.slots.some(([k, v]) => k === 'agent' && v.node && (v.node === m.node || resolved(v)?.node === (target?.node ?? m.node)))) continue
    if (m.node && m.node.uid === ref.clause) continue   // the thing the pronoun itself hangs on ("40% of them")
    // A possessive never means the noun it stands on ("her condition": "her" is not the condition).
    if (ref.host && (m.node === ref.host || target?.node === ref.host)) continue
    if (ref.refKind === 'reflexive' && m.subjectOf !== ref.clause) continue
    const number = m.group ? 'plural' : m.node?.kind === 'ref' ? (m.node.target?.group ? 'plural' : m.number) : m.number
    const singularThey = ref.number === 'plural' && !ref.referent && number === 'singular' && nameOf(target?.node ?? m.node)
    if (ref.number && number && ref.number !== number && !singularThey) continue
    let weight = ROLE[m.role] ?? ROLE.other
    if (singularThey) weight -= SINGULAR_THEY
    const person = m.personLike || m.personHint || (m.group && m.group.every(personValue))
    if (ref.referent === 'person' && person) weight += PERSON_CUE
    if (ref.referent === 'thing' && m.personLike) weight -= PERSON_CUE
    // Parallel predicates: a candidate in the same role of an earlier action with the same concept ("My laptop is
    // slow." … "Why is it slow?").
    const theirs = memory.events.get(m.clause), ours = memory.events.get(ref.clause)
    if (theirs && ours && theirs !== ours && theirs.concept && theirs.concept === ours.concept && m.role === ref.role) weight += PARALLEL
    weight /= 2 ** (ref.part - m.part)
    candidates.push({label: m.group ? m.group.map(v => v.word ?? (v.node ? describe(v.node) : v.atom)).join('+') : describe(m.node), weight, value: m, person: !!person})
  }
  // Fix 5: the latest clause of the same turn before "this"/"that" said alone (not the clause it is in).
  const text0 = memory.currentText
  if (POINTING_ALONE.has(ref.word) && ref.number === 'singular' && text0 && ref.turn === text0.turn) {
    const own = memory.events.get(ref.clause)
    const clause = text0.units.filter(u => u.kind === 'clause' && u.node?.kind === 'event' && u.node !== own && u.node.uid !== ref.clause &&
      (u.part.index < ref.part || u.part.index === ref.part && u.position < ref.position) && !holds(u.node, ref)).at(-1)
    if (clause) candidates.push({label: 'clause:' + (clause.node.concept ?? '?'), weight: CLAUSE / 2 ** (ref.part - clause.part.index),
      value: {node: clause.node, part: clause.part.index, turn: clause.part.turn, clause: true}})
  }
  // Fix 6: "he", "she" take only persons (names, the user's or the addressee's people, persons said before); with
  // none, the reference stays undecided with the heaviest things as alternatives.
  let alternatives = null
  if (ref.referent === 'person' && ref.refKind !== 'reflexive') {
    const persons = candidates.filter(c => c.person)
    if (persons.length) candidates.splice(0, candidates.length, ...persons)
    else if (candidates.length) { alternatives = [...candidates].sort((a, b) => b.weight - a.weight).slice(0, CANDIDATES); candidates.length = 0 }
  }
  // Session rule: after an unseen reply, "this", "that", "these", "those" said alone with nothing before them in the
  // same turn point at that reply (or what it said): outside the text, never a thing of an earlier turn (settled
  // cases 14 and 17).
  const text = memory.currentText
  if (text?.afterUnseenReply && ref.turn === text.turn && POINTING_ALONE.has(ref.word) && !candidates.some(c => c.value.turn === text.turn)) {
    decide(memory, 'reference', candidates, {chosen: null, part: {index: ref.part}, word: ref.word})
    memory.decisions.at(-1).outside = true
    ref.undecided = true; ref.outside = true; count(memory, 'outsideReferences')
    return
  }
  if (alternatives) {
    decide(memory, 'reference', alternatives, {chosen: null, part: {index: ref.part}, word: ref.word})
    memory.decisions.at(-1).alternatives = alternatives.map(c => c.label)
    ref.undecided = true; ref.alternatives = alternatives.map(c => c.value); count(memory, 'personReferencesWithAlternatives')
    return
  }
  const choice = decide(memory, 'reference', candidates, {part: {index: ref.part}, word: ref.word})
  if (!choice) { ref.undecided = true; count(memory, 'undecidedReferences'); (memory.stats.undecidedWords ??= {})[ref.word] = (memory.stats.undecidedWords[ref.word] ?? 0) + 1; return }
  const m = choice.value
  // for measurement only: the part where the chosen thing itself was said (a chain of references followed back)
  memory.decisions.at(-1).at = m.group ? m.part : resolved({node: m.node})?.node?.part ?? m.part
  ref.target = m.group ? {group: m.group} : (resolved({node: m.node}).group ? {group: resolved({node: m.node}).group} : {node: resolved({node: m.node}).node})
}

/** Whether a node holds the reference somewhere below it (the clause a pronoun stands in, through nested clauses). */
function holds(root, ref) {
  return nodesOf(root).includes(ref)
}

const descriptions = n => n.slots.filter(([k]) => DESCRIPTIVE.has(k)).map(([k, v]) => k + '=' + (v.word ?? ''))
function bindDefinite(memory, n) {
  if (!n.definite && !n.demonstrative) return
  const own = descriptions(n)
  const candidates = memory.mentions.filter(m => m.node && m.node !== n && before(m, n)).map(m => resolved({node: m.node})?.node)
    .filter(t => t && t !== n && t.kind === 'thing' && t.concept === n.concept && own.every(d => descriptions(t).includes(d)))
  const unique = [...new Set(candidates)]
  if (!unique.length) return
  const choice = decide(memory, 'definite', unique.map(t => ({label: t.concept + (descriptions(t).length ? '[' + descriptions(t).join(',') + ']' : ''), value: t})), {rule: 'latest', part: {index: n.part}, word: n.concept})
  if (choice) n.target = {node: choice.value}
}

function bindOne(memory, n) {
  if (n.partitive) {
    // "one of the cookies": one of the things named after "of".
    const source = resolved({node: n.partitive})?.node
    n.concept = source?.concept ?? (n.number === 'plural' ? 'ones' : 'one')
    if (!n.slots.some(([k]) => k === 'quantity') && n.number !== 'plural') n.slots.unshift(['quantity', {num: 1}])
    return
  }
  const candidates = memory.mentions.filter(m => m.node && m.node !== n && before(m, n)).map(m => resolved({node: m.node})?.node)
    .filter(t => t && t !== n && t.kind === 'thing' && t.concept && !t.refKind)
  const unique = [...new Set(candidates)]
  const choice = decide(memory, 'one-anaphora', unique.map(t => ({label: t.concept, value: t})), {rule: 'latest', part: {index: n.part}})
  if (!choice) { n.concept = n.number === 'plural' ? 'ones' : 'one'; n.undecided = true; count(memory, 'undecidedReferences'); return }
  const source = choice.value
  n.concept = source.concept
  n.copiedFrom = source
  n.slots = [...source.slots.filter(([k]) => k !== 'quantity'), ...n.slots]
}

function continueFragment(memory, unit) {
  // A fragment continues a goal of an earlier turn only when it asks ("And how to play?"); otherwise ("Thank you for
  // your help, but …") the earlier goal is not copied in (session rule).
  const earlier = memory.goals.filter(g => g.node.kind !== 'attachment' && g.kind !== 'expressive' && g.kind !== 'attachment' && (g.node.concept || g.node.names.length) &&
    (g.turn === unit.part.turn || unit.question))
  const choice = decide(memory, 'fragment', earlier.map(g => ({label: g.node.concept ?? g.node.names.join(' '), value: g})), {rule: 'latest', part: unit.part})
  const host = unit.node
  if (!choice) {
    // "And the museum?", "How about an Indian restaurant?": the thing said is the goal.
    const thing = (host.slots.find(([k, v]) => k === 'theme' && v.node) ?? host.slots.find(([k, v]) => k === 'topic' && v.node))?.[1].node
    if (thing) { unit.kind = 'thing'; unit.node = thing; unit.mood = 'fragment' }
    else { unit.kind = 'dropped'; count(memory, 'fragmentsWithoutGoal') }
    return
  }
  const g = choice.value, source = g.node
  const copy = node(source.kind, {concept: source.concept, names: [...source.names], part: unit.part.index, position: unit.position,
    tense: source.tense, aspect: source.aspect, modality: source.modality, polarity: source.polarity, sign: source.sign, flags: source.flags})
  const given = new Set(host.slots.map(([k]) => k))
  copy.slots = [...source.slots.filter(([k]) => !given.has(k)), ...host.slots]
  unit.node = copy; unit.kind = 'clause'; unit.mood = g.mood; unit.flags = g.flags ?? {}; unit.continues = g
  if (unit.question && g.mood === 'statement') unit.mood = 'question'
}

export {get, put}
