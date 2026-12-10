import assert from 'node:assert/strict'
import test from 'node:test'
import * as browser from './dist/soplang-nlu.mjs'
import * as node from '../lib/index.mjs'
import {seedRows, stubReader} from '../tests/fixtures/semantic-goal/seed.mjs'

test('bundled semantic-goal rules and checker match Node on the seed circuits', async () => {
  const before = process.env.SOP_GOAL_NOUNKIND
  process.env.SOP_GOAL_NOUNKIND = 'off'
  try {
    for (const {context, input, goals} of seedRows()) {
      const reference = await node.goalsOf({context, input, strategy: node.goalRules, reader: stubReader()})
      const portable = await browser.goalsOf({context, input, strategy: browser.goalRules, reader: stubReader()})
      assert.deepEqual(portable, reference, input)
      assert.deepEqual(browser.validateGoals({context, input, goals}), node.validateGoals({context, input, goals}), input)
    }
  } finally {
    if (before === undefined) delete process.env.SOP_GOAL_NOUNKIND
    else process.env.SOP_GOAL_NOUNKIND = before
  }
})
