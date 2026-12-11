// Three levels of a judged goal (owner direction 2026-12-09: measure realistically, not only "perfect"), computed from
// the stored per-wire verdicts of the judge (judged-store.mjs), no LLM:
//   perfect   the judge accepted the goal (the measure before 2026-12-09)
//   normal    the goal is one goal of the text (goal_cause not none, type, merged or split) and no wire has a wrong type,
//             a wrong reference or an invented word, and no wire misses words that are absent from the circuit (a
//             'missing' whose words ARE in the circuit is a matter of form and is forgiven); wrong roles, grammar,
//             form and links are forgiven
//   flexible  the goal is a goal of the text (goal_cause not none) and its own type is right (the goal as a whole and
//             its @g1 wire); anything inside may be imperfect, a wrong type on an inner wire too (levels v2)
//   unknown   (2026-12-11, evaluation audit M5) the judgment is incomplete (the judge did not answer for every wire or
//             for the goal) or there is none: the goal is at no level, never counted as normal; it stays in the count of
//             goals (an emitted goal that was not verified is no success)
// levelOf(record, {version}) -> 'perfect' | 'normal' | 'flexible' | 'below' | 'unknown'; the reason a goal is below
// normal or below flexible, or why it is unknown.
// Versions (LEVELS_VERSION; the version is part of every result that counts levels):
//   1  2026-12-09 to 2026-12-11: a wrong type on any wire puts the goal below flexible.
//   2  owner, 2026-12-11 (docs/semantic-goal/measures.md; judge rules v3): a wrong type on an INNER wire (a thing or a
//      clause, not @g1), inside a goal whose own type and intent are right, costs the normal level and keeps flexible
//      (reason 'wire: type (inner wire)'); a wrong type of @g1 or of the goal as a whole still puts it below flexible.
//      A wire with no id counts as @g1 (the strict reading).

import {circuitOutcomes} from '../../../lib/semantic-goal.mjs'
import {grammarWord} from '../../../lib/goal-words.mjs'

export const LEVELS_VERSION = 2
const HARD = new Set(['type', 'reference', 'invented'])
const isGoalWire = w => !w.id || /^@?g1$/u.test(w.id)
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
export function levelOf(record, {version = LEVELS_VERSION} = {}) {
  if (record.verdict === 'accepted') return {level: 'perfect'}
  if (record.verdict !== 'rejected') return {level: 'unknown', reason: record.verdict ? `judgment ${record.verdict}` : 'not judged'}
  const gc = record.goal_cause ?? null, ws = record.wires ?? []
  if (gc === 'none') return {level: 'below', reason: 'goal: not a goal of the text'}
  if (gc === 'form') return {level: 'below', reason: 'goal: not a valid circuit'}
  if (gc === 'type') return {level: 'below', reason: 'goal: type'}
  const typeWire = ws.find(w => w.cause === 'type' && (version < 2 || isGoalWire(w)))
  if (typeWire) return {level: 'below', reason: 'wire: type'}
  if (gc === 'merged' || gc === 'split') return {level: 'flexible', reason: `goal: ${gc}`}
  const hard = ws.find(w => HARD.has(w.cause))
  if (hard) return {level: 'flexible', reason: hard.cause === 'type' ? 'wire: type (inner wire)' : `wire: ${hard.cause}`}
  if (ws.some(w => w.cause === 'missing' && !wordsInCircuit(w.words, record.sop))) return {level: 'flexible', reason: 'wire: missing words not in the circuit'}
  return {level: 'normal'}
}
export const ORDER = {perfect: 3, normal: 2, flexible: 1, below: 0, unknown: -1}

// Executable semantics (evaluation audit M3, 2026-12-11; docs/semantic-goal/measures.md, "Executable semantics"): what an
// agent acting on the goal needs exact: the actor, the object, the recipient, the polarity, the conditions, the
// alternatives and the order. From the judge's per-wire causes: the goal is accepted, or the only wrong wires are of
// cause `grammar` (a grammar word kept as a value: nothing an agent reads differently). Every other cause breaks it:
// type, role (actor and recipient swapped, a wrong role), reference (the wrong thing), missing (even words the circuit
// holds: they may sit on the wrong wire, the scope of a "not"), invented, form (a linking word as a key: the role is not
// decided), link (a wrong given/depends: conditions and order); and every fault of the goal as a whole. An incomplete
// judgment is not executable. Not one of the three levels: a measure beside them.
const EXECUTABLE_CAUSES = new Set(['grammar'])
export function executableOf(record) {
  if (record.verdict === 'accepted') return {executable: true}
  if (record.verdict !== 'rejected') return {executable: false, reason: 'not judged completely'}
  if (record.goal_cause) return {executable: false, reason: `goal: ${record.goal_cause}`}
  const bad = (record.wires ?? []).find(w => w.ok === false && !EXECUTABLE_CAUSES.has(w.cause))
  if (bad) return {executable: false, reason: `wire: ${bad.cause ?? 'other'}`}
  if ((record.wires ?? []).some(w => w.ok === null || w.ok === undefined)) return {executable: false, reason: 'not judged completely'}
  return {executable: true}
}
/** Counts of the goals at or above each level, with percentages and the reasons that keep goals below. An unknown goal
 * (incomplete judgment) counts in `goals` and in `unknown`, at no level. */
