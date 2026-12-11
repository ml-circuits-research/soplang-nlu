// The session rules of goal-rules (step 3) on small invented sessions (tests/fixtures/semantic-goal/sessions.mjs, with
// spaCy syntax read once into session-syntax.sop): the entity registry, an answer, a correction, an agreement, a
// continuation, what is carried forward, and the "Ok, …" before a request.
import test from 'node:test'
import assert from 'node:assert/strict'
import {sessions, sessionSyntax} from './fixtures/semantic-goal/sessions.mjs'
import {stubReader} from './fixtures/semantic-goal/seed.mjs'
import {createGoalSession} from '../lib/goal-session.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'

const reader = stubReader(sessionSyntax())
async function run(name) {
  const session = await createGoalSession({strategy: goalRules, reader})
  let goals = []
  for (const m of sessions[name]) ({goals} = await session.send(m))
  return {goals: goals.map(g => g.sop), session}
}

test('registry: one entity per thing across turns, a person of a gender learned from "she"', async () => {
  const {session} = await run('registry')
  const sister = session.entities().find(e => e.words.includes('sister'))
  assert.equal(sister.person, 'person'); assert.equal(sister.gender, 'female'); assert.equal(sister.turn, 0)
  assert.ok(sister.mentions.length >= 3, 'said in turn 1, taken up by "she" twice')
  assert.ok(session.entities().every(e => /^e\d+$/u.test(e.id)))
})

test('answer: a short turn after a question of the response points at that question; "no" to a yes-or-no question', async () => {
  const day = (await run('answer')).goals[0]
  // askedtime (2026-12-11): "Which day …?" has time=asked, so the answer takes the time role (form.md, `answer`:
  // "Which day?" … "Tuesday": time="Tuesday"); with the switch off the reply is the day itself and the answer a name
  assert.match(day, /^@g1 semantic-goal\.answer (?:time="Tuesday" topic=\$g2\n@g2 semantic-goal\.query concept="want".*time=(?:asked|\$q1)|name="Tuesday" topic=\$g2\n@g2 semantic-goal\.query concept="day")/u)
  const no = (await run('answerYes')).goals[0]
  assert.match(no, /^@g1 semantic-goal\.answer polarity=negative topic=\$g2\n@g2 semantic-goal\.query concept="want".*polarity=asked/u)
})

test('response: its "you" is the user and its "I" the assistant', async () => {
  const {goals} = await run('agreement')
  assert.match(goals[0], /^@g1 semantic-goal\.agreement /u)
  assert.match(goals[0], /@g2 semantic-goal\.query concept="look".*speaker=assistant agent=assistant/u)
})

test('correction: the new value takes the role of the old one; the goal corrected is shown as it was said', async () => {
  const {goals, session} = await run('correction')
  const c = goals.find(g => g.startsWith('@g1 semantic-goal.correction'))
  // "on Monday": time since the linking-role scorer (2026-12-09; before, the first role of "on", location)
  assert.match(c, /^@g1 semantic-goal\.correction time="Tuesday" topic=\$g2\n@g2 semantic-goal\.query concept="book".*time="Monday"/u)
  const book = session.memory.goals.find(g => g.node.concept === 'book')
  assert.ok(book.node.slots.some(([k, v]) => k === 'time' && (v.node?.names ?? []).includes('Tuesday')), 'memory holds the new value')
})

test('continuation: "And for tomorrow?" and "And a red one." re-use the last request, changing only what is said', async () => {
  assert.equal((await run('continuation')).goals[0], '@g1 semantic-goal.query concept="weather" location="Paris" time="tomorrow"')
  assert.equal((await run('continuationPlain')).goals[0], '@g1 semantic-goal.task concept="draw" agent=assistant theme=$t1\n@t1 semantic-goal.task concept="car" property="red"')
})

test('carried forward: profile and preference stand in the given of a later request', async () => {
  const [g] = (await run('carried')).goals
  assert.match(g, /given=\$g2 given=\$g3/u)
  assert.match(g, /@g2 semantic-goal\.profile concept="vegetarian"/u)
  assert.match(g, /@g3 semantic-goal\.preference concept="prefer"/u)
})

test('a rule written as a command after the main request is a constraint, in the given of the request', async () => {
  const {goals} = await run('formatRule')
  assert.match(goals[0], /^@g1 semantic-goal\.task concept="write".*given=\$g2 given=\$g3/u)
  assert.match(goals[2], /^@g1 semantic-goal\.constraint concept="write" agent=assistant theme=\$c1/u)
})

test('"Ok, …" before a request: the request is the goal, the acknowledgement its own wire linked by given', async () => {
  const {goals} = await run('okRequest')
  assert.equal(goals.length, 1)
  assert.match(goals[0], /^@g1 semantic-goal\.query concept="last".*given=\$k1\n@k1 semantic-goal\.acknowledgement concept="ok" topic=\$q1\n@q1 semantic-goal\.query concept="reply" possessor=assistant inferred=concept inferred=possessor$/u)
})
