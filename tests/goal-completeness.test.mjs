// Complete wires (owner, 2026-12-07; docs/semantic-goal/form.md, "Complete wires"; docs/reference/namespaces.md, "Complete wires"):
// the core keys content=, head= and argument=, the checker of the goal layer (checkComplete), and the goal rules that
// fill a missing doer, object or noun from the context (strategies/goal-rules/fill.mjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import {checkCircuit, checkSchema, loadSchema} from '../lib/schema.mjs'
import {checkComplete, checkForm} from '../lib/semantic-goal.mjs'
import {stubReader} from './fixtures/semantic-goal/seed.mjs'
import {createGoalSession} from '../lib/goal-session.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'

const TOY = `@toy core.module name=toy version=1 exports=event
@toy.event core.type of=toy.event closed=true content=word content=name
@toy.event.word core.slot of=toy.event key=word kind=string head=true
@toy.event.name core.slot of=toy.event key=name kind=string
@toy.event.doer core.slot of=toy.event key=doer kind=string argument=subject
@toy.event.thing core.slot of=toy.event key=thing kind=string argument=object
@toy.event.size core.slot of=toy.event key=size kind=integer`

test('core: content=, head= and argument= are schema keys, and content= names keys of the type', () => {
  assert.deepEqual(checkSchema(TOY), [])
  const bad = TOY.replace('content=word content=name', 'content=word content=colour')
  assert.deepEqual(checkSchema(bad).map(f => f.code), ['unknown-content'])
})

test('core: complete wires are checked only when asked (backward compatible), with the needs the layer gives', () => {
  const schema = loadSchema(TOY)
  const sop = '@a toy.event size=3\n@b toy.event word="send" doer="Ana"\n@c toy.event word="send" thing="box"'
  assert.deepEqual(checkCircuit(sop, schema), [])
  const needs = (wire, {head}) => head === 'send' ? ['subject', 'object'] : []
  const found = checkCircuit(sop, schema, {complete: true, needs}).map(f => [f.code, f.wire, f.key ?? null])
  assert.deepEqual(found, [['missing-content', 'a', null], ['missing-argument', 'b', 'object'], ['missing-argument', 'c', 'subject']])
})

test('goal layer: a fragment, a missing doer, a missing object and an undecided reference are incomplete', () => {
  const gaps = sop => checkComplete(sop).map(f => f.gap)
  assert.deepEqual(gaps('@g1 semantic-goal.task concept="write" agent=assistant theme="poem"'), [])
  assert.deepEqual(gaps('@g1 semantic-goal.task concept="write" theme="poem"'), ['missing-doer'])
  // send needs an object in every frame of the valency table; write does not.
  assert.deepEqual(gaps('@g1 semantic-goal.task concept="send" agent=assistant'), ['missing-object'])
  assert.deepEqual(gaps('@g1 semantic-goal.info concept="buy" tense=past agent="Kim" theme=$i1\n@i1 semantic-goal.info quantity=some'), ['fragment'])
  assert.deepEqual(gaps('@g1 semantic-goal.info concept="live" tense=present agent=$q1\n@q1 semantic-goal.query concept="she"'), ['undecided-reference'])
  // A passive or a state is said of its theme; a relative clause has its gap filled by the thing it describes.
  assert.deepEqual(gaps('@g1 semantic-goal.info concept="select" tense=past theme="data"'), [])
  assert.deepEqual(gaps('@g1 semantic-goal.info concept="slow" tense=present theme=$q1\n@q1 semantic-goal.query concept="laptop" possessor=user'), [])
  assert.deepEqual(gaps('@g1 semantic-goal.query concept="book" property=$q1\n@q1 semantic-goal.query concept="write" tense=past agent="Tolkien"'), [])
  // Dialogue acts need no verb; "one of the actors" holds its whole.
  assert.deepEqual(gaps('@g1 semantic-goal.agreement topic=$q1\n@q1 semantic-goal.query possessor=assistant concept="offer"'), [])
  assert.deepEqual(gaps('@g1 semantic-goal.query concept="call" tense=past agent=$q1 theme=user\n@q1 semantic-goal.query quantity=1 whole=$q2\n@q2 semantic-goal.query concept="actor" quantity=several'), [])
  // identity=asked (form.md, case 31): the asked noun is a query wire with its word, complete and a valid form
  const asked = '@g1 semantic-goal.query concept="publish" tense=past theme="hobbit" time=$q1\n@q1 semantic-goal.query concept="year" identity=asked'
  assert.deepEqual(gaps(asked), [])
  assert.deepEqual(checkForm(asked), [])
  assert.notDeepEqual(checkForm(asked.replace('identity=asked', 'identity=user')), [])
  // The form check is unchanged: a fragment is still a valid circuit there.
  assert.deepEqual(checkForm('@g1 semantic-goal.info concept="buy" tense=past agent="Kim" theme=$i1\n@i1 semantic-goal.info quantity=some'), [])
})

