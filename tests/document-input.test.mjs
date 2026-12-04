import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {createReader} from '../lib/index.mjs'
import {readerInput, validateSyntax, wordsOf} from '../lib/syntax.mjs'

function pieces(text) {
  const {segments} = readerInput(text, {segments: true})
  const surfaces = segments.map(({start, body, end}) => [text.slice(start, body).trim(), text.slice(body, end).trim()])
  assert.deepEqual(surfaces.flat().flatMap(s => wordsOf(s).map(w => w.text)), wordsOf(text).map(w => w.text))
  return surfaces
}

test('document boundaries preserve line wraps, block headings, indentation and closing marks', () => {
  const text = 'Dr. Hill read\r\nthe brief at 10: 30.\r\n\r\n  ## Next\r\n“Did it work?”\r\nIt did.'
  assert.deepEqual(pieces(text), [['', 'Dr. Hill read\r\nthe brief at 10: 30.'], ['##', 'Next'], ['', '“Did it work?”'], ['', 'It did.']])
  assert.deepEqual(pieces('She asked “Did it work?” and waited.'), [['', 'She asked “Did it work?” and waited.']])
})

test('inline and displayed lists keep the punctuation of the stem and local labels', () => {
  assert.deepEqual(pieces('Why? A. Yes B. No'), [['', 'Why?'], ['A.', 'Yes'], ['B.', 'No']])
  assert.deepEqual(pieces('Choose:\n10) this\n    or that\n\n11) them'), [['', 'Choose:'], ['10)', 'this\n    or that'], ['11)', 'them']])
  assert.deepEqual(pieces('This:\n- one\n* two\n+ three'), [['', 'This:'], ['-', 'one'], ['*', 'two'], ['+', 'three']])
  assert.deepEqual(pieces('Score 1.25 in the U.S. market.'), [['', 'Score 1.25 in the U.S. market.']])
})

test('an introduced passage keeps its sentences and a fenced literal stays whole', () => {
  assert.deepEqual(pieces('Do this: “Is it? It is.” Then stop.'), [['', 'Do this:'], ['', '“Is it?'], ['', 'It is.”'], ['', 'Then stop.']])
  const text = 'Use `x. y` here.\n\n```js\nx. y\n# title\nA. a B. b\n```\nNext.'
  assert.deepEqual(pieces(text), [['', 'Use `x. y` here.'], ['', '```js\nx. y\n# title\nA. a B. b\n```'], ['', 'Next.']])
  assert.equal(readerInput(text, {segments: true}).segments[1].literal, true)
})

test('all syntax readers receive the same pieces and return complete distinct readings in budget', async () => {
  const calls = []
  const strategy = {schema: 'syntax', name: 'test', open: async () => ({maxReadings: 3, analyse: async text => {
    calls.push(text)
    const word = JSON.stringify(wordsOf(text)[0].text)
    return {analyses: [{sop: '@label syntax.clause form=fragment complement=$n\n@n syntax.nominal head=' + word},
      {sop: '@label syntax.clause form=imperative verb=' + word}]}
  }})}
  const reader = await createReader({strategy, readings: 3})
  const text = 'Stop?\nA. Stop\nB. Stop\n```\nx = 1\n```'
  const result = await reader.propose(text)
  assert.deepEqual(calls, ['Stop?', 'Stop', 'Stop'])
  assert.equal(result.candidates.length, 3)
  for (const c of result.candidates) {
    assert.equal(c.check.valid, true)
    assert.equal(c.check.words, wordsOf(text).length)
    assert.match(c.sop, /syntax.nominal head="A"/u)
  }
  await reader.close()
})

test('writer and judge share the whole-turn conventions and their examples pass the syntax contract', () => {
  const section = path => readFileSync(new URL(path, import.meta.url), 'utf8').split('## Whole turns, lists and quoted material\n')[1].split(/\n(?:## |---)/u)[0].trim()
  const guide = section('../docs/schema/rules.md')
  assert.equal(guide, section('./benchmark/syntax/rules.md'))
  const examples = [...guide.matchAll(/```sop\n([\s\S]*?)\n```/gu)]
  assert.equal(examples.length, 2)
  for (const [i, text] of ['Which is it? A. This B. That', 'Do this: “Is it? It is.”'].entries()) {
    assert.equal(validateSyntax(text, examples[i][1]).valid, true)
  }
})

test('underlined headings and wrapped block quotations end before the following prose', () => {
  assert.deepEqual(pieces('Heading\n===\nFirst. Next.'), [['', 'Heading'], ['', '==='], ['', 'First.'], ['', 'Next.']])
  assert.deepEqual(pieces('> A soft\n> wrap\nOutside.'), [['>', 'A soft\n> wrap'], ['', 'Outside.']])
})

test('a triple-backtick span closed on its opening line stays inside the sentence', () => {
  const text = '```x. y``` is shown. Again.'
  assert.deepEqual(pieces(text), [['', '```x. y``` is shown.'], ['', 'Again.']])
  assert.ok(readerInput(text, {segments: true}).segments.every(s => !s.literal))
})

test('sentence-final letters and numbers in prose cannot start an enumeration', () => {
  for (const text of ['He met A. Brown and B. Jones.', 'They averaged 51. They then averaged 52.']) {
    assert.ok(readerInput(text, {segments: true}).segments.every(s => s.start === s.body))
  }
  assert.deepEqual(pieces('Which? (1) Her (2) Him'), [['', 'Which?'], ['(1)', 'Her'], ['(2)', 'Him']])
  assert.deepEqual(pieces('Choose between (A) her or (B) him.'), [['', 'Choose between (A) her or (B) him.']])
})

test('a Markdown horizontal rule separates adjacent prose and keeps its counted symbols', () => {
  assert.deepEqual(pieces('One\n* * *\nTwo'), [['', 'One'], ['', '* * *'], ['', 'Two']])
  assert.deepEqual(pieces('One\n\n---\nTwo'), [['', 'One'], ['', 'Two']])
})

test('a list label cut off as a part of its own is tied to its item', async () => {
  const {analyseSegments} = await import('../lib/segmented-reader.mjs')
  const seen = []
  const engine = {async analyse(text) {
    seen.push(text)
    const words = text.replace(/[.]$/u, '').split(/\s+/u)
    return {analyses: [{sop: '@c syntax.clause form=fragment complement=$n\n@n syntax.nominal ' + words.slice(0, -1).map(w => `dependent=${JSON.stringify(w)} `).join('') + `head=${JSON.stringify(words.at(-1))}`}]}
  }}
  const {analyses} = await analyseSegments(engine, 'B. warm sunlight', 1)
  assert.deepEqual(seen, ['warm sunlight'])
  assert.match(analyses[0].sop, /syntax\.nominal head="B"/u)
  assert.match(analyses[0].sop, /syntax\.relation from=\$w\d+ to=\$w1$/u)
})
