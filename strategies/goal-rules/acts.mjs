// Pass 3 of goal-rules, after the type of a clause is known: the wire types beyond info, query, task, constraint,
// expressive and attachment (docs/semantic-goal/README.md, "The kinds"; docs/semantic-goal/form.md, "How each type is
// recognised"). Cue words (lexicon/en.goal/acts.sop: discourse words, function words, common verbs) and position (the
// opening words of a piece, the start of a turn, the texts before it in the session) give the type:
//   a reaction word said alone ("ok", "yes", "no"): acknowledgement, agreement, disagreement; after a response that
//     asked something, an answer;
//   the verb of a clause whose subject is the user: preference, desire, intention, commitment, agreement, correction,
//     suggestion, declaration; a desire whose wanted action is the assistant's, or a thing, is a request said as a
//     wish: the request is the goal and the desire a wire of its own linked by `given` (the indirect request);
//   words that open the piece: topic (a wire of its own before the goal), correction, suggestion, commitment,
//     agreement, acknowledgement, disagreement, and mood=hypothetical ("suppose", "imagine");
//   a statement of the user about themselves in the present: profile; a description said of a pointing word or a
//     reply: opinion (of truth: agreement or disagreement);
//   a verb of saying with a reported clause, said by another: the clause carries `speaker`.
// The types that point backwards (answer, correction, agreement, disagreement, acknowledgement, an opinion on a reply)
// get `topic`: the earlier turn they complete (the unseen reply, the latest goal of a response, or for a correction
// the user's latest earlier request).
import {readLexicon} from '../../lib/lexicon.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {isClass, one, readTable, tables, usageOf, degreeOf} from '../../lib/goal-words.mjs'
import {count, drop, has, node, put, resolved} from './decisions.mjs'
import {CONTINUING} from './session-rules.mjs'
import {stackOn} from './switches.mjs'

const rows = readTable(readLexicon('en.goal', 'acts.sop'))
const byWord = new Map(rows.filter(r => one(r, 'word')).map(r => [one(r, 'word'), r]))
const byVerb = new Map(rows.filter(r => one(r, 'verb')).map(r => [one(r, 'verb'), r]))
const opening = rows.filter(r => one(r, 'opens')).map(r => ({row: r, words: one(r, 'opens').split(' ')})).sort((a, b) => b.words.length - a.words.length)
// Words of truth said of a reply ("that's correct", "that's wrong"): agreement or disagreement.
const TRUE = new Set(['correct', 'right', 'true']), FALSE = new Set(['wrong', 'incorrect', 'false'])
// The new kinds whose things and nested clauses are typed as statements.
export const STATEMENT_KINDS = new Set(['profile', 'preference', 'desire', 'intention', 'opinion', 'commitment', 'declaration', 'answer',
  'correction', 'agreement', 'disagreement', 'acknowledgement', 'topic', 'suggestion'])
export const BACKWARD = new Set(['answer', 'correction', 'agreement', 'disagreement', 'acknowledgement'])
const ASKING_LEAD = new Set(['and', 'so', 'oh', 'well', 'but', 'ok', 'okay', 'hmm', 'um', 'uh'])

const lowerWords = text => wordsOf(text).map(w => w.text.toLowerCase()).filter(w => /[\p{L}\p{N}]/u.test(w))
const atom = (n, key, value) => n.slots.some(([k, v]) => k === key && v.atom === value)
const userSubject = n => atom(n, 'agent', 'user') || n.copula && atom(n, 'theme', 'user')
const valuesOf = (n, key) => n.slots.filter(([k]) => k === key).map(([, v]) => v)
const eventOf = v => { const r = resolved(v); return r?.node?.kind === 'event' ? r.node : null }

/** The opening cue of a piece: {row, words} or null. Leading joining words ("Oh, by the way") are skipped. */
function opensWith(text) {
  const words = lowerWords(text)
  for (let skip = 0; skip <= 1; skip++) {
    if (skip && !ASKING_LEAD.has(words[0])) break
    const rest = words.slice(skip)
    const hit = opening.find(o => o.words.every((w, k) => rest[k] === w))
    if (hit) return hit
  }
  return null
}

