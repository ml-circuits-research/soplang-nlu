// The parts of the official benchmark that need no process and no judge (tests/benchmark/syntax/official/official-lib.mjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import {choose} from './benchmark/syntax/official/choose-v2.mjs'
import {drawShare, readingsOf, messagesOfJoined, mergedSpans, combineReadings, outcomeOf, emptyScore, addToScore, sharesOf, emptySpanScore, addSpanToScore, LINKED} from './benchmark/syntax/official/official-lib.mjs'
import {wordsOf, validateSyntax} from '../lib/syntax.mjs'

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

test('merged messages form maximal linked spans, each with a valid sub-circuit on its own text', () => {
  const text = 'Move the box. Paint the wall. Open the door.'
  const joined = {text, messages: [{text: 'Move the box', a: 0, b: 3}, {text: 'Paint the wall', a: 3, b: 6}, {text: 'Open the door', a: 6, b: 9}]}
  const linked = `@a syntax.clause form=imperative verb="Move" complement=$b\n@b syntax.nominal dependent="the" head="box"\n@k syntax.coordination conjunct=$a conjunct=$c\n@c syntax.clause form=imperative verb="Paint" complement=$d\n@d syntax.nominal dependent="the" head="wall"\n@e syntax.clause form=imperative verb="Open" complement=$f\n@f syntax.nominal dependent="the" head="door"`
  assert.deepEqual(messagesOfJoined(joined, {sop: linked}).map(m => m.status), ['merged', 'merged', 'ok'])
  const [span, ...rest] = mergedSpans(joined, {sop: linked})
  assert.equal(rest.length, 0, 'one span: the third message stands alone')
  assert.deepEqual([span.first, span.last, span.texts], [0, 1, ['Move the box', 'Paint the wall']])
  assert.equal(span.text, 'Move the box. Paint the wall')
  assert.ok(validateSyntax(span.text, span.sop).valid)
  assert.match(span.sop, /^@w1 /u, 'wire ids renamed')
  assert.ok(span.core)
  // a streamed reading: the span is cut out of the part that holds it
  const n = wordsOf(text).length
  const parts = [{a: 0, b: 6, sop: linked.split('\n').slice(0, 5).join('\n')}, {a: 6, b: n, sop: '@e syntax.clause form=imperative verb="Open" complement=$f\n@f syntax.nominal dependent="the" head="door"'}]
  assert.equal(mergedSpans(joined, {parts})[0].text, span.text)
  assert.deepEqual(mergedSpans(joined, {parts: [{a: 0, b: 3, sop: clause('Move', 'box')}, {a: 3, b: n, sop: null}]}), [], 'no span where nothing crosses')
})

test('a message of a linked span counts by the judge\'s verdict on the span', () => {
  assert.deepEqual(outcomeOf([], 'merged', ['L8']), {outcome: 'accepted', level: LINKED})
  assert.deepEqual(outcomeOf([], 'merged', ['L3']), {outcome: 'rejected'})
  assert.deepEqual(outcomeOf([], 'merged', ['waiting']), {outcome: 'waiting'})
  assert.deepEqual(outcomeOf(['L9'], 'ok', ['L3']), {outcome: 'accepted', level: 'L9'}, 'a reading of its own counts first')
  const score = emptyScore()
  addToScore(score, [], 'merged', ['L8']); addToScore(score, [], 'merged', ['L4']); addToScore(score, [], 'merged')
  assert.deepEqual([score.messages, score.accepted, score[LINKED], score.rejected, score.merged, score.readings, score.single], [3, 1, 1, 1, 1, 2, 2])
  const spans = emptySpanScore()
  addSpanToScore(spans, 'L8', 2); addSpanToScore(spans, 'L1', 3); addSpanToScore(spans, null, 2)
  assert.deepEqual([spans.spans, spans.messages, spans.accepted, spans.acceptedMessages, spans.rejected, spans.rejectedMessages, spans.noCircuit, spans.noCircuitMessages], [3, 7, 1, 2, 1, 3, 1, 2])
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

test('v2 agreement can promote a lower-ranked circuit and keeps only three', () => {
  const outputs = [{first:'B', options:['B','X','Y']}, {first:'X', options:['X']}, {first:'S', options:['S']}]
  assert.deepEqual(choose(['brainvss','rvss','spacy'],outputs), {first:'X',options:['X','B','S']})
})

test('v2 disagreement falls back to the default and missing defaults fall back to the peer', () => {
  const peer = {first:'R', options:['R']}
  const brain = {first:'B', options:['B','C']}
  assert.equal(choose(['brainvss','rvss'],[brain,peer]).first,'B')
  assert.equal(choose(['brainvss','rvss'],[{first:null,options:[]},peer]).first,'R')
  assert.equal(choose(['brainvss'],[{first:null,options:['C']}]).first,null)
})
