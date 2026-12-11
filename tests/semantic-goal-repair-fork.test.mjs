// The repair step of sg-goal.md as a fork/join: one child per wrong wire, each asking the virtual model writer to fix
// only its wire; the join merges each child's wire into the rewrite; the merged rewrite is judged again.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, rmSync, symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {fakePworker, judgeLine} from './fixtures/fake-pworker.mjs'

const scratch = mkdtempSync(join(tmpdir(), 'sg-fork-'))
const REAL_LOCAL = resolve(process.env.SOP_NLU_LOCAL_DATA || join(import.meta.dirname, '..', '..', 'local-data', 'soplang-nlu'))
mkdirSync(join(scratch, 'local'), {recursive: true}); symlinkSync(join(REAL_LOCAL, 'lexicon'), join(scratch, 'local', 'lexicon'))
process.env.SOP_NLU_LOCAL_DATA = join(scratch, 'local')
process.env.SEMANTIC_GOAL_JUDGED = join(scratch, 'verdicts'); mkdirSync(process.env.SEMANTIC_GOAL_JUDGED)
test.after(() => rmSync(scratch, {recursive: true, force: true}))

const INPUT = 'Compare cats and dogs.'
const G = '@g1 semantic-goal.task concept="compare" agent=assistant theme=$q1 theme=$q2'
const ORIG = `${G}\n@q1 semantic-goal.query concept="cow"\n@q2 semantic-goal.query concept="pig"`
const FIRST = `${G}\n@q1 semantic-goal.query concept="cat"\n@q2 semantic-goal.query concept="dog"`
const BOTH = `${G}\n@q1 semantic-goal.query concept="cat" quantity=several\n@q2 semantic-goal.query concept="dog" quantity=several`
let first = true
const fake = await fakePworker(({model, prompt}) => {
  if (model === 'writer' && first) { first = false; return {content: JSON.stringify({1: FIRST}), upstream: 'devin-flash'} }
  if (model === 'writer') {
    // a child: fixes its own wire, and (wrongly) touches the other one too; the join keeps only its own wire
    const w = /fix only wire (\w+)/u.exec(prompt)[1]
    const fixed = w === 'q1' ? `${G}\n@q1 semantic-goal.query concept="cat" quantity=several\n@q2 semantic-goal.query concept="WRONG"` : `${G}\n@q1 semantic-goal.query concept="WRONG"\n@q2 semantic-goal.query concept="dog" quantity=several`
    return {content: JSON.stringify({1: fixed}), upstream: w === 'q1' ? 'devin-flash' : 'copilot'}
  }
  return {content: judgeLine(prompt, (goal, id) => /^q/u.test(id) && !new RegExp(`@${id} [^\\n]*quantity=several`, 'u').test(goal) ? 'missing' : null), upstream: 'devin-swe2'}
})
test.after(() => fake.close())
const {Flow} = await import('./benchmark/semantic-goal/flow/engine.mjs')

test('repair fork: one child per wrong wire, merged, judged again and accepted', async () => {
  const stored = []
  const flow = new Flow({run: '2026-12-08-fork-test', source: 'test', dryRun: true, cloud: true, rounds: 2, rewriteIncomplete: false, onStore: it => stored.push(it)})
  try { await flow.runRows([{context: '', input: INPUT, rejected: [{sop: ORIG, cause: 'q1: role «cats»'}]}]) } finally { await flow.close() }
  assert.deepEqual(fake.seen.map(s => s.model), ['writer', 'judge', 'writer', 'writer', 'judge'])
  assert.ok(fake.seen.filter(s => s.model === 'writer').slice(1).every(s => s.batched), 'the two children share one batched call')
  const g = stored[0].goals[0]
  assert.equal(g.acceptedRound, 1)
  assert.equal(g.rounds.at(-1).rewrite, BOTH)
  // one batched call answers both children, and a call has ONE upstream header: the engine of the first answered child
  // (the fake keeps the first item's upstream), whatever order the children are sent in
  const firstWire = /fix only wire (\w+)/u.exec(fake.seen.filter(s => s.model === 'writer')[1].prompt)[1]
  assert.equal(g.rounds.at(-1).writer, firstWire === 'q1' ? 'devin-flash' : 'copilot')
})