/** The text before this one in the session: {response: the latest goals of a response text or null, unseen}. */
function before(memory, text) {
  const previous = memory.turns[memory.turns.indexOf(text) - 1]
  const reply = previous?.role === 'response' ? memory.goals.filter(g => g.turn === previous.turn && g.kind !== 'expressive') : null
  return {previous, reply, asked: reply?.some(g => g.kind === 'query') ?? false}
}

/** Remove the slots that hold the cue's own words ("by the way" read as manner="way"). */
function dropCueWords(n, words) {
  const cue = new Set(words)
  n.slots = n.slots.filter(([, v]) => !(v.word && cue.has(v.word.toLowerCase()) || v.node && !v.node.isGoal && cue.has((v.node.concept ?? '').toLowerCase()) && !v.node.slots.length))
}

/**
 * The type of a goal by its cues. Returns {kind, node, desire, topicWire, back} where node may differ from unit.node (a
 * request said as a wish: the wanted action or thing) and desire is the wish's own wire.
 */
export function actOf(memory, text, unit, kind, firstOfTurn) {
  let n = unit.node
  const out = {kind, node: n, desire: null, topicWire: false, back: null}
  if (text.role !== 'request' || !n) return out
  const {reply, asked, previous} = before(memory, text)
  const opens = unit.firstInPiece ? opensWith(unit.part.text) : null
  // mood=hypothetical: "Suppose …", "Imagine …".
  if (opens && one(opens.row, 'mood') === 'hypothetical' && n.kind === 'event') { n.hypothetical = true; dropCueWords(n, opens.words); count(memory, 'hypothetical') }
  // A reaction word said alone.
  if (kind === 'expressive') {
    const row = byWord.get((n.concept ?? '').toLowerCase())
    if (row) out.kind = asked && ['agreement', 'disagreement'].includes(one(row, 'type')) ? 'answer' : one(row, 'type')
    if (opens && one(opens.row, 'type') && ['acknowledgement', 'agreement', 'disagreement'].includes(one(opens.row, 'type'))) out.kind = one(opens.row, 'type')
    return finish(memory, text, unit, out, reply, previous)
  }
  // An answer said as a statement (step 3): the first statement of a turn right after a response that asked the user
  // something ("Which toppings do you like?" … "I typically enjoy mushrooms") answers that question.
  if (firstOfTurn && asked && !text.afterUnseenReply && unit.mood === 'statement' && kind === 'info' && unit.kind === 'clause' && !opens) {
    out.kind = 'answer'
    return finish(memory, text, unit, out, reply, previous)
  }
  if (opens && one(opens.row, 'type')) {
    const type = one(opens.row, 'type')
    if (type === 'topic') { out.topicWire = true; dropCueWords(n, opens.words) }
    else if (type === 'correction' && previous) { out.kind = 'correction'; dropCueWords(n, opens.words) }
    else if (type === 'suggestion' && (unit.mood !== 'statement' || atom(n, 'agent', 'assistant'))) { out.kind = 'suggestion'; dropCueWords(n, opens.words) }
    // Fix 5 (step 3): "Ok, …", "Got it, …", "Sounds good, …" before a request: the request stays the goal and the
    // reaction is a wire of its own, linked by given (no nuance lost; links.mjs).
    else if ((type === 'acknowledgement' || type === 'agreement') && (kind === 'task' || kind === 'query') && unit.mood !== 'statement') {
      out.reaction = finish(memory, text, unit, {kind: type, back: null}, reply, previous); dropCueWords(n, opens.words)
    }
    else if (['commitment', 'agreement', 'acknowledgement', 'disagreement'].includes(type)) out.kind = type
    if (out.kind !== kind) return finish(memory, text, unit, out, reply, previous)
  }
  if (n.kind === 'event' && n.concept) {
    const verb = byVerb.get(n.concept)
    // Reported speech: "She said that the train was late": the statement carries who said it.
    if (verb && one(verb, 'speaker') === 'yes' && unit.mood === 'statement' && !userSubject(n)) {
      const said = valuesOf(n, 'theme').map(eventOf).find(e => e?.finite)
      const who = valuesOf(n, 'agent')[0]
      if (said && who && (who.atom === 'assistant' || resolved(who)?.node)) {
        said.speakerValue = who.atom ? {atom: who.atom} : {node: resolved(who).node}
        said.tense ??= n.tense
        out.node = said; count(memory, 'reportedSpeech')
        return finish(memory, text, unit, out, reply, previous)
      }
    }
    // A verb of opinion in the progressive is an activity, not a judgement ("I am thinking of a number").
    if (verb && one(verb, 'type') && userSubject(n)) {
      const type = n.polarity === 'negative' && one(verb, 'negated') ? one(verb, 'negated') : one(verb, 'type')
      // typewish (2026-12-09, docs/results/2026-12-09-goal-types): "would like" (wish=conditional, verbs.sop) is a wish
      // like "want": "I would like to learn French" is a desire, "I would like a tea" / "I'd like you to summarize it"
      // the request said as a wish; before, a task with concept="like".
      if (type === 'desire' || type === 'preference' && unit.flags?.wish_verb && unit.mood === 'request' && one(tables.verbs.get(n.concept) ?? {attrs: {}}, 'wish') === 'conditional' && stackOn('typewish')) wish(memory, unit, n, kind, out)
      else if (type === 'preference' && (n.concept === 'prefer' || unit.mood === 'statement' && !n.modality)) out.kind = 'preference'
      else if (type === 'correction' && n.tense === 'past' && previous) out.kind = 'correction'
      else if (type === 'declaration' && unit.mood === 'statement' && n.tense === 'present' && !n.aspect && !n.modality && n.polarity !== 'negative') out.kind = 'declaration'
      else if (['intention', 'commitment', 'agreement', 'disagreement', 'suggestion', 'opinion'].includes(type) && unit.mood === 'statement' && !(type === 'opinion' && (n.tense === 'past' || n.aspect === 'progressive'))) out.kind = type
      if (out.kind !== kind || out.desire) return finish(memory, text, unit, out, reply, previous)
    }
    // The future said by the user: a plan, or a promise when it is for the one addressed ("I'll send you the file").
    if (kind === 'info' && atom(n, 'agent', 'user') && n.tense === 'future' && !n.hypothetical && !has(n, 'condition')) {
      out.kind = ['recipient', 'beneficiary'].some(k => atom(n, k, 'assistant')) ? 'commitment' : 'intention'
      return finish(memory, text, unit, out, reply, previous)
    }
  }
  if (kind === 'info' && n.kind === 'event') {
    // A description said of a pointing word, of a reply or of an attachment: an opinion; of truth, an agreement.
    const subject = [...valuesOf(n, 'theme'), ...valuesOf(n, 'agent')].find(v => pointing(v))
    if (n.copula && subject) {
      const word = (n.concept ?? '').toLowerCase()
      out.kind = TRUE.has(word) ? (n.polarity === 'negative' ? 'disagreement' : 'agreement') : FALSE.has(word) ? 'disagreement' : 'opinion'
      if (subject.node?.outside || subject.node?.kind === 'ref' && !subject.node.target) out.back = 'theme'
      return finish(memory, text, unit, out, reply, previous)
    }
    // "I think it's too formal": a hedged description is an opinion.
    if (n.copula && has(n, 'certainty') && describing(n.concept)) { out.kind = 'opinion'; return finish(memory, text, unit, out, reply, previous) }
    // A fact about the speaker, now: "I'm vegetarian", "I live in Rome", "my boss is Ana".
    const aboutUser = userSubject(n) || n.copula && valuesOf(n, 'theme').some(v => resolved(v)?.node?.slots?.some(([k, x]) => k === 'possessor' && x.atom === 'user'))
    if (aboutUser && n.tense === 'present' && !n.aspect && !n.modality && !n.hypothetical) { out.kind = 'profile'; return finish(memory, text, unit, out, reply, previous) }
  }
  // An answer: a short thing said alone, not asked, at the start of a turn that follows a question of the assistant
  // (a response that asked, or an unseen reply).
  if (firstOfTurn && unit.kind === 'thing' && !unit.question && (asked || text.afterUnseenReply) && lowerWords(unit.part.text).length <= 4 && !CONTINUING.has(lowerWords(unit.part.text)[0])) {
    out.kind = 'answer'
    return finish(memory, text, unit, out, reply, previous)
  }
  return out
}

