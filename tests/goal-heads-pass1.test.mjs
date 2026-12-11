// Heads of form and pass 1 (docs/results/2026-12-11-heads-and-pass1): goals produced under another head word than
// form.md gives, and clauses pass 1 folded into another. Each case reads captured brainVSS syntax (no syntax model), with
// the noun-kind head and the linking-role scorer off, and checks the switch off and on.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createGoalSession} from '../lib/goal-session.mjs'
import {validateSyntax} from '../lib/syntax.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'

for (const k of Object.keys(process.env)) if (k.startsWith('SOP_GOAL_')) delete process.env[k]
process.env.SOP_GOAL_NOUNKIND = 'off'
process.env.SOP_GOAL_LINKSCORE = 'off'

const CASES = {
  "Have the story start from the perspective of Steven.": `@x0 syntax.clause form=imperative verb="Have"
@x1 syntax.nominal dependent="the" head="story"
@x3 syntax.clause form=nonfinite verb="start" subject=$x1
@x4 syntax.relation marker="from" from=$x3 to=$x5
@x5 syntax.nominal dependent="the" head="perspective"
@x6 syntax.relation marker="of" from=$x5 to=$x7
@x7 syntax.nominal head="Steven"
@x2 syntax.relation from=$x0 to=$x3`,
  "Have fun learning Spanish.": `@x0 syntax.clause form=imperative verb="Have" complement=$x1
@x1 syntax.nominal dependent="fun" dependent="learning" head="Spanish"`,
  "The letter of advice needs to examine key regulatory considerations.": `@x0 syntax.nominal dependent="The" head="letter"
@x1 syntax.relation marker="of" from=$x0 to=$x2
@x2 syntax.nominal head="advice"
@x3 syntax.clause form=declarative verb="needs" subject=$x0
@x4 syntax.relation marker="to" from=$x3 to=$x5
@x5 syntax.clause form=nonfinite verb="examine" complement=$x6
@x6 syntax.nominal dependent="key" dependent="regulatory" head="considerations"`,
  "I need to buy a new phone.": `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="need" subject=$x0
@x2 syntax.relation marker="to" from=$x1 to=$x3
@x3 syntax.clause form=nonfinite verb="buy" complement=$x4
@x4 syntax.nominal dependent="a" dependent="new" head="phone"`,
  "Is it possible to run Python on Android?": `@x0 syntax.clause form=interrogative verb="Is" modifier="possible" subject=$x1
@x1 syntax.nominal head="it"
@x2 syntax.relation marker="to" from=$x0 to=$x3
@x3 syntax.clause form=nonfinite verb="run" complement=$x4
@x4 syntax.nominal head="Python"
@x5 syntax.relation marker="on" from=$x3 to=$x6
@x6 syntax.nominal head="Android"`,
  "How many cans would be needed to feed 30 people?": `@x0 syntax.nominal dependent="How" dependent="many" head="cans"
@x1 syntax.clause form=interrogative auxiliary="would" auxiliary="be" verb="needed" subject=$x0
@x2 syntax.relation marker="to" from=$x1 to=$x3
@x3 syntax.clause form=nonfinite verb="feed" complement=$x4
@x4 syntax.nominal dependent="30" head="people"`,
  "what is cors error?": `@x0 syntax.nominal head="what"
@x1 syntax.clause form=interrogative verb="is" complement=$x0 subject=$x2
@x2 syntax.nominal dependent="cors" head="error"`,
  "What is the capital of Australia?": `@x0 syntax.nominal head="What"
@x1 syntax.clause form=interrogative verb="is" complement=$x0 subject=$x2
@x2 syntax.nominal dependent="the" head="capital"
@x3 syntax.relation marker="of" from=$x2 to=$x4
@x4 syntax.nominal head="Australia"`,
  "What are some good seasonings for breakfast potatoes?": `@x0 syntax.nominal head="What"
@x1 syntax.clause form=interrogative verb="are" complement=$x0 subject=$x2
@x2 syntax.nominal dependent="some" dependent="good" head="seasonings"
@x3 syntax.relation marker="for" from=$x2 to=$x4
@x4 syntax.nominal dependent="breakfast" head="potatoes"`,
  "Are there any weird Christmas traditions?": `@x0 syntax.clause form=interrogative verb="Are" subject=$x1 complement=$x2
@x1 syntax.nominal head="there"
@x2 syntax.nominal dependent="any" dependent="weird" dependent="Christmas" head="traditions"`,
  "How many days are there in February?": `@x0 syntax.nominal dependent="How" dependent="many" head="days"
@x1 syntax.clause form=interrogative verb="are" complement=$x0 subject=$x2
@x2 syntax.nominal head="there"
@x3 syntax.relation marker="in" from=$x1 to=$x4
@x4 syntax.nominal head="February"`,
  "what bothers me is these accusations and i feel like they are made up": `@x0 syntax.nominal head="what"
@x1 syntax.clause form=interrogative verb="bothers" subject=$x2
@x2 syntax.nominal head="me"
@x4 syntax.clause form=declarative verb="is" subject=$x0 complement=$x5
@x5 syntax.nominal dependent="these" head="accusations"
@x6 syntax.coordination conjunction="and" conjunct=$x4 conjunct=$x8
@x7 syntax.nominal head="i"
@x8 syntax.clause form=declarative verb="feel" subject=$x7
@x9 syntax.relation marker="like" from=$x8 to=$x11
@x10 syntax.nominal head="they"
@x11 syntax.clause form=declarative auxiliary="are" verb="made" modifier="up" subject=$x10
@x3 syntax.relation from=$x1 to=$x6`,
}

