// The semantic-goal pipeline never drops a goal silently (workflow sg-goal.md through flow/engine.mjs, fake pworker):
// a repair whose children all fail leaves the goal unanswered (asked again later, not 'unchanged'); a repair that fails
// the checks sends the goal's newest judged rewrite to the hard-case judge; the DeepSeek filter's `g1: type` finding lets
// the writer change the goal's type; unfinished attempts are selected again; model calls are counted per virtual model.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, rmSync, symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fakePworker, judgeLine} from './fixtures/fake-pworker.mjs'

const scratch = mkdtempSync(join(tmpdir(), 'sg-drops-'))
const REAL_LOCAL = resolve(process.env.SOP_NLU_LOCAL_DATA || join(import.meta.dirname, '..', '..', 'local-data', 'soplang-nlu'))
mkdirSync(join(scratch, 'local'), {recursive: true}); symlinkSync(join(REAL_LOCAL, 'lexicon'), join(scratch, 'local', 'lexicon'))
process.env.SOP_NLU_LOCAL_DATA = join(scratch, 'local')
process.env.SEMANTIC_GOAL_JUDGED = join(scratch, 'verdicts'); mkdirSync(process.env.SEMANTIC_GOAL_JUDGED)
test.after(() => rmSync(scratch, {recursive: true, force: true}))

const INPUT = 'Tell me about cats.'
const ORIG = '@g1 semantic-goal.task concept="tell" agent=assistant theme=$q1 recipient=user\n@q1 semantic-goal.query concept="dog"'
const RW = '@g1 semantic-goal.task concept="tell" agent=assistant theme=$q1 recipient=user\n@q1 semantic-goal.query concept="cat" quantity=several'
const BARE = '@g1 semantic-goal.task concept="tell" agent=assistant theme=$q1 recipient=user\n@q1 semantic-goal.query'
const AS_INFO = '@g1 semantic-goal.info concept="tell" agent=assistant theme=$q1 recipient=user\n@q1 semantic-goal.query concept="cat" quantity=several'

let mode = null
const fake = await fakePworker(({model, kind, prompt}) => {
  if (mode === 'type') return model === 'writer' ? {content: JSON.stringify({1: RW}), upstream: 'devin-flash'} : {content: judgeLine(prompt), upstream: 'devin-swe2'}
  // the judge rejects q1 of every rewrite; the hard-case judge accepts
  if (model === 'judge') return {content: judgeLine(prompt, (goal, id) => id === 'q1' ? 'missing' : null), upstream: 'devin-swe2'}
  if (model === 'judge-strong') return {content: judgeLine(prompt), upstream: 'copilot-strong-kimi'}
  if (kind === 'goal-repair') return mode === 'outage' ? {content: null} : {content: JSON.stringify({1: BARE}), upstream: 'devin-flash'}
  return {content: JSON.stringify({1: model === 'writer-strong' ? BARE : RW}), upstream: 'devin-flash'}
})
test.after(() => fake.close())
const {Flow, RETRYABLE, typeFound} = await import('./benchmark/semantic-goal/flow/engine.mjs')
const R = await import('./benchmark/semantic-goal/rewrite-rejected.mjs')

const run = async (rejected, opts = {}) => {
  fake.seen.length = 0
  const stored = []
  const flow = new Flow({run: '2026-12-08-drops-test', source: 'test', dryRun: true, cloud: true, rounds: 1, rewriteIncomplete: false, onStore: it => stored.push(it), ...opts})
  try { await flow.runRows([{context: '', input: INPUT, rejected: [rejected]}]) } finally { await flow.close() }
  return {flow, stored}
}

test('typeFound: the judge\'s and the filter\'s type findings on the goal wire', () => {
  assert.ok(typeFound(['g1: type «Tell me» a request, not a statement (DeepSeek judge)'], 'g1'))
  assert.ok(typeFound(['g1 wrong type «Tell me» (first judge)'], 'g1'))
  assert.ok(!typeFound(['g1 wrong role «cats»', 'q1: type «cats»'], 'g1'))
  assert.ok(!typeFound(['g10 wrong type'], 'g1'))
})

