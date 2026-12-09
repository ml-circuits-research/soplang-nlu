// Round 3 of the rule fixes (2026-12-07): one test per fix, on invented texts with their syntax circuits written here
// (the form brainVSS writes). Each fix is a general rule over roles, function words and the form of the circuit; none
// names a content word.
import test from 'node:test'
import assert from 'node:assert/strict'
import {stubReader} from './fixtures/semantic-goal/seed.mjs'
import {createGoalSession} from '../lib/goal-session.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'

const SYNTAX = new Map([
  ['Three-year-old Mia is building a sand castle.', `@x0 syntax.nominal dependent="Three" dependent="year" dependent="old" head="Mia"
@x1 syntax.clause form=declarative auxiliary="is" verb="building" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="a" dependent="sand" head="castle"`],
  ['Her older brother helps her.', `@x0 syntax.nominal dependent="Her" dependent="older" head="brother"
@x1 syntax.clause form=declarative verb="helps" subject=$x0 complement=$x2
@x2 syntax.nominal head="her"`],
  ['The box sat on the shelf.', `@x0 syntax.nominal dependent="The" head="box"
@x1 syntax.clause form=declarative verb="sat" subject=$x0
@x2 syntax.relation marker="on" from=$x1 to=$x3
@x3 syntax.nominal dependent="the" head="shelf"`],
  ['Her hand reached for it.', `@x0 syntax.nominal dependent="Her" head="hand"
@x1 syntax.clause form=declarative verb="reached" subject=$x0
@x2 syntax.relation marker="for" from=$x1 to=$x3
@x3 syntax.nominal head="it"`],
  ['Anna came in.', `@x0 syntax.nominal head="Anna"
@x1 syntax.clause form=declarative verb="came" particle="in" subject=$x0`],
  ['She smiled at her.', `@x0 syntax.nominal head="She"
@x1 syntax.clause form=declarative verb="smiled" subject=$x0
@x2 syntax.relation marker="at" from=$x1 to=$x3
@x3 syntax.nominal head="her"`],
  ['The tyre has a hole.', `@x0 syntax.nominal dependent="The" head="tyre"
@x1 syntax.clause form=declarative verb="has" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="a" head="hole"`],
  ['It is flat.', `@x0 syntax.nominal head="It"
@x1 syntax.clause form=declarative verb="is" subject=$x0 complement=$x2
@x2 syntax.nominal head="flat"`],
  ['I would push the bike and not ride it.', `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative auxiliary="would" verb="push" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="the" head="bike"
@x3 syntax.coordination conjunction="and" conjunct=$x1 conjunct=$x4
@x4 syntax.clause form=nonfinite negation="not" verb="ride" complement=$x5
@x5 syntax.nominal head="it"`],
  ['The meeting starts at 10:30 am.', `@x0 syntax.nominal dependent="The" head="meeting"
@x1 syntax.clause form=declarative verb="starts" subject=$x0
@x2 syntax.relation marker="at" from=$x1 to=$x3
@x3 syntax.nominal dependent="10:30" head="am"`],
  ['The band played in the 90s.', `@x0 syntax.nominal dependent="The" head="band"
@x1 syntax.clause form=declarative verb="played" subject=$x0
@x2 syntax.relation marker="in" from=$x1 to=$x3
@x3 syntax.nominal dependent="the" head="90s"`],
  ['My job is very stressful.', `@x0 syntax.nominal dependent="My" head="job"
@x1 syntax.clause form=declarative verb="is" modifier="very" modifier="stressful" subject=$x0`],
  ['Write a very short poem.', `@x0 syntax.clause form=imperative verb="Write" complement=$x1
@x1 syntax.nominal dependent="a" dependent="very" dependent="short" head="poem"`],
  ['This is too technical.', `@x0 syntax.nominal head="This"
@x1 syntax.clause form=declarative verb="is" modifier="too" modifier="technical" subject=$x0`],
  ['You can restart the router.', `@x0 syntax.nominal head="You"
@x1 syntax.clause form=declarative auxiliary="can" verb="restart" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="the" head="router"`],
  ['Thank you very much.', `@x0 syntax.clause form=fragment discourse="Thank" discourse="you" modifier="very" modifier="much"`],
  ['We met at the station.', `@x0 syntax.nominal head="We"
@x1 syntax.clause form=declarative verb="met" subject=$x0
@x2 syntax.relation marker="at" from=$x1 to=$x3
@x3 syntax.nominal dependent="the" head="station"`]
])

