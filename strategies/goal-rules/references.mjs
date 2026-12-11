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
// The entity registry of the session (lib/goal-session.mjs, createEntityRegistry) gives every thing an id that lasts
// across turns; each binding is a mention of an entity. It adds three explainable agreement rules (step 3):
//   a thing is a person when it is the doer of a verb marked agent=person in lexicon/en.goal/verbs.sop ("the villain
//     said"), when a clause opened by "who" hangs on it, or when "he"/"she" was bound to it before;
//   gender: an entity taken up by "he" is not taken by "she" (and the other way round), nor by "it";
//   a reference that nothing fits is outside the text: an entity of kind outside, never a guess.
// Every choice among several candidates goes through decide() (decisions.mjs) and is logged.
import {count, decide, get, node, put, resolved} from './decisions.mjs'
import {createEntityRegistry} from '../../lib/goal-session.mjs'
import {isClass, one, tables} from '../../lib/goal-words.mjs'
import {refHint} from './hints.mjs'
import {nounPart, nounSign} from './nounkind.mjs'
import {stackOn} from './switches.mjs'
import {chooseReference, logReference} from './refscore.mjs'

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
const TIME_KEYS = new Set(['time', 'duration', 'frequency'])
// Fix 5: "this"/"that" said alone may mean a whole earlier clause; the latest clause before it weighs CLAUSE.
const CLAUSE = 100
// Fix 6: a singular name may be "they" (an organisation, a system, a person of unstated gender): weighs this less.
const SINGULAR_THEY = 40
const CHAIN = 60
const APPOSITION = 1000
// Levels of a candidate (decide): FITS; DEMOTED, taken only when nothing fits; WEAK, taken only when nothing else is
// there; EXCLUDED, never taken (logged with its reason).
const FITS = 0, DEMOTED = 1, WEAK = 2, EXCLUDED = Infinity
const NO_PERSON = 30
/** Two personal pronouns of the same kind: person, number, gender and thing/person alike ("it", "its"; "she", "her"). */
const sameKind = (a, b) => !!a.case && !!b.case && a.number === b.number && (a.gender ?? null) === (b.gender ?? null) && (a.referent ?? null) === (b.referent ?? null)
const nameOf = n => n?.kind === 'thing' && n.names.length > 0
const personValue = v => v.atom === 'user' || v.atom === 'assistant' || nameOf(v.node) || v.node?.kind === 'ref' && v.node.referent === 'person'

export function bindReferences(memory, text) {
  memory.currentText = text
  memory.registry ??= createEntityRegistry()
  personEvidence(text)
  for (const unit of text.units.filter(u => u.kind === 'attachment')) bindAttachment(memory, text, unit)
  for (const unit of text.units) {
    if (unit.kind === 'fragment') continueFragment(memory, unit, text)
    const nodes = nodesOf(unit.node).sort((a, b) => (a.part - b.part) || ((a.position ?? 0) - (b.position ?? 0)))
    for (const n of nodes) {
      if (!n.target) {
        if (n.kind === 'ref') bindPronoun(memory, n)
        else if (n.kind === 'thing' && n.refKind === 'one') bindOne(memory, n)
        else if (n.kind === 'thing' && n.names.length && !n.concept) bindName(memory, n)
        else if (n.kind === 'thing' && n.sign === 'known' && n.concept && !n.slots.some(([k]) => k === 'possessor')) bindDefinite(memory, n)
        // Bug batch B12 (switch possessordef): "my sister" … "my sister": one entity when the possessor is the same.
        else if (n.kind === 'thing' && n.concept && stackOn('possessordef') && n.slots.some(([k]) => k === 'possessor')) bindDefinite(memory, n, true)
      }
      register(memory, n)
    }
  }
}