test('a type the DeepSeek filter found wrong may change: the rewrite is judged, not dropped as "type changed"', async () => {
  mode = 'type'
  const {flow, stored} = await run({sop: AS_INFO, cause: 'g1: type «Tell me» a request to the assistant, not a statement'})
  const g = stored[0].goals[0]
  assert.equal(g.problem, null)
  assert.equal(g.acceptedRound, 0)
  assert.equal(flow.counts.fixes.goals.typeChanged, 0)
  assert.deepEqual(flow.callSizes.writer, {calls: 1, items: 1})
  assert.deepEqual(flow.callSizes.judge, {calls: 1, items: 1})
})

test('a repair that fails the checks: the newest judged rewrite goes to the hard-case judge', async () => {
  mode = 'checks'
  const {flow, stored} = await run({sop: ORIG, cause: 'q1: role «cats» the thing asked about is cats'})
  // rewrite, judged and rejected; the repair leaves q1 empty (bounced to writer-strong, still empty); then judge-strong
  assert.deepEqual(fake.seen.map(s => s.model), ['writer', 'judge', 'writer', 'writer-strong', 'judge-strong'])
  const g = stored[0].goals[0]
  assert.ok(g.problem && !RETRYABLE.has(g.problem), g.problem)
  assert.equal(g.acceptedRound, 'hard')
  assert.deepEqual(g.rounds.map(r => [r.round, r.verdict, r.rewrite === RW]), [[0, 'rejected', true], ['hard', 'accepted', true]])
  assert.equal(flow.counts.fixes.goals.hardAfterFailedRepair, 1)
})

test('a repair whose children all fail: the goal is unanswered (asked again later), not "unchanged" and not judged', async () => {
  mode = 'outage'
  const {flow, stored} = await run({sop: ORIG, cause: 'q1: role «cats» the thing asked about is cats'})
  const g = stored[0].goals[0]
  assert.equal(g.problem, 'noAnswer')
  assert.ok(RETRYABLE.has(g.problem))
  assert.equal(g.acceptedRound ?? null, null)
  assert.equal(flow.counts.fixes.goals.unchanged, 0)
  assert.equal(flow.counts.fixes.goals.repairNoAnswer, 1)
  assert.ok(!fake.seen.some(s => s.model === 'judge-strong'), 'no hard-case judge for a goal without an answer')
  // the attempt of rewrite-rejected.mjs is not final: its goal is selected again
  const u = {context: '', input: INPUT, file: 'x.csv', rejected: [{col: 'goal1', sop: ORIG, cause: 'q1: role'}], goalLevel: [], unjudged: []}
  const o = R.rowOutcome(u, stored[0], R.newCounts(1, 1), {date: '2026-12-08', batch: 'test', run: 'test'})
  assert.equal(o.attempts[0].outcome, 'noAnswer')
  assert.ok(R.unfinishedAttempt(o.attempts[0]))
  assert.equal(o.accepted.length, 0)
})

test('unfinishedAttempt: only attempts without a usable answer', () => {
  assert.ok(R.unfinishedAttempt({kind: 'judge', outcome: 'incomplete'}))
  assert.ok(R.unfinishedAttempt({kind: 'judge', outcome: 'rejected', rewriteOutcome: 'unjudged'}))
  assert.ok(R.unfinishedAttempt({kind: 'rewrite', outcome: 'unjudged'}))
  assert.ok(!R.unfinishedAttempt({kind: 'rewrite', outcome: 'accepted'}))
  assert.ok(!R.unfinishedAttempt({kind: 'rewrite', outcome: 'dropped'}))
  assert.ok(!R.unfinishedAttempt({kind: 'judge', outcome: 'accepted'}))
})
