// The learned goal scorers (2026-12-09; docs/results/2026-12-09-learned-goal-split-type): small learned choices at the
// rules' own decision points of goal segmentation and goal type, as the linking-role scorer (linkscore.mjs) does for
// linking roles. They choose only among what the rules allow:
//   segmentation (switch goalsplit): at each point where the rules may cut a goal off or keep it joined, cut or join.
//     The points (the rules' default in brackets):
//       coord-asked     asked things joined under one request or question verb ("explain what X is, and how Y …") [segcoord]
//       fact-while      "while"/"whereas" between two statements [segfacts]
//       fact-if         "if" + a plain fact before a "how many/much" question [segif]
//       comma-relative  a relative clause after a comma (", which …") [segfacts]
//       coord-things    things joined by "and" said alone ("Also articles and tenses") [one goal each]
//       coord-copula    things joined by "and" asked with "be" ("What is the tone and intent of …") [one goal each]
//       discourse       the discourse words of a clause as an expressive goal of their own ("Nice! But can you …") [cut]
//       piece-goal      a piece read as a thing, a fragment or an expressive is a goal of its own, or no goal [heading: no goal]
//       reaction-attach a reaction just before a request in the same piece ("Ok, how long …?") is a wire of the request
//                       (join) or a goal of its own (cut) [join]
//   goal type (switch goaltype): the type of a goal among the types the kind table (decisions.sop) and the cue rules
//     allow for the piece's mood: request {task, query, constraint}, question {query, task}, statement {info, profile,
//     opinion, intention, constraint}, a thing said alone {query, info}; a suggestion keeps {suggestion, query, task}.
//     Goals whose node the cue rules rebuilt (a wish, reported speech, a topic switch, a reaction, a backward type) are
//     not touched.
// Features: function words (the words of the lexicon tables: words.sop, auxiliaries, linking words, sequences, acts
// cues, common verbs of verbs.sop; any other word is only its part of speech), punctuation and layout, the syntax facts
// the rules computed (mood, form, tense, modality, polarity, doer), position in the text, the session (a response
// before, an unseen reply), and the rules' own choice. So the model names no noun.
// Models: logistic regression (segmentation: one weight per feature and point; type: a softmax over the candidates
// only), weights in one JSON file of local data, scored in microseconds.
//   SOP_GOAL_GOALSCORE_MODEL  the weights (default <local-data>/goal-rules/goalscore/model.json)
//   SOP_GOAL_GOALSCORE_LOG=on keep every decision with its features in memory.segLog / memory.typeLog (training data)
//   SOP_GOAL_SEGMIN           the probability of the other choice needed to leave the rules' choice (default: the model's
//                             margins.seg, else 0.5); SOP_GOAL_TYPEMARGIN, SOP_GOAL_INNERMARGIN: see typeDecide
import {existsSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
import {one, tables, usageOf, wordRows} from '../../lib/goal-words.mjs'
import {stackOn} from './switches.mjs'

const lower = t => (t ?? '').toLowerCase()
const ACT_WORDS = (() => {
  const s = new Set()
  // a row read only behind a switch (switch=S, 2026-12-11) adds its words only when that switch is on
  for (const r of tables.sequences) if (!one(r, 'switch') || stackOn(one(r, 'switch'))) for (const w of r.words) s.add(w)
  return s
})()
/** A function word (or a common verb of the tables) as itself; any other word as its part of speech. */
export function fw(word) {
  const w = lower(word).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, '')
  if (!w) return null
  if (/^\d/u.test(w)) return '#num'
  if (wordRows(w).length || tables.auxiliaries.has(w) || tables.linking.has(w) || ACT_WORDS.has(w) || tables.verbs.has(w)) return w
  const use = usageOf(w), top = Object.entries(use).sort((a, b) => b[1] - a[1])[0]
  return '#' + (top?.[0] ?? 'unknown')
}
const wordsIn = text => (text.match(/[\p{L}\p{N}'’]+/gu) ?? [])
const bucket = (n, cuts) => { let k = 0; while (k < cuts.length && n > cuts[k]) k++; return k }

/** Features of a piece of text (its layout and function words). */
export function pieceFeatures(text, {part, turnRole} = {}) {
  const t = text ?? '', words = wordsIn(t), f = []
  const add = (k, v) => { if (v !== undefined && v !== null && v !== '' && v !== false) f.push(k + '=' + v) }
  add('w1', fw(words[0] ?? '') ?? '<none>'); add('w2', fw(words[1] ?? '') ?? '<none>'); add('w12', (fw(words[0] ?? '') ?? '') + '_' + (fw(words[1] ?? '') ?? ''))
  add('wl', fw(words.at(-1) ?? ''))
  add('len', bucket(words.length, [1, 2, 4, 8, 15, 30, 60]))
  add('end', /\?\s*["'”)]*\s*$/u.test(t) ? '?' : /!\s*$/u.test(t) ? '!' : /:\s*$/u.test(t) ? ':' : /\.\s*$/u.test(t) ? '.' : 'none')
  add('q', /\?/u.test(t)); add('colon', /:/u.test(t)); add('nl', /\n/u.test(t.trim())); add('quote', /["“”]/u.test(t))
  add('list', /^\s*(?:[-*•]|\d+[.)]|\(?[a-zA-Z][.)])\s/u.test(t)); add('caps', words.length > 1 && words.every(w => w === w.toUpperCase() && /\p{L}/u.test(w)))
  add('comma', /,/u.test(t))
  if (part) { add('heading', !!part.heading); add('pidx', bucket(part.indexInTurn ?? 0, [0, 1, 3])) }
  if (turnRole) add('role', turnRole)
  // every function word of the piece (a bag)
  for (const w of new Set(words.map(fw).filter(x => x && !x.startsWith('#')))) f.push('fw=' + w)
  return f
}

/** Facts of a goal node (an event or a thing). */
export function nodeFeatures(n) {
  if (!n) return ['node=none']
  const f = ['nk=' + n.kind]
  const add = (k, v) => { if (v !== undefined && v !== null && v !== '' && v !== false) f.push(k + '=' + v) }
  add('tense', n.tense); add('aspect', n.aspect); add('modality', n.modality); add('polarity', n.polarity); add('copula', !!n.copula)
  add('hyp', !!n.hypothetical); add('finite', !!n.finite); add('sign', n.sign)
  for (const [k, v] of n.slots) {
    if (v.atom) add('atom', k + ':' + v.atom)
    else if (v.node) add('slot', k + ':' + v.node.kind)
    else if (v.word) add('slot', k + ':word')
  }
  const concept = lower(n.concept)
  if (concept) {
    const verb = tables.verbs.get(concept)
    if (verb) { add('cverb', concept); for (const k of ['rule', 'request', 'type', 'wish', 'speaker']) add('v' + k, one(verb, k)) }
    else add('cpos', fw(concept))
  } else if (n.names?.length) add('cpos', 'name')
  return f
}

let model
function loadModel() {
  if (model !== undefined) return model
  const file = process.env.SOP_GOAL_GOALSCORE_MODEL ?? join(LOCAL_DATA, 'goal-rules/goalscore/model.json')
  model = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  if (!model && (stackOn('goalsplit') || stackOn('goaltype'))) console.error('goalscore: no model at ' + file + '; the rules choose')
  return model
}
export const setModel = m => { model = m }

// The decision-flip oracle of goalscore-data.mjs: the index of the segmentation decision to flip in the next sessions.
let flipAt = null
export const setFlip = i => { flipAt = i }
const logging = () => process.env.SOP_GOAL_GOALSCORE_LOG === 'on'

/** The features of a segmentation decision, as the model sees them. */
export const segFeatureList = (point, feats, ruleCut) => {
  const base = [...feats, 'rule=' + ruleCut]
  return ['p=' + point, 'bias', ...base.map(f => point + '|' + f), ...base]
}
export function segProb(features, weights = loadModel()?.seg) {
  if (!weights) return null
  let s = 0
  for (const x of features) s += weights[x] ?? 0
  return 1 / (1 + Math.exp(-s))
}

/**
 * Cut or join at a segmentation point: returns true to cut (a goal of its own). ruleCut: the rules' choice. The
 * scorer (switch goalsplit) changes the rules' choice only when the other choice has p >= SOP_GOAL_SEGMIN.
 */
export function segDecide(memory, point, feats, ruleCut) {
  memory.segCount ??= 0
  const i = memory.segCount++
  let cut = ruleCut, p = null
  const features = segFeatureList(point, feats, ruleCut)
  if (flipAt === i) cut = !ruleCut
  else if (stackOn('goalsplit')) {
    p = segProb(features)
    const min = Number(process.env.SOP_GOAL_SEGMIN ?? loadModel()?.margins?.seg ?? 0.5)
    if (p !== null) cut = ruleCut ? !(1 - p >= min) : p >= min
    memory.stats.goalsplit ??= {kept: 0, changed: 0}
    memory.stats.goalsplit[cut === ruleCut ? 'kept' : 'changed']++
  }
  if (logging()) (memory.segLog ??= []).push({i, point, features, rule: ruleCut, cut, p, turn: (memory.turns?.length ?? 1) - 1})
  return cut
}

// ---- goal type
// The scorer leaves the rules' type only when its best type is more probable than the rules' type by this margin
// (SOP_GOAL_TYPEMARGIN for goal wires, SOP_GOAL_INNERMARGIN for inner wires; the model file may set its own defaults).
const typeMargin = () => Number(process.env.SOP_GOAL_TYPEMARGIN ?? loadModel()?.margins?.type ?? 0)
const innerMargin = () => Number(process.env.SOP_GOAL_INNERMARGIN ?? loadModel()?.margins?.inner ?? 0)
const ALLOWED = {request: ['task', 'query', 'constraint'], question: ['query', 'task'], statement: ['info', 'profile', 'opinion', 'intention', 'constraint'],
  fragment: ['query', 'info']}
/** The types the tables allow for a goal of this mood whose rules type is kind, or null (no choice). */
export function allowedTypes(mood, kind) {
  if (kind === 'suggestion') return ['suggestion', 'query', 'task']
  const list = ALLOWED[mood]
  return list && list.includes(kind) ? list : null
}
export const typeFeatureList = (feats, kind) => {
  const base = [...feats, 'rule=' + kind]
  return ['bias', ...base, ...base.map(f => 'r:' + kind + '|' + f)]
}
export function scoreTypes(features, types, weights = loadModel()?.type) {
  if (!weights) return null
  const s = types.map(t => features.reduce((sum, x) => sum + (weights[x]?.[t] ?? 0), 0))
  const top = Math.max(...s), e = s.map(x => Math.exp(x - top)), z = e.reduce((a, b) => a + b, 0)
  return types.map((type, k) => ({type, p: e[k] / z}))
}
/** The type of a goal: the rules' kind, or the scorer's choice among the allowed types (switch goaltype). */
export function typeDecide(memory, {unit, root, kind, feats, head}) {
  const types = allowedTypes(unit.mood === 'fragment' || unit.kind === 'thing' ? 'fragment' : unit.mood, kind)
  if (!types) return kind
  const features = typeFeatureList(feats, kind)
  let chosen = kind, scores = null
  if (stackOn('goaltype')) {
    scores = scoreTypes(features, types)
    if (scores) {
      const best = scores.reduce((a, b) => b.p > a.p ? b : a), pRule = scores.find(x => x.type === kind)?.p ?? 0
      if (best.p - pRule >= typeMargin()) chosen = best.type
      memory.stats.goaltype ??= {kept: 0, changed: 0}
      memory.stats.goaltype[chosen === kind ? 'kept' : 'changed']++
    }
  }
  if (logging()) (memory.typeLog ??= []).push({types, features, rule: kind, chosen, head, turn: (memory.turns?.length ?? 1) - 1})
  return chosen
}

// ---- the type of a wire inside a goal (switch goaltype): a thing known or new (query or info), or made by the task;
// an action inside a request done (task), stated (info) or asked (query). The thing table (decisions.sop) allows these.
export function innerAllowed(kind, rule) {
  if (kind === 'thing') return rule === 'task' ? ['task', 'query', 'info'] : ['query', 'info'].includes(rule) ? ['query', 'info'] : null
  if (kind === 'event') return ['task', 'info', 'query'].includes(rule) ? ['task', 'info', 'query'] : null
  return null
}
/** The type of an inner wire: the rules' type (rule), or the scorer's choice among innerAllowed. */
export function innerTypeDecide(memory, {node: n, key, owner, goal, goalKind, rule}) {
  const types = innerAllowed(n.kind, rule)
  if (!types) return rule
  const feats = ['inner', 'key=' + key, 'owner=' + (owner?.kind ?? 'none'), 'ownerType=' + (owner?.type ?? 'none'), 'goal=' + goalKind, ...nodeFeatures(n),
    ...(n.target || n.copiedFrom ? ['bound'] : []), ...(n.kind === 'ref' ? ['ref=' + (n.refKind ?? '')] : []),
    ...pieceFeatures(goal?.unit?.part?.text ?? '').filter(f => !f.startsWith('fw='))]
  const features = typeFeatureList(feats, rule).map(f => 'i:' + f)
  let chosen = rule
  if (stackOn('goaltype')) {
    const scores = scoreTypes(features, types)
    if (scores) {
      const best = scores.reduce((a, b) => b.p > a.p ? b : a), pRule = scores.find(x => x.type === rule)?.p ?? 0
      if (best.p - pRule >= innerMargin()) chosen = best.type
      memory.stats.goaltypeInner ??= {kept: 0, changed: 0}
      memory.stats.goaltypeInner[chosen === rule ? 'kept' : 'changed']++
    }
  }
  if (logging()) (memory.typeLog ??= []).push({inner: true, types, features, rule, chosen, head: lower(n.concept ?? '') || (n.names ?? []).map(x => lower(String(x))).join('_'), turn: (memory.turns?.length ?? 1) - 1})
  return chosen
}
