// The session of the semantic-goal layer (docs/semantic-goal/README.md, "The session"). A caller opens a session,
// sends texts and closes it; each call returns the goals of the new text only. Every part (sentence or layout part)
// of a text is read once by the syntax reader; the session keeps the syntax circuits of earlier parts, the things
// mentioned so far and the earlier goals in a memory that the strategy fills.
import {readerInput} from './syntax.mjs'

/**
 * @param strategy  a goal strategy: {name, read(memory, {turn, parts: [{text, sop}]}) -> [{kind, sop, unresolved}]}
 * @param reader    a syntax reader as createReader returns it: {propose(text) -> {candidates: [{sop}], error}}.
 *                  The caller owns it: close() does not close the reader.
 */
export async function createGoalSession({strategy, reader}) {
  const memory = {}
  let turn = 0, open = true
  return {
    async send(text) {
      if (!open) return {goals: [], error: 'The session is closed.'}
      if (typeof text !== 'string' || !text.trim()) return {goals: [], error: 'Expected a nonempty text string.'}
      const parts = [], errors = []
      for (const {start, end} of readerInput(text, {segments: true}).segments) {
        const part = text.slice(start, end).trim()
        const {candidates = [], error} = await reader.propose(part)
        if (!candidates.length) errors.push(`"${part.slice(0, 40)}": ${error ?? 'no circuit'}`)
        parts.push({text: part, sop: candidates[0]?.sop ?? null})
      }
      const goals = strategy.read(memory, {turn: turn++, parts})
      return {goals, error: errors.length ? 'Unread parts: ' + errors.join('; ') : null}
    },
    async close() { open = false }
  }
}

/** The goals of one dataset row: a fresh session is sent the context (when there is one), then the input.
 * @returns {goals, error} of the input */
export async function goalsOf({context, input, strategy, reader}) {
  const session = await createGoalSession({strategy, reader})
  try {
    if (context?.trim()) await session.send(context)
    return await session.send(input)
  } finally { await session.close() }
}
