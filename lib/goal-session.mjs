// The session of the semantic-goal layer (docs/semantic-goal/README.md, "The session"). A caller opens a session,
// sends texts with a role and closes it. The roles are those of a language-model API:
//   request            the text is read and its goals are returned;
//   response, system   the text is read and its wires are kept (they carry `speaker`); no goals are returned.
// Each text is read once: the strategy cuts it into pieces (sentences and attachments), the syntax reader reads every
// piece that is not an attachment, and the strategy keeps what it needs of earlier texts in its memory, so that the
// goals of a new text are qualified by what was said before (references, givens, standing constraints).
//
// Diagnostics (2026-12-11, evaluation audit P0 item 5): the goals of a request are checked by validateGoals
// (lib/semantic-goal.mjs) before they are returned. The public goal format is unchanged ({kind, sop}); each goal gets
// two more fields, and the answer one more:
//   status     complete   no finding of the checks and no gap of completeness;
//              partial    a gap (a missing doer or object, a fragment, a dangling reference), a grammar word of the
//                         goal left unaccounted, an invented or vague word, a standing constraint not named, ...;
//              ambiguous  the reader left a choice open: a pronoun kept as the content word (undecided reference) or
//                         a linking word kept as a key (undecided role);
//              invalid    the circuit breaks the form (not a valid semantic-goal circuit);
//   issues     the findings behind the status: [{check, code, ...}];
//   unresolved (on the answer) what the input says that no goal holds: [{word, at, kind: 'content' | 'grammar', may?}]:
//              obligations left open, not dropped silently; with `coverage` {contentWords, missing, covered}.
// Context (2026-12-11, bug B10): the messages before the input are best given with their roles, as a list
// [{role, text}] (contextMessages). A context given as one text is the dataset's format (messagesOf), which cannot
// tell a response of several paragraphs from a response followed by a request; it is decoded at that boundary only.
import {checkComplete, isLinkingWord, parseGoalCircuit, validateGoals} from './semantic-goal.mjs'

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
  const memory = {}, said = []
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
      const before = said.map(m => (m.role === 'request' ? '' : m.role + ': ') + m.text).join('\n\n')
      said.push({role, text})
      const error = errors.length ? 'Unread parts: ' + errors.join('; ') : null
      if (role !== 'request') return {goals: [], error}
      return {...diagnose(goals, before, text), error}
    },
    async close() { open = false }
  }
}

/** The goals of a request with their status and issues, and what no goal holds (see "Diagnostics" above). */
export function diagnose(goals, context, input) {
  let result
  try { result = validateGoals({context, input, goals: goals.map(g => g.sop)}) } catch (e) {
    return {goals: goals.map(g => ({...g, status: 'unknown', issues: [{check: 'validate', code: 'validation-failed', message: e.message}]})), unresolved: [], coverage: null}
  }
  const out = goals.map((g, i) => {
    const issues = result.findings.filter(f => f.goal === i)
    let gaps = []
    try { gaps = checkComplete(g.sop) } catch {}
    let undecidedRole = []
    try { undecidedRole = parseGoalCircuit(g.sop).flatMap(w => w.slots.filter(([k]) => isLinkingWord(k)).map(([key]) => ({check: 'ambiguous', code: 'undecided-role', wire: w.id, key}))) } catch {}
    const all = [...issues, ...gaps.map(x => ({check: 'complete', ...x})), ...undecidedRole]
    // a linking word kept as a key is the rules' undecided role (ambiguous); settled case 30 is a convention (partial)
    const status = issues.some(f => f.check === 'form' && !['shown-reply-stand-in', 'linking-word-key'].includes(f.code)) ? 'invalid'
      : gaps.some(x => x.gap === 'undecided-reference' || x.code === 'undecided-reference') || undecidedRole.length ? 'ambiguous'
      : all.length ? 'partial' : 'complete'
    return {...g, status, issues: all}
  })
  const unresolved = result.findings.filter(f => f.code === 'content-word-missing' || f.code === 'grammar-word-unaccounted')
    .map(f => ({word: f.word, at: f.at, kind: f.check === 'content' ? 'content' : 'grammar', ...(f.may ? {may: f.may} : {})}))
  return {goals: out, unresolved, coverage: result.coverage}
}

