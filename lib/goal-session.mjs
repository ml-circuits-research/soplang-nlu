// The session of the semantic-goal layer (docs/semantic-goal/README.md, "The session"). A caller opens a session,
// sends texts with a role and closes it. The roles are those of a language-model API:
//   request            the text is read and its goals are returned;
//   response, system   the text is read and its wires are kept (they carry `speaker`); no goals are returned.
// Each text is read once: the strategy cuts it into pieces (sentences and attachments), the syntax reader reads every
// piece that is not an attachment, and the strategy keeps what it needs of earlier texts in its memory, so that the
// goals of a new text are qualified by what was said before (references, givens, standing constraints).

export const ROLES = ['request', 'response', 'system']

/**
 * The entity registry of a session: every thing mentioned gets an id that lasts across turns (e1, e2, …), so a
 * reference in a later turn resolves to the same entity as one in the turn it was said. An entity:
 *   {id, kind, number, person, gender, turn, sentence, words, evidence, mentions}
 *   kind      thing | group (things joined by "and") | clause (a whole clause that "this"/"that" takes up) |
 *             attachment | outside (a reference to nothing in the text: the unseen reply, the situation)
 *   number    singular | plural | null (not known)
 *   person    person | group (several persons) | null (not known; rules may not name person nouns)
 *   gender    male | female | null: learned from "he"/"she" bound to the entity (agreement for later pronouns)
 *   turn, sentence   where it was first said (the turn of the session and the index of its sentence, a part)
 *   evidence  why it is a person or a group, in plain words ("a name", "agent of say", "who", "he")
 *   mentions  [{turn, sentence, word}]: every mention, the first included
 * The strategy fills it (strategies/goal-rules/references.mjs); the hint of the syntacticSegmenter heads (refs,
 * links) is not available yet, so the person and number come from the candidates' own evidence.
 */
export function createEntityRegistry() {
  const entities = [], byNode = new Map()
  const registry = {
    entities,
    /** The entity of a node (the node of a thing, a clause, an attachment or a reference), or null. */
    entityOf: node => byNode.get(node) ?? null,
    /** A thing said for the first time: a new entity; a node already known returns its entity. */
    add(node, {kind = 'thing', number = null, person = null, turn, sentence, word = null, evidence = []} = {}) {
      if (byNode.has(node)) return byNode.get(node)
      const e = {id: 'e' + (entities.length + 1), kind, number, person, gender: null, turn, sentence, words: word ? [word] : [],
        evidence: [...evidence], mentions: [{turn, sentence, word}]}
      entities.push(e); byNode.set(node, e)
      return e
    },
    /** A later mention of an entity: a pronoun, "the X", a name said again. */
    mention(e, node, {turn, sentence, word = null} = {}) {
      if (node && !byNode.has(node)) byNode.set(node, e)
      e.mentions.push({turn, sentence, word})
      if (word && !e.words.includes(word)) e.words.push(word)
      return e
    },
    /** What a mention teaches about an entity: a person, a group, a gender (only the first evidence of a gender holds). */
    learn(e, {person, gender, number, evidence} = {}) {
      if (person && (!e.person || e.person === 'person' && person === 'group' && e.number !== 'singular')) e.person = person
      if (gender && !e.gender) e.gender = gender
      if (number && !e.number) e.number = number
      if (evidence && !e.evidence.includes(evidence)) e.evidence.push(evidence)
      return e
    },
    /** A plain view, for the caller and the tests. */
    list: () => entities.map(e => ({...e, mentions: e.mentions.map(m => ({...m}))}))
  }
  return registry
}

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
    /** The entities mentioned so far (createEntityRegistry), with their ids, number, person and mentions. */
    entities: () => memory.registry?.list() ?? [],
    /** send({role, text}) -> {goals: [{kind, sop}], error}. A plain string is sent as a request. */
    async send(message) {
      const {role = 'request', text} = typeof message === 'string' ? {text: message} : message ?? {}
      if (!open) return {goals: [], error: 'The session is closed.'}
      if (!ROLES.includes(role)) return {goals: [], error: `Unknown role "${role}"; expected ${ROLES.join(', ')}.`}
      if (typeof text !== 'string' || !text.trim()) return {goals: [], error: 'Expected a nonempty text string.'}
      const pieces = [], errors = []
      for (const piece of strategy.piecesOf(text)) {
        if (piece.attachment) { pieces.push({...piece, sop: null}); continue }
        const {candidates = [], error, hints} = await reader.propose(piece.text)
        if (!candidates.length) errors.push(`"${piece.text.slice(0, 40)}": ${error ?? 'no circuit'}`)
        // hints: the syntacticSegmenter's semantic-goal hints of the same reading pass, when the reader gives them
        pieces.push({...piece, sop: candidates[0]?.sop ?? null, ...(hints ? {hints} : {})})
      }
      // the noun kind head's person sign of each piece (strategies/goal-rules/nounkind.mjs): on by default since
      // 2026-12-08, SOP_GOAL_NOUNKIND=off turns it off (before 2026-12-08 evening this read === 'on', so the default
      // runs had the head off although nounkind.mjs said on)
      if (process.env.SOP_GOAL_NOUNKIND !== 'off' || process.env.SOP_GOAL_NOUNKIND_HINTS)
        await (await import('../strategies/goal-rules/nounkind.mjs')).annotatePieces(pieces)
      // the corpus role hints (strategies/goal-rules/rolehint.mjs): only with SOP_GOAL_ROLEHINT=on
      if (process.env.SOP_GOAL_ROLEHINT === 'on') await (await import('../strategies/goal-rules/rolehint.mjs')).annotateRoleHints(pieces)
      // the implicit-parts head (strategies/goal-rules/implicit.mjs): when its switch is on (rules stack, switches.mjs)
      if ((await import('../strategies/goal-rules/switches.mjs')).stackOn('implicit')) await (await import('../strategies/goal-rules/implicit.mjs')).annotateImplicit(pieces)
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

/** Bug batch B10 (switch contextmerge of strategies/goal-rules/switches.mjs; reader side only): the dataset format
 * cannot tell a response of several paragraphs from a response followed by a user request (an unprefixed paragraph is a
 * request). A paragraph that continues a response or system message by layout (a list item, or the message's last line
 * ends with a colon) is part of that message. A user turn after a response is still a request. */
export function readerMessagesOf(context, merge) {
  const out = []
  for (const m of messagesOf(context)) {
    const last = out.at(-1)
    if (merge && last && last.role !== 'request' && m.role === 'request' &&
      (/^\s*(?:[-*•]|\d+[.)])\s+/u.test(m.text) || /:\s*$/u.test(last.text))) { last.text += '\n\n' + m.text; continue }
    out.push({...m})
  }
  return out
}

/** The goals of one dataset row: a fresh session is sent the messages of the context, then the input as a request.
 * @returns {goals, error} of the input */
export async function goalsOf({context, input, strategy, reader}) {
  const session = await createGoalSession({strategy, reader})
  try {
    const errors = []
    const merge = (await import('../strategies/goal-rules/switches.mjs')).stackOn('contextmerge')
    for (const message of readerMessagesOf(context, merge)) {
      const {error} = await session.send(message)
      if (error) errors.push(error)
    }
    const result = await session.send({role: 'request', text: input})
    return {goals: result.goals, error: [...errors, result.error].filter(Boolean).join('; ') || null}
  } finally { await session.close() }
}