// ---- the entity registry
/** A thing of this text that is the doer of a verb of persons, or holds a clause opened by "who": a person hint. */
function personEvidence(text) {
  for (const unit of text.units) for (const n of nodesOf(unit.node)) {
    if (n.kind !== 'event' || !n.concept) continue
    const row = tables.verbs.get(n.concept)
    if (!row || one(row, 'agent') !== 'person') continue
    for (const [k, v] of n.slots) if (k === 'agent') {
      const t = resolved(v)?.node ?? v.node
      if (t?.kind === 'thing') t.personEvidence ??= 'agent of ' + n.concept
    }
  }
}
/** Register a node of the text: a bound reference or thing is a mention of its entity; an unbound thing a new entity. */
function register(memory, n) {
  const reg = memory.registry
  if (reg.entityOf(n) || !['thing', 'ref', 'attachment'].includes(n.kind) || n.none) return
  const at = {turn: memory.parts[n.part]?.turn ?? null, sentence: n.part ?? null}
  const word = n.kind === 'ref' ? n.word : n.concept ?? n.names.join(' ') ?? null
  if (n.target) {
    const t = resolved({node: n})
    if (t?.group) {
      const e = reg.add(t.group, {kind: 'group', number: 'plural', person: t.group.every(personValue) ? 'group' : null, ...at, word})
      return reg.mention(e, n, {...at, word})
    }
    const target = t?.node
    if (!target || target === n) return
    const e = reg.entityOf(target) ?? reg.add(target, entityFields(memory, target))
    return reg.mention(e, n, {...at, word})
  }
  if (n.kind === 'ref') {
    if (!n.undecided) return
    return reg.add(n, {kind: 'outside', number: n.number ?? null, person: n.referent === 'person' ? 'person' : null, ...at, word,
      evidence: [n.outsideOf === 'reply' ? 'the unseen reply' : 'nothing in the text fits']})
  }
  reg.add(n, entityFields(memory, n))
}
function entityFields(memory, n) {
  const evidence = [n.names.length ? 'a name' : null, n.personEvidence ?? null].filter(Boolean)
  return {kind: n.kind === 'attachment' ? 'attachment' : n.kind === 'event' ? 'clause' : 'thing', number: n.kind === 'thing' ? (n.plural || (get(n, 'quantity')?.num ?? 1) > 1 ? 'plural' : 'singular') : 'singular',
    person: n.personEvidence ? (n.plural ? 'group' : 'person') : null, turn: memory.parts[n.part]?.turn ?? null, sentence: n.part ?? null,
    word: n.concept ?? (n.names.join(' ') || null), evidence}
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

/** The numbers said with a name, its version or model ("Windows 95": 95, "Windows 3.1": "3.1", "XEV 9e": "9e"): a number,
 * or a word or bare thing with a digit, under property. Describing words ("the new X", "a sophisticated X") are left out:
 * the same thing is often described anew. */
const nameNumbers = n => n.slots.filter(([k]) => k === 'property').map(([, v]) => v.num != null ? String(v.num)
  : typeof v.word === 'string' ? v.word : v.node && !v.node.slots.length && !v.node.names.length ? v.node.concept : null)
  .filter(w => typeof w === 'string' && /\d/u.test(w)).map(w => w.toLowerCase())
/** 2026-12-11 (switch namevalues): a name said with a number is the earlier same name only when its numbers are the
 * earlier name's ("Windows 3.1" after "Windows 95" is another thing; "Windows 95" again is the same). Before, with
 * namesubset, any name with slots bound to the first name with the same words. */
const namesAgree = (later, earlier) => !stackOn('namevalues') || nameNumbers(later).every(w => nameNumbers(earlier).includes(w))

function bindName(memory, n) {
  const key = n.names.join(' ')
  const on = stackOn('namesubset')
  if (memory.names.has(key) && memory.names.get(key) !== n && (n.slots.length === 0 || on)) {
    const earlier = memory.names.get(key)
    if (namesAgree(n, earlier)) { n.target = {node: earlier}; return }
    // another thing with the same name words: the latest one that agrees, if one was said ("Windows 3.1" … "Windows 3.1")
    const same = (memory.namesAll?.get(key) ?? []).filter(t => t !== n && namesAgree(n, t)).at(-1)
    if (same) { n.target = {node: same}; return }
    ;(memory.namesAll ??= new Map()).set(key, [...(memory.namesAll.get(key) ?? []), n])
    count(memory, 'nameValuesKeptApart')
    return
  }
  // Bug batch B13 (switch namesubset): "Anna" after "Anna Smith": a name whose words are all words of one earlier
  // name (a first or last name of it) is that entity, when only one earlier name fits.
  if (on && !memory.names.has(key)) {
    const words = key.split(/\s+/u)
    const fits = [...new Set([...memory.names].filter(([k, t]) => t !== n && k !== key && words.every(w => k.split(/\s+/u).includes(w))).map(([, t]) => t))]
    if (fits.length === 1) { n.target = {node: fits[0]}; count(memory, 'nameSubsetBound'); return }
  }
  if (!memory.names.has(key)) memory.names.set(key, n)
}

/** How far back a candidate is, for the decay of its weight: sentences within the pronoun's turn. Bug batch B11 (switch
 * turndecay): a candidate of an earlier turn is as far as the sentences of the pronoun's own turn before it plus one
 * per turn back, and a quarter per sentence after it in its own turn (before, every sentence in between counted, so a
 * user's thing before a 10-sentence reply decayed by 2^11). */
export function distanceOf(memory, ref, m) {
  if (!stackOn('turndecay') || m.turn == null || ref.turn == null || m.turn === ref.turn) return ref.part - m.part
  const parts = memory.parts ?? []
  const first = parts.findIndex(p => p?.turn === ref.turn)
  let last = m.part
  while (parts[last + 1]?.turn === m.turn) last++
  return (first >= 0 ? Math.max(0, ref.part - first) : 0) + (ref.turn - m.turn) + (last - m.part) / 4
}

function bindPronoun(memory, ref) {
  // Every earlier mention is logged as a candidate. One that cannot be meant is excluded (level EXCLUDED, with its
  // reason); one that fits less well is demoted (decide() takes it only when no better candidate is there).
  const candidates = []
  // The doers of the text: the agents of actions, and things a clause describes ("a lady who wants ...").
  const doers = new Set()
  for (const e of memory.events.values()) for (const [k, v] of e.slots) if (k === 'agent' && v.node) { doers.add(v.node); const t = resolved(v)?.node; if (t) doers.add(t) }
  const actor = n => !!n && (doers.has(n) || n.kind === 'thing' && n.slots.some(([k, v]) => k === 'property' && v.node?.kind === 'event'))
  const doer = m => m.role === 'subject' || actor(m.node) || actor(resolved({node: m.node})?.node)
  // The things said as a time of an action, with the things they hold ("at 10:30 in the morning"); a clause said as a
  // time ("when the change aligns …") is not one: its things stay candidates.
  const timeNodes = new Set()
  const addTime = n => { if (n?.kind !== 'thing' || timeNodes.has(n)) return; timeNodes.add(n); for (const [, v] of n.slots) addTime(v.node) }
  for (const e of memory.events.values()) for (const [k, v] of e.slots) if (TIME_KEYS.has(k)) addTime(v.node)
  for (const m of memory.mentions) if (m.node?.kind === 'thing' && !m.node.names.length && /^\d/u.test(m.node.concept ?? '')) addTime(m.node)
  for (const m of memory.mentions) {
    if (m.node === ref || !before(m, ref)) continue
    const target = m.group ? null : resolved({node: m.node})
    const label = m.group ? m.group.map(v => v.word ?? (v.node ? describe(v.node) : v.atom)).join('+') : describe(m.node)
    const exclude = why => { candidates.push({label, weight: 0, value: m, level: EXCLUDED, reasons: [why]}) }
    // A reference marked outside the text may be taken up again ("I tried this and it didn't help"): the same outside thing.
    if (m.node && m.node.kind === 'ref' && !m.node.target && !m.node.outside) { exclude('an undecided reference'); continue }
    // Round 2, fix 8: an earlier personal pronoun left outside the text is taken up by a pronoun of the same kind
    // ("Could you tell me its genre and whether it was released": "it" is what "its" is; "She wanted to be a
    // detective like her dad"); any other undecided reference is no candidate.
    if (target?.node?.kind === 'ref' && !target.node.target && !(target.node.outside && sameKind(target.node, ref))) { exclude('an undecided reference'); continue }
    // 2026-12-08: the thing said with the pronoun with no linking word ("Abraham Lincoln, he served") is what it means;
    // no binding rule applies to it (it shares the pronoun's role).
    if (ref.apposition && (m.node === ref.apposition || target?.node === ref.apposition)) {
      candidates.push({label, weight: APPOSITION, value: m, person: !!(m.personLike || target?.node?.personEvidence), chain: 0, level: FITS, reasons: ['said with the pronoun (apposition)']})
      continue
    }
    // Principle B for pronouns: "he told him": "him" is not "he".
    if (ref.refKind === 'pronoun' && ref.clause && m.clause === ref.clause && m.node?.kind === 'ref' && m.node.refKind === 'pronoun') { exclude('binding: a pronoun of the same clause'); continue }
    if (target?.node === ref) { exclude('the pronoun itself'); continue }
    if (ref.refKind === 'pronoun' && m.subjectOf && m.subjectOf === ref.clause) { exclude('binding: the subject of its own clause'); continue }
    // Nor the subject its own clause takes from the clause above ("The principal wants to resolve this": not the principal).
    if (ref.refKind === 'pronoun' && m.node && memory.events.get(ref.clause)?.slots.some(([k, v]) => k === 'agent' && v.node && (v.node === m.node || resolved(v)?.node === (target?.node ?? m.node)))) { exclude('binding: the doer of its own clause'); continue }
    if (m.node && m.node.uid === ref.clause) { exclude('the thing the pronoun hangs on'); continue }   // "40% of them"
    // A possessive never means the noun it stands on ("her condition": "her" is not the condition).
    if (ref.host && (m.node === ref.host || target?.node === ref.host)) { exclude('the noun of the possessive'); continue }
    if (ref.refKind === 'reflexive' && m.subjectOf !== ref.clause) { exclude('a reflexive takes the subject of its clause'); continue }
    // Round 2, fix 3: a time is no antecedent of a pronoun: a clock time, a date or a number written as a thing ("at
    // 10:45", "17:30", "the 7th of this month"), or a thing said as the time, duration or frequency of an action
    // ("until the 11th of March"), with the things they hold.
    if (m.node?.kind === 'thing' && timeNodes.has(m.node)) { exclude('a time'); continue }
    // Round 2, fix 4 (principle B with the gap of a relative clause): a personal pronoun never means the thing its own
    // clause hangs on: the head of a relative clause, which fills a role of that clause ("all the litter they
    // collected": "they" is not the litter), or the noun whose content the clause tells ("the chance it will be a
    // peanut cluster": "it" is not the chance). A deeper clause may ("a puppy that must eat this food until it is
    // one year old": "it" is the puppy).
    if (ref.refKind === 'pronoun' && ref.clause && m.node?.kind === 'thing' && m.node.slots.some(([, v]) => v.node?.kind === 'event' && v.node.uid === ref.clause)) { exclude('binding: the head of its own relative clause'); continue }
    const reasons = []
    let level = FITS
    const demote = (why, to = DEMOTED) => { reasons.push(why); level = Math.max(level, to) }
    // Round 2, fix 2 (binding principle B, Chomsky 1981): a personal pronoun that is no possessive and no reflexive
    // does not mean a thing of its own clause ("In which field is it used?": not the field; "Put the box on it": not
    // the box). A possessive may ("Jake trips over his dog"; "The gentlemen never offer their arms"). 2026-12-08: a
    // weak candidate, not excluded: taken only when nothing else is there ("As for the Lion, he sniffed").
    if (ref.refKind === 'pronoun' && ref.clause && m.clause === ref.clause && m.node?.kind === 'thing') demote('binding: a thing of its own clause', WEAK)
    const number = m.group ? 'plural' : m.node?.kind === 'ref' ? (m.node.target?.group ? 'plural' : m.number) : m.number
    const singularThey = ref.number === 'plural' && !ref.referent && number === 'singular' && nameOf(target?.node ?? m.node)
    // 2026-12-08: "they" may mean a singular noun said of a kind or a group ("a superintelligent dolphin … They have
    // found", "The group began … their ideas", "A busy restaurant is counting how many customers they had") when that
    // noun is a doer (a subject or the agent of an action): demoted, never above a plural candidate. Another singular
    // noun stays excluded ("the decade … they", "a week … them": outside the text).
    const kindThey = ref.number === 'plural' && !ref.referent && number === 'singular' && !singularThey && !m.group && m.node?.kind === 'thing' && !!(target?.node ?? m.node)?.concept
    if (ref.number && number && ref.number !== number && !singularThey) {
      if (kindThey && doer(m)) demote('number: a singular noun for they (a kind or a group)')
      else { exclude('number: ' + number + ' for ' + ref.number); continue }
    }
    // The entity registry: gender agreement ("he" … "she" never the same entity) and person evidence. A gender the
    // registry learned from an earlier binding may be wrong ("a lady … a gentleman's office … he … her"): demoted.
    const entity = memory.registry.entityOf(m.group ? m.group : target?.node ?? m.node)
    if (entity?.gender && ref.gender && ref.gender !== entity.gender) demote('gender: taken up before by a pronoun of the other gender')
    if (entity?.gender && ref.referent === 'thing') demote('taken up before by he or she, not a thing', WEAK)
    // Round 3, fix 1d: the other way round, an entity taken up by "it" is a thing: "he" and "she" take it only when no
    // person fits.
    if (entity?.thingBy && !entity.person && ref.referent === 'person') demote('taken up before by "' + entity.thingBy + '", a thing', WEAK)
    let weight = ROLE[m.role] ?? ROLE.other
    if (singularThey || kindThey) weight -= SINGULAR_THEY
    let person = m.personLike || m.personHint || (m.group && m.group.every(personValue)) || !!entity?.person || !!(target?.node ?? m.node)?.personEvidence
    // 2026-12-08: the noun kind head (nounkind.mjs, SOP_GOAL_NOUNKIND=on) at a common noun's head word: a person sign the
    // rules cannot have ("the actress", "a gentleman"), and no person where the rules' only sign is a weak one (a thing
    // of the speaker: "my anniversary"). A sign learned from a binding, a "who" clause or a verb of persons stays.
    const sign = ref.referent ? nounSign(memory, m) : null
    if (sign && nounPart('add') && sign === 'person' && !person) { person = true; reasons.push('noun kind: a person') }
    if (sign && nounPart('drop') && sign === 'thing' && person && m.personHint && !m.personLike && !entity?.person && !(target?.node ?? m.node)?.personEvidence) { person = false; reasons.push('noun kind: a thing') }
    if (ref.referent === 'person' && person) weight += PERSON_CUE
    if (ref.referent === 'thing' && m.personLike) weight -= PERSON_CUE
    if (ref.referent === 'thing' && sign === 'person' && nounPart('it')) { weight -= PERSON_CUE; reasons.push('noun kind: a person, for it') }
    if (ref.referent === 'thing' && sign === 'person' && nounPart('itdemote')) demote('noun kind: a person, for it')
    // Parallel predicates: a candidate in the same role of an earlier action with the same concept ("My laptop is
    // slow." … "Why is it slow?").
    const theirs = memory.events.get(m.clause), ours = memory.events.get(ref.clause)
    if (theirs && ours && theirs !== ours && theirs.concept && theirs.concept === ours.concept && m.role === ref.role) weight += PARALLEL
    // Round 2, fix 8: a chain of the same pronoun ("it … it", "she … her") stays on one thing (centering, Grosz, Joshi
    // and Weinstein 1995): an earlier pronoun of the same kind weighs CHAIN more.
    // Round 3, fix 1a: a chain does not start from a weak binding: a person pronoun that took a thing with no sign of a
    // person because no person was there to take ("Her big sister" bound to "the tower") passes nothing on.
    const far = distanceOf(memory, ref, m)
    const chain = m.node?.kind === 'ref' && sameKind(m.node, ref) && !m.node.weakBinding ? CHAIN / 2 ** far : 0
    weight /= 2 ** far
    weight += chain
    candidates.push({label, weight, value: m, person: !!person, chain, level, reasons, ...(sign ? {sign} : {})})
  }
  const fits = () => candidates.filter(c => !c.level)
  // Round 3, fix 1b: a chain from an earlier sentence does not override a fitting thing of the pronoun's own sentence
  // ("I would walk the bike and not ride it": the bike, not the tyre the earlier "it" meant). Only for "it" and "they"
  // said of things; fitting: a thing (no pronoun, no name, no sign of a person) of the same number that is the subject
  // or the object of a clause of the same sentence.
  if (ref.referent === 'thing' && fits().some(c => c.value.part === ref.part && !c.value.group && c.value.node?.kind === 'thing' &&
    !c.person && c.value.number === ref.number && !c.value.node.names.length && (c.value.role === 'subject' || c.value.role === 'complement')))
    for (const c of fits()) if (c.chain && c.value.part < ref.part) { c.weight -= c.chain; c.chain = 0 }
  // Fix 5: the latest clause of the same turn before "this"/"that" said alone (not the clause it is in).
  const text0 = memory.currentText
  if (POINTING_ALONE.has(ref.word) && ref.number === 'singular' && text0 && ref.turn === text0.turn) {
    const own = memory.events.get(ref.clause)
    const clause = text0.units.filter(u => u.kind === 'clause' && u.node?.kind === 'event' && u.node !== own && u.node.uid !== ref.clause &&
      (u.part.index < ref.part || u.part.index === ref.part && u.position < ref.position) && !holds(u.node, ref)).at(-1)
    if (clause) candidates.push({label: 'clause:' + (clause.node.concept ?? '?'), weight: CLAUSE / 2 ** (ref.part - clause.part.index),
      value: {node: clause.node, part: clause.part.index, turn: clause.part.turn, clause: true}})
  }
  // 2026-12-10 (switch afterstatement): after an unseen reply to a turn that only stated things ("The bridge
  // collapsed." … "When did that happen?"), the reply was at most an acknowledgement and says nothing to point at:
  // "this"/"that" said alone may mean the latest clause of that earlier turn, weighed as a clause one turn back.
  const prevStated = statedTurnBefore(memory, ref)
  if (prevStated && POINTING_ALONE.has(ref.word) && ref.number === 'singular') {
    const unit = prevStated.units.filter(u => u.kind === 'clause' && u.node?.kind === 'event' && u.node.concept).at(-1)
    if (unit && !candidates.some(c => c.value.node === unit.node)) candidates.push({label: 'clause:' + unit.node.concept, weight: CLAUSE / 2,
      value: {node: unit.node, part: unit.part.index, turn: unit.part.turn, clause: true}, reasons: ['the clause of the stated turn before'], level: FITS})
  }
  // Registry: "they" with no plural person said before may mean the two persons said last, in the same sentence or
  // the two before it ("Celestine explains …, they hit it off"): one group candidate, weighed as a subject. Round 2,
  // fix 5: two sentences back, was one ("Sean played … Indira also played … Together they played"). (Role parallelism
  // of Lappin and Leass, +35 for a subject taking a subject, was tried on the training sample and dropped: it bound
  // "it" and "they" to names.)
  if (ref.number === 'plural' && !ref.referent && ref.refKind !== 'reflexive' && !fits().some(c => c.person && (c.value.group || c.value.number === 'plural'))) {
    const persons = [], seen = new Set()
    for (const c of [...fits()].reverse()) {
      const t = c.value.group ? null : resolved({node: c.value.node})?.node
      if (!t || !c.person || c.value.number !== 'singular' || seen.has(t) || ref.part - c.value.part > 2) continue
      // 2026-12-11 (switch pairdoers): the two persons of the pair are doers (a subject, the agent of an action, a thing
      // a clause describes): a name said as a place or a companion ("selling in the US", "compete with Tesla") is no
      // person who acts, and "they" is not that pair
      if (stackOn('pairdoers') && !doer(c.value)) continue
      seen.add(t); persons.push({node: t})
      if (persons.length === 2) break
    }
    if (persons.length === 2) candidates.push({label: persons.map(v => describe(v.node)).reverse().join('+'), weight: ROLE.subject,
      value: {group: persons.reverse(), part: ref.part, turn: ref.turn, number: 'plural', pair: true}, person: true})
  }
  // Fix 6: "he", "she" prefer persons (names, the user's or the addressee's people, persons said before); rules may
  // not name person nouns ("the villain ... he"). 2026-12-08: a doer with no sign of a person is no longer removed
  // when a person is there: it weighs NO_PERSON less and may still win ("a young rookie officer … She records"). A
  // thing in another role is never taken by "he"/"she" when a person is there.
  // Round 3, fix 1e: with no person, only a doer may be the person meant: a subject ("the villain laughed ... he"),
  // the agent of an action, or a thing a clause describes ("a young man chatting with his hamster", "a lady who
  // wants ..."). A thing in another role is no person; with no doer the person is outside the text. (Measured
  // 2026-12-07: leaving such a reference undecided lost 10 right bindings and gained none.)
  // (Measured 2026-12-08 on 6,136 pronoun decisions with Qwen's agreed answer: letting "he"/"she" take a thing that is
  // no doer lost more than it gained, 48 against 99.)
  if (ref.referent === 'person' && ref.refKind !== 'reflexive') {
    const persons = candidates.some(c => !c.level && c.person)
    for (const c of candidates) {
      if (c.level === EXCLUDED || c.person) continue
      const isDoer = doer(c.value)
      ;(c.reasons ??= []).push(isDoer ? 'no sign of a person (a doer)' : 'no sign of a person, not a doer')
      if (isDoer && persons && !(c.sign === 'thing' && nounPart('thingdemote'))) c.weight -= NO_PERSON
      else c.level = Math.max(c.level ?? 0, isDoer ? DEMOTED : WEAK)
    }
  }
  // The segmenter's reference hint (hints.mjs; SOP_GOAL_HINTS): weights, or the decision when the hints decide alone.
  const open = candidates.filter(c => c.level !== EXCLUDED)
  const hinted = refHint(memory, ref, open)
  if (hinted?.none) {
    decide(memory, 'reference', candidates, {chosen: {label: 'no referent (hint)'}, part: {index: ref.part}, word: ref.word})
    ref.undecided = true; ref.none = true; return
  }
  if (hinted?.outside) {
    decide(memory, 'reference', candidates, {chosen: {label: 'outside the text (hint)'}, part: {index: ref.part}, word: ref.word})
    memory.decisions.at(-1).outside = true
    ref.undecided = true; ref.outside = true; return
  }
  if (hinted?.chosen) candidates.splice(0, candidates.length, hinted.chosen)
  // Session rule: after an unseen reply, "this", "that", "these", "those" said alone with nothing before them in the
  // same turn point at that reply (or what it said): outside the text, never a thing of an earlier turn (settled
  // cases 14 and 17).
  // Fix 4 (step 3): the same in the first sentence of the turn even when a thing was said before it in that sentence
  // ("Thank you for your help, but I tried this": "this" is what the reply suggested, not the help), unless that thing
  // is an attachment or a clause. The reference is then the unseen reply, written as a thing the assistant said
  // (`possessor=assistant`).
  const text = memory.currentText
  const firstPiece = text && memory.parts.find(p => p.turn === text.turn)?.index === ref.part
  if (text?.afterUnseenReply && !prevStated && ref.turn === text.turn && POINTING_ALONE.has(ref.word) && (!open.some(c => c.value.turn === text.turn) ||
    firstPiece && !open.some(c => c.value.turn === text.turn && (c.value.clause || c.value.attachment || c.value.part !== ref.part)))) {
    decide(memory, 'reference', candidates, {chosen: {label: 'the unseen reply'}, part: {index: ref.part}, word: ref.word})
    memory.decisions.at(-1).outside = true
    ref.undecided = true; ref.outside = true; ref.outsideOf = 'reply'; count(memory, 'outsideReferences')
    return
  }
  // 2026-12-09 (cycle bug): a candidate that holds the reference itself, through its roles or earlier bindings ("their"
  // in "the trade laws … to sell their products" bound to the laws), would make the goal circuit point back to itself
  // and goalCore loop. It is excluded, logged with its reason.
  for (const c of candidates) if (c.level !== EXCLUDED && (c.value.group ?? [c.value]).some(v => reaches(v.node, ref))) { c.level = EXCLUDED; (c.reasons ??= []).push('holds the reference (a cycle)'); count(memory, 'cycleCandidatesExcluded') }
  // 2026-12-10 reference scorer (switch refscore, refscore.mjs): a learned scorer chooses among the same options (the
  // candidates not excluded, and "outside the text"); the hard exclusions above stay.
  if (!hinted?.chosen) logReference(memory, ref, candidates)
  const scored = !hinted?.chosen && (stackOn('refscore') || stackOn('refscoretie')) ? chooseReference(memory, ref, candidates, !stackOn('refscore')) : undefined
  if (scored?.out) {
    decide(memory, 'reference', candidates, {chosen: {label: 'outside the text (scorer)'}, part: {index: ref.part}, word: ref.word})
    memory.decisions.at(-1).outside = true
    ref.undecided = true; ref.outside = true; count(memory, 'undecidedReferences'); return
  }
  const choice = decide(memory, 'reference', candidates, {part: {index: ref.part}, word: ref.word, upTo: DEMOTED, ...(scored ? {chosen: scored.c} : {})})
  // Nothing fits: the reference is outside the text (settled cases 10, 14, 17), and a later pronoun may take it up.
  if (!choice) { ref.undecided = true; ref.outside = true; count(memory, 'undecidedReferences'); (memory.stats.undecidedWords ??= {})[ref.word] = (memory.stats.undecidedWords[ref.word] ?? 0) + 1; return }
  const m = choice.value
  // Round 3, fix 1a: a person pronoun that took a candidate with no sign of a person is a weak binding: it teaches the
  // registry nothing and starts no chain. 2026-12-08: so is a candidate taken although demoted for its gender, its
  // clause or an earlier "it" (a demotion for number alone keeps the chain: "They … they" of a kind).
  if (ref.referent === 'person' && !choice.person && !m.group || choice.level && !(choice.reasons ?? []).every(r => r.startsWith('number:'))) ref.weakBinding = true
  // What the binding teaches the registry: "he"/"she" make the entity a person of that gender; "they" a group.
  if (!ref.weakBinding) {
    const t = m.group ? m.group : resolved({node: m.node})?.group ?? resolved({node: m.node})?.node
    const e = t && (memory.registry.entityOf(t) ?? (m.group ? memory.registry.add(m.group, {kind: 'group', number: 'plural', person: m.group.every(personValue) ? 'group' : null,
      turn: m.turn, sentence: m.part}) : null))
    if (e && ref.referent === 'thing' && ref.number === 'singular' && !e.person && !choice.person) e.thingBy ??= ref.word
    if (e && ref.gender) memory.registry.learn(e, {person: 'person', gender: ref.gender, evidence: ref.word})
    else if (e && ref.referent === 'person') memory.registry.learn(e, {person: 'person', evidence: ref.word})
  }
  // for measurement only: the part where the chosen thing itself was said (a chain of references followed back)
  memory.decisions.at(-1).at = m.group ? m.part : resolved({node: m.node})?.node?.part ?? m.part
  ref.target = m.group ? {group: m.group} : (resolved({node: m.node}).group ? {group: resolved({node: m.node}).group} : {node: resolved({node: m.node}).node})
}

/** With switch afterstatement: the earlier user turn (a text of memory.turns) when the pronoun's turn follows it with
 * an unseen reply and every goal of it is a statement; else null. */
function statedTurnBefore(memory, ref) {
  const text = memory.currentText
  if (!stackOn('afterstatement') || !text?.afterUnseenReply || ref.turn !== text.turn) return null
  const prev = (memory.turns ?? []).filter(t => t !== text && t.turn < text.turn).at(-1)
  if (!prev || prev.role !== 'request') return null
  const goals = (memory.goals ?? []).filter(g => g.turn === prev.turn)
  return goals.length && goals.every(g => g.mood === 'statement') ? prev : null
}
/** Whether the reference (or a node) can be reached from a node through its roles and the bindings already made. */
export function reaches(root, target) {
  const seen = new Set(), queue = [root]
  while (queue.length) {
    const n = queue.shift()
    if (!n || seen.has(n)) continue
    if (n === target) return true
    seen.add(n)
    if (n.target?.node) queue.push(n.target.node)
    for (const g of n.target?.group ?? []) queue.push(g.node)
    for (const [, v] of n.slots) { if (v.node) queue.push(v.node); for (const g of v.group ?? []) queue.push(g.node) }
  }
  return false
}
/** Whether a node holds the reference somewhere below it (the clause a pronoun stands in, through nested clauses). */
function holds(root, ref) {
  return nodesOf(root).includes(ref)
}

const descriptions = n => n.slots.filter(([k]) => DESCRIPTIVE.has(k)).map(([k, v]) => k + '=' + (v.word ?? ''))
const possessorOf = n => { const v = get(n, 'possessor'); return !v ? null : v.atom ? 'atom:' + v.atom : resolved(v)?.node ?? v.node ?? null }
function bindDefinite(memory, n, possessed = false) {
  if (!possessed && !n.definite && !n.demonstrative) return
  const own = descriptions(n), whose = possessed ? possessorOf(n) : null
  if (possessed && !whose) return
  const candidates = memory.mentions.filter(m => m.node && m.node !== n && before(m, n)).map(m => resolved({node: m.node})?.node)
    .filter(t => t && t !== n && t.kind === 'thing' && t.concept === n.concept && own.every(d => descriptions(t).includes(d)) &&
      (!possessed || possessorOf(t) === whose) && !(possessed && t.plural !== n.plural) && !reaches(t, n))
  const unique = [...new Set(candidates)]
  if (!unique.length) return
  const choice = decide(memory, 'definite', unique.map(t => ({label: t.concept + (descriptions(t).length ? '[' + descriptions(t).join(',') + ']' : ''), value: t})), {rule: 'latest', part: {index: n.part}, word: n.concept})
  if (choice) n.target = {node: choice.value}
}

function bindOne(memory, n) {
  if (n.partitive) {
    // "one of the cookies": one of the things named after "of".
    const source = resolved({node: n.partitive})?.node
    n.concept = source?.concept ?? null   // "one of them" with them unresolved: the whole says it
    if (!n.slots.some(([k]) => k === 'quantity') && n.number !== 'plural') n.slots.unshift(['quantity', {num: 1}])
    return
  }
  const candidates = memory.mentions.filter(m => m.node && m.node !== n && before(m, n)).map(m => resolved({node: m.node})?.node)
    .filter(t => t && t !== n && t.kind === 'thing' && t.concept && !t.refKind)
  const unique = [...new Set(candidates)]
  const choice = decide(memory, 'one-anaphora', unique.map(t => ({label: t.concept, value: t})), {rule: 'latest', part: {index: n.part}})
  // Nothing fits: an unresolved thing with the criteria the text gives (its number, what is said of it), never the
  // word "one" (form.md, "Unresolved things").
  if (!choice) { n.undecided = true; count(memory, 'undecidedReferences'); return }
  const source = choice.value
  n.concept = source.concept
  n.copiedFrom = source
  // A describing word said with "one" replaces the copied one ("the blue car" … "a red one": a red car, not blue).
  n.slots = [...source.slots.filter(([k]) => k !== 'quantity' && !(DESCRIPTIVE.has(k) && n.slots.some(([own]) => own === k))), ...n.slots]
}

function continueFragment(memory, unit, text) {
  // A fragment continues a goal of an earlier turn only when it asks ("And how to play?"); otherwise ("Thank you for
  // your help, but …") the earlier goal is not copied in (session rule).
  const earlier = memory.goals.filter(g => g.node.kind !== 'attachment' && g.kind !== 'expressive' && g.kind !== 'attachment' && (g.node.concept || g.node.names.length) &&
    (g.turn === unit.part.turn || unit.question))
  const choice = decide(memory, 'fragment', earlier.map(g => ({label: g.node.concept ?? g.node.names.join(' '), value: g})), {rule: 'latest', part: unit.part})
  const host = unit.node
  if (!choice) {
    // "And the museum?", "How about an Indian restaurant?": the thing said is the goal.
    const themes = host.slots.filter(([k, v]) => k === 'theme' && v.node?.kind === 'thing').map(([, v]) => v.node)
    const thing = themes[0] ?? host.slots.find(([k, v]) => (k === 'theme' || k === 'topic') && v.node)?.[1].node
    if (!thing && stackOn('segfragment') && fragmentGoal(memory, unit, host)) return
    if (!thing) { unit.kind = 'dropped'; count(memory, 'fragmentsWithoutGoal'); return }
    unit.kind = 'thing'; unit.node = thing; unit.mood = 'fragment'
    // 2026-12-08: the speaker's nuance said with the fragment ("Also …": focus=addition) stays on the things.
    const nuance = host.slots.filter(([k]) => ['focus', 'certainty', 'emphasis', 'attitude'].includes(k))
    for (const t of themes.length ? themes : [thing]) for (const [k, v] of nuance) if (!t.slots.some(([own]) => own === k)) put(t, k, v)
    // 2026-12-08: things joined by "and" said alone ("Also articles and tenses"): one goal each, as the first.
    if (themes.length > 1 && text && process.env.SOP_GOAL_COORDINATION !== 'off') {
      unit.coordinated = {}
      const more = themes.slice(1).map((t, i) => ({...unit, node: t, position: unit.position + (i + 1) * 1e-3}))
      text.units.splice(text.units.indexOf(unit) + 1, 0, ...more)
      count(memory, 'coordinatedThingsAsGoals', more.length)
    }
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

/**
 * Goal segmentation (switch segfragment, 2026-12-09): a fragment with no thing is not dropped when it still says
 * something. A clause it holds ("What if Sam made his own CLU?": the "if" clause under a fragment "What") is the goal,
 * asked when the piece asks (a question mark or a question word first). A piece of one word that holds no thing and no
 * clause ("Nice!", "Funny.") is a reaction: an expressive with that word. Returns whether the unit became a goal.
 */
function fragmentGoal(memory, unit, host) {
  const inner = host.slots.find(([, v]) => v.node?.kind === 'event' && v.node.concept)?.[1].node
  const words = (unit.part.text.match(/[\p{L}\p{N}'’-]+/gu) ?? []).map(w => w.toLowerCase())
  if (inner) {
    const asks = unit.question || isClass(words[0] ?? '', 'question')
    delete inner.nestedRole
    unit.kind = 'clause'; unit.node = inner; unit.mood = asks ? 'question' : 'statement'; unit.flags = {}
    count(memory, 'fragmentClausesAsGoals')
    return true
  }
  if (words.length === 1 && !host.slots.some(([, v]) => v.node) && /\p{L}/u.test(words[0])) {
    unit.kind = 'expressive'; unit.mood = 'expressive'; unit.flags = {}
    unit.node = node('event', {concept: words[0], part: unit.part.index, position: unit.position})
    count(memory, 'oneWordReactions')
    return true
  }
  return false
}

export {get, put}
