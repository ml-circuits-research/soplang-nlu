// The Smatch-style overlap score of the semantic-goal benchmark (tests/benchmark/semantic-goal/overlap.mjs).
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {overlap, triplesOf} from './benchmark/semantic-goal/overlap.mjs'

const flight = '@g1 semantic-goal.query concept="find" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="flight" most="cheap" destination="Rome"'

test('a circuit against itself scores 1, whatever the wire names', () => {
  const renamed = '@x semantic-goal.query concept="find" agent=assistant theme=$y\n@y semantic-goal.query concept="flight" most="cheap" destination="Rome"'
  const s = overlap([renamed], [flight])
  assert.equal(s.f1, 1)
  assert.equal(s.matched, 8)   // 2 type triples, 5 attribute triples, 1 relation triple
})

test('the triples of a circuit: instance, attribute and relation triples', () => {
  const t = triplesOf([flight])
  assert.deepEqual(t.nodes, ['0:g1', '0:q1'])
  assert.deepEqual(t.rels, [['0:g1', 'theme', '0:q1']])
  assert.equal(t.attrs.get('0:q1').get('most="cheap"'), 1)
})

test('one wrong value and one missing key: precision and recall count triples', () => {
  const tested = '@g1 semantic-goal.query concept="find" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="flight" most="cheap" to="Rome"'
  const s = overlap([tested], [flight])
  assert.equal(s.matched, 7)
  assert.equal(s.precision, 7 / 8)
  assert.equal(s.recall, 7 / 8)
})

test('a relation counts only when both ends are aligned to wires joined by the same key', () => {
  const gold = '@g1 semantic-goal.task concept="book" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="flight"'
  const flat = '@g1 semantic-goal.task concept="book" agent=assistant theme="flight"'
  const s = overlap([flat], [gold])
  assert.equal(s.matched, 3)              // type, concept, agent of the goal; theme differs (a word against a wire)
  assert.equal(s.testTriples, 4)
  assert.equal(s.goldTriples, 6)
})

test('a row is the union of its goals; nothing against something scores 0', () => {
  const two = [flight, '@g1 semantic-goal.expressive concept="thanks"']
  assert.equal(overlap(two, two).f1, 1)
  const s = overlap([], two)
  assert.equal(s.f1, 0)
  assert.equal(s.goldTriples, 10)
})
