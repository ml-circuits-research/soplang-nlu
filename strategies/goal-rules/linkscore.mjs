// The linking-role scorer (2026-12-09; semantic-goal-agy-proposal.md section 6.2, step E2; results page
// docs/results/2026-12-09-linking-role-scorer). Where a row of linking.sop leaves several roles open (`may=`), the rules
// took the first one ("with" -> instrument, "for" -> beneficiary, "in" -> location). The scorer reorders those
// candidates: it never adds a role the row does not allow, and rows with `sure=` or `when=... role=` are not touched.
//
// The model is a conditional logistic regression (a softmax over the row's candidates only) over sparse string
// features of the decision: the linking word, the words around it, the head word and the first word of the phrase it
// opens, the action or thing it hangs on, and the facts the rules computed for the row (person, living, time_point,
// ...). Every feature is also paired with the linking word. The features name words of the text; the rules themselves
// still name function words only. Weights: {feature: {role: weight}}, a JSON file of local data (a few MB), scored in
// JavaScript in microseconds.
//
// Training data: the `links` answers (links-column, 2026-12-06), aligned to the decisions the rules log when they read
// the training rows' syntax circuits (linkscore-data.mjs), so training sees exactly the features the reader computes.
//
//   switch linkscore (switches.mjs; SOP_GOAL_LINKSCORE=on/off)   use the scorer at linking-role decisions
//   SOP_GOAL_LINKSCORE_MODEL   the weights (default <local-data>/goal-rules/linkscore/model.json)
//   SOP_GOAL_LINKSCORE_MIN     take the scorer's choice only when its probability is at least this (default 0)
//   SOP_GOAL_LINKSCORE_LOG=on  keep each decision's features in memory.linkExamples (for linkscore-data.mjs)
import {existsSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
import {stackOn} from './switches.mjs'

const lower = text => (text ?? '').toLowerCase()
const vals = (wire, key) => wire.slots.filter(([k]) => k === key).map(([, raw]) => JSON.parse(raw))
const refs = (wire, key) => wire.slots.filter(([k, raw]) => (!key || k === key) && raw.startsWith('$')).map(([, raw]) => raw.slice(1))
const FACTS = ['person', 'name', 'living', 'thing', 'physical', 'time_point', 'time_value', 'time_word', 'quantity', 'express_verb', 'clause',
  'clause_theme', 'after_verb', 'passive', 'thing_host', 'event', 'partitive', 'thing_action']

/** The word a phrase stands for: a nominal's last head word, a clause's verb, the first conjunct of a coordination. */
function standFor(ctx, wire, depth = 0) {
  if (!wire || depth > 4) return null
  if (wire.type === 'syntax.coordination') return standFor(ctx, ctx.byId.get(refs(wire, 'conjunct')[0]), depth + 1)
  const key = wire.type === 'syntax.clause' ? 'verb' : wire.type === 'syntax.nominal' ? 'head' : null
  if (!key) return null
  const text = vals(wire, key).at(-1)
  return text ? lower(text.split(/\s+/u).at(-1)) : null
}
const shape = w => !w ? 'none' : /^\d/u.test(w) ? 'num' : /^\p{Lu}/u.test(w) ? 'cap' : /^\p{L}+$/u.test(w) ? 'word' : 'other'

/**
 * The features of one linking-role decision. site: {rel, target, host} (the syntax.relation wire, the wire it opens,
 * the goal node it hangs on); facts: the conditions linkRole was given.
 */
export function linkFeatures(ctx, w, site = {}, facts = {}) {
  const {rel, target, host} = site
  const words = ctx.partWords ?? []
  const at = rel ? ctx.first.get(rel.id) ?? -1 : -1
  // segcrash (goal segmentation, 2026-12-09): a repaired linking word ({repaired: {marker, to}}, "put in …") has no
  // slots of its own; reading them threw and the whole clause was lost
  const markerText = rel?.repaired && stackOn('segcrash') ? rel.repaired.marker ?? '' : rel ? vals(rel, 'marker').join(' ') : ''
  const markerLen = rel ? markerText.split(/\s+/u).filter(Boolean).length : 1
  const tFirst = target ? ctx.first.get(target.id) ?? -1 : -1
  const head = standFor(ctx, target)
  const rawHead = target ? (vals(target.type === 'syntax.coordination' ? ctx.byId.get(refs(target, 'conjunct')[0]) ?? target : target, target.type === 'syntax.clause' ? 'verb' : 'head').at(-1) ?? '').split(/\s+/u).at(-1) : ''
  const f = []
  const add = (name, value) => { if (value !== undefined && value !== null && value !== '') f.push(name + '=' + value) }
  add('type', target?.type?.replace('syntax.', '') ?? 'none')
  add('h', head)
  if (head && head.length > 4) add('suf', head.slice(-3))
  add('shape', shape(rawHead))
  add('first', tFirst >= 0 ? lower(words[tFirst]) : null)
  add('prev', at > 0 ? lower(words[at - 1]) : '<s>')
  add('next', at >= 0 ? lower(words[at + markerLen]) ?? '</s>' : null)
  add('hostkind', host?.kind)
  add('host', host?.concept ? lower(host.concept).split('-')[0] : host?.names?.length ? 'name' : null)
  add('deps', target?.type === 'syntax.nominal' ? Math.min(vals(target, 'dependent').length, 2) : null)
  for (const k of FACTS) if (facts[k]) f.push('fact=' + k)
  // every feature also with the linking word; the word alone is the prior of each role for that word
  return ['w=' + w, 'bias', ...f, ...f.map(x => w + '|' + x)]
}

let model
function loadModel() {
  if (model !== undefined) return model
  const file = process.env.SOP_GOAL_LINKSCORE_MODEL ?? join(LOCAL_DATA, 'goal-rules/linkscore/model.json')
  model = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  if (!model) console.error('linkscore: no model at ' + file + '; the first candidate is kept')
  return model
}

/** Scores of the candidate roles: [{role, p}] in the candidates' order (softmax over the candidates only). */
export function scoreRoles(features, roles, weights = loadModel()?.weights) {
  if (!weights) return null
  const s = roles.map(r => features.reduce((sum, x) => sum + (weights[x]?.[r] ?? 0), 0))
  const top = Math.max(...s), e = s.map(x => Math.exp(x - top)), z = e.reduce((a, b) => a + b, 0)
  return roles.map((role, k) => ({role, p: e[k] / z}))
}

/** The scorer's choice among the options (decide() candidates), or undefined to keep the table's order. */
export function chooseRole(ctx, w, options, facts) {
  const roles = options.map(o => o.label)
  if (roles.length < 2) return undefined
  const features = linkFeatures(ctx, w, ctx.site, facts)
  const scores = scoreRoles(features, roles)
  if (!scores) return undefined
  const best = scores.reduce((a, b) => b.p > a.p ? b : a)
  const min = Number(process.env.SOP_GOAL_LINKSCORE_MIN ?? 0)
  ctx.memory.stats.linkscore ??= {kept: 0, changed: 0, unsure: 0}
  if (best.p < min) { ctx.memory.stats.linkscore.unsure++; return undefined }
  ctx.memory.stats.linkscore[best.role === roles[0] ? 'kept' : 'changed']++
  return {choice: options[roles.indexOf(best.role)], scores}
}

/** With SOP_GOAL_LINKSCORE_LOG=on: keep the decision's features (the training rows of linkscore-data.mjs). */
export function logLinkDecision(ctx, w, roles, facts) {
  if (process.env.SOP_GOAL_LINKSCORE_LOG !== 'on') return
  ;(ctx.memory.linkExamples ??= []).push({wire: ctx.site?.rel?.id ?? null, w, roles, features: linkFeatures(ctx, w, ctx.site, facts)})
}
