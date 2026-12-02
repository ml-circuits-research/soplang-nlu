import test from 'node:test'
import assert from 'node:assert/strict'
import {alignedWires} from '../lib.mjs'
import {candidates} from './patterns.mjs'
import {indexGraph, representation} from './representations.mjs'
import {repair} from './repair.mjs'

function measure(text, sop, name, to) {
  const g = indexGraph(alignedWires(text, sop))
  const hits = candidates(text, g.words)
    .filter(h => h.name === name)
    .map(h => ({...h, form: representation(g, h, text)}))
  return repair(text, sop, g, hits, {[name]: {votes: 3, forms: {[to]: {votes: 2}, other: {votes: 1}}}})
}
test('a repeated time keeps both occurrences and both relation endpoints', () => {
  const text = 'At 7 am and at 7 pm.'
  const sop = `@c syntax.clause form=fragment
@r syntax.relation from=$c marker="At" to=$n
@n syntax.nominal head="7 am"
@s syntax.relation from=$c marker="at" to=$m
@m syntax.nominal head="7" dependent="pm"
@k syntax.coordination conjunct=$r conjunction="and" conjunct=$s`
  const name = 'bare hour + am/pm nominal',
    to = 'dependent + head on one nominal'
  const changed = measure(text, sop, name, to)
  assert.equal(changed.edits.length, 2)
  assert.match(changed.sop, /@n syntax.nominal dependent="7" head="am"/u)
  assert.match(changed.sop, /@m syntax.nominal dependent="7" head="pm"/u)
  assert.equal(measure(text, changed.sop, name, to), null)
})
test('the complete let construction preserves the scope of the coordinated complement', () => {
  const text = "Let's go ahead and do it."
  const sop = `@c syntax.clause form=imperative verb="Let" complement=$p
@p syntax.nominal head="'s"
@g syntax.clause form=nonfinite verb="go" modifier="ahead"
@k syntax.coordination conjunct=$c conjunction="and" conjunct=$d
@d syntax.clause form=imperative verb="do" complement=$it
@it syntax.nominal head="it"
@r syntax.relation from=$c to=$g`
  const changed = measure(text, sop, 'let’s go ahead and verb', 'imperative / nonfinite / nonfinite (coordinated)')
  assert.match(changed.sop, /@k syntax.coordination conjunct=\$g conjunction="and" conjunct=\$d/u)
  assert.match(changed.sop, /@r syntax.relation from=\$c to=\$k/u)
  assert.match(changed.sop, /@d syntax.clause form=nonfinite verb="do" complement=\$it/u)
})
