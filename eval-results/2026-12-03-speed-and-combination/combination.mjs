// Rank the already published readings. Grade each by the official normal form and saved judge memory.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {readJsonl, readSample, readLabelsBefore, emptyRegistry, levelOf, GOAL_LEVELS,
  readRunVerdicts, normalForm, packageRoot} from '../../tests/benchmark/syntax/lib.mjs'
import {readingsOf, sopsOfRow} from '../../tests/benchmark/syntax/official/official-lib.mjs'
import {replay} from '../../strategies/rvss/hierarchy-checks/v2/oracle2.mjs'
import {readerInput, validateSyntax} from '../../lib/syntax.mjs'

const runName = '2026-11-30-official-1'
const resultsDir = process.env.RESULTS_DIR ?? join(packageRoot, 'eval-results')
const run = join(resultsDir, runName)
const sample = readSample(join(run, 'sample.json.gz'))
const names = {B: 'brainvss-v10kac7gb', R: 'rvss-d20', S: 'spacy'}
function byId(file) {
  const rows = readJsonl(file)
  const index = new Map(rows.map(row => [row.id, row]))
  assert.equal(index.size, 1600)
  assert.equal(rows.length, index.size)
  return index
}
const outputs = Object.fromEntries(Object.entries(names).map(([key, name]) =>
  [key, byId(join(run, 'readers', name + '.sample.jsonl'))]))

// The public rows omit beam scores. Retain just the ranking inputs, without the archived move sequences.
function extractScores() {
  const archive = join(packageRoot, '.local-data/official', runName)
  const inputs = byId(join(archive, 'v10-ka-c7-inputs.jsonl'))
  const beam = byId(join(archive, 'v10kac7nb-decoded.jsonl'))
  const greedy = byId(join(archive, 'v10-ka-c7-n-outputs.jsonl'))
  for (const {id, text} of sample) {
    const row = outputs.B.get(id), nb = beam.get(id), g = greedy.get(id)
    const input = inputs.get(id)
    assert.equal(input.text, text)
    assert.deepEqual(readerInput(text), {words: input.words, gaps: input.gaps})
    assert.equal(nb.text, text)
    assert.equal(g.text, text)
    const candidates = readingsOf(text, sopsOfRow(row)).map(r => r.core)
    if (g.sop) assert.equal(normalForm(text, g.sop)?.core, candidates[0])
    const scores = new Map()
    for (const r of nb.nbest ?? (nb.moves ? [nb] : [])) {
      const sop = replay(text, r.moves)
      if (!validateSyntax(text, sop).valid) continue
      const core = normalForm(text, sop)?.core
      if (core) scores.set(core, Math.max(scores.get(core) ?? -Infinity, r.logp))
    }
    const ranked = [...scores].sort((a, b) => b[1] - a[1])
    const top = candidates.indexOf(ranked[0]?.[0])
    if (ranked.length) assert(top >= 0)
    console.log(JSON.stringify({id, greedy: Boolean(g.sop), top,
      margin: ranked.length > 1 ? Number((ranked[0][1] - ranked[1][1]).toFixed(3)) : null}))
  }
}
if (process.argv.includes('--extract')) {
  extractScores()
  process.exit(0)
}
const scores = byId(new URL('./beam-scores.jsonl', import.meta.url))
const before = readLabelsBefore(run)
const verdicts = readRunVerdicts(run).verdicts
const earlier = readRunVerdicts(join(resultsDir, '2026-11-29-nlu-benchmark')).verdicts
const empty = emptyRegistry()
function grade(text, core) {
  const level = levelOf({text, core}, empty, verdicts, before)
  if (level !== 'waiting') return level
  const old = earlier.get(text)?.get(core)
  return old?.by === 'judge' ? old.grade : 'waiting'
}
const messages = sample.map(({id, text}) => {
  const m = {id, levels: new Map(), score: scores.get(id)}
  for (const [key, rows] of Object.entries(outputs)) {
    const row = rows.get(id)
    assert.equal(row.text, text)
    m[key] = readingsOf(text, sopsOfRow(row)).map(r => r.core)
    for (const core of m[key]) m.levels.set(core, grade(text, core))
  }
  assert(m.score.top < m.B.length)
  m.splitKey = createHash('sha256').update('first-20261203\0' + id).digest('hex')
  return m
}).sort((a, b) => a.splitKey.localeCompare(b.splitKey))
assert.equal(messages.length, 1600)
const ok = (m, core) => GOAL_LEVELS.includes(m.levels.get(core))

