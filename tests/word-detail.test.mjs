// Word detail beside the syntax (lib/word-detail.mjs): the kind of a grammar word, numbers and base forms, read
// from the installed lexicon. The sentences are written for this test (no gold or evaluation text).
import test from 'node:test'
import assert from 'node:assert/strict'
import {wordDetail, detailOf} from '../lib/word-detail.mjs'
import {parseCircuit} from '../lib/syntax.mjs'

test('grammar words carry their class; a content word carries none', () => {
  assert.equal(wordDetail('every').kind, 'quantity')
  assert.equal(wordDetail('All').kind, 'quantity')
  assert.equal(wordDetail('the').kind, 'article')
  assert.equal(wordDetail('these').kind, 'demonstrative')
  assert.equal(wordDetail('them').kind, 'pronoun')
  assert.equal(wordDetail('everything').kind, 'indefinite')
  assert.equal(wordDetail('except').kind, 'linking')
  assert.equal(wordDetail('lantern').kind, undefined)
})

test('number words and numerals', () => {
  assert.deepEqual(wordDetail('three').number, {value: 3, kind: 'cardinal'})
  assert.equal(wordDetail('12').number.value, 12)
  assert.equal(wordDetail('lantern').number, undefined)
})

test('a base form is given only for the slot that says what the word is used as', () => {
  assert.deepEqual(wordDetail('stays', 'verb'), {word: 'stays', base: 'stay', form: 'third', verified: true})
  assert.equal(wordDetail('removed', 'verb').base, 'remove')
  assert.equal(wordDetail('were', 'auxiliary').base, 'be')
  assert.deepEqual(wordDetail('circles', 'head'), {word: 'circles', base: 'circle', plural: true, verified: true})
  assert.equal(wordDetail('children', 'head').base, 'child')
  assert.equal(wordDetail('circles').base, undefined)
  assert.equal(wordDetail('circles', 'dependent').base, undefined)
  // A pronoun or a number at the head of a nominal is no noun to make singular.
  assert.equal(wordDetail('them', 'head').base, undefined)
  assert.equal(wordDetail('three', 'head').base, undefined)
})

test('every word of a circuit, and the circuit is left as it was', () => {
  const sop = '@c1 syntax.clause form=imperative verb="Turn" complement=$n1\n' +
    '@n1 syntax.nominal dependent="all" dependent="the" dependent="three" head="lanterns"\n' +
    '@r1 syntax.relation from=$c1 to=$n2 marker="into"\n@n2 syntax.nominal head="circles"'
  const wires = parseCircuit(sop), before = JSON.stringify(wires)
  const detail = detailOf(wires)
  assert.equal(JSON.stringify(wires), before)
  assert.deepEqual(detail.map(d => d.word), ['Turn', 'all', 'the', 'three', 'lanterns', 'into', 'circles'])
  assert.deepEqual(detailOf(sop), detail)
  const of = word => detail.find(d => d.word === word)
  assert.equal(of('Turn').base, 'turn')
  assert.deepEqual([of('all').kind, of('the').kind, of('three').number.value], ['quantity', 'article', 3])
  assert.deepEqual([of('circles').base, of('circles').plural, of('circles').wire, of('circles').key], ['circle', true, 'n2', 'head'])
  assert.equal(of('lanterns').base, 'lantern')
  // Refs and atoms are not words.
  assert.ok(!detail.some(d => d.word.startsWith('$') || d.word === 'imperative'))
})

test('a value of several words gives each word its place', () => {
  const detail = detailOf('@n1 syntax.nominal head="night market"')
  assert.deepEqual(detail.map(d => [d.word, d.at]), [['night', 0], ['market', 1]])
})