export function levelCounts(records, {version = LEVELS_VERSION} = {}) {
  const n = records.length, at = {perfect: 0, normal: 0, flexible: 0}, belowNormal = {}, belowFlexible = {}
  let unknown = 0, executable = 0
  const notExecutable = {}
  for (const r of records) {
    const {level, reason} = levelOf(r, {version}), k = ORDER[level], x = executableOf(r)
    if (level === 'unknown') unknown++
    if (x.executable) executable++; else notExecutable[x.reason] = (notExecutable[x.reason] ?? 0) + 1
    if (k >= 3) at.perfect++
    if (k >= 2) at.normal++
    if (k >= 1) at.flexible++
    if (level === 'flexible') belowNormal[reason] = (belowNormal[reason] ?? 0) + 1
    if (level === 'below') belowFlexible[reason] = (belowFlexible[reason] ?? 0) + 1
  }
  const pct = x => n ? +(100 * x / n).toFixed(1) : null
  const sort = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]))
  return {levelsVersion: version, goals: n, perfect: at.perfect, normal: at.normal, flexible: at.flexible, unknown, perfectPct: pct(at.perfect), normalPct: pct(at.normal),
    flexiblePct: pct(at.flexible), belowNormal: sort(belowNormal), belowFlexible: sort(belowFlexible),
    executable, executablePct: pct(executable), notExecutable: sort(notExecutable)}
}

/**
 * Measures of whole turns beside the three levels (evaluation audit M2, 2026-12-11), which do not reward leaving a goal
 * out: the levels count the goals that were emitted, so a reading that drops a rejected goal scores higher at every
 * level. turns: [{levels: [level of each distinct goal], executable?: [executableOf(...).executable of each goal],
 * coverage: {contentWords, missing} (validateGoals), clauses?: {clauses, covered} (clauseCoverage)}].
 *   wholeMessage   content words of the inputs held by some goal (recall over the whole message), and clauses whose
 *                  content word some goal holds
 *   completeTurns  per level: turns with at least one goal, every goal at that level or above (an unknown goal fails)
 *                  and no content word left out
 *   allGoalsAt     per level: the same without the coverage condition (what the levels alone say of a turn)
 */
export function turnMeasures(turns) {
  const n = turns.length, pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null
  let words = 0, covered = 0, clauses = 0, clausesCovered = 0, fullRecall = 0
  const complete = {executable: 0, perfect: 0, normal: 0, flexible: 0}, all = {executable: 0, perfect: 0, normal: 0, flexible: 0}
  for (const t of turns) {
    const c = t.coverage ?? {contentWords: 0, missing: 0}
    words += c.contentWords; covered += c.contentWords - c.missing
    if (t.clauses) { clauses += t.clauses.clauses; clausesCovered += t.clauses.covered }
    const whole = c.missing === 0
    if (whole) fullRecall++
    for (const L of ['perfect', 'normal', 'flexible']) {
      const at = t.levels.length > 0 && t.levels.every(l => ORDER[l] >= ORDER[L])
      if (at) all[L]++
      if (at && whole) complete[L]++
    }
    if (t.executable) {
      const at = t.executable.length > 0 && t.executable.every(Boolean)
      if (at) all.executable++
      if (at && whole) complete.executable++
    }
  }
  const withPct = o => ({...o, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k + 'Pct', pct(v, n)]))})
  return {turns: n, wholeMessage: {contentWords: words, covered, recallPct: pct(covered, words), turnsFullRecall: fullRecall, turnsFullRecallPct: pct(fullRecall, n),
    clauses, clausesCovered, clauseRecallPct: pct(clausesCovered, clauses)}, completeTurns: withPct(complete), allGoalsAt: withPct(all)}
}
