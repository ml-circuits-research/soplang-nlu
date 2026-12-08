// The workflow sg-goal.md with the cloud batching of flow/engine.mjs (about 10 rows per model call): 12 rows to judge go
// in a call of 10 and a call of 2; a row the model leaves out of a batched answer goes back alone; every row gets its verdict.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, rmSync, symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fakePworker, judgeLine} from './fixtures/fake-pworker.mjs'

const scratch = mkdtempSync(join(tmpdir(), 'sg-batching-'))
const REAL_LOCAL = resolve(process.env.SOP_NLU_LOCAL_DATA || join(import.meta.dirname, '..', '..', 'local-data', 'soplang-nlu'))
mkdirSync(join(scratch, 'local'), {recursive: true}); symlinkSync(join(REAL_LOCAL, 'lexicon'), join(scratch, 'local', 'lexicon'))
process.env.SOP_NLU_LOCAL_DATA = join(scratch, 'local')
process.env.SEMANTIC_GOAL_JUDGED = join(scratch, 'verdicts'); mkdirSync(process.env.SEMANTIC_GOAL_JUDGED)
test.after(() => rmSync(scratch, {recursive: true, force: true}))

const G = '@g1 semantic-goal.query topic=$q1\n@q1 semantic-goal.query concept="cat"'
const rows = Array.from({length: 12}, (_, i) => ({context: '', input: `Tell me about cats, question ${i + 1}.`, goals: [G]}))
let left = false
const fake = await fakePworker(({prompt, batched}) => {
  // the first batched call leaves out question 3
  if (!left && batched && /question 3\./u.test(prompt)) { left = true; return {content: null} }
  return {content: judgeLine(prompt), upstream: 'devin-swe2'}
})
test.after(() => fake.close())
const {Flow} = await import('./benchmark/semantic-goal/flow/engine.mjs')

test('cloud batching: 10 rows per call, a missing row asked alone, every row judged', async () => {
  const flow = new Flow({run: '2026-12-08-batching-test', source: 'test', dryRun: true, cloud: true, size: 10, rewriteIncomplete: false})
  try { await flow.runRows(rows) } finally { await flow.close() }
  assert.ok(fake.seen.every(s => s.model === 'judge'))
  assert.equal(flow.counts.judged.accepted, 12)
  assert.equal(flow.answers.filter(r => r.verdict === 'accepted').length, 12)
  assert.ok(left)
  // 12 items answered in batches, plus question 3 asked again alone (the batch did not fail)
  assert.equal(fake.seen.filter(s => /question 3\./u.test(s.prompt)).length, 2)
  assert.equal(fake.seen.filter(s => s.batched).length, 12)
  assert.deepEqual(fake.requests, [10, 2, 1])
  assert.equal(flow.counts.failed, 0)
})
