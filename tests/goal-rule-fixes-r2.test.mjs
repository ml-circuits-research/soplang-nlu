// Round 2 of the rule fixes after the official semantic-goal runs (2026-12-07): one test per fix, on invented texts
// with their syntax circuits written here (the form brainVSS writes). Each fix is a general rule over roles, function
// words and the form of the circuit; none names a content word.
import test from 'node:test'
import assert from 'node:assert/strict'
import {stubReader} from './fixtures/semantic-goal/seed.mjs'
import {createGoalSession} from '../lib/goal-session.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'

const SYNTAX = new Map([
  ['Write a story about a red dragon for a young child.', `@c1 syntax.clause form=imperative verb="Write" complement=$n1
@n1 syntax.nominal dependent="a" head="story"
@r1 syntax.relation marker="about" from=$n1 to=$n2
@n2 syntax.nominal dependent="a" dependent="red" head="dragon"
@r2 syntax.relation marker="for" from=$c1 to=$n3
@n3 syntax.nominal dependent="a" dependent="young" head="child"`],
  ['What is a biosensor?', `@c1 syntax.clause form=interrogative verb="is" subject=$n1 complement=$n2
@n1 syntax.nominal head="What"
@n2 syntax.nominal dependent="a" head="biosensor"`],
  ['In which field is it used?', `@c1 syntax.clause form=interrogative auxiliary="is" verb="used" subject=$n1
@n1 syntax.nominal head="it"
@r1 syntax.relation marker="In" from=$c1 to=$n2
@n2 syntax.nominal dependent="which" head="field"`],
  ['I want to rent a small car.', `@c1 syntax.clause form=declarative verb="want" subject=$n1
@n1 syntax.nominal head="I"
@r1 syntax.relation marker="to" from=$c1 to=$c2
@c2 syntax.clause form=nonfinite verb="rent" complement=$n2
@n2 syntax.nominal dependent="a" dependent="small" head="car"`],
  ["I'll pick it up at 10:45.", `@c1 syntax.clause form=declarative auxiliary="'ll" verb="pick" particle="up" subject=$n1 complement=$n2
@n1 syntax.nominal head="I"
@n2 syntax.nominal head="it"
@r1 syntax.relation marker="at" from=$c1 to=$n3
@n3 syntax.nominal head="10:45"`],
  ['I need it until the 9th.', `@c1 syntax.clause form=declarative verb="need" subject=$n1 complement=$n2
@n1 syntax.nominal head="I"
@n2 syntax.nominal head="it"
@r1 syntax.relation marker="until" from=$c1 to=$n3
@n3 syntax.nominal dependent="the" head="9th"`],
  ['Carlos picks a dark chocolate.', `@x1 syntax.nominal head="Carlos"
@x2 syntax.clause form=declarative verb="picks" subject=$x1 complement=$x3
@x3 syntax.nominal dependent="a" dependent="dark" head="chocolate"`],
  ['What is the chance it will be a peanut cluster?', `@x4 syntax.nominal head="What"
@x5 syntax.clause form=interrogative verb="is" complement=$x4 subject=$x6
@x6 syntax.nominal dependent="the" head="chance"
@x7 syntax.nominal head="it"
@x9 syntax.clause form=declarative auxiliary="will" verb="be" subject=$x7 complement=$x10
@x10 syntax.nominal dependent="a" dependent="peanut" head="cluster"
@x8 syntax.relation from=$x6 to=$x9`],
  ['Sean played chess for an hour.', `@n1 syntax.nominal head="Sean"
@c1 syntax.clause form=declarative verb="played" subject=$n1 complement=$n2
@n2 syntax.nominal head="chess"
@r1 syntax.relation marker="for" from=$c1 to=$n3
@n3 syntax.nominal dependent="an" head="hour"`],
  ['Indira also played chess.', `@n1 syntax.nominal head="Indira"
@c1 syntax.clause form=declarative verb="played" modifier="also" subject=$n1 complement=$n2
@n2 syntax.nominal head="chess"`],
  ['Together they won a big prize.', `@n1 syntax.nominal head="they"
@c1 syntax.clause form=declarative verb="won" modifier="Together" subject=$n1 complement=$n2
@n2 syntax.nominal dependent="a" dependent="big" head="prize"`],
  ['I like jazz music.', `@n1 syntax.nominal head="I"
@c1 syntax.clause form=declarative verb="like" subject=$n1 complement=$n2
@n2 syntax.nominal dependent="jazz" head="music"`],
  ['I would like a green tea.', `@n1 syntax.nominal head="I"
@c1 syntax.clause form=declarative auxiliary="would" verb="like" subject=$n1 complement=$n2
@n2 syntax.nominal dependent="a" dependent="green" head="tea"`],
  ['She wanted a big dog like her dad.', `@n1 syntax.nominal head="She"
@c1 syntax.clause form=declarative verb="wanted" subject=$n1 complement=$n2
@n2 syntax.nominal dependent="a" dependent="big" head="dog"
@r1 syntax.relation marker="like" from=$c1 to=$n3
@n3 syntax.nominal dependent="her" head="dad"`],
  ['The old house burned down in 2007.', `@n1 syntax.nominal dependent="The" dependent="old" head="house"
@c1 syntax.clause form=declarative verb="burned" particle="down" subject=$n1
@r1 syntax.relation marker="in" from=$c1 to=$n2
@n2 syntax.nominal head="2007"`],
  ['Explain gravity pls.', `@c1 syntax.clause form=imperative verb="Explain" modifier="pls" complement=$n1
@n1 syntax.nominal head="gravity"`]
])

