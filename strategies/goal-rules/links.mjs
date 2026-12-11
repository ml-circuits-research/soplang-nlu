// Pass 3 of goal-rules: the types of the wires and the links between goals (docs/semantic-goal/goals.md).
//   The type of a goal: the kind table of lexicon/en.goal/decisions.sop, by mood and named conditions.
//   The type of a thing: the thing table (known: query; new: info in a statement, the goal's type in a request).
//   A condition is a query; a nested action takes the type of its goal. Tense stays only where the mood keeps it.
//   given: for a query or a task, the user's earlier statements whose things it refers to or that share a thing with
//     those (decision "bearing"), the statements made before it in the same text, the constraints of the same text,
//     and the standing constraints of the session. depends: the earlier requests whose things it refers to.
//   A constraint stays in force until a constraint with the same concept, polarity and role keys replaces it.
//   An expressive is about the latest goal of an earlier request (decision "expressive-topic").
import {actHint} from './hints.mjs'
import {one, tables, usageOf} from '../../lib/goal-words.mjs'
import {count, decide, node, put, resolved} from './decisions.mjs'
import {nodesOf} from './references.mjs'
import {actOf, STATEMENT_KINDS} from './acts.mjs'
import {applySessionRules} from './session-rules.mjs'
import {stackOn} from './switches.mjs'
import {innerTypeDecide, nodeFeatures, pieceFeatures, segDecide, typeDecide} from './goalscore.mjs'

/** The features of a goal decision of pass 3 (goalscore.mjs): the piece, the unit, its node, its place in the text and
 * the session. */
function unitFeatures(text, unit, goals, memory) {
  const f = [...pieceFeatures(unit.part.text, {part: unit.part, turnRole: text.role}), 'uk=' + unit.kind, 'mood=' + unit.mood, 'form=' + (unit.form ?? 'none'),
    ...nodeFeatures(unit.node)]
  const units = text.units.filter(u => u.kind !== 'dropped' && u.node)
  f.push('uidx=' + Math.min(units.indexOf(unit), 3), 'ulast=' + (units.at(-1) === unit), 'ucount=' + Math.min(units.length, 4))
  f.push('before=' + (goals.at(-1)?.kind ?? 'none'), 'requestBefore=' + goals.some(g => g.kind === 'task' || g.kind === 'query'))
  f.push('otherRequest=' + text.units.some(u => u !== unit && u.kind === 'clause' && REQUEST_MOODS.has(u.mood)))
  f.push('samePiecePrev=' + (goals.at(-1)?.unit?.part === unit.part))
  const previous = memory.turns[memory.turns.indexOf(text) - 1]
  f.push('prevTurn=' + (previous?.role ?? 'none'), 'unseen=' + !!text.afterUnseenReply, 'coord=' + !!unit.coordinated)
  return f
}

// What a request takes into account by `given` besides rules and attachments: what the user stated, about the world or
// about themselves (schemas/semantic-goal/schema.sop, key given).
const STATED = new Set(['info', 'profile', 'preference', 'desire', 'intention', 'opinion', 'commitment', 'declaration', 'answer', 'correction', 'agreement', 'disagreement'])

