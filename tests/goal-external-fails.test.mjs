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
  // 2026-12-11 (group extfail2)
  askedtime: ['c-ask-year-insitu', 'c-ask-day-fronted'],
  ordergiven: ['discourse-before-brainvss', 'discourse-after-rvss', 'c-order-which-first'],
  // 2026-12-11, third batch (group extfail3)
  phrasaltime: ['c-phrasal-time-clause', 'c-phrasal-time-until', 'c-order-did-last'],
  sofar: ['c-scope-so-far', 'c-scope-so-far-fronted', 'c-scope-so-far-asked', 'dialogue-workspace-inspection-3-brainvss'],
  fragsearch: ['nq-358', 'nq-3188', 'nq-3489', 'nq-3490'],
  // 2026-12-11, owner decision (form.md case 31): the asked noun keeps its wire with identity=asked
  askedwire: ['convq-7072-t3', 'c-ask-released-year', 'c-ask-year-insitu', 'c-ask-year-fronted', 'c-ask-wire-city-moved', 'c-ask-wire-from-city', 'c-ask-wire-in-which-country', 'nq-562'],
  titleowner: ['mintaka-005ecb8d', 'c-title-owner-children', 'c-title-owner-teacher'],
}
for (const [name, ids] of Object.entries(PAIRS)) for (const id of ids) {
  test(`${name}: ${id} fails off, passes on`, async () => {
    // the other switches of the group on, so that each pair shows only its own switch
    process.env.SOP_GOAL_EXTFAIL = 'on'
    // askedtime reads the time class, which the noun kind process gives (off for the rest of this file)
    if (name === 'askedtime' || name === 'askedwire') process.env.SOP_GOAL_NOUNKIND = 'on'
    // validwires' cases nq-364 ("what us state") and nq-798 are also mended by pronounword and rootgap (on by default
    // since 2026-12-11): off here, so that the pair shows validwires alone
    const overlap = name === 'validwires' ? ['SOP_GOAL_PRONOUNWORD', 'SOP_GOAL_ROOTGAP'] : []
    for (const v of overlap) process.env[v] = 'off'
    try {
      assert.equal(await passes(id, name, false), false)
      assert.equal(await passes(id, name, true), true)
    } finally { delete process.env.SOP_GOAL_EXTFAIL; process.env.SOP_GOAL_NOUNKIND = 'off'; for (const v of overlap) delete process.env[v] }
  })
}

test('askedtime and ordergiven: the controls stay right with the switches on', async () => {
  process.env.SOP_GOAL_EXTFAIL2 = 'on'; process.env.SOP_GOAL_NOUNKIND = 'on'
  try { for (const id of ['c-ask-control-which-book', 'c-ask-control-color', 'c-ask-control-how-many-hours', 'c-ask-control-that-year', 'c-ask-control-year-kept', 'c-order-control-step', 'c-order-control-no-edge']) assert.equal(await passes(id, 'askedtime', true), true, id) }
  finally { delete process.env.SOP_GOAL_EXTFAIL2; process.env.SOP_GOAL_NOUNKIND = 'off' }
})

test('askedwire: the controls stay right with the switch on', async () => {
  process.env.SOP_GOAL_NOUNKIND = 'on'
  try { for (const id of ['c-ask-wire-bare-time', 'c-ask-wire-bare-place', 'c-ask-wire-how-many', 'c-ask-wire-definite-year', 'c-ask-control-which-book', 'c-ask-control-how-many-hours', 'c-ask-control-that-year']) assert.equal(await passes(id, 'askedwire', true), true, id) }
  finally { process.env.SOP_GOAL_NOUNKIND = 'off' }
})

test('phrasaltime, sofar, titleowner: the controls stay right with the switches on', async () => {
  process.env.SOP_GOAL_EXTFAIL3 = 'on'
  try { for (const id of ['c-phrasal-control-come-up-with', 'c-phrasal-control-run-out-of', 'c-scope-control-so-far-from', 'c-scope-control-so-far-away', 'c-title-control-owner-name', 'c-title-control-owner-capital']) assert.equal(await passes(id, 'sofar', true), true, id) }
  finally { delete process.env.SOP_GOAL_EXTFAIL3 }
})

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
