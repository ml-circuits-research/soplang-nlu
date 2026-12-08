// Fill the column `ds_verdicts` of webmeet-dataset/semantic-goal/train/ from the store of judged circuits (the DeepSeek
// training filter of 2026-12-08, lib/train-filter.mjs; docs/results/2026-12-08-train-ds-filter/).
//   node tools/ds-verdicts-column.mjs [--dry-run]
// For every judged row of routes R1-R5 and R7: per goal column (the `typed` circuit first), the DeepSeek verdict
// (judge deepseek, appeal) under the filter rules (file tests/benchmark/semantic-goal/judge-rules-filter.md: judge-rules
// 2b7306db28df = judge-rules.md + the relative-clause gap + case 30, from 2026-12-08 afternoon; the run of 2026-12-08
// was judged under judge-rules e3270bff79af, the same without case 30), else under the audit's rules (ce7ef15a1c83).
// Settled case 30 (owner, 2026-12-08, form.md): a goal that uses the unseen-reply form (a wire `concept="reply"
// possessor=assistant` with an `inferred` mark, case 24) while the assistant's reply IS shown (the last message of the
// context is a `response`) is rejected, cause form (case 30), whatever DeepSeek said (the DeepSeek run's rules predate
// case 30). Rows made by asking (R6) get "not-for-training" for every goal without judging. Nothing else of a row changes; a goal
// with no verdict gets no entry. A file is written only when its column changes (re-read just before writing, so rows
// added meanwhile by the loops are kept). Run again after more judging: it recomputes the column from the store. Entries
// of rewrite-rejected.mjs (field `by`) are kept for the goal they judged when DeepSeek has no verdict on it.
import {readFileSync, readdirSync, statSync, writeFileSync, renameSync} from 'node:fs'
import {join} from 'node:path'
import {readCsv} from '../tests/benchmark/syntax/lib.mjs'
import {readJudged} from '../tests/benchmark/semantic-goal/judged-store.mjs'
import {SG_TRAIN, trainingOnly} from '../lib/dataset-paths.mjs'
import {messagesOf} from '../lib/goal-session.mjs'
import {parseGoalCircuit} from '../lib/semantic-goal.mjs'
import {DS_COLUMN, routeOf, goalColumns, sopHash, filtered, goalsExcluded} from '../lib/train-filter.mjs'

const FILTER_RULES = new Set(['judge-rules 2b7306db28df', 'judge-rules e3270bff79af']), AUDIT_RULES = 'judge-rules ce7ef15a1c83'
const rank = r => r === 'judge-rules 2b7306db28df' ? 2 : FILTER_RULES.has(r) ? 1 : 0
const dry = process.argv.includes('--dry-run')
const key = (c, i, s) => JSON.stringify([c ?? '', i, s])
const best = new Map()   // key -> verdict record; filter rules win over audit rules, the newest of a rules text wins
for (const j of readJudged({kind: 'goal'})) {
  if (!j.appeal || !/deepseek/u.test(j.judge ?? '') || !FILTER_RULES.has(j.rules) && j.rules !== AUDIT_RULES) continue
  const k = key(j.context, j.input, j.sop), had = best.get(k)
  if (!had || rank(j.rules) >= rank(had.rules)) best.set(k, j)   // newer rules win; within one rules text the later verdict
}
const CASE30 = 'form: case 30, the unseen-reply form (concept="reply" possessor=assistant, inferred) while the reply is shown in the session'
/** True when the goal points at the reply with the unseen-reply form while the session shows that reply. */
function shownReplyAsUnseen(context, sop) {
  if (messagesOf(context ?? '').at(-1)?.role !== 'response') return false
  let wires; try { wires = parseGoalCircuit(sop) } catch { return false }
  return wires.some(w => w.slots.some(([k, v]) => k === 'concept' && v === '"reply"') && w.slots.some(([k, v]) => k === 'possessor' && v === 'assistant') && w.slots.some(([k]) => k === 'inferred'))
}
const ASK = 'rows made by asking: only the wires the answers touched were judged (audit 2026-12-08: 86% of the goals wrong)'
const old = row => { try { return row[DS_COLUMN] ? JSON.parse(row[DS_COLUMN]) : {} } catch { return {} } }
const cell = row => {
  if (!(row.accepted_by ?? '').trim()) return ''
  const goals = goalColumns(row), out = {}
  if (goalsExcluded(row)) for (const {col, sop} of goals) out[col] = {verdict: 'not-for-training', sop: sopHash(sop), cause: ASK}
  else if (filtered(row)) for (const {col, sop} of goals) {
    if (shownReplyAsUnseen(row.context, sop)) { out[col] = {verdict: 'rejected', sop: sopHash(sop), cause: CASE30, rules: 'case-30 check'}; continue }
    const j = best.get(key(row.context, row.input, sop))
    // an entry written by tests/benchmark/semantic-goal/rewrite-rejected.mjs (`by`: an accepted rewrite, or the judging of
    // a goal DeepSeek did not judge) is kept while the goal is the one it judged and DeepSeek has no verdict on it
    const kept = old(row)[col]
    if ((!j || j.verdict === 'incomplete') && kept?.by && kept.sop === sopHash(sop)) { out[col] = kept; continue }
    if (!j || j.verdict === 'incomplete') continue
    out[col] = {verdict: j.verdict, sop: sopHash(sop), ...(j.verdict === 'rejected' ? {cause: j.note ?? j.grade} : {}), rules: j.rules.replace('judge-rules ', '')}
  }
  return Object.keys(out).length ? JSON.stringify(out) : ''
}
const quote = v => /[",\n\r]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
const csvFiles = dir => readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
const tally = {}, files = []
for (const file of csvFiles(trainingOnly(SG_TRAIN))) {
  const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
  const h = header.includes(DS_COLUMN) ? header : [...header, DS_COLUMN], at = h.indexOf(DS_COLUMN)
  let changed = false
  const cells = rows.filter(r => r.length > 1).map(r => {
    const o = Object.fromEntries(header.map((c, i) => [c, r[i] ?? ''])), v = cell(o)
    const t = tally[routeOf(o) ?? 'other'] ??= {rows: 0, goals: 0, accepted: 0, rejected: 0, notForTraining: 0, unjudged: 0}
    t.rows++; const g = goalColumns(o); t.goals += g.length
    const p = v ? JSON.parse(v) : {}
    for (const {col} of g) { const d = p[col]?.verdict; if (d === 'accepted') t.accepted++; else if (d === 'rejected') t.rejected++; else if (d === 'not-for-training') t.notForTraining++; else if (filtered(o)) t.unjudged++ }
    const out = h.map((c, i) => i === at ? v : r[header.indexOf(c)] ?? '')
    if ((r[header.indexOf(DS_COLUMN)] ?? '') !== v) changed = true
    return out
  })
  if (!changed) continue
  files.push(file)
  if (!dry) { writeFileSync(file + '.tmp', [h.map(quote).join(','), ...cells.map(r => r.map(quote).join(','))].join('\n') + '\n'); renameSync(file + '.tmp', file) }
}
console.log(`${dry ? '[dry run] ' : ''}${files.length} files ${dry ? 'would change' : 'written'}`)
for (const [R, t] of Object.entries(tally).sort()) console.log(R, JSON.stringify(t))
