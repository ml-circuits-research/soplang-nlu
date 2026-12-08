// Which goals of webmeet-dataset/semantic-goal/train/ may be used for training, after the train-data audit of
// 2026-12-08 (docs/results/2026-12-08-train-data-audit/): about half of the goals the local Qwen judge accepted break
// docs/semantic-goal/form.md, and the goals of the rows made by asking (route R6, written_by "...+qwen-ask") are wrong
// in 86% (only the wires the answers touched were judged). The filter: every goal of routes R1-R5 and R7 is judged again
// by DeepSeek (local-wire-judge.mjs --engine deepseek --completeness on); its verdict per goal column is kept in the
// row's column `ds_verdicts` (tools/ds-verdicts-column.mjs fills it from the store of judged circuits). Nothing is
// removed from the rows: a rejected goal stays in its column, marked.
//   ds_verdicts = JSON {"goal1": {"verdict": "accepted"|"rejected"|"not-for-training", "sop": <12 hex of the SHA-256 of
//   the judged circuit>, "cause"?: <the first wrong wire or the goal's fault>, "rules"?: <judge rules name>}, ...}
// A verdict whose `sop` hash does not match the goal as the row holds it now (the `typed` circuit first, as the hint
// data reads it) is stale and counts as not judged.
import {createHash} from 'node:crypto'
import {messagesOf} from './goal-session.mjs'
import {parseGoalCircuit} from './semantic-goal.mjs'

export const DS_COLUMN = 'ds_verdicts'
export const sopHash = sop => createHash('sha256').update(sop).digest('hex').slice(0, 12)

// Writer names (2026-12-08): the loops name the engine that answered (pworker's x-pworker-upstream): qwen-write,
// devin-flash-write, copilot-gen, ... (tests/benchmark/llm-engine.mjs writerOf). Each route takes the same names for
// every engine; 'deepseek-fix' (DeepSeek through Vibe, before pworker) stays outside the audited routes.
const ENGINE_ROLE = role => new RegExp(`^[A-Za-z0-9._-]+-${role}$`, 'u')
const IS = {write: ENGINE_ROLE('write'), gen: ENGINE_ROLE('gen'), ask: ENGINE_ROLE('ask'), refFix: ENGINE_ROLE('ref-fix'), fix: ENGINE_ROLE('fix')}
const isFix = n => IS.fix.test(n) && !IS.refFix.test(n) && n !== 'deepseek-fix'

/** The route of a row (who wrote and accepted its goals; the audit's names), or null for a row of no audited route.
 * row: the row's columns as an object (written_by, accepted_by, origin), folder: its folder below train/ (optional). */
export function routeOf(row) {
  const w = row.written_by ?? ''
  if (row.origin === 'benchmark-1') return 'R7a'
  if (row.origin === 'official-eval') return 'R7b'
  if (row.origin === 'real-pending-eval') return 'R7c'
  if (row.origin) return null
  const parts = w.split('+')
  if (parts.slice(1).some(n => IS.ask.test(n))) return 'R6'
  // a written row whose goals were later rewritten (rewrite-rejected.mjs adds +<engine>-fix) keeps its route
  const own = /^goal-rules-/u.test(parts[0]) ? parts : parts.filter(n => !isFix(n))
  const gens = own.filter(n => IS.gen.test(n)), writes = own.filter(n => IS.write.test(n))
  if (gens.length && writes.length && gens.length + writes.length === own.length && own.indexOf(writes[0]) === gens.length) return 'R5'
  if (writes.length && writes.length === own.length) return 'R4'
  if (/^goal-rules-[0-9a-f]+$/u.test(parts[0]) && parts.length > 1) {
    const rest = parts.slice(1)
    if (rest.some(isFix) && rest.every(n => isFix(n) || IS.refFix.test(n))) return 'R2'
    if (rest.every(n => IS.refFix.test(n))) return 'R3'
    return null
  }
  if (/^goal-rules-[0-9a-f]+$/u.test(w) && /qwen|\(pworker\b/u.test(row.accepted_by ?? '')) return 'R1'
  return null
}
/** True for a row whose goals are never used for training (rows made by asking). */
export const goalsExcluded = row => routeOf(row) === 'R6'
/** True for a row whose goals the DeepSeek filter judges (routes R1-R5, R7). Rows of other routes (goals written by
 * Codex, rules goals accepted by Codex or by a DeepSeek appeal) were not audited and are not filtered. */
export const filtered = row => { const R = routeOf(row); return R !== null && R !== 'R6' }

/** The goal columns of a row and the circuit of each as the hint data reads it: [{col, sop}] (`typed` first). */
export function goalColumns(row) {
  let typed = {}
  try { typed = row.typed ? JSON.parse(row.typed) : {} } catch {}
  return Object.keys(row).filter(k => /^goal\d+$/u.test(k) && row[k]?.trim()).sort((a, b) => +a.slice(4) - +b.slice(4))
    .map(col => ({col, sop: typed[col] ?? row[col]}))
}

/** The parsed ds_verdicts column of a row ({} when empty or unreadable). */
export function dsVerdicts(row) {
  try { return row[DS_COLUMN] ? JSON.parse(row[DS_COLUMN]) : {} } catch { return {} }
}

/**
 * The goal columns of a row usable for training under the DeepSeek filter.
 * -> {cols: Set of goal columns DeepSeek accepted (the verdict matches the goal as stored), all: true when every goal of
 *     the row is usable, judged: true when every goal has a current verdict}
 * Rows made by asking give no column. In a filtered row a goal not judged (or judged on an older circuit) is not
 * usable; a row of a route outside the filter gives every goal column (judged: false).
 */
export function usableGoals(row) {
  const goals = goalColumns(row), v = dsVerdicts(row), cols = new Set()
  if (!goalsExcluded(row) && !filtered(row)) return {cols: new Set(goals.map(g => g.col)), all: goals.length > 0, judged: false}
  let judged = true
  for (const {col, sop} of goals) {
    const d = v[col]
    if (!d || d.sop !== sopHash(sop)) { judged = false; continue }
    if (d.verdict === 'accepted' && !goalsExcluded(row)) cols.add(col)
  }
  return {cols, all: goals.length > 0 && cols.size === goals.length, judged}
}

/** The same for a CSV row given as header + cells (hints-data.mjs reads rows so). */
export const usableGoalsOf = (header, cells) => usableGoals(Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ''])))

