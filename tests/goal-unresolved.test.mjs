// Unresolved things (owner, 2026-12-07; docs/semantic-goal/form.md, "Unresolved things"): what the text does not
// identify is a query wire with the criteria the text gives, never the pronoun word; "be" is written as the verb of a
// statement with only a place or a time; the unseen reply is concept="reply"; "how much" with no noun asks the amount.
// Syntax circuits as brainVSS writes them.
import test from 'node:test'
import assert from 'node:assert/strict'
import {stubReader} from './fixtures/semantic-goal/seed.mjs'
import {createGoalSession} from '../lib/goal-session.mjs'
import {checkComplete} from '../lib/semantic-goal.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'

const SYNTAX = new Map([
  ['How much is it?', `@x0 syntax.clause form=interrogative modifier="How" modifier="much" verb="is" subject=$x1
@x1 syntax.nominal head="it"`],
  ['Can you fix it?', `@x0 syntax.clause form=interrogative auxiliary="Can" verb="fix" subject=$x1 complement=$x2
@x1 syntax.nominal head="you"
@x2 syntax.nominal head="it"`],
  ['The keys are on the table.', `@x0 syntax.nominal dependent="The" head="keys"
@x1 syntax.clause form=declarative verb="are" subject=$x0
@x2 syntax.relation marker="on" from=$x1 to=$x3
@x3 syntax.nominal dependent="the" head="table"`],
  ['She said it was broken.', `@x0 syntax.nominal head="She"
@x1 syntax.clause form=declarative verb="said" subject=$x0
@x2 syntax.nominal head="it"
@x4 syntax.clause form=declarative auxiliary="was" verb="broken" subject=$x2
@x3 syntax.relation from=$x1 to=$x4`],
  ['They told me to wait.', `@x0 syntax.nominal head="They"
@x1 syntax.clause form=declarative verb="told" subject=$x0 complement=$x2
@x2 syntax.nominal head="me"
@x3 syntax.relation marker="to" from=$x1 to=$x4
@x4 syntax.clause form=nonfinite verb="wait"`],
  ['Write a poem about the sea.', `@x0 syntax.clause form=imperative verb="Write" complement=$x1
@x1 syntax.nominal dependent="a" head="poem"
@x2 syntax.relation marker="about" from=$x1 to=$x3
@x3 syntax.nominal dependent="the" head="sea"`],
  ['Thanks, that is great.', `@x0 syntax.clause form=declarative discourse="Thanks" verb="is" modifier="great" subject=$x1
@x1 syntax.nominal head="that"`],
  ['Can you explain this?', `@x0 syntax.clause form=interrogative auxiliary="Can" verb="explain" subject=$x1 complement=$x2
@x1 syntax.nominal head="you"
@x2 syntax.nominal head="this"`],
  ['How much will Geoff spend on sneakers?', `@x0 syntax.clause form=interrogative modifier="How" modifier="much" auxiliary="will" verb="spend" subject=$x1
@x1 syntax.nominal head="Geoff"
@x2 syntax.relation marker="on" from=$x0 to=$x3
@x3 syntax.nominal head="sneakers"`],
  ['Where is the meeting?', `@x0 syntax.clause form=interrogative modifier="Where" verb="is" subject=$x1
@x1 syntax.nominal dependent="the" head="meeting"`],
  ['I sold them their car.', `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="sold" subject=$x0 complement=$x2 complement=$x3
@x2 syntax.nominal head="them"
@x3 syntax.nominal dependent="their" head="car"`],
  ['I want the red one.', `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="want" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="the" dependent="red" head="one"`]
])

async function goalsOf(text, context = []) {
  const session = await createGoalSession({strategy: goalRules, reader: stubReader(SYNTAX)})
  for (const message of context) await session.send({role: 'request', text: message})
  const {goals} = await session.send({role: 'request', text})
  return goals.map(g => g.sop)
}
const complete = sop => assert.deepEqual(checkComplete(sop), [], sop)

test('an undecided "it" is a query with its criteria, never the word', async () => {
  const [fix] = await goalsOf('Can you fix it?')
  assert.match(fix, /concept="fix" [^\n]*theme=\$(\w+)\n@\1 semantic-goal\.query quantity=1 animacy=nonhuman$/u)
  assert.doesNotMatch(fix, /concept="it"/u)
  complete(fix)
})

