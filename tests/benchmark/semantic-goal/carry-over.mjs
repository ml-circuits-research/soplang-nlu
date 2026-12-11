// Carry-over of judge verdicts across changes of the judge's rules (2026-12-11, evaluation process: LLM judging shrinks
// as the reader stabilises). A goal a judge put at the normal level or above under older rules stays a good reading
// under the current rules unless the goal falls in a class the change touched; only those go back to a judge. One
// program predicate per rules change (STEPS); the path of each older rules version to the current one (PATHS). No LLM.
//   carryOver({context, input, sop, rules}) -> {path: [step names] | null, touched: [{step, class}], cap: [{step, class}]}
//     path null: no path to the current rules is known (the rules of the six types, type conversions, judgments of
//                touched wires only): the verdict carries nothing.
//     touched:   classes the goal falls in: the verdict carries nothing (the goal goes back to a judge).
//     cap:       classes a change made stricter at the perfect level only (the normal level holds: what the judge would
//                now call a grammar slip, or a missing word the circuit holds, both forgiven at normal by levels.mjs):
//                an accepted verdict carries over as normal, not perfect.
// The predicates over-approximate on purpose: a goal wrongly put back to a judge costs one judgment; a goal wrongly
// carried keeps a verdict the new rules would not give. They read only the goal circuit and the text of its input, never
// a reader's output or a label.
// A new rules version needs a new step here (its predicate) and its hash in PATHS; good-readings.mjs refuses to carry
// verdicts to rules it has no path to.
import {checkComplete, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {ownIds} from './judge-batch.mjs'

/** The rules the carry-over leads to: judge rules v3 with the owner's decisions (judge-rules-v3.md, 3adec1d). */
export const CARRY_TARGET = 'judge-rules 432d785bd2e9'

// ---- helpers over a circuit and its input
const kind = t => t.replace(/^semantic-goal\./u, '')
const unq = raw => { try { return JSON.parse(raw) } catch { return raw.replace(/^"|"$/gu, '') } }
const vals = (w, key) => w.slots.filter(([k]) => k === key).map(([, r]) => r)
const strVals = (w, key) => vals(w, key).filter(r => r.startsWith('"')).map(r => unq(r).toLowerCase())
const tokens = text => (text ?? '').toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []
const CONTENT_KEYS = ['concept', 'name', 'text', 'either', 'topic', 'whole']
/** A word of the circuit (base form) against the words of a text: the same word, or one that starts with its stem
 * (all but its last two letters, at least four: "countryman" finds "countrymen", "subscribe" "subscribing"). */
const stemOf = w => w.length <= 4 ? w : w.slice(0, Math.max(4, w.length - 2))
const foundIn = (word, toks) => { const s = stemOf(word); return toks.some(t => t === word || (s.length >= 4 && t.startsWith(s))) }
/** The content words of wires: their concept and name values, word by word. */
const contentWords = ws => [...new Set(ws.flatMap(w => [...strVals(w, 'concept'), ...strVals(w, 'name')].flatMap(tokens)))]
const sentences = text => (text ?? '').split(/(?<=[.!?])\s+|\n+/u).filter(s => s.trim())

/** What the predicates read of one goal. */
export function goalView({context = '', input, sop}) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return null }
  if (!wires.length) return null
  const byId = new Map(wires.map(w => [w.id, w])), ownSet = new Set(ownIds(wires))
  const own = wires.filter(w => ownSet.has(w.id)), g1 = wires[0]
  return {context, input: input ?? '', sop, wires, byId, own, g1, type: kind(g1.type), inner: own.filter(w => w !== g1)}
}