async function goalsOf(text, syntax = SYNTAX) {
  const session = await createGoalSession({strategy: goalRules, reader: stubReader(syntax)})
  const {goals} = await session.send({role: 'request', text})
  return goals.map(g => g.sop)
}

test('round 2, fix 1: in a task only what the work delivers is task; the things that describe it or fill other roles are info', async () => {
  const [story] = await goalsOf('Write a story about a red dragon for a young child.')
  assert.match(story, /semantic-goal\.task concept="story"/u)
  assert.match(story, /semantic-goal\.info concept="dragon" property="red"/u)
  assert.match(story, /semantic-goal\.info concept="child" property="young"/u)
})

test('round 2, fix 2: a personal pronoun never means a thing of its own clause (binding principle B)', async () => {
  const goals = await goalsOf('What is a biosensor? In which field is it used?')
  assert.match(goals[1], /concept="use" .*theme=\$g2/u)
  assert.match(goals[1], /@g2 semantic-goal\.query concept="biosensor"/u)
})

test('round 2, fix 3: a clock time or a date is no antecedent of "it"', async () => {
  const goals = (await goalsOf("I want to rent a small car. I'll pick it up at 10:45. I need it until the 9th.")).join('\n')
  assert.doesNotMatch(goals, /concept="10:45"|concept="9th" .*theme/u)
  // both "it" take the car, not the time said before them
  assert.match(goals, /semantic-goal\.intention concept="pick" [^\n]*theme=\$g2[^\n]*\n@g2 semantic-goal\.\w+ concept="car"/u)
  assert.match(goals, /^@g1 semantic-goal\.\w+ concept="car"[^\n]*\n@w1 semantic-goal\.desire concept="need" [^\n]*theme=\$g1/mu)
})

test('round 2, fix 4: a pronoun never means the thing its own clause hangs on ("the chance it will be …": not the chance)', async () => {
  const goals = (await goalsOf('Carlos picks a dark chocolate. What is the chance it will be a peanut cluster?')).join('\n')
  assert.match(goals, /concept="cluster" [^\n]*theme=\$(\w+)[\s\S]*@\1 semantic-goal\.\w+ concept="chocolate"/u)
})

test('round 2, fix 5: "they" may mean the two persons said in the two sentences before it', async () => {
  const goals = (await goalsOf('Sean played chess for an hour. Indira also played chess. Together they won a big prize.')).join('\n')
  assert.match(goals, /concept="win" [^\n]*agent="Sean" agent="Indira"/u)
})

test('round 2, fix 6: "pls" and "plz", spellings of "please", become nothing', async () => {
  const goals = await goalsOf('Explain gravity pls.')
  assert.equal(goals.length, 1)
  assert.match(goals[0], /^@g1 semantic-goal\.task concept="explain" agent=assistant theme="gravity"$/u)
})

test('round 2, fix 7: "like" is a wish only with the conditional: "I like jazz" is a preference, "I would like a tea" a request', async () => {
  const [jazz] = await goalsOf('I like jazz music.')
  assert.match(jazz, /^@g1 semantic-goal\.preference concept="like" tense=present agent=user/u)
  const tea = (await goalsOf('I would like a green tea.')).join('\n')
  assert.doesNotMatch(tea, /semantic-goal\.preference/u)
  assert.match(tea, /semantic-goal\.(task|query) concept="tea"/u)
})

test('round 2, fix 8: a pronoun chain stays on one thing, also outside the text ("She wanted … like her dad")', async () => {
  const [g] = await goalsOf('She wanted a big dog like her dad.')
  const she = /agent=\$(\w+)/u.exec(g)?.[1]
  assert.ok(she, g)
  assert.match(g, new RegExp(`concept="dad" possessor=\\$${she}`, 'u'))
})

test('round 2, fix 9: a year said alone after "in" or "on" is a time, not a place', async () => {
  const [g] = await goalsOf('The old house burned down in 2007.')
  assert.match(g, /time=2007/u)
  assert.doesNotMatch(g, /location=/u)
})
