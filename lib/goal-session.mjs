// The session of the semantic-goal layer (docs/semantic-goal/README.md, "The session"). A caller opens a session,
// sends texts with a role and closes it. The roles are those of a language-model API:
//   request            the text is read and its goals are returned;
//   response, system   the text is read and its wires are kept (they carry `speaker`); no goals are returned.
// Each text is read once: the strategy cuts it into pieces (sentences and attachments), the syntax reader reads every
// piece that is not an attachment, and the strategy keeps what it needs of earlier texts in its memory, so that the
// goals of a new text are qualified by what was said before (references, givens, standing constraints).

export const ROLES = ['request', 'response', 'system']

/**
 * @param strategy  a goal strategy: {name, piecesOf(text) -> [{text, attachment?}],
 *                  read(memory, {role, turn, pieces: [{text, attachment?, sop}]}) -> [{kind, sop}]}
 * @param reader    a syntax reader as createReader returns it: {propose(text) -> {candidates: [{sop}], error}}.
 *                  The caller owns it: close() does not close the reader.
 */
export async function createGoalSession({strategy, reader}) {
  const memory = {}
  let turn = 0, open = true
  return {
    memory,
    /** send({role, text}) -> {goals: [{kind, sop}], error}. A plain string is sent as a request. */
    async send(message) {
      const {role = 'request', text} = typeof message === 'string' ? {text: message} : message ?? {}
      if (!open) return {goals: [], error: 'The session is closed.'}
      if (!ROLES.includes(role)) return {goals: [], error: `Unknown role "${role}"; expected ${ROLES.join(', ')}.`}
      if (typeof text !== 'string' || !text.trim()) return {goals: [], error: 'Expected a nonempty text string.'}
      const pieces = [], errors = []
      for (const piece of strategy.piecesOf(text)) {
        if (piece.attachment) { pieces.push({...piece, sop: null}); continue }
        const {candidates = [], error} = await reader.propose(piece.text)
        if (!candidates.length) errors.push(`"${piece.text.slice(0, 40)}": ${error ?? 'no circuit'}`)
        pieces.push({...piece, sop: candidates[0]?.sop ?? null})
      }
      const goals = strategy.read(memory, {role, turn: turn++, pieces})
      return {goals: role === 'request' ? goals : [], error: errors.length ? 'Unread parts: ' + errors.join('; ') : null}
    },
    async close() { open = false }
  }
}

/** The messages of a dataset row's context: separated by an empty line; a message that starts with "system:" or
 * "response:" has that role, every other message is a request. -> [{role, text}] */
export function messagesOf(context) {
  if (!context?.trim()) return []
  return context.split(/\n[ \t]*\n/u).map(text => text.trim()).filter(Boolean).map(text => {
    const role = /^(system|response):\s*/iu.exec(text)
    return role ? {role: role[1].toLowerCase(), text: text.slice(role[0].length)} : {role: 'request', text}
  })
}

/** The goals of one dataset row: a fresh session is sent the messages of the context, then the input as a request.
 * @returns {goals, error} of the input */
export async function goalsOf({context, input, strategy, reader}) {
  const session = await createGoalSession({strategy, reader})
  try {
    const errors = []
    for (const message of messagesOf(context)) {
      const {error} = await session.send(message)
      if (error) errors.push(error)
    }
    const result = await session.send({role: 'request', text: input})
    return {goals: result.goals, error: [...errors, result.error].filter(Boolean).join('; ') || null}
  } finally { await session.close() }
}
