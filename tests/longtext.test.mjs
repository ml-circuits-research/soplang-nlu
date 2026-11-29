// Safe cuts of a circuit (tests/benchmark/syntax/longtext/gold-cuts.mjs): hand-written cases.
import test from 'node:test'
import assert from 'node:assert/strict'
import {goldCuts, concatCircuits, subCircuit, circuitWires} from './benchmark/syntax/longtext/gold-cuts.mjs'
import {validateSyntax, coreOf} from '../lib/syntax.mjs'

const two = {
  text: 'Move the box to the left. Then make it red.',
  sop: [
    '@c1 syntax.clause form=imperative verb="Move" complement=$n1',
    '@n1 syntax.nominal dependent="the" head="box"',
    '@r1 syntax.relation marker="to" from=$c1 to=$n2',
    '@n2 syntax.nominal dependent="the" head="left"',
    '@c2 syntax.clause form=imperative modifier="Then" verb="make" complement=$n3 complement=$n4',
    '@n3 syntax.nominal head="it"',
    '@n4 syntax.nominal head="red"'
  ].join('\n')
}

test('two sentences: safe only after "left."', () => {
  assert.equal(validateSyntax(two.text, two.sop).valid, true)
  const g = goldCuts(two.text, two.sop)
  assert.equal(g.valid, true)
  assert.equal(g.n, 10)
  assert.deepEqual(g.safe, [6])
  assert.deepEqual(g.unsafe, [1, 2, 3, 4, 5, 7, 8, 9])
  const at = c => g.cuts.find(x => x.at === c)
  assert.ok(at(2).kinds.includes('own words'))          // "the | box" splits the nominal
  assert.deepEqual(at(3).kinds, ['relation'])           // "box | to": the relation from "Move" to "the left"
  assert.deepEqual(at(1).kinds, ['relation', 'other'])  // "Move | the box": the complement and the relation point right
})

const list = {
  text: 'Move the box, the circle and the star to the left.',
  sop: [
    '@c1 syntax.clause form=imperative verb="Move" complement=$k1',
    '@k1 syntax.coordination conjunct=$n1 conjunct=$n2 conjunct=$n3 conjunction="and"',
    '@n1 syntax.nominal dependent="the" head="box"',
    '@n2 syntax.nominal dependent="the" head="circle"',
    '@n3 syntax.nominal dependent="the" head="star"',
    '@r1 syntax.relation marker="to" from=$c1 to=$n4',
    '@n4 syntax.nominal dependent="the" head="left"'
  ].join('\n')
}

test('a list: unsafe after "circle", by the coordination', () => {
  const g = goldCuts(list.text, list.sop)
  assert.equal(g.valid, true)
  assert.deepEqual(g.safe, [])
  const afterCircle = g.cuts.find(x => x.at === 5)
  assert.equal(afterCircle.safe, false)
  assert.ok(afterCircle.kinds.includes('coordination'))
  assert.ok(afterCircle.kinds.includes('relation'))       // the relation from "Move" to "the left" spans it too
})

const ellipsis = {
  text: 'Paint the box red. The circle too.',
  sop: [
    '@c1 syntax.clause form=imperative verb="Paint" complement=$n1 complement=$n2',
    '@n1 syntax.nominal dependent="the" head="box"',
    '@n2 syntax.nominal head="red"',
    '@c2 syntax.clause form=fragment ellipsis=$c1 subject=$n3 modifier="too"',
    '@n3 syntax.nominal dependent="The" head="circle"'
  ].join('\n')
}

test('an ellipsis across the sentence end is a pointer', () => {
  assert.equal(validateSyntax(ellipsis.text, ellipsis.sop).valid, true)
  const g = goldCuts(ellipsis.text, ellipsis.sop)
  assert.deepEqual(g.safe, [])
  const end = g.cuts.find(x => x.at === 4)
  assert.deepEqual(end.kinds, ['pointer'])
})

test('a wire held twice: the later holder points back', () => {
  const text = 'Find the box that is red.'
  const sop = [
    '@c1 syntax.clause form=imperative verb="Find" complement=$n1',
    '@n1 syntax.nominal dependent="the" head="box"',
    '@r1 syntax.relation marker="that" from=$n1 to=$c2',
    '@c2 syntax.clause form=declarative verb="is" subject=$n1 complement=$n2',
    '@n2 syntax.nominal head="red"'
  ].join('\n')
  const m = circuitWires(text, sop)
  assert.equal(m.valid, true)
  assert.equal(m.wires.find(w => w.id === 'c2').refs.find(r => r.key === 'subject').kind, 'pointer')
  assert.equal(m.wires.find(w => w.id === 'c1').refs[0].kind, 'other')
})

test('concatenation keeps the order, renames ids, and the junction is safe', () => {
  const a = {text: 'Move the box to the left.', sop: two.sop.split('\n').slice(0, 4).join('\n')}
  const b = {text: 'Then make it red.', sop: two.sop.split('\n').slice(4).join('\n')}
  const sop = concatCircuits([a, b])
  assert.equal(sop.split('\n')[0].startsWith('@w1 syntax.clause'), true)
  assert.equal(validateSyntax(two.text, sop).valid, true)
  assert.equal(coreOf(two.text, sop), coreOf(two.text, two.sop))
  assert.deepEqual(goldCuts(two.text, sop).safe, [6])
  // the sub-circuit of the second sentence is its own circuit
  const sub = subCircuit(two.text, sop, 6, 10)
  assert.equal(coreOf(b.text, sub), coreOf(b.text, b.sop))
  assert.equal(subCircuit(two.text, sop, 3, 10), null)
})

test('repeated words: the concatenated circuit aligns each part to its own occurrences', () => {
  const m = {text: 'Move the box.', sop: '@c1 syntax.clause form=imperative verb="Move" complement=$n1\n@n1 syntax.nominal dependent="the" head="box"'}
  const text = 'Move the box. Move the box.'
  const sop = concatCircuits([m, m])
  assert.equal(validateSyntax(text, sop).valid, true)
  assert.deepEqual(goldCuts(text, sop).safe, [3])
})
