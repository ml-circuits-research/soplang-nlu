// Pronoun filters as demotions (2026-12-08, docs/results/2026-12-08-ref-filters): one test per change, on invented texts
// with their syntax circuits written here (the form brainVSS writes). No rule names a content word.
import test from 'node:test'
import assert from 'node:assert/strict'
import {stubReader} from './fixtures/semantic-goal/seed.mjs'
import {createGoalSession} from '../lib/goal-session.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'
import {nounBase} from '../lib/goal-words.mjs'

const SYNTAX = new Map([
  ['I wrote a eulogy for my 100 year old grandma.', `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="wrote" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="a" head="eulogy"
@x3 syntax.relation marker="for" from=$x1 to=$x4
@x4 syntax.nominal dependent="my" dependent="100" dependent="year" dependent="old" head="grandma"`],
  ['She liked birds.', `@x0 syntax.nominal head="She"
@x1 syntax.clause form=declarative verb="liked" subject=$x0 complement=$x2
@x2 syntax.nominal head="birds"`],
  ['Abraham Lincoln, he served as president.', `@x0 syntax.nominal dependent="Abraham" head="Lincoln"
@x1 syntax.nominal head="he"
@x2 syntax.relation from=$x1 to=$x0
@x3 syntax.clause form=declarative subject=$x1 verb="served"
@x4 syntax.relation from=$x3 to=$x5 marker="as"
@x5 syntax.nominal head="president"`],
  ['A busy restaurant counts the customers.', `@x0 syntax.nominal dependent="A" dependent="busy" head="restaurant"
@x1 syntax.clause form=declarative verb="counts" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="the" head="customer"`],
  ['They expect more on Saturday.', `@x0 syntax.nominal head="They"
@x1 syntax.clause form=declarative verb="expect" subject=$x0 complement=$x2
@x2 syntax.nominal head="more"
@x3 syntax.relation marker="on" from=$x1 to=$x4
@x4 syntax.nominal head="Saturday"`],
  ['I liked the week.', `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="liked" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="the" head="week"`],
])

async function read(text) {
  const session = await createGoalSession({strategy: goalRules, reader: stubReader(SYNTAX)})
  const {goals} = await session.send({role: 'request', text})
  return {goals: goals.map(g => g.sop).join('\n'), decisions: session.memory.decisions.filter(d => d.kind === 'reference')}
}

test('a number before another noun counts that noun: "my 100 year old grandma" is one person, "she" takes her', async () => {
  const {goals} = await read('I wrote a eulogy for my 100 year old grandma. She liked birds.')
  assert.match(goals, /concept="like" [^\n]*agent=\$(\w+)[\s\S]*@\1 semantic-goal\.\w+ concept="grandma"/u)
  assert.doesNotMatch(goals, /concept="grandma"[^\n]*quantity=100/u)
})

test('a compound of an irregular plural is plural ("gentlemen"), a word that only ends like one is not', () => {
  assert.deepEqual(nounBase('gentlemen'), {lemma: 'gentleman', plural: true, verified: true})
  assert.equal(nounBase('grandchildren').lemma, 'grandchild')
  assert.equal(nounBase('specimen').plural, false)
  assert.equal(nounBase('abdomen').plural, false)
})

test('a thing said with the pronoun with no linking word is what it means ("Abraham Lincoln, he served")', async () => {
  const {goals} = await read('Abraham Lincoln, he served as president.')
  assert.match(goals, /concept="serve" [^\n]*agent=\$(\w+)[\s\S]*@\1 semantic-goal\.\w+ name="Abraham" name="Lincoln"/u)
})

test('"they" may take a singular doer said of a kind or a group, never a singular thing in another role', async () => {
  const {goals} = await read('A busy restaurant counts the customers. They expect more on Saturday.')
  assert.match(goals, /concept="expect" [^\n]*agent=\$(\w+)[\s\S]*@\1 semantic-goal\.\w+ concept="restaurant"/u)
  const week = await read('I liked the week. They expect more on Saturday.')
  assert.doesNotMatch(week.goals, /concept="expect" [^\n]*agent=\$(\w+)[\s\S]*@\1 semantic-goal\.\w+ concept="week"/u)
  // the candidate is not removed in silence: the decision logs it with its reason
  assert.ok(week.decisions.some(d => (d.excluded ?? []).some(x => /^week \(number: singular for plural\)$/u.test(x))), JSON.stringify(week.decisions))
})