const describing = word => { const w = (word ?? '').toLowerCase(), use = usageOf(degreeOf(w)?.lemma ?? w); return (use.adjective ?? 0) > Math.max(use.noun ?? 0, use.verb ?? 0) }
/** A value that points: a pronoun or "this"/"that" (bound or not), or an attachment. */
function pointing(v) {
  const n = v.node
  if (!n) return false
  if (n.kind === 'ref' && n.refKind === 'pronoun' && n.referent !== 'person') return true
  const r = resolved(v)?.node
  return r?.kind === 'attachment'
}

/** "I want you to write a poem": the request to write is the goal, the wish its desire wire. "I want to learn
 * Spanish": a desire only. "I need a summary": the summary is the goal (to be made), with the desire. */
function wish(memory, unit, n, kind, out) {
  const theme = valuesOf(n, 'theme').map(v => resolved(v)).find(v => v?.node)
  const inner = theme?.node
  if (!inner || n.polarity === 'negative' || n.tense === 'past' || unit.mood !== 'request') { out.kind = 'desire'; return }
  const innerAgentUser = inner.kind === 'event' && atom(inner, 'agent', 'user')
  const asks = inner.kind === 'event' && one(tables.verbs.get(inner.concept ?? '') ?? {attrs: {}}, 'request') === 'query'
  if (innerAgentUser && !asks) { out.kind = 'desire'; return }
  // The request said as a wish.
  out.node = inner
  out.kind = asks || kind === 'query' ? 'query' : 'task'
  // typewishrule (2026-12-09, docs/results/2026-12-09-goal-types): a wish about the result ("I want it to have as few
  // spoilers as possible", "I would like it to be playful"): the wanted clause's doer is a thing, not the user or the
  // one addressed; like "make sure the summary has …" (form.md, constraint) it is a rule on the answer.
  if (stackOn('typewishrule') && inner.kind === 'event' && !asks && valuesOf(inner, 'agent').length &&
    valuesOf(inner, 'agent').every(v => !v.atom && (v.node || v.word))) out.kind = 'constraint'
  if (innerAgentUser && asks) { drop(inner, 'agent'); put(inner, 'agent', {atom: 'assistant'}); put(inner, 'recipient', {atom: 'user'}) }
  if (inner.kind === 'event') inner.tense = null
  n.type = 'desire'
  out.desire = n
  count(memory, 'indirectRequests')
}