// Named inputs of each policy are available from the readers before consulting a judge.
const policies = {
  'brain first': p => p.brain,
  'rVSS first': p => p.rvss ?? p.brain,
  'spaCy first': p => p.spacy ?? p.brain,
  'agreement': p => p.shared ?? p.brain,
  'beam best': p => p.beam ?? p.brain,
  'confident beam': p => p.confident ?? p.shared ?? p.brain,
  'agreement then beam': p => p.shared ?? p.beam ?? p.brain,
  'uncertain to peer': p => p.shared ?? p.confident ?? p.peer ?? p.brain
}
function candidates(m, readers) {
  // Same interleaving as official combineReadings. Keep its tail to measure the uncapped union too.
  const pool = [...new Set([0, 1, 2].flatMap(rank => readers.flatMap(k => m[k].slice(rank, rank + 1))))]
  const votes = c => readers.filter(k => m[k].includes(c)).length
  const mostVotes = [...pool].sort((x, y) => votes(y) - votes(x))[0]
  const peer = readers.filter(k => k !== 'B').flatMap(k => m[k])[0]
  const beam = m.B[m.score.top]
  return {pool, peer, brain: m.B[0] ?? peer, rvss: m.R[0], spacy: m.S[0], beam,
    shared: votes(mostVotes) >= 2 ? mostVotes : undefined,
    confident: (m.score.margin ?? Infinity) >= 1 ? beam : undefined}
}
function evaluate(data, readers, policy) {
  const a = {first: 0, goal: 0, unionGoal: 0, readings: 0, unionReadings: 0,
    single: 0, wrong: 0, waiting: 0, singleWaiting: 0, empty: 0, gains: 0, losses: 0}
  for (const m of data) {
    const inputs = candidates(m, readers)
    const first = policies[policy](inputs)
    const {pool} = inputs
    assert(first ? pool.includes(first) : !pool.length)
    const ranked = first ? [first, ...pool.filter(c => c !== first)].slice(0, 3) : []
    a.first += Number(ok(m, first))
    a.waiting += Number(m.levels.get(first) === 'waiting')
    a.gains += Number(ok(m, first) && !ok(m, m.B[0]))
    a.losses += Number(!ok(m, first) && ok(m, m.B[0]))
    a.goal += Number(ranked.some(c => ok(m, c)))
    a.unionGoal += Number(pool.some(c => ok(m, c)))
    a.readings += ranked.length
    a.unionReadings += pool.length
    if (!pool.length) a.empty++
    if (pool.length === 1) {
      a.single++
      if (m.levels.get(first) === 'waiting') a.singleWaiting++
      else if (!ok(m, first)) a.wrong++
    }
  }
  return a
}
const baseline = evaluate(messages, ['B'], 'brain first')
assert.deepEqual([baseline.first, baseline.goal], [1444, 1499])
for (const key of Object.keys(names)) {
  const levels = messages.map(m => m.levels.get(m[key][0]) ?? 'L0')
  console.log(JSON.stringify({reader: names[key], accepted: levels.filter(l => GOAL_LEVELS.includes(l)).length,
    waiting: levels.filter(l => l === 'waiting').length, noReading: levels.filter(l => l === 'L0').length}))
}
console.log(JSON.stringify({reader: 'raw greedy', accepted: messages.filter(m => m.score.greedy && ok(m, m.B[0])).length,
  noReading: messages.filter(m => !m.score.greedy).length}))
const dev = messages.slice(0, 800), test = messages.slice(800)
for (const readers of [['B'], ['B', 'R'], ['B', 'S'], ['B', 'R', 'S']]) {
  const eligible = Object.keys(policies).filter(p =>
    (p !== 'rVSS first' || readers.includes('R')) && (p !== 'spaCy first' || readers.includes('S')) &&
    (readers.length > 1 || p === 'brain first'))
  const results = eligible.map(policy => ({policy, dev: evaluate(dev, readers, policy)}))
  // Select before evaluating the test split. Declaration order breaks ties on dev.
  const winner = results.reduce((best, r) => r.dev.first > best.dev.first ? r : best).policy
  for (const r of results) {
    r.test = evaluate(test, readers, r.policy)
    r.all = evaluate(messages, readers, r.policy)
  }
  console.log(JSON.stringify({readers, winner, results}))
}
