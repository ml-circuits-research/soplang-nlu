// goal-rules: the rules baseline of the semantic-goal layer, draft 1 (docs/semantic-goal/README.md; checks.md,
// "Planned strategies"). It converts the syntax circuits of a session's texts into goal circuits, in three passes:
//   pass 1 (clauses.mjs)    each clause by itself: grammar removed, roles, base forms, by the tables of lexicon/en.goal;
//   pass 2 (references.mjs) references bound within the text and the session: pronouns, "the X", "one", names,
//                           attachments, fragments; then (fill.mjs) the doers and objects a verb needs, from the
//                           context (SOP_GOAL_FILL=off leaves them out, for A/B measures);
//   pass 3 (links.mjs)      the types of the wires and the links between goals: given, depends, standing constraints,
//                           the topic of an expressive.
// Every point where the tables leave more than one possibility is decided in one function, decide() of
// decisions.mjs, which logs the kind of decision, the candidates and the choice in memory.decisions: the input for the
// trained scorer that will replace those choices. The word lists are function words and common verbs only.
import {piecesOf} from './pieces.mjs'
import {convertPiece} from './clauses.mjs'
import {bindReferences, nodesOf} from './references.mjs'
import {typeAndLink} from './links.mjs'
import {writeGoal} from './write.mjs'
import {alignHints} from './hints.mjs'
import {fillOptional, fillRoles, fillThings} from './fill.mjs'
import {fillImplicit} from './implicit.mjs'

export {piecesOf}

/** The strategy object the session (lib/goal-session.mjs) calls. */
export const goalRules = {
  name: 'goal-rules',
  schema: 'semantic-goal',
  piecesOf,
  /** read(memory, {role, turn, pieces: [{text, attachment?, sop}]}) -> the goals of this text: [{kind, sop}] */
  read(memory, {role = 'request', turn, pieces}) {
    memory.parts ??= []; memory.goals ??= []; memory.mentions ??= []; memory.decisions ??= []; memory.stats ??= {}
    memory.names ??= new Map(); memory.events ??= new Map(); memory.standing ??= []; memory.turns ??= []
    // An unseen reply: this request follows another request with no response text between them, so the assistant's
    // reply to the earlier request is not in the session (session rule; docs/results/2026-12-07-semantic-goal-step1).
    const previous = memory.turns.at(-1)
    const text = {role, turn, units: [], afterUnseenReply: role === 'request' && previous?.role === 'request'}
    memory.turns.push(text)
    // A text written in title case or in capitals ("I Found A Will In My Husband's Files. My Kids Knew."): its capitals
    // say nothing of names (clauses.mjs, nominal). Judged on the whole text, as one sentence may be too short to tell.
    const shoutedText = writtenInCapitals(pieces.map(p => p.text).join(' '))
    // Pass 1: every piece by itself.
    for (let piece of pieces) {
      // A text all in capitals ("CREATE A GRAPHICAL REPRESENTATION"): read in small letters ("I" kept), as its capitals
      // tell neither names nor sentence starts.
      if (shoutedText === 'capitals' && piece.sop) piece = {...piece, text: smallLetters(piece.text), sop: piece.sop.replace(/"([^"]*)"/gu, (_, v) => `"${smallLetters(v)}"`)}
      const part = {index: memory.parts.length, indexInTurn: memory.parts.filter(p => p.turn === turn).length, turn, role, text: piece.text, heading: !!piece.heading, shoutedText,
        ...(piece.hints?.length ? {hints: alignHints(piece.text, piece.hints)} : {}),
        // p(person) per word from the noun kind head (nounkind.mjs; SOP_GOAL_NOUNKIND=on), the words of wordsOf
        ...(piece.nounkind ? {nounkind: piece.nounkind} : {}),
        // the kind the head gives each word ([person|animal|group|thing, p]): whether a thing after "for" or "with" is
        // a living being or a group (beneficiary, accompanier) or a thing (purpose, instrument); clauses.mjs kindAt
        ...(piece.nounkindKind ? {nounkindKind: piece.nounkindKind} : {}),
        // p(time), p(physical) per word (nounkind.mjs timeAt, physicalAt; rules stack switch timekind)
        ...(piece.timekind ? {timekind: piece.timekind, physical: piece.physical} : {})}
      memory.parts.push(part)
      text.units.push(...convertPiece(memory, part, piece))
    }
    // Session rule (step 3): in a response the speaker is the assistant and the one addressed is the user, so the
    // tables' "I" (the speaker) and "you" (the addressee), and the doer of a request, change places.
    if (role === 'response') for (const unit of text.units) for (const n of nodesOf(unit.node)) for (const slot of n.slots) {
      const v = slot[1]
      if (v.atom === 'user' || v.atom === 'assistant') slot[1] = {...v, atom: v.atom === 'user' ? 'assistant' : 'user'}
    }
    // Pass 2: references, in the order of the text.
    bindReferences(memory, text)
    if (process.env.SOP_GOAL_FILL !== 'off') { fillThings(memory, text); fillRoles(memory, text); fillOptional(memory, text) }
    // the implicit-parts head (implicit.mjs): doers and objects still missing; only with SOP_GOAL_IMPLICIT=on
    fillImplicit(memory, text)
    // Pass 3: types and links.
    const goals = typeAndLink(memory, text)
    const written = goals.map(goal => {
      try { return {kind: goal.kind, sop: writeGoal(memory, goal)} } catch (error) {
        memory.stats.writeErrors = (memory.stats.writeErrors ?? 0) + 1
        return {kind: goal.kind, sop: `@g1 semantic-goal.${goal.kind}`, error: error.message}
      }
    })
    // What the session rules change in earlier goals (a corrected value, a filled question) takes effect once this
    // text's goals are written, so they show the earlier goal as it was said (session-rules.mjs).
    for (const update of memory.updates ?? []) update()
    memory.updates = []
    return written
  }
}

/** Whether a text is written in title case or in capitals: at least 3 words of 4+ letters after the first word, and at
 * least 80% of them capitalised ('title'), or every letter a capital ('capitals'). SOP_GOAL_CAPS=off turns it off (measures). */
function writtenInCapitals(text) {
  if (process.env.SOP_GOAL_CAPS === 'off' || process.env.SOP_GOAL_GRAMMAR === 'off') return false
  const words = text.split(/\s+/u).slice(1).map(w => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')).filter(t => /^\p{L}[\p{L}'’-]{3,}$/u.test(t))
  if (words.length < 3) return false
  if (words.filter(t => /^\p{Lu}/u.test(t)).length < 0.8 * words.length) return false
  return /\p{Ll}/u.test(text) ? 'title' : 'capitals'
}

/** A text in small letters, the pronoun "I" kept. */
function smallLetters(text) {
  return text.toLowerCase().replace(/(?<![\p{L}'’])i(?![\p{L}])/gu, 'I')
}