test('person pronouns give animacy and gender; "they" its number only; a reported speaker is a query too', async () => {
  const [said] = await goalsOf('She said it was broken.')
  assert.match(said, /speaker=\$(\w+)[\s\S]*@\1 semantic-goal\.query quantity=1 animacy=human gender=female/u)
  assert.match(said, /theme=\$(\w+)[\s\S]*@\1 semantic-goal\.query quantity=1 animacy=nonhuman/u)
  const [told] = await goalsOf('They told me to wait.')
  assert.match(told, /agent=\$(\w+)[\s\S]*@\1 semantic-goal\.query quantity=several$/mu)
  const [sold] = await goalsOf('I sold them their car.')
  assert.match(sold, /possessor=\$(\w+)[\s\S]*@\1 semantic-goal\.query quantity=several$/mu)
  for (const sop of [said, told, sold]) assert.doesNotMatch(sop, /concept="(?:she|it|they|them|their)"/u)
})

test('"the red one" with nothing before: its number and what is said of it, not the word "one"', async () => {
  const goals = (await goalsOf('I want the red one.')).join('\n')
  assert.match(goals, /property="red" quantity=1/u)
  assert.doesNotMatch(goals, /concept="one"/u)
})

test('"be" with only a place is written as the verb', async () => {
  const [keys] = await goalsOf('The keys are on the table.')
  assert.match(keys, /^@g1 semantic-goal\.info concept="be" tense=present agent=\$\w+ location=\$\w+/u)
  complete(keys)
  const [meeting] = await goalsOf('Where is the meeting?')
  assert.match(meeting, /^@g1 semantic-goal\.query concept="be" tense=present agent=\$\w+ location=asked/u)
})

test('the unseen reply: concept="reply" possessor=assistant, both inferred (settled case 24)', async () => {
  const goals = await goalsOf('Thanks, that is great.', ['Write a poem about the sea.'])
  for (const sop of goals) {
    assert.match(sop, /@\w+ semantic-goal\.query concept="reply" possessor=assistant inferred=concept inferred=possessor/u)
    complete(sop)
  }
  const [explain] = await goalsOf('Can you explain this?', ['Write a poem about the sea.'])
  assert.match(explain, /theme=\$(\w+)\n@\1 semantic-goal\.query concept="reply" possessor=assistant/u)
})

test('"how much" with no noun asks the amount; the measured thing is its possessor', async () => {
  const [it] = await goalsOf('How much is it?')
  assert.match(it, /^@g1 semantic-goal\.query concept="amount" quantity=asked possessor=\$(\w+)\n@\1 semantic-goal\.query quantity=1 animacy=nonhuman$/u)
  complete(it)
  const [spend] = await goalsOf('How much will Geoff spend on sneakers?')
  assert.match(spend, /concept="spend" [^\n]*theme=\$(\w+)[\s\S]*@\1 semantic-goal\.query concept="amount" quantity=asked/u)
})

test('checkComplete: a criteria query is complete; an empty wire, "asked" alone and a kept pronoun are not', () => {
  assert.deepEqual(checkComplete('@g1 semantic-goal.task concept="fix" agent=assistant theme=$q1\n@q1 semantic-goal.query quantity=1 animacy=nonhuman'), [])
  const gaps = sop => checkComplete(sop).map(f => f.gap)
  assert.deepEqual(gaps('@g1 semantic-goal.task concept="fix" agent=assistant theme=$q1\n@q1 semantic-goal.query'), ['fragment'])
  assert.deepEqual(gaps('@g1 semantic-goal.query concept="spend" tense=future agent="Geoff" theme=$q1\n@q1 semantic-goal.query quantity=asked'), ['fragment'])
  assert.deepEqual(gaps('@g1 semantic-goal.task concept="fix" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="it"'), ['undecided-reference'])
  assert.deepEqual(gaps('@g1 semantic-goal.info concept="buy" tense=past agent=user theme=$i1\n@i1 semantic-goal.info quantity=some'), ['fragment'])
})
