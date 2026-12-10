// External fails of 2026-12-10 (docs/results/2026-12-10-external-fails): each switch of the extfail group
// (strategies/goal-rules/switches.mjs) as a minimal pair on cases of the suite (tests/benchmark/semantic-goal/
// external-fails/cases.jsonl, syntax as stored there): its checks fail with the switch off and pass with it on.
import test from 'node:test'
import assert from 'node:assert/strict'
import {loadCases, readCase} from './benchmark/semantic-goal/external-fails/read-case.mjs'
import {evaluate} from './benchmark/semantic-goal/external-fails/checks.mjs'
import {checkForm} from '../lib/semantic-goal.mjs'
import {inlineExpression, operationOf} from '../strategies/goal-rules/arith.mjs'

process.env.SOP_GOAL_NOUNKIND = 'off'
const cases = new Map(loadCases().map(c => [c.id, c]))
async function passes(id, name, on) {
  const key = 'SOP_GOAL_' + name.toUpperCase(), old = process.env[key]
  process.env[key] = on ? 'on' : 'off'
  try {
    const c = cases.get(id), {goals} = await readCase(c)
    return goals.length > 0 && goals.every(g => !checkForm(g).length) && evaluate(c.checks, goals).every(x => x.ok)
  } finally { if (old === undefined) delete process.env[key]; else process.env[key] = old }
}
const PAIRS = {
  arithop: ['operator-arithmetic-coordination-brainvss', 'operator-arithmetic-relation-rvss', 'operator-arithmetic-noun-rvss', 'convarith-turn1-brainvss', 'convarith-turn2-rvss', 'c-op-divided'],
  numargs: ['dialogue-calculations-and-context-1-brainvss', 'c-agg-average'],
  singular: ['atlas-brainvss', 'c-sing-alias'],
  whosubject: ['encyclopedia-0-brainvss', 'confirmed-source-anthem-brainvss'],
  validwires: ['nq-364', 'nq-798', 'nq-2694'],
  insitu: ['nq-562', 'nq-2725', 'passage-5-brainvss'],
  strandedend: ['nq-2213'],
  blank: ['nq-1550', 'c-q-blank'],
}
for (const [name, ids] of Object.entries(PAIRS)) for (const id of ids) {
  test(`${name}: ${id} fails off, passes on`, async () => {
    // the other switches of the group on, so that each pair shows only its own switch
    process.env.SOP_GOAL_EXTFAIL = 'on'
    try {
      assert.equal(await passes(id, name, false), false)
      assert.equal(await passes(id, name, true), true)
    } finally { delete process.env.SOP_GOAL_EXTFAIL }
  })
}

test('arithop: ordinary uses of operator words stay what they are', async () => {
  process.env.SOP_GOAL_EXTFAIL = 'on'
  try { for (const id of ['c-op-literal-frequency', 'c-op-literal-plusside', 'c-op-literal-times', 'c-op-literal-minus-degrees']) assert.equal(await passes(id, 'arithop', true), true, id) }
  finally { delete process.env.SOP_GOAL_EXTFAIL }
})

test('arith.mjs: inline expressions and operator words', () => {
  assert.deepEqual(inlineExpression('1  + 1'), {operation: 'add', operands: [1, 1]})
  assert.deepEqual(inlineExpression('10 / 2'), {operation: 'divide', operands: [10, 2]})
  assert.deepEqual(inlineExpression('5-3'), {operation: 'subtract', operands: [5, 3]})
  assert.equal(inlineExpression('2+3*4'), null)
  assert.equal(inlineExpression('12'), null)
  assert.equal(operationOf('times'), 'multiply')
  assert.equal(operationOf('and'), null)
})
