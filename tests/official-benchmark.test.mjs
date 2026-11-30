// The parts of the official benchmark that need no process and no judge (tests/benchmark/syntax/official/official-lib.mjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import {drawShare, readingsOf, messagesOfJoined, combineReadings, outcomeOf, emptyScore, addToScore, sharesOf} from './benchmark/syntax/official/official-lib.mjs'
import {wordsOf} from '../lib/syntax.mjs'

const clause = (verb, head) => `@c1 syntax.clause form=imperative verb="${verb}" complement=$n1\n@n1 syntax.nominal dependent="the" head="${head}"`

test('the draw is fixed by its key and keeps the order of the list', () => {
  const list = Array.from({length: 200}, (_, k) => ({id: 'm' + k, text: 'message ' + k}))
  const one = drawShare(list, 0.1, 'official\0' + 1), again = drawShare(list, 0.1, 'official\0' + 1), other = drawShare(list, 0.1, 'official\0' + 2)
  assert.equal(one.length, 20)
  assert.deepEqual(one, again)
  assert.notDeepEqual(one, other)
  assert.deepEqual(one.map(m => list.indexOf(m)), one.map(m => list.indexOf(m)).sort((a, b) => a - b))
})

test('readings: valid circuits once each, at most three, in the reader\'s order', () => {
  const text = 'Move the box'
  const flat = '@c1 syntax.clause form=imperative verb="Move" modifier="the" modifier="box"'
  const readings = readingsOf(text, [clause('Move', 'box'), clause('Move', 'box').replace('c1', 'x9').replace('$n1', '$n1'), 'nonsense', flat])
  assert.equal(readings.length, 2)
  assert.notEqual(readings[0].core, readings[1].core)
})

test('a message of a joined text gets its part of the reading, or none when a wire crosses its edge', () => {
  const text = 'Move the box. Paint the wall.'
  const n = wordsOf(text).length
  const joined = {text, messages: [{text: 'Move the box', a: 0, b: 3}, {text: 'Paint the wall', a: 3, b: 6}]}
  const two = `@a syntax.clause form=imperative verb="Move" complement=$b\n@b syntax.nominal dependent="the" head="box"\n@c syntax.clause form=imperative verb="Paint" complement=$d\n@d syntax.nominal dependent="the" head="wall"`
  const streamed = messagesOfJoined(joined, {parts: [{a: 0, b: 3, sop: clause('Move', 'box')}, {a: 3, b: n, sop: clause('Paint', 'wall')}]})
  assert.deepEqual(streamed.map(m => m.status), ['ok', 'ok'])
  assert.deepEqual(messagesOfJoined(joined, {sop: two}).map(m => m.status), ['ok', 'ok'])
  const merged = `@a syntax.clause form=imperative verb="Move" complement=$b\n@b syntax.nominal dependent="the" head="box"\n@k syntax.coordination conjunct=$a conjunct=$c\n@c syntax.clause form=imperative verb="Paint" complement=$d\n@d syntax.nominal dependent="the" head="wall"`
  assert.deepEqual(messagesOfJoined(joined, {sop: merged}).map(m => m.status), ['merged', 'merged'])
  assert.deepEqual(messagesOfJoined(joined, {error: 'no legal move'}).map(m => m.status), ['error', 'error'])
  assert.deepEqual(messagesOfJoined(joined, {parts: [{a: 0, b: 3, sop: null}, {a: 3, b: n, sop: clause('Paint', 'wall')}]}).map(m => m.status), ['invalid', 'ok'])
})

test('two readers: one reading when they agree, both otherwise; scores count a message once', () => {
  const a = {sop: 'a', core: 'A'}, b = {sop: 'b', core: 'B'}
  assert.deepEqual(combineReadings([[a], [a]]), [a])
  assert.deepEqual(combineReadings([[a], [b]]), [a, b])
  assert.deepEqual(combineReadings([[], [b]]), [b])
  assert.deepEqual(outcomeOf(['L3', 'L10']), {outcome: 'accepted', level: 'L10'})
  assert.deepEqual(outcomeOf(['L3', 'waiting']), {outcome: 'waiting'})
  assert.deepEqual(outcomeOf([], 'merged'), {outcome: 'merged'})
  const score = emptyScore()
  addToScore(score, ['L9']); addToScore(score, ['L3']); addToScore(score, ['L3', 'L8']); addToScore(score, []); addToScore(score, ['waiting'])
  assert.deepEqual([score.messages, score.accepted, score.L9, score.L8, score.rejected, score.L0, score.waiting, score.top1, score.single, score.singleWrong, score.singleWaiting],
    [5, 2, 1, 1, 1, 1, 1, 1, 3, 1, 1])
  assert.equal(sharesOf(score).goal, 0.4)
  assert.equal(sharesOf(score).atMost, 0.6)
})

test('an accepted circuit is appended to an nlu label as a variant; the Codex label stays primary', async () => {
  const {addNluVariant} = await import('./benchmark/syntax/official/official-lib.mjs')
  const {labelLine} = await import('./benchmark/syntax/lib.mjs')
  const text = 'Move the box'
  const flat = '@c1 syntax.clause form=imperative verb="Move" modifier="the" modifier="box"'
  const now = labelLine({text, label: clause('Move', 'box'), source: 'codex', accepted_by: 'codex'})
  const {change, how} = addNluVariant(text, now, {label: flat, source: 'spacy', accepted_by: 'judge'})
  assert.equal(how, 'variant')
  assert.deepEqual([change.label, change.source, change.accepted_by], [clause('Move', 'box'), 'codex', 'codex'])
  assert.deepEqual(change.extra, [{label: flat, source: 'spacy', accepted_by: 'judge'}])
  assert.equal(addNluVariant(text, now, {label: clause('Move', 'box'), source: 'rvss', accepted_by: 'judge'}).change, null, 'a circuit equal to a variant changes nothing')
  assert.equal(addNluVariant(text, undefined, {label: flat, source: 'spacy', accepted_by: 'judge'}).change, null, 'an unlabelled message gets nothing')
})
