import test from 'node:test'
import assert from 'node:assert/strict'
import {revise, quoted, named} from './probe-repair.mjs'
import {specificNames as N} from './probe-specific.mjs'
import {taggedName} from './name-context.mjs'

const policy = Object.fromEntries(
  [N.fullGreeting, N.greeting, N.city, taggedName, named].map((name) => [
    name,
    {
      active: true,
      winner: name === N.fullGreeting ? 'first verb / discourse' : name === N.greeting ? 'discourse' : 'dependent + head'
    }
  ])
)
policy[quoted] = {active: false, winner: 'one head span'}
test('a private vocative nominal and greeting fragment can join the imperative', () => {
  const text = 'Hi assistant, call the assistant.'
  const sop = `@g syntax.clause form=fragment discourse="Hi" complement=$n
@n syntax.nominal head="assistant"
@c syntax.clause form=imperative verb="call" complement=$m
@m syntax.nominal dependent="the" head="assistant"`
  const result = revise(text, sop, new Map(), policy)
  assert.equal(result.edits.length, 1)
  assert.match(result.sop, /discourse="Hi" discourse="assistant"/u)
  assert.match(result.sop, /head="assistant"/u)
  assert.deepEqual(revise(text, result.sop, new Map(), policy).edits, [])
})
test('a vocative carrying an external reference is retained for review', () => {
  const text = 'Hi assistant, call.'
  const sop = `@g syntax.clause form=fragment discourse="Hi" complement=$n
@n syntax.nominal head="assistant"
@c syntax.clause form=imperative verb="call" subject=$n`
  const result = revise(text, sop, new Map(), policy)
  assert.equal(result.sop, sop)
  assert.equal(result.retained.length, 1)
})
test('an explicit quoted name keeps the quote-specific training convention', () => {
  const text = 'Name "New York".'
  const sop = `@c syntax.clause form=imperative verb="Name" complement=$n
@n syntax.nominal head="New York"`
  assert.equal(revise(text, sop, new Map(), policy).sop, sop)
})
test('a place name splits inside the existing nominal and retains its endpoint', () => {
  const text = 'Go to San Jose.'
  const sop = `@c syntax.clause form=imperative verb="Go"
@r syntax.relation from=$c marker="to" to=$n
@n syntax.nominal head="San Jose"`
  const result = revise(text, sop, new Map(), policy)
  assert.equal(result.sop, sop.replace('head="San Jose"', 'dependent="San" head="Jose"'))
})
