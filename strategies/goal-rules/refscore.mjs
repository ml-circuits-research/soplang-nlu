// The reference scorer (2026-12-09/10; docs/results/2026-12-09-reference-scorer). At the pronoun decision of
// references.mjs (bindPronoun), the rules weigh the earlier mentions (Lappin and Leass salience, binding filters,
// agreement, the entity registry) and take the heaviest, or leave the pronoun outside the text when nothing fits. The
// scorer chooses among the same options: every candidate the rules did not exclude (fitting, demoted or weak), and
// "outside the text". It never adds a candidate, and the rules' hard exclusions (binding, number, cycles, times, the
// noun of the possessive) stay hard.
//
// The model is a conditional logistic regression (a softmax over the options of one decision) over sparse features of
// each option: the candidate's syntactic role, its level and the rules' reasons, the distance in sentences and turns,
// same clause, the words between, the rank of the rules' weight and the rules' own choice, number agreement, a person
// sign, the noun kind sign, a chain of the same pronoun, who said the candidate (user, reply) and its possessor atom, whether the candidate is a name, a pronoun, definite or
// possessed, the nesting of the pronoun's and the candidate's clauses, the place of the pronoun in its sentence, and the
// function words around the pronoun. Every feature is also crossed with the pronoun word. No noun of the text is a
// feature (no noun identities). Weights: {feature: weight}, a JSON file of local data, scored in microseconds.
//
// Training data: the coreference corpora of corpus-annotations/train (GUM, LitBank, GAP) and the judged reference
// decisions of semantic-goal/train rows, read by the rules (refscore-data.mjs), so training sees exactly the features
// the reader computes.
//
//   switch refscore (switches.mjs; SOP_GOAL_REFSCORE=on/off)   use the scorer at pronoun decisions
//   SOP_GOAL_REFSCORE_MODEL   the weights (default <local-data>/goal-rules/refscore/model.json)
//   SOP_GOAL_REFSCORE_MIN     change the rules' choice only when the scorer's best option is at least this much more
//                             probable than the rules' choice (default 0)
//   SOP_GOAL_REFSCORE_LOG=on  keep each decision's options and features in memory.refExamples (for refscore-data.mjs)
import {existsSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
import {isLinkingWord} from '../../lib/semantic-goal.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {resolved} from './decisions.mjs'

const DEMOTED = 1
// Function words around the pronoun that may tell its use (conjunctions, auxiliaries, "to", relative words).
const FUNCTION = new Set(['and', 'but', 'or', 'so', 'because', 'when', 'if', 'that', 'which', 'who', 'then', 'while', 'as', 'is', 'was', 'are', 'were',
  'be', 'been', 'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'may', 'might', 'must', 'has', 'have', 'had', 'to', 'not', 'the', 'a', 'an'])
const fw = w => { const x = (w ?? '').toLowerCase(); return !x ? '<s>' : FUNCTION.has(x) || isLinkingWord(x) ? x : /^\p{P}+$/u.test(x) ? 'punct' : 'other' }
const bucket = (x, cuts) => { for (let i = 0; i < cuts.length; i++) if (x <= cuts[i]) return String(cuts[i]); return '>' + cuts.at(-1) }

/** The option the rules take: the heaviest of the lowest level present, never above DEMOTED (decisions.mjs decide). */
export function rulesPick(candidates) {
  const open = candidates.filter(c => (c.level ?? 0) !== Infinity)
  if (!open.length) return null
  const low = Math.min(...open.map(c => c.level ?? 0))
  if (low > DEMOTED) return null
  const pool = open.filter(c => (c.level ?? 0) === low)
  return pool.reduce((best, c) => (c.weight ?? 0) >= (best.weight ?? 0) ? c : best, pool[0])
}

const wordsCache = new WeakMap()
function partWords(memory, index) {
  const p = memory.parts?.[index]
  if (!p) return []
  if (!wordsCache.has(p)) wordsCache.set(p, wordsOf(p.text ?? ''))
  return wordsCache.get(p)
}

/**
 * The options of one pronoun decision with their features: [{c (candidate or null for outside), features}].
 * ctx: {memory, ref, candidates}.
 */
export function refOptions(memory, ref, candidates) {
  const open = candidates.filter(c => (c.level ?? 0) !== Infinity)
  const pick = rulesPick(candidates)
  const P = 'p=' + (ref.word ?? '?').toLowerCase()
  const byWeight = [...open].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))
  const words = partWords(memory, ref.part)
  const at = ref.position ?? -1
  const events = memory.events ?? new Map()
  const refNested = !!events.get(ref.clause)?.nestedRole
  const shared = [P, 'rn=' + (ref.number ?? '?'), 'rr=' + (ref.referent ?? '?'), 'rk=' + (ref.refKind ?? '?'), 'rrole=' + (ref.role ?? '?'),
    'rprev=' + fw(words[at - 1]?.text), 'rnext=' + fw(words[at + 1]?.text), 'rfirst=' + (at === 0), 'rnested=' + refNested,
    'rrole2=' + (memory.parts?.[ref.part]?.role ?? '?'), 'afterreply=' + !!memory.currentText?.afterUnseenReply,
    'rpart=' + bucket(ref.part - (memory.parts?.findIndex(p => p?.turn === ref.turn) ?? ref.part), [0, 1, 3])]
  const options = []
  const latestOrder = [...open].sort((a, b) => (b.value.part - a.value.part) || ((b.value.position ?? 0) - (a.value.position ?? 0)))
  for (const c of open) {
    const m = c.value, n = m.node
    const f = ['cand']
    const add = (k, v) => f.push(k + '=' + v)
    add('role', m.clause === true ? 'clause' : m.group ? 'group' : m.attachment ? 'attachment' : m.role ?? '?')
    add('lvl', c.level ?? 0)
    for (const r of c.reasons ?? []) add('why', r.split(/[:(]/u)[0].trim().split(/\s+/u).slice(0, 5).join('_'))
    const far = (ref.part ?? 0) - (m.part ?? 0)
    add('dist', bucket(far, [0, 1, 2, 3]))
    add('turns', bucket((ref.turn ?? 0) - (m.turn ?? ref.turn ?? 0), [0, 1]))
    if (far === 0) add('wgap', bucket(at - (m.position ?? 0), [1, 3, 6, 12, 25]))
    add('sameclause', m.clause !== undefined && m.clause === ref.clause)
    add('rank', bucket(byWeight.indexOf(c), [0, 1, 2]))
    add('recent', bucket(latestOrder.indexOf(c), [0, 1, 2, 4]))
    add('rules', c === pick)
    add('w', bucket(Math.round(c.weight ?? 0), [0, 5, 15, 30, 60, 100]))
    const num = m.group ? 'plural' : n?.kind === 'ref' ? (n.target?.group ? 'plural' : m.number) : m.number
    add('num', !num || !ref.number ? 'unknown' : num === ref.number ? 'agree' : 'disagree')
    add('person', !!c.person)
    if (c.sign) add('sign', c.sign)
    add('chain', !!c.chain)
    add('kind', n?.kind ?? (m.group ? 'group' : '?'))
    // a group: whether every member is a name or a person ("Mira and Theo"), or a mix of things
    // a group said as one coordinated phrase ("Mira and Theo packed") or the registry's pair of two persons said apart
    if (m.group) add('gsource', m.pair ? 'pair' : 'coord')
    if (m.group) add('gmembers', m.group.every(v => v.node?.names?.length || v.atom === 'user' || v.atom === 'assistant') ? 'names' : m.group.every(v => v.node?.personEvidence || v.node?.personLike) ? 'persons' : 'mixed')
    if (n?.kind === 'ref') add('cword', (n.word ?? '?').toLowerCase())
    if (n?.kind === 'thing') {
      add('name', n.names.length > 0)
      add('def', !!(n.definite || n.demonstrative))
      add('poss', n.slots.some(([k]) => k === 'possessor'))
      add('plural', !!n.plural)
    }
    add('cfirst', (m.position ?? 0) === 0)
    // who said the candidate (the user, the assistant's reply, a system text) and whether the pronoun's speaker did
    const crole = memory.parts?.[m.part]?.role ?? '?'
    add('crole', crole)
    add('samespeaker', crole === (memory.parts?.[ref.part]?.role ?? '?'))
    const poss = n?.kind === 'thing' ? n.slots.find(([k]) => k === 'possessor')?.[1]?.atom : null
    if (poss) add('possatom', poss)
    add('cnested', !!events.get(m.clause)?.nestedRole)
    // every feature with the pronoun word, and the role with the pronoun's own role
    options.push({c, features: [...f, 'rrole|role=' + (ref.role ?? '?') + '|' + f[1]], cross: P})
  }
  const out = ['out', ...shared.map(x => 'out|' + x), 'out|nopen=' + bucket(open.length, [0, 1, 2, 4, 8]), 'out|rules=' + !pick,
    'out|maxw=' + bucket(Math.round(byWeight[0]?.weight ?? 0), [0, 5, 15, 30, 60, 100]),
    'out|samepart=' + open.some(c => c.value.part === ref.part), 'out|fits=' + open.some(c => !c.level),
    'out|person=' + open.some(c => c.person), 'out|' + P + '|nopen=' + bucket(open.length, [0, 1, 2, 4]), 'out|' + P + '|rules=' + !pick,
    'out|' + P + '|fits=' + open.some(c => !c.level)]
  options.push({c: null, features: out})
  return {options, pick}
}

let model
function loadModel() {
  if (model !== undefined) return model
  const file = process.env.SOP_GOAL_REFSCORE_MODEL ?? join(LOCAL_DATA, 'goal-rules/refscore/model.json')
  model = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  if (!model) console.error('refscore: no model at ' + file + '; the rules decide')
  return model
}

/** All features of an option: its own, and those of a candidate also crossed with the pronoun word (kept apart on disk). */
export const expand = o => o.cross ? [...o.features, ...o.features.map(x => o.cross + '|' + x)] : o.features
/** Softmax probabilities of the options under weights {feature: weight}. */
export function scoreOptions(options, weights) {
  const s = options.map(o => expand(o).reduce((sum, x) => sum + (weights[x] ?? 0), 0))
  const top = Math.max(...s), e = s.map(x => Math.exp(x - top)), z = e.reduce((a, b) => a + b, 0)
  return e.map(x => x / z)
}

/**
 * The scorer's choice: {c} (a candidate) or {out: true}, or undefined to keep the rules' decision (no model, or a
 * margin below SOP_GOAL_REFSCORE_MIN).
 */
/** The options the scorer may take (SOP_GOAL_REFSCORE_SCOPE). 'level' (default): only the options at the level of the
 * rules' choice (the scorer orders what the rules left tied by weight, never overrides an exclusion or a demotion), and
 * "outside the text" only when no option fits (level 0). 'all': every option. Options are {features} (lvl=N among them,
 * the last one is "outside the text"); rulesAt is the index of the rules' choice. */
export function allowedOptions(options, rulesAt, scope = process.env.SOP_GOAL_REFSCORE_SCOPE ?? 'level') {
  const n = options.length, out = n - 1
  if (scope === 'all') return options.map((_, i) => i)
  const lvl = o => Number((o.features.find(f => f.startsWith('lvl=')) ?? 'lvl=0').slice(4))
  const fits = options.slice(0, out).some(o => lvl(o) === 0)
  if (rulesAt === out) return fits ? [out] : options.map((_, i) => i)
  const at = lvl(options[rulesAt])
  return options.map((o, i) => i).filter(i => i === out ? !fits : lvl(options[i]) === at)
}

export function chooseReference(memory, ref, candidates, tie = false) {
  const weights = loadModel()?.weights
  if (!weights) return undefined
  const {options, pick} = refOptions(memory, ref, candidates)
  const p = scoreOptions(options, weights)
  const rulesAt = pick ? options.findIndex(o => o.c === pick) : options.length - 1
  let allowed = allowedOptions(options, rulesAt)
  // tie mode (switch refscoretie): the rules win unless several options stand equal (same level, same weight, both groups or both single, both persons or both not) with
  // the rules' choice; the scorer then picks among those only, and never takes "outside the text".
  if (tie) {
    if (!options[rulesAt]?.c) return undefined
    const top = options[rulesAt].c, w = c => c.weight ?? 0
    allowed = options.map((o, i) => i).filter(i => options[i].c && (options[i].c.level ?? 0) === (top.level ?? 0) && w(options[i].c) === w(top) && !options[i].c.value.group === !top.value.group && !options[i].c.person === !top.person)
    const stats = memory.stats.refscore ??= {kept: 0, changed: 0, unsure: 0}
    stats.tied = (stats.tied ?? 0) + (allowed.length > 1 ? 1 : 0)
    if (allowed.length < 2) return undefined
  }
  const best = allowed.reduce((b, i) => p[i] > p[b] ? i : b, allowed[0])
  const stats = memory.stats.refscore ??= {kept: 0, changed: 0, unsure: 0}
  if (best === rulesAt) { stats.kept++; return undefined }
  if (p[best] - p[rulesAt] < Number(process.env.SOP_GOAL_REFSCORE_MIN ?? 0)) { stats.unsure++; return undefined }
  stats.changed++
  return options[best].c ? {c: options[best].c, p: p[best]} : {out: true, p: p[best]}
}

/** With SOP_GOAL_REFSCORE_LOG=on: keep the decision's options (the training rows of refscore-data.mjs). */
export function logReference(memory, ref, candidates) {
  if (process.env.SOP_GOAL_REFSCORE_LOG !== 'on') return
  const {options, pick} = refOptions(memory, ref, candidates)
  const part = memory.parts?.[ref.part]
  ;(memory.refExamples ??= []).push({part: ref.part, turn: ref.turn, piece: part?.text ?? null, position: ref.position, word: ref.word,
    rules: pick ? options.findIndex(o => o.c === pick) : options.length - 1,
    options: options.map(o => o.c ? {label: o.c.label, part: o.c.value.part, position: o.c.value.position ?? null, group: !!o.c.value.group, clause: o.c.value.clause === true,
      groupAt: o.c.value.group ? o.c.value.group.map(v => [v.node?.part ?? null, v.node?.position ?? null]) : undefined,
      nodeAt: o.c.value.node && !o.c.value.group ? [o.c.value.node.part ?? null, o.c.value.node.position ?? null] : undefined,
      // where the thing the option binds to was said (an earlier pronoun's own binding followed), for the corpus labels
      at: (() => { const t = !o.c.value.group && o.c.value.node ? resolved({node: o.c.value.node})?.node : null; return t && !t.target && t.part !== undefined ? [t.part, t.position ?? null] : null })(),
      features: o.features, cross: o.cross}
      : {out: true, features: o.features})})
}
