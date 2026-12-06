// Unit tests for reader units: an abbreviation with inner periods and "such as" read as one input word, with the
// moves written back over the words (lib/reader-units.mjs, eval-results/2026-12-06-short-cuts-abbr/).
import assert from 'node:assert/strict'
import test from 'node:test'
import {expandMoves, joinInput, unitGroups, unitWorker} from '../lib/reader-units.mjs'
import {coreOf, readerInput} from '../lib/syntax.mjs'
import {derive, replay} from '../strategies/rvss/hierarchy-checks/v2/oracle2.mjs'

const units = text => unitGroups(text).map(u => u.text)

test('abbreviations with inner periods and "such as" are units', () => {
  assert.deepEqual(units('Use markdown, i.e. *bold*, and fruits such as apples, e.g., pears.'), ['i.e.', 'such as', 'e.g.'])
  assert.deepEqual(units('Meet at 5 p.m. in the U.S. office'), ['p.m.', 'U.S.'])
})

test('spaced letters, a single letter, letters without periods and "such" alone are not units', () => {
  assert.deepEqual(units('Plan a b, then i. e. later, and point A. Such a day; such, as you said'), [])
  assert.deepEqual(units('The e.g.x file'), [])
})

test('the joined input drops the gaps inside a unit and keeps the others', () => {
  const text = 'Use a title, i.e. <<title>>.'
  const input = readerInput(text), groups = unitGroups(text)
  const joined = joinInput(input, groups, input.words.map((_, i) => [[String(i), 1]]))
  const at = input.words.indexOf('i')
  assert.deepEqual(joined.words, [...input.words.slice(0, at), 'i.e.', ...input.words.slice(at + 2)])
  assert.equal(joined.gaps.length, joined.words.length + 1)
  assert.equal(joined.gaps[at], input.gaps[at])
  assert.equal(joined.gaps[at + 1], input.gaps[at + 2])
  assert.deepEqual(joined.stations[at], [[String(at + 1), 1]])
})

const LABEL = {
  text: 'Name animals such as cats, i.e. pets.',
  sop: `@c syntax.clause form=imperative verb="Name" complement=$n
@n syntax.nominal head="animals"
@r syntax.relation marker="such as" from=$n to=$k
@k syntax.nominal head="cats"
@r2 syntax.relation marker="i.e." from=$k to=$p
@p syntax.nominal head="pets"`}

test('moves over the joined input expand back to the same circuit', () => {
  const groups = unitGroups(LABEL.text)
  assert.deepEqual(groups.map(u => u.text), ['such as', 'i.e.'])
  const {moves} = derive(LABEL.text, LABEL.sop)
  // what a reader of the joined input writes: one place move per unit
  const starts = new Set(groups.map(u => u.first)), inside = new Set(groups.flatMap(u => Array.from({length: u.last - u.first}, (_, k) => u.first + k + 1)))
  let p = 0
  const joined = moves.filter(m => m.op !== 'place' || !inside.has(p++))
  assert.equal(joined.filter(m => m.op === 'place').length, readerInput(LABEL.text).words.length - 2)
  assert.ok(starts.size === 2)
  const sop = replay(LABEL.text, expandMoves(joined, groups))
  assert.equal(coreOf(LABEL.text, sop), coreOf(LABEL.text, LABEL.sop))
})

test('the unit worker sends the joined words and expands the answer; other requests pass unchanged', async () => {
  const sent = []
  const worker = unitWorker({ask: async req => { sent.push(req); return {greedy: {moves: [{op: 'place', key: 'marker'}, {op: 'close'}], logp: 0}, nbest: null} }})
  const groups = [{first: 0, last: 1, text: 'such as'}]
  const res = await worker.ask({words: ['such', 'as'], gaps: ['', '', ''], stations: [[], []], units: groups})
  assert.deepEqual(sent[0].words, ['such as'])
  assert.equal(sent[0].units, undefined)
  assert.deepEqual(res.greedy.moves.map(m => m.op), ['place', 'place', 'close'])
  await worker.ask({stars: []})
  assert.deepEqual(sent[1], {stars: []})
})

test('unit kinds can be chosen: abbreviations only, or "such as" only', () => {
  const text = 'Fruits such as apples, i.e. food.'
  assert.deepEqual(unitGroups(text, ['abbr']).map(u => u.text), ['i.e.'])
  assert.deepEqual(unitGroups(text, ['such']).map(u => u.text), ['such as'])
})
