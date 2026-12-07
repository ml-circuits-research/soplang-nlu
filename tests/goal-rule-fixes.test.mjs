// The rule fixes after the first official semantic-goal run (docs/results/2026-12-07-semantic-goal-official-s544599748):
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
  assert.match(ideas, /concept="idea" quantity=several purpose=\$[it]\d/u)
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

test('fix 4: a list label opening a sentence is cut off as a heading; what follows "such as:", "e.g.", "i.e." is an example attachment', async () => {
  const {piecesOf} = await import('../strategies/goal-rules/index.mjs')
  assert.deepEqual(piecesOf('a) What is the capital of France?\nb) Why is the sky blue?').map(p => [p.text, !!p.heading]),
    [['a)', true], ['What is the capital of France?', false], ['b)', true], ['Why is the sky blue?', false]])
  const bullets = piecesOf('Use markdown bullet points such as:\n* This is point 1')
  assert.deepEqual(bullets.at(-1), {text: '* This is point 1', attachment: true, cue: 'colon'})
  const ie = piecesOf('Italicize at least 2 sections, i.e. *italic text section*. Do not use commas.')
  assert.deepEqual(ie.map(p => p.attachment ? 'attachment' : p.text), ['Italicize at least 2 sections, i.e.', 'attachment', 'Do not use commas.'])
})

test('fix 5: a short exclamation whose word is no verb ("Wow!") is a reaction, not a task; "Stop!" stays a request', async () => {
  // The readings brainVSS gives these pieces (an imperative clause of one word).
  const syntax = new Map([['Wow!', '@x0 syntax.clause form=imperative verb="Wow"'], ['Stop!', '@x0 syntax.clause form=imperative verb="Stop"']])
  const session = await createGoalSession({strategy: goalRules, reader: stubReader(syntax)})
  const {goals} = await session.send({role: 'request', text: 'Wow! Stop!'})
  assert.match(goals[0].sop, /^@g1 semantic-goal\.expressive concept="wow"/iu)
  assert.doesNotMatch(goals[0].sop, /agent=/u)
  assert.match(goals[1].sop, /^@g1 semantic-goal\.task concept="stop" agent=assistant/u)
})

test('fix 6: a limit in the main request stays a task; a limit in a later request is a constraint', async () => {
  const [song, rhymes] = await goalsOf('limitInMain')
  assert.match(song, /^@g1 semantic-goal\.task concept="write"/u)
  assert.match(song, /maximum=10/u)
  assert.match(rhymes, /^@g1 semantic-goal\.constraint concept="use"/u)
})
