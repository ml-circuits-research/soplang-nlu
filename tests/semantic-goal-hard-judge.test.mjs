// The workflow sg-goal.md: a goal the judge still rejects after the repair rounds goes once to the hard-case judge
// (virtual model judge-strong); each repair asks the virtual model writer with the judge's cause; the row ends in the
// store phase (onStore) once.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, rmSync, symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fakePworker, judgeLine} from './fixtures/fake-pworker.mjs'

const scratch = mkdtempSync(join(tmpdir(), 'sg-hard-'))
const REAL_LOCAL = resolve(process.env.SOP_NLU_LOCAL_DATA || join(import.meta.dirname, '..', '..', 'local-data', 'soplang-nlu'))
mkdirSync(join(scratch, 'local'), {recursive: true}); symlinkSync(join(REAL_LOCAL, 'lexicon'), join(scratch, 'local', 'lexicon'))
process.env.SOP_NLU_LOCAL_DATA = join(scratch, 'local')
process.env.SEMANTIC_GOAL_JUDGED = join(scratch, 'verdicts'); mkdirSync(process.env.SEMANTIC_GOAL_JUDGED)
test.after(() => rmSync(scratch, {recursive: true, force: true}))

const INPUT = 'Tell me about cats.'
const ORIG = '@g1 semantic-goal.task concept="tell" agent=assistant theme=$q1 recipient=user\n@q1 semantic-goal.query concept="dog"'
const RW = '@g1 semantic-goal.task concept="tell" agent=assistant theme=$q1 recipient=user\n@q1 semantic-goal.query concept="cat" quantity=several'
const fake = await fakePworker(({model, prompt}) => model === 'writer' ? {content: JSON.stringify({1: RW}), upstream: 'devin-flash'}
  : model === 'judge-strong' ? {content: judgeLine(prompt), upstream: 'copilot-strong-kimi'}
  : {content: judgeLine(prompt, (goal, id) => id === 'q1' ? 'missing' : null), upstream: 'devin-swe2'})
test.after(() => fake.close())
const {Flow} = await import('./benchmark/semantic-goal/flow/engine.mjs')

test('two repair rounds on writer, then the hard-case judge once; stored once', async () => {
  const stored = []
  const flow = new Flow({run: '2026-12-08-hard-test', source: 'test', dryRun: true, cloud: true, rounds: 2, rewriteIncomplete: false, onStore: it => stored.push(it)})
  try { await flow.runRows([{context: '', input: INPUT, rejected: [{sop: ORIG, cause: 'q1: role «cats» the thing asked about is cats'}]}]) } finally { await flow.close() }
  assert.deepEqual(fake.seen.map(s => s.model), ['writer', 'judge', 'writer', 'judge', 'writer', 'judge', 'judge-strong'])
  assert.match(fake.seen[2].prompt, /fix only wire q1: the judge found it wrong: missing/u)
  assert.equal(stored.length, 1)
  const g = stored[0].goals[0]
  assert.equal(g.acceptedRound, 'hard')
  assert.deepEqual(g.rounds.map(r => [r.round, r.verdict, r.judge]), [[0, 'rejected', 'devin-swe2'], [1, 'rejected', 'devin-swe2'], [2, 'rejected', 'devin-swe2'], ['hard', 'accepted', 'copilot-strong-kimi']])
  assert.equal(flow.counts.fixes.goals.hardAccepted, 1)
  assert.equal(flow.client.tracker.calls['judge-strong copilot-strong-kimi'], 1)
})
