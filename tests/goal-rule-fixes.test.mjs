// The rule fixes after the first official semantic-goal run (eval-results/2026-12-07-semantic-goal-official-s544599748):
// one test per fix, on small invented sessions (tests/fixtures/semantic-goal/sessions.mjs, spaCy syntax in
// session-syntax.sop). Each fix is a general rule over function words, common verbs and layout.
import test from 'node:test'
import assert from 'node:assert/strict'
import {sessions, sessionSyntax} from './fixtures/semantic-goal/sessions.mjs'
import {stubReader} from './fixtures/semantic-goal/seed.mjs'
import {createGoalSession} from '../lib/goal-session.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'

const reader = stubReader(sessionSyntax())
async function goalsOf(name) {
  const session = await createGoalSession({strategy: goalRules, reader})
  let goals = []
  for (const m of sessions[name]) ({goals} = await session.send(m))
  return goals.map(g => g.sop)
}

test('fix 1: a connective ("however") and "for instance" become nothing; "rarely" is a frequency', async () => {
  const [visit, skip] = await goalsOf('connectives')
  assert.match(visit, /^@g1 semantic-goal\.info concept="visit" .*frequency="rarely"/u)
  assert.doesNotMatch(visit, /however/u)
  assert.doesNotMatch(skip, /instance|beneficiary/u)
})

test('fix 2: "for" + a clause is a purpose, "on" + a clause a topic, "some of X" the whole, "with" on a thing a property', async () => {
  const [ideas, some, report] = await goalsOf('linking')
  assert.match(ideas, /concept="idea" quantity=several purpose=\$t2/u)
  assert.match(some, /@t1 semantic-goal\.task quantity=some whole=\$q1/u)
  assert.match(report, /concept="report" topic=\$\w+/u)
  assert.match(report, /concept="person" property=\$\w+/u)
})

test('fix 3: inner wires take the type of the action that holds them: a past clause inside a request is info, the things of a condition are info', async () => {
  const [poem, apples] = await goalsOf('innerTypes')
  assert.match(poem, /semantic-goal\.info concept="meet" tense=past/u)
  assert.match(apples, /condition=\$q3/u)
  assert.match(apples, /semantic-goal\.info concept="apple" quantity=20/u)
})