/** The messages of a dataset row's context. The dataset's text format: messages separated by an empty line; a message
 * that starts with "system:" or "response:" has that role, every other message is a request. A context that is a list
 * [{role, text}] (or that text as JSON) is taken as it is: the roles and the limits of the messages are explicit.
 * -> [{role, text}] */
export function messagesOf(context) {
  const list = structuredMessages(context)
  if (list) return list
  if (!context?.trim()) return []
  return context.split(/\n[ \t]*\n/u).map(text => text.trim()).filter(Boolean).map(text => {
    const role = /^(system|response):\s*/iu.exec(text)
    return role ? {role: role[1].toLowerCase(), text: text.slice(role[0].length)} : {role: 'request', text}
  })
}

const ROLE_ALIASES = {user: 'request', assistant: 'response', request: 'request', response: 'response', system: 'system'}
/** A context given with explicit roles: an array [{role, text}] (role request|user, response|assistant, system; `content`
 * is taken for `text`), or that array as JSON text. -> [{role, text}] or null when the context is a plain text. */
export function structuredMessages(context) {
  let list = context
  if (typeof context === 'string') {
    if (!/^\s*\[\s*\{/u.test(context)) return null
    try { list = JSON.parse(context) } catch { return null }
  }
  if (!Array.isArray(list)) return null
  return list.map(m => {
    const role = ROLE_ALIASES[String(m?.role ?? '').toLowerCase()], text = m?.text ?? m?.content
    if (!role || typeof text !== 'string') throw Error(`A context message needs a role (${Object.keys(ROLE_ALIASES).join(', ')}) and a text: ${JSON.stringify(m).slice(0, 80)}`)
    return {role, text}
  }).filter(m => m.text.trim())
}

/** The messages a session is sent before the input (2026-12-11, bug B10): the boundary between a caller's context and
 * the session. A list [{role, text}] (or its JSON) is sent as it is; a plain text is the dataset's format, decoded by
 * readerMessagesOf (with the contextmerge repair when that switch is on). goalsOf and the judge (local-wire-judge.mjs)
 * decode a context through this function, so the judge sees the turns the reader saw; run-baseline.mjs and
 * goalscore-data.mjs call readerMessagesOf, which takes explicit roles first as well. Who sends the text format: the
 * dataset's `context` column (run-official.mjs, run-baseline.mjs, the judge, the gold and training rows); nlu-demo sends
 * each message to a session with its role (createGoalSession), so it never goes through the text format. */
export function contextMessages(context, {merge = false} = {}) {
  return structuredMessages(context) ?? readerMessagesOf(context, merge)
}

/** Bug batch B10 (switch contextmerge of strategies/goal-rules/switches.mjs; reader side only): the dataset format
 * cannot tell a response of several paragraphs from a response followed by a user request (an unprefixed paragraph is a
 * request). A paragraph that continues a response or system message by layout (a list item, or the message's last line
 * ends with a colon) is part of that message. A user turn after a response is still a request. */
export function readerMessagesOf(context, merge) {
  const list = structuredMessages(context)
  if (list) return list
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
 * context: a list [{role, text}] with explicit roles (preferred), or the dataset's text format (contextMessages).
 * @returns {goals, error, unresolved, coverage} of the input */
export async function goalsOf({context, input, strategy, reader}) {
  const session = await createGoalSession({strategy, reader})
  try {
    const errors = []
    const merge = (await import('../strategies/goal-rules/switches.mjs')).stackOn('contextmerge')
    for (const message of contextMessages(context, {merge})) {
      const {error} = await session.send(message)
      if (error) errors.push(error)
    }
    const result = await session.send({role: 'request', text: input})
    return {goals: result.goals, error: [...errors, result.error].filter(Boolean).join('; ') || null, unresolved: result.unresolved, coverage: result.coverage}
  } finally { await session.close() }
}