const asking = g => g.mood === 'question' || g.kind === 'query' && g.node.slots.some(([, v]) => v.atom === 'asked' || v.node?.slots?.some(([k, x]) => k === 'identity' && x.atom === 'asked'))
/** The earlier turn a backward type completes, as `topic`. */
function finish(memory, text, unit, out, reply, previous) {
  if (!BACKWARD.has(out.kind) && !(out.kind === 'opinion' && out.back)) return out
  if (out.back === 'theme') return out   // the reply is already its theme (an outside reference)
  if (text.afterUnseenReply) out.back = 'unseen'
  // An answer completes the latest question of the response; an agreement or a disagreement its last proposal (a
  // question, a suggestion, an offer); the others its latest goal (session rules, step 3).
  // Round 3, fix 2a: with no question or proposal in the reply, the reaction is about the reply as a whole, written as
  // the thing the assistant said (as after an unseen reply), never a copy of the reply's last goal ("Thanks, that
  // worked", "Ok, this explains ..." are about the reply, not its last sentence). A reply that is pasted text (an
  // attachment) stays the topic itself.
  else if (reply?.length) out.back = out.kind === 'answer' ? reply.filter(asking).at(-1) ?? reply.at(-1)
    : out.kind === 'agreement' || out.kind === 'disagreement' ? reply.filter(g => asking(g) || g.kind === 'suggestion' || g.kind === 'commitment').at(-1) ?? (reply.at(-1).kind !== 'attachment' ? 'unseen' : reply.at(-1))
    : out.kind !== 'correction' && out.kind !== 'opinion' && reply.at(-1).kind !== 'attachment' ? 'unseen' : reply.at(-1)
  // Bug batch B2 (switch shownreply, settled case 30): the reply is in the session, so it is shown, not to be found.
  if (out.back === 'unseen' && !text.afterUnseenReply && stackOn('shownreply')) out.back = 'shown'
  else if (out.kind === 'correction') out.back = memory.goals.filter(g => g.role === 'request' && g.turn < text.turn && g.kind !== 'expressive' && g.kind !== 'attachment').at(-1) ?? null
  return out
}