const SYNTAX = new Map([
  ['He buys a sandwich to eat now.', `@x0 syntax.nominal head="He"
@x1 syntax.clause form=declarative verb="buys" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="a" head="sandwich"
@x3 syntax.relation marker="to" from=$x2 to=$x4
@x4 syntax.clause form=nonfinite verb="eat" modifier="now"`],
  ['The class plans to take a trip.', `@x0 syntax.nominal dependent="The" head="class"
@x1 syntax.clause form=declarative verb="plans" subject=$x0
@x2 syntax.relation marker="to" from=$x1 to=$x3
@x3 syntax.clause form=nonfinite verb="take" complement=$x4
@x4 syntax.nominal dependent="a" head="trip"`],
  ['They have 60 pages each.', `@x0 syntax.nominal head="They"
@x1 syntax.clause form=declarative verb="have" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="60" head="pages"
@x4 syntax.nominal head="each"
@x3 syntax.relation from=$x2 to=$x4`],
  ['Bart buys 10 notepads.', `@x0 syntax.nominal head="Bart"
@x1 syntax.clause form=declarative verb="buys" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="10" head="notepads"`],
  ['Clementine baked 72 cookies.', `@x0 syntax.nominal head="Clementine"
@x1 syntax.clause form=declarative verb="baked" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="72" head="cookies"`],
  ['Jake ate some.', `@x0 syntax.nominal head="Jake"
@x1 syntax.clause form=declarative verb="ate" subject=$x0 complement=$x2
@x2 syntax.nominal head="some"`],
])
async function goalsOf(text) {
  const session = await createGoalSession({strategy: goalRules, reader: stubReader(SYNTAX)})
  const {goals} = await session.send({role: 'request', text})
  return goals.map(g => g.sop).join('\n')
}

test('fill 1: a clause with no finite verb takes the doer of the action above it, through the things between', async () => {
  const sandwich = await goalsOf('He buys a sandwich to eat now.')
  assert.match(sandwich, /concept="eat" [^\n]*agent=/u)
  // Said or inferred: the doer was inferred, so the wire names it.
  assert.match(sandwich, /concept="eat" [^\n]*agent=\$\w+[^\n]* inferred=agent$/mu)
  assert.deepEqual(checkForm('@g1 semantic-goal.info concept="eat" agent=user inferred=time').map(f => f.code), ['inferred-key-absent'])
  const trip = await goalsOf('The class plans to take a trip.')
  const id = /concept="take" [^\n]*agent=\$(\w+)/u.exec(trip)?.[1]
  assert.match(trip, new RegExp(`@${id} semantic-goal\\.\\w+ concept="class"`, 'u'))
})

test('fill 3: "each" after a counted thing is a rate per doer, not a fragment (settled case 4)', async () => {
  const goals = await goalsOf('Bart buys 10 notepads. They have 60 pages each.')
  assert.match(goals, /concept="page" [^\n]*quantity=60 [^\n]*rate=/u)
  assert.ok(goals.split('\n').every(line => !/^@\w+ semantic-goal\.\w+ quantity=all$/u.test(line)), goals)
})

test('fill 4: a quantity with no noun takes the noun of the latest counted thing of the turn (noun ellipsis)', async () => {
  const goals = await goalsOf('Clementine baked 72 cookies. Jake ate some.')
  assert.match(goals, /concept="eat" [^\n]*theme=\$(\w+)[\s\S]*concept="cookie" quantity=some/u)
})
