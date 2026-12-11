// Three levels of a judged goal (owner direction 2026-12-09: measure realistically, not only "perfect"), computed from
// the stored per-wire verdicts of the judge (judged-store.mjs), no LLM:
//   perfect   the judge accepted the goal (the measure before 2026-12-09)
//   normal    the goal is one goal of the text (goal_cause not none, type, merged or split) and no wire has a wrong type,
//             a wrong reference or an invented word, and no wire misses words that are absent from the circuit (a
//             'missing' whose words ARE in the circuit is a matter of form and is forgiven); wrong roles, grammar,
//             form and links are forgiven
//   flexible  the goal is a goal of the text (goal_cause not none) and no type is wrong (wire or goal); anything inside
//             may be imperfect
//   unknown   (2026-12-11, evaluation audit M5) the judgment is incomplete (the judge did not answer for every wire or
//             for the goal) or there is none: the goal is at no level, never counted as normal; it stays in the count of
//             goals (an emitted goal that was not verified is no success)
// levelOf(record) -> 'perfect' | 'normal' | 'flexible' | 'below' | 'unknown'; the reason a goal is below normal or
// below flexible, or why it is unknown.

import {circuitOutcomes} from '../../../lib/semantic-goal.mjs'
import {grammarWord} from '../../../lib/goal-words.mjs'

const HARD = new Set(['type', 'reference', 'invented'])
const words = text => (text ?? '').toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []
/** The words the values of a circuit hold: every quoted value, number and atom, cut at anything that is not a letter, a
 * digit or an apostrophe (hyphen parts too). Keys, wire ids and types are no words of the circuit. */
export function circuitWords(sop) {
  const out = new Set()
  for (const m of (sop ?? '').matchAll(/[\p{L}_#]+=("(?:[^"\\]|\\.)*"|[^\s$][^\s]*)/gu)) {
    let v = m[1]
    if (v.startsWith('"')) { try { v = JSON.parse(v) } catch { v = v.slice(1, -1) } }
    for (const w of words(v)) out.add(w)
  }
  return out
}
/** Whether the words a 'missing' wire names are in the circuit: each word of three letters or more ("a", "to", "I"
 * left out) is in it. Since 2026-12-11 (audit M5: a substring test found "not" inside concept="notice", and "the"
 * inside "grandfather"), words, not substrings:
 *   - an article ("the") is not looked for: it never stands as a value, the type of the wire says it;
 *   - a grammar word with a meaning of its own (lib/goal-words.mjs grammarWord: an outcome that is a value, as "not" ->
 *     polarity=negative or quantity=none, "just" -> focus=only) is in the circuit when the circuit holds one of those
 *     values (its provenance) or the word itself;
 *   - every other word must be a whole word of the circuit's values (circuitWords; lower case).
 * A value in base form holds no other form of the word: "cats" -> "cat" is not found, which keeps the measure strict. */
export function wordsInCircuit(missing, sop) {
  const have = circuitWords(sop)
  let outcomes = null
  const want = words(missing).filter(w => w.length >= 3).map(w => {
    const g = grammarWord(w)
    if (g?.kind === 'article') return null
    const meaning = (g?.outcomes ?? []).filter(o => o.startsWith('value:') || o.startsWith('atom:'))
    return {w, found: () => have.has(w) || meaning.some(o => (outcomes ??= circuitOutcomes(sop)).has(o))}
  }).filter(Boolean)
  return want.length > 0 && want.every(x => x.found())
}
export function levelOf(record) {
  if (record.verdict === 'accepted') return {level: 'perfect'}
  if (record.verdict !== 'rejected') return {level: 'unknown', reason: record.verdict ? `judgment ${record.verdict}` : 'not judged'}
  const gc = record.goal_cause ?? null, ws = record.wires ?? []
  if (gc === 'none') return {level: 'below', reason: 'goal: not a goal of the text'}
  if (gc === 'form') return {level: 'below', reason: 'goal: not a valid circuit'}
  if (gc === 'type') return {level: 'below', reason: 'goal: type'}
  const typeWire = ws.find(w => w.cause === 'type')
  if (typeWire) return {level: 'below', reason: 'wire: type'}
  if (gc === 'merged' || gc === 'split') return {level: 'flexible', reason: `goal: ${gc}`}
  const hard = ws.find(w => HARD.has(w.cause))
  if (hard) return {level: 'flexible', reason: `wire: ${hard.cause}`}
  if (ws.some(w => w.cause === 'missing' && !wordsInCircuit(w.words, record.sop))) return {level: 'flexible', reason: 'wire: missing words not in the circuit'}
  return {level: 'normal'}
}
export const ORDER = {perfect: 3, normal: 2, flexible: 1, below: 0, unknown: -1}
/** Counts of the goals at or above each level, with percentages and the reasons that keep goals below. An unknown goal
 * (incomplete judgment) counts in `goals` and in `unknown`, at no level. */
export function levelCounts(records) {
  const n = records.length, at = {perfect: 0, normal: 0, flexible: 0}, belowNormal = {}, belowFlexible = {}
  let unknown = 0
  for (const r of records) {
    const {level, reason} = levelOf(r), k = ORDER[level]
    if (level === 'unknown') unknown++
    if (k >= 3) at.perfect++
    if (k >= 2) at.normal++
    if (k >= 1) at.flexible++
    if (level === 'flexible') belowNormal[reason] = (belowNormal[reason] ?? 0) + 1
    if (level === 'below') belowFlexible[reason] = (belowFlexible[reason] ?? 0) + 1
  }
  const pct = x => n ? +(100 * x / n).toFixed(1) : null
  const sort = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]))
  return {goals: n, perfect: at.perfect, normal: at.normal, flexible: at.flexible, unknown, perfectPct: pct(at.perfect), normalPct: pct(at.normal),
    flexiblePct: pct(at.flexible), belowNormal: sort(belowNormal), belowFlexible: sort(belowFlexible)}
}