const ROLE_KEYS = new Set(['agent', 'theme', 'recipient', 'possessor', 'location', 'time', 'source', 'destination', 'beneficiary', 'instrument',
  'manner', 'cause', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier'])

/** The nodes a goal holds, following bindings: [node]. */
export function heldNodes(root) {
  const out = [], seen = new Set(), queue = [root]
  while (queue.length) {
    const n = queue.shift()
    if (!n || seen.has(n)) continue
    seen.add(n); out.push(n)
    for (const [, v] of n.slots) for (const x of expand(v)) if (x.node) queue.push(x.node)
  }
  return out
}
/** A value with its binding followed: [value] (a group gives several). */
export function expand(value) {
  const r = resolved(value)
  if (r?.group) return r.group.flatMap(expand)
  if (r?.node?.target?.group) return r.node.target.group.flatMap(expand)
  return r ? [r] : []
}

function kindOf(unit, sameTextStatements, earlierRequest = false, text = null) {
  if (unit.kind === 'attachment') return 'attachment'
  if (unit.kind === 'expressive') return 'expressive'
  // A known thing said alone ("the Jan the 19th please") asks for it; among statements of the same text it is told.
  // typething (2026-12-09, docs/results/2026-12-09-goal-types): a thing that is the whole request text ("Python code
  // for a rotating square", "best hiking trails near Denver") asks for it too, whatever its article.
  if (unit.kind === 'thing') return unit.question || unit.node.sign === 'known' && !sameTextStatements || stackOn('typething') && text && thingAlone(text, unit) ? 'query' : 'info'
  // first_request: the first request of the text, whose verb is no verb of rules (verbs.sop rule=yes): the main request.
  const ruleVerb = one(tables.verbs.get(unit.node?.concept ?? '') ?? {attrs: {}}, 'rule') === 'yes'
  const facts = {...unit.flags, same_text_statements: sameTextStatements, first_request: !earlierRequest && !ruleVerb}
  const row = tables.kinds.find(r => one(r, 'mood') === unit.mood && (r.attrs.when ?? []).every(c => facts[c]) && !(r.attrs.unless ?? []).some(c => facts[c]))
  return row ? one(row, 'kind') : 'info'
}
/** typething: the unit is the only thing of a request text and nothing else in the text is a goal but reactions. */
function thingAlone(text, unit) {
  if (text.role !== 'request' || unit.part.heading) return false
  const others = text.units.filter(u => u !== unit && u.kind !== 'dropped' && u.node && u.kind !== 'expressive' && !u.part.heading)
  return !others.length && !!(unit.node.concept || unit.node.names?.length)
}
// typefiller: a hesitation sound ("hmm", "ahh", "mhmh", "erm") or a single letter said alone is no goal; typemarker: a
// marker line in capitals ("—BEGIN RESPONSE—", "END OF TEXT") is no goal, and a heading of one word that is not used as
// a verb ("Hypothetical :") is no goal even when the syntax reads it as a command.
const HESITATION = /^(?:h+m+|h+m+h*m*|m+h+m*h*|m{2,}|a+h+|u+h+m*|u+m+|e+r+m*|e+h+|o+h+|a+r+g+h*|p+h+e+w+)$/u
function noGoalPiece(unit) {
  const words = (unit.part.text.match(/[\p{L}\p{N}'’]+/gu) ?? []).map(w => w.toLowerCase())
  if (stackOn('typefiller') && (unit.kind === 'expressive' || unit.kind === 'thing') && words.length && words.length <= 2 && words.every(w => HESITATION.test(w) || w.length === 1 && /\p{L}/u.test(w))) return 'filler'
  if (stackOn('typemarker') && unit.part.marker) return 'marker'
  if (stackOn('typemarker') && unit.part.heading && words.length === 1 && unit.kind === 'clause' && unit.mood === 'request') {
    const use = usageOf(words[0])
    if ((use.verb ?? 0) <= Math.max(use.noun ?? 0, use.adjective ?? 0, use.adverb ?? 0)) return 'marker'
  }
  return null
}
/**
 * A short exclamation ("Oo!", "Wow!", "Interesting!"): a piece of at most three words that ends with "!", whose word is
 * no verb by its usage, is a reaction (expressive), not a request to do it (official run 2026-12-07: "Oo!" read as a
 * task). An imperative of a verb ("Stop!", "Help me!") stays a request. The doer the imperative gave is removed.
 */
function exclamation(unit) {
  if (unit.kind === 'attachment' || !unit.node || !/!\s*$/u.test(unit.part.text)) return false
  const words = unit.part.text.match(/[\p{L}\p{N}']+/gu) ?? []
  if (!words.length || words.length > 3) return false
  const n = unit.node, concept = (n.concept ?? '').toLowerCase()
  if (!concept || n.slots.some(([k, v]) => k !== 'agent' && (v.node || v.word))) return false
  const use = usageOf(concept)
  if ((use.verb ?? 0) > Math.max(use.noun ?? 0, use.adjective ?? 0, use.adverb ?? 0)) return false
  n.slots = n.slots.filter(([k]) => k !== 'agent'); n.tense = null; n.modality = null
  return true
}
const DELIVERED = new Set(['theme', 'either'])
const keepsTense = mood =>tables.moods.some(r => one(r, 'mood') === mood && one(r, 'tense') === 'yes')

function typeNodes(goal, memory = null) {
  const {node: root, kind} = goal
  root.type ??= kind
  if (root.kind === 'event' && !keepsTense(goal.mood)) root.tense = null
  const visit = (n, ownerKind, inheritedTense) => {
    for (const [key, v] of n.slots) for (const x of expand(v)) {
      const c = x.node
      if (!c || c.home) continue
      c.home = goal
      // Round 2, fix 1: in a task, only what the work must deliver is task: the theme of a task action, and the
      // alternatives of a delivered thing (either). Every other part (a thing in another role, a thing that describes
      // the delivered one, an action of manner, instrument or purpose) is told: info, or query when known.
      const delivered = ownerKind !== 'task' || DELIVERED.has(key) && (n.kind === 'event' || key === 'either')
      const partKind = delivered ? ownerKind : 'info'
      if (c.kind === 'attachment') c.type = 'attachment'
      else if (c.kind === 'ref') c.type = 'query'   // an undecided reference: find it
      else if (c.kind === 'event') {
        if (!c.type && memory) {
          // the learned type scorer (goalscore.mjs, switch goaltype) at an action inside a goal
          const rule = key === 'condition' ? 'query' : kind === 'expressive' || STATEMENT_KINDS.has(kind) ? 'info' : statedInside(c, kind) ?? (kind === 'task' ? partKind : kind)
          c.type = innerTypeDecide(memory, {node: c, key, owner: n, goal, goalKind: kind, rule})
        }
        c.type ??= key === 'condition' ? 'query' : kind === 'expressive' || STATEMENT_KINDS.has(kind) ? 'info' : statedInside(c, kind) ?? (kind === 'task' ? partKind : kind)
        // A finite clause inside a request keeps its tense: it states or asks a fact ("tell me how the room felt").
        if (key === 'condition' || !inheritedTense && !c.finite) c.tense = null
      } else {
        if (!c.type && memory) c.type = innerTypeDecide(memory, {node: c, key, owner: n, goal, goalKind: kind, rule: thingType(c, c.sign === 'bare' ? ownerKind : partKind)})
        c.type ??= thingType(c, c.sign === 'bare' ? ownerKind : partKind)   // a bare noun in a request stays a thing to find
      }
      // The things of an action take their type from that action's wire (a thing of a stated fact inside a request is
      // told, not made); the things of a thing from the action above it; the things of a condition are supposed, as
      // in a statement ("if he got it all in 20 dollar bills").
      visit(c, c.kind !== 'event' ? ownerKind : key === 'condition' ? 'info' : c.type, inheritedTense && key !== 'condition')
    }
  }
  root.home ??= goal
  visit(root, kind, keepsTense(goal.mood))
}
const ASKED_KEYS = n => n.polarity === 'asked' || n.slots.some(([, v]) => v.atom === 'asked' || v.node?.slots?.some(([k, x]) => k === 'identity' && x.atom === 'asked'))
/**
 * Inner wires (official run 2026-12-07: 67 of 111 wrong types were inner wires): a finite clause inside a request
 * (task, query, constraint) is no work to do. Said in the past, or with the user as its doer or subject ("the time you
 * had a binge-watching episode", "the songs I like"), it states a fact: info; one that asks ("how the enzymes break
 * down fats") is to be found: query. Other finite clauses keep the goal's type. Returns null when no rule applies.
 */
function statedInside(c, kind) {
  if (!c.finite || !['task', 'query', 'constraint'].includes(kind)) return null
  if (ASKED_KEYS(c)) return 'query'
  if (c.tense === 'past' || c.slots.some(([k, v]) => (k === 'agent' || c.copula && k === 'theme') && v.atom === 'user')) return 'info'
  return null
}
function thingType(n, goalKind) {
  const sign = n.sign === 'known' || n.sign === 'bare' ? n.sign : 'new'
  const row = tables.things.find(r => one(r, 'sign') === sign && (!one(r, 'goal') || one(r, 'goal') === goalKind))
  return row ? one(row, 'kind') : 'info'
}

const sameConstraint = (a, b) => a.node.concept === b.node.concept && (a.node.polarity ?? null) === (b.node.polarity ?? null) &&
  [...new Set(a.node.slots.map(([k]) => k).filter(k => ROLE_KEYS.has(k)))].sort().join() === [...new Set(b.node.slots.map(([k]) => k).filter(k => ROLE_KEYS.has(k)))].sort().join()

export function typeAndLink(memory, text) {
  const goals = []
  for (const unit of text.units) {
    if (unit.kind === 'dropped' || !unit.node) continue
    // A heading or label with no verb ("Task:", "[Slide 3]") is no goal (settled case 7). The learned scorer
    // (goalscore.mjs, switch goalsplit) may keep or drop any piece read as a thing, a fragment or an expressive.
    if (unit.kind === 'thing' || unit.kind === 'fragment' || unit.kind === 'expressive') {
      if (!segDecide(memory, 'piece-goal', unitFeatures(text, unit, goals, memory), !unit.part.heading)) { count(memory, unit.part.heading ? 'headingsDropped' : 'piecesDropped'); continue }
    }
    const none = noGoalPiece(unit)
    if (none) { count(memory, none === 'filler' ? 'typeFillersDropped' : 'typeMarkersDropped'); continue }
    const sameText = goals.some(g => STATED.has(g.kind))
    let kind = exclamation(unit) ? 'expressive' : kindOf(unit, sameText, goals.some(g => g.kind === 'task' || g.kind === 'query'), text)
    // The types beyond the first six, by cue words and position (acts.mjs).
    const firstInPiece = !goals.some(g => g.unit.part === unit.part && g.unit.kind !== 'expressive')
    const firstOfTurn = !goals.some(g => g.kind !== 'expressive' && g.kind !== 'acknowledgement' && g.kind !== 'agreement')
    const act = actOf(memory, text, {...unit, firstInPiece}, kind, firstOfTurn)
    kind = act.kind
    const root = act.node
    // A rule written as a command (step 3): in a text with another request, a request whose verb says how to do it
    // (rule=yes in lexicon/en.goal/verbs.sop: "follow", "use", "include", "avoid", …) or whose theme is "each"/"every"
    // thing of an earlier request ("Write each slogan in one line"), is a constraint; so is a statement of necessity
    // that is not about the user ("The answer must contain …").
    if (ruleAsCommand(text, unit, root, kind, goals, act)) { kind = 'constraint'; count(memory, 'rulesAsCommands') }
    // The segmenter's act hint at the goal's head word (hints.mjs; SOP_GOAL_HINTS). The only request of a text keeps
    // its type: another request is an earlier goal typed query or task, or a later clause said as a request or question.
    const later = text.units.slice(text.units.indexOf(unit) + 1)
    const otherRequest = goals.some(g => g.kind === 'task' || g.kind === 'query') || later.some(u => u.kind === 'clause' && REQUEST_MOODS.has(u.mood))
    kind = actHint(memory, unit, root, kind, otherRequest)
    // The learned type scorer (goalscore.mjs, switch goaltype): among the types the tables allow for the mood, only
    // where the cue rules did not rebuild the goal.
    if (root === unit.node && !act.desire && !act.topicWire && !act.reaction && !act.back && unit.kind !== 'attachment' && unit.kind !== 'expressive')
      kind = typeDecide(memory, {unit, root, kind, feats: unitFeatures(text, unit, goals, memory), head: headWord(root)})
    if (act.topicWire) {
      // "By the way, …": a wire that switches the topic, about the goal that follows.
      const t = node('event', {concept: null, part: unit.part.index, position: unit.position - 0.1})
      put(t, 'topic', {node: root})
      const tg = {node: t, kind: 'topic', mood: 'statement', flags: {}, role: text.role, turn: text.turn, index: memory.goals.length, given: [], depends: [], unit}
      t.isGoal = tg; t.type = 'topic'; t.home = tg
      memory.goals.push(tg); goals.push(tg)
    }
    const goal = {node: root, kind, mood: unit.mood, flags: unit.flags, role: text.role, turn: text.turn,
      index: memory.goals.length, given: [], depends: [], unit, desire: act.desire, back: act.back}
    root.isGoal = goal
    if (root !== unit.node) root.type = kind
    // Session rules: an answer fills the open question, a correction replaces a value (session-rules.mjs).
    applySessionRules(memory, text, goal)
    if (text.role !== 'request') root.speaker = text.role === 'response' ? 'assistant' : 'system'
    if (act.desire) { act.desire.home = goal; act.desire.isDesire = true }
    typeNodes(goal, memory)
    // Fix 5 (step 3): a reaction said just before a request in the same sentence ("Ok, how long does it last?") is a
    // wire of the request, linked by given, not a goal of its own.
    const before = goals.at(-1)
    if ((goal.kind === 'task' || goal.kind === 'query') && before && (before.kind === 'acknowledgement' || before.kind === 'agreement') &&
      before.unit.part === unit.part && (before.unit.kind === 'expressive' || before.unit.kind === 'thing') && !before.reaction &&
      !segDecide(memory, 'reaction-attach', [...unitFeatures(text, before.unit, goals.slice(0, -1), memory), 'rk=' + before.kind], false)) {
      goal.reaction = before; before.attachedTo = goal
    }
    if (act.reaction) {
      const w = node('expressive', {concept: null, part: unit.part.index, position: unit.position - 0.1})
      const rg = {node: w, kind: act.reaction.kind, mood: 'statement', flags: {}, role: text.role, turn: text.turn, index: memory.goals.length - 0.1,
        given: [], depends: [], unit, back: act.reaction.back, attachedTo: goal}
      w.type = rg.kind; w.home = rg
      goal.reaction = rg; goals.push(rg)
    }
    memory.goals.push(goal); goals.push(goal)
  }
  // Constraints, and what the session carries forward (profile, preference): the new ones replace the standing ones
  // they repeat.
  // Bug batch B4 (switch standing): only the user's and the system's; an assistant's "Don't hesitate to ask" or "You are
  // …" in a response is not a rule of the session.
  for (const c of goals.filter(g => (g.kind === 'constraint' || g.kind === 'profile' || g.kind === 'preference') && !(stackOn('standing') && g.role === 'response'))) {
    memory.standing = memory.standing.filter(s => !sameConstraint(s, c))
    memory.standing.push(c)
  }
  for (const goal of goals) {
    // thanksfor (2026-12-09): an expression that says what it is about ("thanks for the answer") keeps that topic
    if (goal.kind === 'expressive') { if (!goal.node.ownTopic) topicOf(memory, goal, text); continue }
    // A backward type: about the earlier turn it completes (acts.mjs).
    if (goal.back === 'unseen') put(goal.node, 'topic', {node: unseenReply(goal)})
    else if (goal.back === 'shown') put(goal.node, 'topic', {node: shownReply(memory, goal)})
    else if (goal.back?.node && goal.back.node !== goal.node) put(goal.node, 'topic', {node: goal.back.node})
    if (goal.kind !== 'query' && goal.kind !== 'task') continue
    link(memory, goal, goals)
    // A request said as a wish: the wish is its own wire, linked by given.
    if (goal.desire) goal.given.unshift({node: goal.desire, kind: 'desire', index: goal.index - 0.5, turn: goal.turn, role: goal.role})
    // The reaction before it: its own wire, linked by given.
    if (goal.reaction) {
      const r = goal.reaction
      r.node.isGoal = null; r.node.type = r.kind; r.node.home = goal
      goal.given.unshift({node: r.node, kind: r.kind, index: goal.index - 0.6, turn: goal.turn, role: goal.role})
      count(memory, 'reactionsBeforeRequests')
    }
  }
  return goals.filter(g => !g.attachedTo)
}

// The topic of an expressive (session rule): a reaction in a turn that follows an unseen reply is about that reply,
// written as the reply to be found (`@q1 semantic-goal.query concept="reply" possessor=assistant inferred=concept
// inferred=possessor`), never a copy of
// the earlier request; after a response text, it is about the latest goal of that response; in the first text, none.
function topicOf(memory, goal, text) {
  const reply = memory.goals.filter(g => g.turn === goal.turn - 1 && g.role === 'response' && g.kind !== 'expressive')
  // Round 3, fix 2a: after a reply the session holds, the reaction is about that reply as a whole, too.
  if (text.afterUnseenReply || reply.length && reply.at(-1).kind !== 'attachment') {
    // Bug batch B2 (switch shownreply, settled case 30): a reply the session shows is said, not to be found.
    const shown = !text.afterUnseenReply && stackOn('shownreply')
    decide(memory, 'expressive-topic', [{label: shown ? 'shown reply' : 'unseen reply', value: null}], {rule: 'first', part: goal.unit.part})
    put(goal.node, 'topic', {node: shown ? shownReply(memory, goal) : unseenReply(goal)})
    return
  }
  const choice = decide(memory, 'expressive-topic', reply.map(g => ({label: g.node.concept ?? g.kind, value: g})), {rule: 'latest', part: goal.unit.part})
  if (choice) put(goal.node, 'topic', {node: choice.value.node})
}
/** The assistant's reply that the session does not hold: a thing to find, the reply of the assistant; both values come
 * from the session, not from words of the text (settled case 24, owner 2026-12-07). */
export function unseenReply(goal) {
  const n = node('thing', {sign: 'known', type: 'query', part: goal.unit.part.index, position: -1, home: goal, concept: 'reply',
    inferred: new Set(['concept', 'possessor'])})
  put(n, 'possessor', {atom: 'assistant'})
  return n
}

/** The reply the session shows (settled case 30, owner 2026-12-08): the main thing it gives, with its head noun and
 * name as written in the reply, found (a query of an earlier turn), when the reply is one goal about one thing (its
 * theme, else its topic); when the reply gives several things (the turn singles none out), the reply itself,
 * `concept="reply" possessor=assistant` with no inferred marks (the reply is said). The first version took the first
 * goal of any reply that had a thing ("Sure! … zonal marking … Want me to …?": "zonal marking"); the judge rejected
 * most of those (results page). */
export function shownReply(memory, goal) {
  const reply = memory.goals.filter(g => g.turn === goal.turn - 1 && g.role === 'response' && g.kind !== 'expressive' && g.kind !== 'attachment')
  if (reply.length === 1) for (const r of reply) {
    const main = r.node.slots.filter(([k, v]) => (k === 'theme' || k === 'topic') && v.node?.kind === 'thing' && (v.node.concept || v.node.names.length))
      .sort(([a], [b]) => (a === 'theme' ? 0 : 1) - (b === 'theme' ? 0 : 1))[0]
    if (main) { count(memory, 'shownReplyThing'); return main[1].node }
  }
  count(memory, 'shownReplyWhole')
  const n = node('thing', {sign: 'known', type: 'query', part: goal.unit.part.index, position: -1, home: goal, concept: 'reply'})
  put(n, 'possessor', {atom: 'assistant'})
  return n
}

// ordergiven: the words of order an action can carry ("happened first", "arrived last", "left earlier") and the edges
// of an earlier statement they ask about
const ORDER_WORDS = new Set(['first', 'last', 'earlier', 'later', 'earliest', 'latest', 'sooner', 'before', 'after'])
const ORDER_EDGES = new Set(['before', 'after'])
const orderAsked = root => heldNodes(root).some(n => n.kind === 'event' && n.slots.some(([k, v]) => (k === 'manner' || k === 'time') && ORDER_WORDS.has(String(v?.word ?? '').toLowerCase())))
function link(memory, goal, textGoals) {
  const held = new Set(heldNodes(goal.node))
  const given = new Set(), depends = new Set()
  // The homes of the things it refers to.
  for (const n of held) {
    const sources = [n.home, n.copiedFrom?.home].filter(h => h && h !== goal && h.index < goal.index)
    for (const home of sources) {
      if (home.role === 'response') continue
      // Things joined by "and" made into one goal each share what was said once for all ("the tone and intent of this
      // response"): no link between them.
      if (home.unit?.coordinated && home.unit.coordinated === goal.unit?.coordinated) continue
      // A thing taken up from an earlier turn is found, not made again: the earlier request is not linked (its result
      // was the reply); the user's earlier statements that bear on it come in below.
      if (home.turn < goal.turn && (home.kind === 'query' || home.kind === 'task')) continue
      if (STATED.has(home.kind) || home.kind === 'constraint') given.add(home)
      else if (home.kind === 'query' || home.kind === 'task') depends.add(home)
    }
  }
  // Statements that share a thing with the goal or with its givens (the user's statements only).
  const statements = memory.goals.filter(g => g.index < goal.index && STATED.has(g.kind) && g.role === 'request' && !given.has(g))
  const shared = new Set([...held, ...[...given].flatMap(g => heldNodes(g.node))])
  const bearing = []
  for (let grown = true; grown;) {
    grown = false
    for (const s of statements) {
      if (given.has(s)) continue
      const nodes = heldNodes(s.node).filter(n => n !== s.node)
      if (nodes.some(n => shared.has(n))) { given.add(s); bearing.push(s); nodes.forEach(n => shared.add(n)); grown = true }
    }
  }
  // ordergiven (2026-12-11): "The bell rang before the gate opened." … "Which event happened first?": a question about
  // order (an order word on its action) with nothing shared keeps the user's latest earlier statement that holds a
  // before/after edge, so that the edge reaches the question (before: the question stood alone).
  const ordered = stackOn('ordergiven') && (goal.kind === 'query' || goal.kind === 'task') && orderAsked(goal.node)
    && statements.filter(s => s.turn < goal.turn && !given.has(s) && heldNodes(s.node).some(n => n.slots.some(([k, v]) => k === 'relation' && ORDER_EDGES.has(v.atom)))).at(-1)
  if (ordered) { given.add(ordered); count(memory, 'orderGiven') }
  // The statements made before it in the same text.
  for (const g of textGoals) if (g.index < goal.index && STATED.has(g.kind)) given.add(g)
  decide(memory, 'bearing', statements.map(s => ({label: s.node.concept ?? '?', value: s})), {chosen: {label: [...given].filter(g => STATED.has(g.kind)).map(g => g.node.concept).join('+') || 'none'}, part: goal.unit.part})
  // Constraints: those of the same text and the standing ones.
  for (const g of textGoals) if (g.kind === 'constraint' && g !== goal) given.add(g)
  for (const s of memory.standing) if (s.index < goal.index || s.turn === goal.turn) given.add(s)
  for (const d of depends) given.delete(d)
  goal.given = [...given].filter(g => g !== goal).sort((a, b) => a.index - b.index)
  goal.depends = [...depends].sort((a, b) => a.index - b.index)
  if (goal.given.length > 5) count(memory, 'goalsWithMoreThan5Givens')
}

const REQUEST_MOODS = new Set(['request', 'question'])
const describingWord = word => { const use = usageOf((word ?? '').toLowerCase()); return (use.adjective ?? 0) > Math.max(use.noun ?? 0, use.verb ?? 0) }
/** "be" + a describing word as a command, with no doer but the one addressed: how to answer. */
const beManner = n => !!n && n.kind === 'event' && n.copula && describingWord(n.concept) &&
  !n.slots.some(([k, v]) => (k === 'agent' || k === 'theme') && v.atom && v.atom !== 'assistant')
const ruleLike = n => !!n && n.kind === 'event' && (one(tables.verbs.get(n.concept ?? '') ?? {attrs: {}}, 'rule') === 'yes' || stackOn('typebe') && beManner(n))
function ruleAsCommand(text, unit, root, kind, goals, act) {
  if (text.role === 'response' || root.kind !== 'event' || act.desire || unit.kind !== 'clause') return false
  if (kind === 'info' && unit.mood === 'statement' && root.modality === 'necessity' && root.tense !== 'past' &&
    !root.slots.some(([k, v]) => (k === 'agent' || k === 'theme' && root.copula) && v.atom === 'user')) return true
  if ((kind !== 'task' && kind !== 'query') || unit.mood !== 'request') return false
  // Another request in the same text, before or after this one.
  if (!text.units.some(u => u !== unit && u.kind === 'clause' && REQUEST_MOODS.has(u.mood))) return false
  // typerulemain (2026-12-09): a request is a rule for ANOTHER request; when every other request of the text is itself
  // a rule ("Reply to this message and be funny"), the request with the verb of rules is the main request.
  if (stackOn('typerulemain') && !text.units.some(u => u !== unit && u.kind === 'clause' && REQUEST_MOODS.has(u.mood) && !ruleLike(u.node))) return false
  if (one(tables.verbs.get(root.concept ?? '') ?? {attrs: {}}, 'rule') === 'yes') return true
  // typerole (2026-12-09): "Pretend you are an expert", "Imagine you are a pirate": a role given to the one addressed
  // (form.md, constraint), when a request follows or comes before it.
  if (stackOn('typerole') && root.hypothetical && root.slots.some(([k, v]) => k === 'theme' && (v.node?.copula || v.node?.kind === 'thing') &&
    v.node.slots?.some(([q, x]) => (q === 'agent' || q === 'theme') && x.atom === 'assistant'))) return true
  // typebe (2026-12-09): "Be concise and friendly", "be funny" beside another request says how to answer: a constraint
  // (form.md: a request that says how to do it).
  if (stackOn('typebe') && beManner(root)) return true
  const earlier = new Set(goals.filter(g => g.kind === 'task' || g.kind === 'query').flatMap(g => heldNodes(g.node)).map(n => n.concept).filter(Boolean))
  return root.slots.some(([k, v]) => k === 'theme' && v.node?.kind === 'thing' && earlier.has(v.node.concept) &&
    v.node.slots.some(([q, x]) => q === 'quantity' && x.atom === 'all'))
}

/** The head word of a goal node as the written goal will have it (gold-metrics.mjs headOf, roughly): its concept or names. */
function headWord(n) {
  if (n.concept) return n.concept.toLowerCase()
  if (n.names?.length) return n.names.map(x => String(x).toLowerCase()).join('_')
  return ''
}
