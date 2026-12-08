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

export const DS_COLUMN = 'ds_verdicts'
export const sopHash = sop => createHash('sha256').update(sop).digest('hex').slice(0, 12)

/** The route of a row (who wrote and accepted its goals; the audit's names), or null for a row of no audited route.
 * row: the row's columns as an object (written_by, accepted_by, origin), folder: its folder below train/ (optional). */
export function routeOf(row) {
  const w = row.written_by ?? ''
  if (row.origin === 'benchmark-1') return 'R7a'
  if (row.origin === 'official-eval') return 'R7b'
  if (row.origin === 'real-pending-eval') return 'R7c'
  if (row.origin) return null
  if (/\+qwen-ask/u.test(w)) return 'R6'
  if (w === 'qwen-gen+qwen-write') return 'R5'
  if (w === 'qwen-write') return 'R4'
  if (/^goal-rules-[0-9a-f]+\+qwen-fix/u.test(w)) return 'R2'
  if (/^goal-rules-[0-9a-f]+\+qwen-ref-fix$/u.test(w)) return 'R3'
  if (/^goal-rules-[0-9a-f]+$/u.test(w) && /qwen/u.test(row.accepted_by ?? '')) return 'R1'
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
