// Grade the first and up-to-three published choices only, after the all-dev coefficients are frozen.
import assert from 'node:assert/strict'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {readJsonl, normalForm, readLabelsBefore, readRunVerdicts, levelOf, GOAL_LEVELS, readRegistry,
  defaultRegistryDir, writeCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {candidatePool, readingIndices, bestIndex} from '../../strategies/brainvss/readings.mjs'

const out = 'eval-results/2026-12-03-first-reading', local = '.local-data/brainvss/first-reading'
const run = 'eval-results/2026-11-30-official-1'
const live = process.argv.includes('--live')
const prefix = live ? 'live' : 'official'
const observed = new Map()
if (live) {
  for (let i = 0; i < 6; i++) {
    for (const row of readJsonl(join(local, `live.${i}.jsonl`))) observed.set(row.id, row)
  }
  assert.equal(observed.size, 1600)
}
const fits = JSON.parse(readFileSync(join(out, 'dev.json')))
const input = readJsonl(join(local, 'official.inputs.jsonl'))
const features = readJsonl(join(local, 'official.features.jsonl'))
assert.equal(input.length, 1600)
assert.equal(features.length, input.length)
const before = readLabelsBefore(run)
const verdicts = readRunVerdicts(run).verdicts
const earlier = readRunVerdicts('eval-results/2026-11-29-nlu-benchmark').verdicts
const registry = readRegistry(defaultRegistryDir, {texts: new Set(input.map(r => r.text))})
const pending = new Map()
const verdictFile = join(out, prefix + '-new-verdicts.jsonl')
const judged = new Map((existsSync(verdictFile) ? readJsonl(verdictFile) : []).map(v => [v.n, v]))
function grade(text, c) {
  const saved = levelOf({text, core: c.core}, registry, verdicts, before)
  if (saved !== 'waiting') return saved
  const old = earlier.get(text)?.get(c.core)
  if (old?.by === 'judge') return old.grade
  const key = JSON.stringify([text, c.core])
  if (!pending.has(key)) pending.set(key, [pending.size + 1, text, c.sop])
  const reviewed = judged.get(pending.get(key)[0])
  return reviewed?.grade === 'L8' && before.has(text) ? 'L10' : reviewed?.grade ?? 'waiting'
}
const summary = {}
const details = []
for (const [k, row] of input.entries()) {
  const {id, text} = row, f = features[k]
  assert.equal(f.id, id)
  const {candidates: pool} = candidatePool(text, row.greedy, row.nbest)
  assert.equal(f.candidates.length, pool.length)
  let originallyAccepted = false
  const detail = {id}
  for (const [name, weights] of [['published', null], ...Object.entries(fits).map(([n, fit]) => [n, fit.weights])]) {
    const first = weights ? bestIndex(f.candidates, f.cosines, weights) : (pool.length ? 0 : -1)
    const indices = readingIndices(pool, first)
    const levels = indices.map(i => grade(text, pool[i]))
    const ok = GOAL_LEVELS.includes(levels[0])
    if (name === 'published') originallyAccepted = ok
    const stats = summary[name] ??= {first: 0, fixed: 0, broken: 0, changed: 0, outside: 0,
      goal: 0, empty: 0, waiting: 0}
    stats.first += ok
    stats.fixed += ok && !originallyAccepted
    stats.broken += !ok && originallyAccepted
    stats.changed += first > 0
    stats.outside += first >= 0 && !f.published.includes(first)
    stats.goal += levels.some(l => GOAL_LEVELS.includes(l))
    stats.empty += !pool.length
    stats.waiting += levels.includes('waiting')
    detail[name] = {indices, levels}
  }
  if (live) {
    const check = observed.get(id)
    const levels = check.matches ? detail.brain.levels : check.sops.map(sop => grade(text, normalForm(text, sop)))
    const first = GOAL_LEVELS.includes(levels[0])
    const stats = summary.installed ??= {first: 0, fixed: 0, broken: 0, goal: 0, waiting: 0,
      empty: 0, listsDifferent: 0, singleChecks: 0}
    stats.first += first
    stats.fixed += first && !originallyAccepted
    stats.broken += !first && originallyAccepted
    stats.goal += levels.some(l => GOAL_LEVELS.includes(l))
    stats.empty += !levels.length
    stats.waiting += levels.includes('waiting')
    stats.listsDifferent += !check.matches
    stats.singleChecks += check.checkSingle
    if (!check.matches) detail.live = {sops: check.sops, levels}
  }
  details.push(detail)
}
assert.deepEqual([summary.published.first, summary.published.goal], [1444, 1499])
const csv = writeCsv(['n', 'text', 'sop'], [...pending.values()])
const packet = join(out, prefix + '-new-candidates.csv')
if (pending.size) {
  if (existsSync(packet)) assert.equal(csv, readFileSync(packet, 'utf8'))
  else writeFileSync(packet, csv)
}
console.log(JSON.stringify({summary, newVerdicts: pending.size, received: judged.size}, null, 2))
if (Object.values(summary).every(s => !s.waiting)) {
  const audit = live ? details.filter(d => d.live) : details
  writeFileSync(join(out, prefix + '.jsonl'), audit.map(d => JSON.stringify(d)).join('\n') + '\n')
} else process.exitCode = 2