// ---- pasted material (v3: "WHAT IS A GOAL OF THE INPUT", own content or material). The parts of the input that may be
// material, by layout and pointing words only: fenced code; quoted spans of six words or more; what follows a line
// with "following" or "below", or a colon right after a pointing word ("this:", "these sentences:"); and, in an input of
// two or more blocks whose first or last block is short (30 words at most) and holds a pointing word that points at a
// text ("this", "these", "above", "below", "following"; not "it" or "that", which point at anything), the other blocks.
const POINTING = new Set(['this', 'these', 'above', 'below', 'following'])
export function materialParts(input) {
  const parts = []
  let rest = input
  const take = re => { rest = rest.replace(re, m => { parts.push(m); return ' ' }) }
  take(/```[\s\S]*?(?:```|$)/gu)
  for (const re of [/"[^"\n]*"/gu, /“[^”]*”/gu, /«[^»]*»/gu]) rest = rest.replace(re, m => { if (tokens(m).length >= 6) { parts.push(m); return ' ' } return m })
  const lead = /^.*\b(?:following|below)\b.*$/imu.exec(rest) ?? /\b(?:this|these|following|below|above)\b(?:\s+[\p{L}'-]+){0,2}\s*:/iu.exec(rest)
  if (lead) {
    const cut = lead.index + lead[0].length
    if (rest.slice(cut).trim()) { parts.push(rest.slice(cut)); rest = rest.slice(0, cut) }
  }
  const blocks = rest.split(/\n\s*\n/u).filter(b => b.trim())
  if (blocks.length >= 2) {
    const short = b => tokens(b).length <= 30 && tokens(b).some(t => POINTING.has(t))
    const keep = [0, blocks.length - 1].filter(i => short(blocks[i]))
    if (keep.length) {
      const other = blocks.filter((_, i) => !keep.includes(i))
      if (other.length) { parts.push(...other); rest = keep.map(i => blocks[i]).join('\n\n') }
    }
  }
  return {material: parts.join('\n'), rest}
}
/** A goal built from material: not an attachment, and more of its content words are found only in the material than in
 * the rest of the input. */
function fromMaterial(v) {
  if (v.type === 'attachment') return false
  const {material, rest} = materialParts(v.input)
  if (!material.trim()) return false
  const m = tokens(material), r = tokens(rest), ws = contentWords(v.own)
  const onlyM = ws.filter(w => foundIn(w, m) && !foundIn(w, r)).length, inR = ws.filter(w => foundIn(w, r)).length
  return onlyM > 0 && onlyM > inR
}

// ---- empty goals, labels, fillers (v3: "WHAT IS A GOAL OF THE INPUT", last point)
const hasContent = w => w.slots.some(([k]) => CONTENT_KEYS.includes(k))
const emptyGoal = v => !v.own.some(hasContent)
/** A label or heading line: at most four words ending with a colon, or at most four words in capitals, or in brackets. */
const LABEL_LINE = line => {
  const t = line.trim(), n = tokens(t).length
  return n >= 1 && n <= 4 && (/:$/u.test(t) || (/\p{Lu}{2}/u.test(t) && t === t.toUpperCase()) || /^\[.*\]$/u.test(t))
}
function fromLabel(v) {
  const head = contentWords([v.g1])
  if (!head.length) return false
  const lines = v.input.split('\n'), labels = lines.filter(LABEL_LINE), others = lines.filter(l => !LABEL_LINE(l))
  return labels.length > 0 && head.every(w => foundIn(w, tokens(labels.join(' '))) && !foundIn(w, tokens(others.join(' '))))
}
/** A thin statement: a statement goal with one wire and nothing but its head word, its doer as user or assistant and
 * grammar values ("I mean", "well"): the shape of a filler or discourse marker. */
const STATEMENTS = new Set(['info', 'profile', 'opinion', 'intention', 'desire', 'preference'])
const THIN_KEYS = new Set(['concept', 'agent', 'tense', 'aspect', 'polarity', 'modality', 'mood', 'certainty', 'emphasis', 'focus', 'attitude', 'inferred', 'given', 'depends'])
const thinStatement = v => STATEMENTS.has(v.type) && v.own.length === 1 &&
  v.g1.slots.every(([k, r]) => THIN_KEYS.has(k) && (k !== 'agent' || r === 'user' || r === 'assistant'))

// ---- the type of an inner wire (v3: "TYPE OF AN INNER WIRE": supplied text attachment; a definite or unresolved thing
// query; a new thing of a statement info; anything else the goal's own type or query, info, task)
const DEFINITE = new Set(['the', 'my', 'this', 'that', 'these', 'those', 'your', 'his', 'her', 'its', 'our', 'their'])
const INDEFINITE = new Set(['a', 'an', 'some'])
const REQUESTS = new Set(['query', 'task', 'suggestion', 'constraint'])
/** The word before the first word of the input that the wire's head word finds. */
function determiner(w, input) {
  const head = strVals(w, 'concept')[0]
  if (!head) return null
  const toks = tokens(input), s = stemOf(head)
  const i = toks.findIndex(t => t === head || (s.length >= 4 && t.startsWith(s)))
  return i > 0 ? toks[i - 1] : null
}
function innerTypeWrong(v) {
  for (const w of v.inner) {
    const t = kind(w.type), text = vals(w, 'text').length > 0
    if (text !== (t === 'attachment')) return true
    if (t === 'attachment') continue
    const unresolved = !hasContent(w), named = vals(w, 'name').length > 0
    const det = determiner(w, v.input), definite = named || DEFINITE.has(det)
    if (unresolved && t !== 'query') return true
    if (definite && !(t === 'query' || (t === 'task' && REQUESTS.has(v.type)))) return true
    if (!['query', 'info', 'task'].includes(t) && t !== v.type) return true
    if (t === v.type && !['query', 'info', 'task'].includes(t) && !w.slots.some(([k]) => ['agent', 'theme', 'tense'].includes(k))) return true
    if (t === 'query' && STATEMENTS.has(v.type) && !named && (INDEFINITE.has(det) || /^\d+$/u.test(det ?? ''))) return true
  }
  return false
}

// ---- a preference or a rule written as info (owner, 2026-12-11: they are never plain info)
const LIKING = new Set(['prefer', 'like', 'love', 'hate', 'enjoy', 'dislike', 'rather', 'favor', 'favour'])
function ruleAsInfo(v) {
  if (!['info', 'profile'].includes(v.type)) return false
  const agent = vals(v.g1, 'agent'), head = strVals(v.g1, 'concept')[0]
  if (agent.includes('user') && LIKING.has(head)) return true
  if (agent.includes('assistant')) return true
  return vals(v.g1, 'modality').includes('necessity') && !agent.includes('user')
}

// ---- the form of 2026-12-11 that the v3 text names
const headSentences = v => {
  const head = contentWords([v.g1])
  return sentences(v.input).filter(s => head.some(w => foundIn(w, tokens(s))))
}
const ownHas = (v, key, value) => v.own.some(w => vals(w, key).includes(value))
/** A nuance the v3 text asks for and the goal lacks: "especially/particularly" -> focus=particular; "make sure",
 * "really", "do not forget" -> emphasis=strong (a lost nuance is a missing word the circuit does not hold: below
 * normal). */
function lostNuance(v) {
  const ss = headSentences(v).map(s => s.toLowerCase())
  if (ss.some(s => /\b(?:especially|particularly)\b/u.test(s)) && !ownHas(v, 'focus', 'particular')) return true
  if (ss.some(s => /\b(?:make sure|really|do not forget|don't forget|dont forget)\b/u.test(s)) && !ownHas(v, 'emphasis', 'strong')) return true
  return false
}
/** One referent, one wire (form.md case 32; v3 "a thing said earlier is the same wire, not a new one"): the same name
 * written on two wires of the goal, or a name written as a plain value beside its own wire. */
function twoWiresOneName(v) {
  const names = new Map()
  for (const w of v.own) for (const n of strVals(w, 'name')) names.set(n, (names.get(n) ?? 0) + 1)
  if ([...names.values()].some(c => c > 1)) return true
  return v.own.some(w => w.slots.some(([k, r]) => k !== 'name' && k !== 'concept' && r.startsWith('"') && names.has(unq(r).toLowerCase())))
}
/** The gap of a relative clause (form.md case 2): a clause under `property` with no role pointing back to its thing. A
 * missing role whose word the circuit holds: forgiven at normal, so a cap. */
function relgapMissing(v) {
  for (const w of v.own) for (const r of vals(w, 'property')) {
    const c = r.startsWith('$') ? v.byId.get(r.slice(1)) : null
    if (!c || !vals(c, 'concept').length) continue
    const clause = c.slots.some(([k]) => ['agent', 'theme', 'tense', 'aspect', 'recipient'].includes(k))
    if (clause && !c.slots.some(([, x]) => x === '$' + w.id)) return true
  }
  return false
}
/** An asked noun ("what year", "which city") without identity=asked (a grammar value: forgiven at normal, so a cap). */
function askedNounBare(v) {
  if (ownHas(v, 'identity', 'asked')) return false
  const asked = v.own.some(w => w.slots.some(([k, r]) => r === 'asked' && !['quantity', 'polarity'].includes(k)))
  return asked && /\b(?:what|which)\s+(?!is\b|are\b|was\b|were\b|do\b|does\b|did\b|can\b|could\b|would\b|should\b|will\b|i\b|you\b|we\b|they\b|he\b|she\b|it\b|if\b|about\b|the\b|a\b|an\b)[\p{L}]+/iu.test(v.input)
}

// ---- the older steps (2026-12-07): complete wires; said or inferred; unresolved things
const incomplete = v => { const own = new Set(v.own.map(w => w.id)); return checkComplete(v.sop).some(f => !f.wire || own.has(f.wire)) }
const PRONOUN_WORDS = new Set(['it', 'they', 'them', 'this', 'that', 'these', 'those', 'he', 'she', 'him', 'her', 'one', 'ones', 'something'])
function unresolvedOld(v) {
  for (const w of v.own) {
    if (strVals(w, 'concept').some(c => PRONOUN_WORDS.has(c))) return true
    if (kind(w.type) === 'query' && vals(w, 'possessor').includes('assistant') && !vals(w, 'concept').length && !vals(w, 'name').length) return true
    if (vals(w, 'quantity').includes('asked') && !vals(w, 'concept').length && !vals(w, 'name').length) return true
  }
  return false
}

/** The changes of the judge's rules, each with its predicates: `touched` (the goal goes back to a judge) and `cap` (an
 * accepted verdict carries over as normal). */
export const STEPS = {
  complete: {what: 'complete wires (2026-12-07, a7436c6): a wire with no content word, a verb without its doer or object',
    touched: {incomplete}, cap: {}},
  inferred: {what: 'said or inferred (2026-12-07, 8aa8d10): values taken from the context must be marked inferred; a wrong mark is form, forgiven at normal',
    touched: {}, cap: {'inferred marks': () => true}},
  unresolved: {what: 'unresolved things (2026-12-07 night, 38fb005): a pronoun kept as the content word, the bare unseen reply, "how much" with no head word',
    touched: {'pronoun or bare unresolved wire': unresolvedOld}, cap: {}},
  v2: {what: 'v2 (2026-12-09, e27f194): four type pairs where both readings are right; only more lenient', touched: {}, cap: {}},
  v3: {what: 'v3 (2026-12-11, 307f2bc): pasted material is not a goal; types of inner wires; empty goals, labels and fillers; form of 2026-12-11',
    touched: {'pasted material': fromMaterial, 'inner-wire type': innerTypeWrong, 'empty goal': emptyGoal, 'label': fromLabel, 'filler (thin statement)': thinStatement,
      'lost nuance (focus=particular, emphasis=strong)': lostNuance, 'one referent, two wires': twoWiresOneName},
    cap: {'relative-clause gap': relgapMissing, 'asked noun without identity=asked': askedNounBare}},
  v3owner: {what: "v3 with the owner's decisions (2026-12-11, 3adec1d): a preference or a rule written as info is a wrong type; generic things in a request",
    touched: {'preference or rule as info': ruleAsInfo, 'inner-wire type': innerTypeWrong}, cap: {}},
}

/** The steps from each rules version (store name) to CARRY_TARGET. Hashes and history: judge-rules.mjs, the results
 * pages of 2026-12-07 to 2026-12-11. */
export const PATHS = {
  'judge-rules 432d785bd2e9': [],                                             // v3 with the owner's decisions (default since 3adec1d)
  'judge-rules 646bdcccadfc': ['v3owner'],                                    // v3 draft (307f2bc)
  'judge-rules a759f96b313b': ['v3', 'v3owner'],                              // v2 with complete wires (e27f194)
  'judge-rules 0765404ae969': ['complete', 'inferred', 'v3', 'v3owner'],      // v2 without complete wires
  'judge-rules ce7ef15a1c83': ['v2', 'v3', 'v3owner'],                        // v1: complete wires + unresolved things (38fb005)
  'judge-rules 10ccfcb6c31d': ['complete', 'inferred', 'v2', 'v3', 'v3owner'], // v1 without complete wires
  'judge-rules e3270bff79af': ['v2', 'v3', 'v3owner'],                        // v1 + "a missing relative-clause gap is no error" (train-ds-filter)
  'judge-rules 2b7306db28df': ['v2', 'v3', 'v3owner'],                        // the same + case 30 (sg-pipeline train)
  'judge-rules 42a873d10aca': ['unresolved', 'v2', 'v3', 'v3owner'],          // complete wires + said or inferred (8aa8d10)
  'judge-rules e2a345e0c08b': ['inferred', 'unresolved', 'v2', 'v3', 'v3owner'], // complete wires (a7436c6)
  'judge-rules c0e2561f51ee': ['complete', 'inferred', 'unresolved', 'v2', 'v3', 'v3owner'], // the twenty types
}
// No path: 'judge-rules 4391197806dc' (six types of step 1), 'judge-rules ce7ef15a1c83 touched-wires' (only the wires a
// change touched were judged), 'convert-types prompt v1' (only the type of a conversion was judged).

/** The carry-over of one verdict's goal to CARRY_TARGET. */
export function carryOver(record) {
  const path = PATHS[record.rules] ?? null
  if (!path) return {path: null, touched: [], cap: []}
  if (!path.length) return {path, touched: [], cap: []}
  const v = goalView(record)
  if (!v) return {path, touched: [{step: path[0], class: 'not a circuit'}], cap: []}
  const touched = [], cap = []
  for (const step of path) {
    for (const [name, f] of Object.entries(STEPS[step].touched)) if (f(v)) touched.push({step, class: name})
    for (const [name, f] of Object.entries(STEPS[step].cap)) if (f(v)) cap.push({step, class: name})
  }
  return {path, touched, cap}
}