async function goalsOf(text, syntax = SYNTAX) {
  const session = await createGoalSession({strategy: goalRules, reader: stubReader(syntax)})
  const {goals} = await session.send({role: 'request', text})
  return goals.map(g => g.sop)
}

test('round 3, fix 1c: a name stays one thing whatever number stands before it ("Three-year-old Mia" ... "her")', async () => {
  const goals = (await goalsOf('Three-year-old Mia is building a sand castle. Her older brother helps her.')).join('\n')
  assert.match(goals, /concept="brother" [^\n]*possessor=\$(\w+)[\s\S]*@\1 semantic-goal\.\w+ name="Mia"/u)
  assert.doesNotMatch(goals, /possessor=\$\w+\n@\w+ semantic-goal\.\w+ concept="castle"/u)
})

test('round 3, fix 1a: a person pronoun bound to a thing for want of a person does not make it a person', async () => {
  // "Her hand": no person before it, so "her" takes the box (a weak binding); the box stays a thing that "it" can take.
  const goals = (await goalsOf('The box sat on the shelf. Her hand reached for it.')).join('\n')
  // the role of "for" is the linking-role scorer's choice (beneficiary, purpose, ...); the binding is what is tested
  assert.match(goals, /concept="reach" [^\n]*(?:beneficiary|purpose|theme)=\$(\w+)[\s\S]*@\1 semantic-goal\.\w+ concept="box"/u)
})

test('round 3, fix 1d: a thing taken up by "it" is not taken by "she"; she takes no thing in another role', async () => {
  const goals = (await goalsOf('The box sat on the shelf. Her hand reached for it. She smiled at her.')).join('\n')
  assert.doesNotMatch(goals, /concept="smile" [^\n]*agent=\$(\w+)[\s\S]*@\1 semantic-goal\.\w+ concept="box"/u)
})

test('round 3, fix 1b: a chain from an earlier sentence does not override a fitting thing of the pronoun\'s own sentence', async () => {
  const goals = (await goalsOf('The tyre has a hole. It is flat. I would push the bike and not ride it.')).join('\n')
  assert.match(goals, /concept="ride" [^\n]*theme=\$(\w+)[\s\S]*@\1 semantic-goal\.\w+ concept="bike"/u)
})

test('round 3, fix 3a: a clock time or a decade after "at" or "in" is a time, a place stays a place', async () => {
  const [meeting] = await goalsOf('The meeting starts at 10:30 am.')
  assert.match(meeting, /concept="start" [^\n]*time=/u)
  assert.doesNotMatch(meeting, /location=/u)
  const [band] = await goalsOf('The band played in the 90s.')
  assert.match(band, /time=/u)
  assert.doesNotMatch(band, /location=/u)
  const [station] = await goalsOf('We met at the station.')
  assert.match(station, /location=/u)
})

test('round 3, fix 3b: a degree word gives the degree of the describing word (settled case 22)', async () => {
  const [job] = await goalsOf('My job is very stressful.')
  assert.match(job, /concept="stressful" [^\n]*degree=high/u)
  const [poem] = await goalsOf('Write a very short poem.')
  assert.match(poem, /concept="poem" property=\$(\w+)[\s\S]*@\1 semantic-goal\.info concept="short" degree=high/u)
  const [tech] = await goalsOf('This is too technical.')
  assert.match(tech, /concept="technical" [^\n]*degree=excess/u)
  assert.doesNotMatch(tech, /focus=addition/u)
})

test('round 3, fix 2a: thanks after a reply the session holds is about the reply as a whole, not its last goal', async () => {
  const session = await createGoalSession({strategy: goalRules, reader: stubReader(SYNTAX)})
  await session.send({role: 'response', text: 'You can restart the router.'})
  const {goals} = await session.send({role: 'request', text: 'Thank you very much.'})
  const all = goals.map(g => g.sop).join('\n')
  assert.doesNotMatch(all, /concept="restart"/u)
})
