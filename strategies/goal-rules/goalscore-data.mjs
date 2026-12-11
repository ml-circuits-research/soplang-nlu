// Training rows of the goal scorers (goalscore.mjs; docs/results/2026-12-09-learned-goal-split-type), from judged
// training rows (goalscore-rows.mjs) and their brainVSS syntax readings (run-baseline.mjs read).
//   Segmentation, by decision flips: each row is read by the rules (scorers off, every other switch at its default);
//   then, for each segmentation decision of the input, once more with only that decision flipped. The row's score is
//   2 x (goals matched to the accepted goals by head word and act family, as gold-metrics.mjs) - predicted - accepted.
//   The label is the choice with the higher score; a flip that changes nothing is no label.
//   Partial labels (2026-12-11, evaluation audit D1): a row's goals are the complete list only when the row is marked
//   annotation=full (goalscore-rows.mjs: every goal judged and usable, and they hold every content word of the input).
//   On a partial row (and a row with no mark) a predicted goal that matches no accepted goal counts against the reading
//   only when it touches what the accepted goals hold (a value word in common: a wrong split or an extra piece of a
//   labelled goal); a predicted goal over words no accepted goal holds lies on an unannotated span, and its absence from
//   the labels is no evidence (masked: neither a negative nor a positive). Missing accepted goals count as before.
//   Type: each type decision of the input whose head word is the head word of an accepted goal; the label is that
//   goal's type when it is among the allowed types (query and task, and the flexible pairs of gold-metrics.mjs, count as
//   the rules' own type: no change is learned between two right readings).
// So training sees exactly the features the reader computes.
//   node strategies/goal-rules/goalscore-data.mjs <rows.csv> <syntax-dir> <out.jsonl> [--part i/n]
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {createGoalSession, readerMessagesOf} from '../../lib/goal-session.mjs'
import {describe, flexSame, labelScore, loadGold} from '../../tests/benchmark/semantic-goal/gold-metrics.mjs'
import {parseGoalCircuit} from '../../lib/semantic-goal.mjs'
import {stackOn} from './switches.mjs'
import {goalRules} from './index.mjs'
import {setFlip} from './goalscore.mjs'

process.env.SOP_GOAL_GOALSCORE_LOG = 'on'
process.env.SOP_GOAL_GOALSPLIT = 'off'
process.env.SOP_GOAL_GOALTYPE = 'off'
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [rowsFile, synDir, out] = files
if (!out) { console.error('usage: goalscore-data.mjs <rows.csv> <syntax-dir> <out.jsonl> [--part i/n]'); process.exit(2) }
const [part, parts] = (named.part ?? '0/1').split('/').map(Number)

const cache = new Map()
for (const f of readdirSync(resolve(synDir)).filter(f => f.startsWith('syntax.brainvss.') && f.endsWith('.jsonl')))
  for (const line of readFileSync(join(resolve(synDir), f), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); cache.set(r.text, r) }
let missing = 0
const reader = {async propose(text) {
  const hit = cache.get(text)
  if (!hit) { missing++; return {candidates: [], error: 'not read'} }
  return hit.sop ? {candidates: [{sop: hit.sop}], error: null} : {candidates: [], error: hit.error ?? 'no circuit'}
}}

async function readRow(row) {
  const session = await createGoalSession({strategy: goalRules, reader})
  try {
    for (const message of readerMessagesOf(row.context, stackOn('contextmerge'))) await session.send(message)
    const turn = session.memory.turns?.length ?? 0
    const {goals} = await session.send({role: 'request', text: row.input})
    const m = session.memory
    return {goals: goals.map(g => g.sop), seg: (m.segLog ?? []).filter(d => d.turn === turn), type: (m.typeLog ?? []).filter(d => d.turn === turn)}
  } finally { await session.close() }
}
const sameType = (a, b) => a === b || ['query', 'task'].includes(a) && ['query', 'task'].includes(b) || flexSame(a, b)

const gold = loadGold(resolve(rowsFile)), lines = [], stats = {rows: 0, read: 0, errors: 0, seg: 0, segLabelled: 0, segFlipBetter: 0, type: 0, typeLabelled: 0, typeChange: 0, fullRows: 0, partialRows: 0, maskedSpurious: 0}
const t0 = Date.now()
for (const [k, row] of gold.entries()) {
  if (k % parts !== part) continue
  stats.rows++
  const g = row.goals.map(x => ({alts: [x.main, ...x.variants].map(describe).filter(Boolean)})).filter(x => x.alts.length)
  const full = row.annotation === 'full'
  if (full) stats.fullRows++; else stats.partialRows++
  const scoreOf = sops => { const x = labelScore(row, sops); stats.maskedSpurious += x.masked; return x.score }
  let base
  setFlip(null)
  try { base = await readRow(row) } catch { stats.errors++; continue }
  stats.read++
  const s0 = scoreOf(base.goals)
  for (const d of base.seg) {
    stats.seg++
    setFlip(d.i)
    let flipped
    try { flipped = await readRow(row) } catch { continue } finally { setFlip(null) }
    const delta = scoreOf(flipped.goals) - s0
    if (!delta) continue
    stats.segLabelled++
    if (delta > 0) stats.segFlipBetter++
    lines.push(JSON.stringify({task: 'seg', id: row.id, point: d.point, features: d.features, rule: d.rule, label: delta > 0 ? !d.rule : d.rule, delta}))
  }
  const heads = g.flatMap(x => x.alts.slice(0, 1)).map(a => ({head: a.head, type: a.type}))
  // inner wires of the accepted goals by their concept (or names): the types they have
  const inner = []
  for (const x of row.goals) { let ws = []; try { ws = parseGoalCircuit(x.main) } catch {}
    for (const w of ws.slice(1)) {
      const val = k => w.slots.filter(([q]) => q === k).map(([, r]) => { try { return String(JSON.parse(r)).toLowerCase() } catch { return r.toLowerCase() } })
      const head = val('concept')[0] ?? val('name').join('_')
      if (head) inner.push({head, type: w.type.replace('semantic-goal.', '')})
    } }
  for (const d of base.type) {
    stats.type++
    const same = (d.inner ? inner : heads).filter(h => h.head && h.head === d.head)
    if (!same.length) continue
    let label = same.some(h => sameType(h.type, d.rule)) ? d.rule : same.map(h => h.type).find(t => d.types.includes(t))
    if (!label) continue
    stats.typeLabelled++
    if (label !== d.rule) stats.typeChange++
    lines.push(JSON.stringify({task: d.inner ? 'inner' : 'type', id: row.id, types: d.types, features: d.features, rule: d.rule, label}))
  }
  if (stats.rows % 500 === 0) console.error(JSON.stringify(stats))
}
stats.missingPieces = missing; stats.seconds = Math.round((Date.now() - t0) / 1000)
writeFileSync(resolve(out), lines.join('\n') + '\n')
writeFileSync(resolve(out).replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(stats, null, 1) + '\n')
console.log(JSON.stringify(stats))
process.exit(0)
