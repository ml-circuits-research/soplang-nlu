// goal-rules: the rules baseline of the semantic-goal layer, draft 1 (docs/semantic-goal/README.md; checks.md,
// "Planned strategies"). It converts the syntax circuits of a session's texts into goal circuits, in three passes:
//   pass 1 (clauses.mjs)    each clause by itself: grammar removed, roles, base forms, by the tables of worlds/en.goal;
//   pass 2 (references.mjs) references bound within the text and the session: pronouns, "the X", "one", names,
//                           attachments, fragments;
//   pass 3 (links.mjs)      the types of the wires and the links between goals: given, depends, standing constraints,
//                           the topic of an expressive.
// Every point where the tables leave more than one possibility is decided in one function, decide() of
// decisions.mjs, which logs the kind of decision, the candidates and the choice in memory.decisions: the input for the
// trained scorer that will replace those choices. The word lists are function words and common verbs only.
import {piecesOf} from './pieces.mjs'
import {convertPiece} from './clauses.mjs'
import {bindReferences} from './references.mjs'
import {typeAndLink} from './links.mjs'
import {writeGoal} from './write.mjs'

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
    // reply to the earlier request is not in the session (session rule; eval-results/2026-12-07-semantic-goal-step1).
    const previous = memory.turns.at(-1)
    const text = {role, turn, units: [], afterUnseenReply: role === 'request' && previous?.role === 'request'}
    memory.turns.push(text)
    // Pass 1: every piece by itself.
    for (const piece of pieces) {
      const part = {index: memory.parts.length, turn, role, text: piece.text, heading: !!piece.heading}
      memory.parts.push(part)
      text.units.push(...convertPiece(memory, part, piece))
    }
    // Pass 2: references, in the order of the text.
    bindReferences(memory, text)
    // Pass 3: types and links.
    const goals = typeAndLink(memory, text)
    return goals.map(goal => {
      try { return {kind: goal.kind, sop: writeGoal(memory, goal)} } catch (error) {
        memory.stats.writeErrors = (memory.stats.writeErrors ?? 0) + 1
        return {kind: goal.kind, sop: `@g1 semantic-goal.${goal.kind}`, error: error.message}
      }
    })
  }
}