async function read(input, switches = {}) {
  const old = Object.fromEntries(Object.keys(switches).map(k => [k, process.env[k]]))
  Object.assign(process.env, switches)
  try {
    assert.equal(validateSyntax(input, CASES[input]).valid, true, input + ': invalid fixture syntax')
    const reader = {async propose(text) { return text === input ? {candidates: [{sop: CASES[input]}]} : {candidates: [], error: 'no fixture'} }}
    const session = await createGoalSession({strategy: goalRules, reader})
    const response = await session.send({role: 'request', text: input})
    await session.close()
    return response.goals.map(g => g.sop)
  } finally { for (const [k, v] of Object.entries(old)) if (v === undefined) delete process.env[k]; else process.env[k] = v }
}
const both = async (input, name) => [await read(input, {['SOP_GOAL_' + name.toUpperCase()]: 'off'}), await read(input, {['SOP_GOAL_' + name.toUpperCase()]: 'on'})]

test('causehave: the causative "have" of a request is dropped; the clause inside is the request (case 7)', async () => {
  const [off, on] = await both('Have the story start from the perspective of Steven.', 'causehave')
  assert.match(off[0], /^@g1 \S+ concept="have"/u)
  assert.match(on[0], /^@g1 semantic-goal\.(task|constraint) concept="start" agent=\$q1/u)
  const [, fun] = await both('Have fun learning Spanish.', 'causehave')
  assert.match(fun[0], /concept="have"/u, 'no clause with a subject of its own: no wrapper')
})

test('semimodal: "needs to" of a thing, "it is possible to"; the user\'s own need and a passive stay', async () => {
  const [off, on] = await both('The letter of advice needs to examine key regulatory considerations.', 'semimodal')
  assert.match(off[0], /concept="need"/u)
  assert.match(on[0], /concept="examine" tense=present modality=necessity agent=\$q1/u)
  const [, possible] = await both('Is it possible to run Python on Android?', 'semimodal')
  assert.match(possible[0], /^@g1 semantic-goal\.query concept="run" tense=present modality=possibility polarity=asked theme="Python"/u)
  assert.doesNotMatch(possible[0], /agent=/u, 'the announcing "it" is no doer')
  const [, own] = await both('I need to buy a new phone.', 'semimodal')
  assert.match(own[0], /desire concept="need" agent=user/u)
  const [, passive] = await both('How many cans would be needed to feed 30 people?', 'semimodal')
  assert.match(passive[0], /concept="need"/u)
})

test('whatis: "what is X" with no definite word asks what X is: topic, no head word (case 1)', async () => {
  const [off, on] = await both('what is cors error?', 'whatis')
  assert.match(off[0], /concept="error"/u)
  assert.match(on.join('\n'), /^@g1 semantic-goal\.query topic=\$q1\n@q1 semantic-goal\.query concept="error" property="cors"$/u)
  const [, capital] = await both('What is the capital of Australia?', 'whatis')
  assert.match(capital[0], /^@g1 semantic-goal\.query concept="capital" possessor="Australia"$/u, 'found by its description')
  const [, some] = await both('What are some good seasonings for breakfast potatoes?', 'whatis')
  assert.doesNotMatch(some[0], /^@g1 semantic-goal\.query topic=/u, 'instances asked, not a definition')
})

test('existbe: "there is/are X" is concept="be" with X as theme; a thing asked stays the goal (case 27)', async () => {
  const [off, on] = await both('Are there any weird Christmas traditions?', 'existbe')
  assert.match(off[0], /^@g1 semantic-goal\.query concept="tradition"/u)
  assert.match(on[0], /^@g1 semantic-goal\.query concept="be" tense=present polarity=asked theme=\$q1\n@q1 semantic-goal\.query concept="tradition"/u)
  const [, days] = await both('How many days are there in February?', 'existbe')
  assert.match(days[0], /^@g1 semantic-goal\.query concept="day" quantity=asked /u)
})

test('coordsplit: a clause with its own subject joined by "and" to an argument clause is a statement of its own', async () => {
  const input = 'what bothers me is these accusations and i feel like they are made up'
  const [off, on] = await both(input, 'coordsplit')
  assert.equal(off.length, 1)
  assert.match(off[0], /concept="bother".*theme=\$i1.*@i1 semantic-goal\.info concept="feel"/su)
  assert.equal(on.length, 2)
  assert.match(on[0], /concept="bother"/u)
  assert.doesNotMatch(on[0], /concept="feel"/u)
  assert.match(on[1], /^@g1 \S+ concept="feel" tense=present agent=user/u)
})
