// Three levels of a judged goal (owner direction 2026-12-09: measure realistically, not only "perfect"), computed from
// the stored per-wire verdicts of the judge (judged-store.mjs), no LLM:
//   perfect   the judge accepted the goal (the measure before 2026-12-09)
//   normal    the goal is one goal of the text (goal_cause not none, type, merged or split) and no wire has a wrong type,
//             a wrong reference or an invented word, and no wire misses words that are absent from the circuit (a
//             'missing' whose words ARE in the circuit is a matter of form and is forgiven); wrong roles, grammar,
//             form and links are forgiven
//   flexible  the goal is a goal of the text (goal_cause not none) and no type is wrong (wire or goal); anything inside
//             may be imperfect
// levelOf(record) -> 'perfect' | 'normal' | 'flexible' | 'below'; the reason a goal is below normal or below flexible.

const HARD = new Set(['type', 'reference', 'invented'])
const words = text => (text ?? '').toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []
/** Whether the words a 'missing' wire names are in the circuit: each word of three letters or more ("a", "to", "I"
 * left out) is in the circuit's text (lower case; a value in base form holds the word's stem: "cats" -> "cat" is not
 * found, which keeps the measure strict). */
export function wordsInCircuit(missing, sop) {
  const text = (sop ?? '').toLowerCase(), want = words(missing).filter(w => w.length >= 3)
  return want.length > 0 && want.every(w => text.includes(w))
}
export function levelOf(record) {
  if (record.verdict === 'accepted') return {level: 'perfect'}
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
const ORDER = {perfect: 3, normal: 2, flexible: 1, below: 0}
/** Counts of the goals at or above each level, with percentages and the reasons that keep goals below. */
export function levelCounts(records) {
  const n = records.length, at = {perfect: 0, normal: 0, flexible: 0}, belowNormal = {}, belowFlexible = {}
  for (const r of records) {
    const {level, reason} = levelOf(r), k = ORDER[level]
    if (k >= 3) at.perfect++
    if (k >= 2) at.normal++
    if (k >= 1) at.flexible++
    if (level === 'flexible') belowNormal[reason] = (belowNormal[reason] ?? 0) + 1
    if (level === 'below') belowFlexible[reason] = (belowFlexible[reason] ?? 0) + 1
  }
  const pct = x => n ? +(100 * x / n).toFixed(1) : null
  const sort = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]))
  return {goals: n, perfect: at.perfect, normal: at.normal, flexible: at.flexible, perfectPct: pct(at.perfect), normalPct: pct(at.normal),
    flexiblePct: pct(at.flexible), belowNormal: sort(belowNormal), belowFlexible: sort(belowFlexible)}
}