// ---- settled case 30 (owner, 2026-12-08, docs/semantic-goal/form.md): when the assistant's reply IS shown in the
// session (the last message of the context is a `response`), a reaction points at what that reply says: its topic is a
// query wire for the main thing the reply gives, with the head noun as written in the reply. The unseen-reply form of
// case 24 (`concept="reply" possessor=assistant`, with or without `inferred` marks) is then wrong. A program check, so the
// loops need not rely on a judge for it. Caught: a wire `possessor=assistant` whose concept is a stand-in for the reply
// ("reply", "response", "answer") that the input does not say ("your answer is wrong" says "answer": the user's own word
// names the thing, so it is not caught). Wires that name a thing ("book", "suggestion", "SPQR") are not caught.
// Not separated by the program: form.md's sub-case "the reply gives several things and the turn singles none out" (which
// allows `concept="reply" possessor=assistant` without marks); the owner's direction of 2026-12-08 is to reject the
// stand-in whenever the reply is shown and let the writer name the main thing.
export const CASE30_CAUSE = 'form: case 30, the reply is shown in the session (the last context message is a response), so the topic must name the main thing that reply gives (head noun and name as written in the reply, no inferred marks), not the stand-in concept="reply" possessor=assistant of an unseen reply (case 24)'
const REPLY_STANDIN = {reply: /\brepl(?:y|ies|ied)\b/iu, response: /\brespon(?:se|ses)\b/iu, answer: /\banswer(?:s|ed)?\b/iu}
/** The wires of a goal that use the unseen-reply stand-in while the session shows the reply (case 30): [wire id]; [] when
 * the check does not apply (no shown reply, unreadable circuit). context: the row's context; input: the user's turn. */
export function shownReplyStandIns(context, input, sop) {
  if (messagesOf(context ?? '').at(-1)?.role !== 'response') return []
  let wires; try { wires = parseGoalCircuit(sop) } catch { return [] }
  return wires.filter(w => {
    if (!w.slots.some(([k, v]) => k === 'possessor' && v === 'assistant')) return false
    const concept = w.slots.find(([k]) => k === 'concept')?.[1]?.replace(/^"|"$/gu, '')
    return concept in REPLY_STANDIN && !REPLY_STANDIN[concept].test(input ?? '')
  }).map(w => w.id)
}
/** The case 30 finding of a goal as a findings line for a writer ("<wire> wrong form: case 30 …"), or null. */
export function case30Finding(context, input, sop) {
  const ids = shownReplyStandIns(context, input, sop)
  return ids.length ? `${ids.join(', ')} wrong ${CASE30_CAUSE} (program check)` : null
}
