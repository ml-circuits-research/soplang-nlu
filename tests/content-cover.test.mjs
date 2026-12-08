// lib/content-cover.mjs: the content words a goal dropped from its piece of the input (part of speech from the lexicon,
// function words never counted), before a judge call in the rewrite loop.
import test from 'node:test'
import assert from 'node:assert/strict'
import {contentPos, droppedWords, droppedFinding} from '../lib/content-cover.mjs'

const INPUT = "I've already pulled their inventory turnover ratios and they're fascinating!"
const TRUNCATED = '@g1 semantic-goal.info concept="pull" tense=present aspect=perfect agent=user theme=$i1 time="already"\n@i1 semantic-goal.info concept="ratio" property="turn" quantity=several topic="inventory"'
const WHOLE = TRUNCATED.replace('property="turn"', 'property="turnover"')

test('part of speech: content words yes, function words no', () => {
  for (const w of ['turnover', 'ratios', 'pulled', 'fascinating', 'Meridian', '14']) assert.equal(contentPos(w), true, w)
  for (const w of ['the', 'their', 'and', 'they', 'of', 'is', 'I', 'already']) assert.equal(contentPos(w), false, w)
})

test('a word dropped inside the piece is found; the written word passes', () => {
  assert.deepEqual(droppedWords({input: INPUT, goals: [TRUNCATED], goal: 0}).map(d => d.word), ['turnover'])
  assert.deepEqual(droppedWords({input: INPUT, goals: [WHOLE], goal: 0}), [])
  assert.match(droppedFinding({input: INPUT, goals: [TRUNCATED], goal: 0}), /«turnover»/u)
})

test('absorbed words and words of another goal of the row pass; words outside the piece are not checked', () => {
  assert.deepEqual(droppedWords({input: INPUT, goals: [TRUNCATED], goal: 0, absorbed: ['turnover']}), [])
  const other = '@g2 semantic-goal.opinion concept="turnover"'
  assert.deepEqual(droppedWords({input: INPUT, goals: [TRUNCATED, other], goal: 0}), [])
  // "fascinating" lies after the last word the goal names: another goal may hold it
  assert.ok(!droppedWords({input: INPUT, goals: [WHOLE], goal: 0}).some(d => d.word === 'fascinating'))
  // a goal naming no word of the input is not checked
  assert.deepEqual(droppedWords({input: INPUT, goals: ['@g1 semantic-goal.query concept="weather"'], goal: 0}), [])
})
