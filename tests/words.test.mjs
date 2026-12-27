// The word library (lib/words): classes of function words, number words, the words a form may be a form of.
// The sentences are written for this test (no gold or evaluation text).
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {classesOf, isOf, auxiliaryOf, numberOf, baseForms, isFormOf, formAmong, looksPlural, wordDetail, detailOf} from '../lib/words/index.mjs'

test('function words carry their classes; a content word carries none', () => {
  assert.deepEqual(classesOf('every'), ['quantifier'])
  assert.deepEqual(classesOf('The'), ['article'])
  assert.deepEqual(classesOf('these'), ['demonstrative'])
  assert.deepEqual(classesOf('them'), ['pronoun'])
  assert.deepEqual(classesOf('everything'), ['indefinite'])
  assert.deepEqual(classesOf('no'), ['quantifier', 'negation'])
  assert.deepEqual(classesOf('her'), ['possessive', 'pronoun'])
  assert.deepEqual(classesOf('lantern'), [])
  assert.ok(isOf('another', 'pronoun') && isOf('whole', 'quantifier') && isOf('neither', 'negation'))
  // A curly apostrophe is the straight one.
  assert.deepEqual(classesOf('n’t'), ['negation'])
})

test('auxiliaries name their verb, and a modal is marked', () => {
  for (const w of ['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', "'m", '’re']) assert.deepEqual(auxiliaryOf(w), {verb: 'be', modal: false}, w)
  assert.deepEqual(auxiliaryOf('has'), {verb: 'have', modal: false})
  assert.deepEqual(auxiliaryOf('Could'), {verb: 'could', modal: true})
  assert.equal(auxiliaryOf('lantern'), null)
  assert.deepEqual(classesOf('were'), ['auxiliary'])
})

test('number words and numerals', () => {
  assert.deepEqual(numberOf('three'), {value: 3, kind: 'cardinal'})
  assert.deepEqual(numberOf('third'), {value: 3, kind: 'ordinal'})
  assert.deepEqual(numberOf('twenty-one'), {value: 21, kind: 'cardinal'})
  assert.deepEqual(numberOf('12'), {value: 12, kind: 'numeral'})
  assert.deepEqual(numberOf('3rd'), {value: 3, kind: 'ordinal'})
  assert.equal(numberOf('lantern'), null)
})

test('a written word is a form of its base, by a regular ending or by the table of irregular forms', () => {
  for (const [form, base] of [['circles', 'circle'], ['boxes', 'box'], ['hexagons', 'hexagon'], ['databases', 'database'], ['copies', 'copy'],
    ['children', 'child'], ['stays', 'stay'], ['removed', 'remove'], ['dropped', 'drop'], ['deleting', 'delete'], ['tying', 'tie'],
    ['went', 'go'], ['gone', 'go'], ['thrown', 'throw'], ['are', 'be'], ['am', 'be'], ['were', 'be'], ['Circle', 'circle']]) assert.ok(isFormOf(form, base), form + ' of ' + base)
  assert.ok(!isFormOf('glass', 'glas') && !isFormOf('circle', 'circles') && !isFormOf('stay', 'keep'))
  for (const [word, other] of [['rides', 'rid'], ['riding', 'rid'], ['binding', 'bin'], ['notes', 'not'], ['used', 'us'], ['caning', 'can']]) assert.ok(!isFormOf(word, other), word + ' of ' + other)
  for (const [form, base] of [['ridding', 'rid'], ['rids', 'rid'], ['goes', 'go'], ['fixing', 'fix'], ['opened', 'open'], ['drawing', 'draw'], ['moves', 'move'], ['washes', 'wash']]) assert.ok(isFormOf(form, base), form + ' of ' + base)
  assert.equal(baseForms('stays')[0], 'stays')
  assert.equal(formAmong('keeps', ['stay', 'keep']), 'keep')
  assert.equal(formAmong('sleeps', ['stay', 'keep']), undefined)
})

test('a plural is told by its form', () => {
  for (const w of ['circles', 'boxes', 'children', 'ellipses']) assert.ok(looksPlural(w), w)
  for (const w of ['circle', 'glass', 'bus', 'analysis', 'child']) assert.ok(!looksPlural(w), w)
})

test('the detail of one word holds only what says something', () => {
  assert.deepEqual(wordDetail('lantern'), {word: 'lantern'})
  assert.deepEqual(wordDetail('every'), {word: 'every', classes: ['quantifier']})
  assert.deepEqual(wordDetail('circles'), {word: 'circles', forms: ['circle'], plural: true})
  assert.deepEqual(wordDetail('were'), {word: 'were', classes: ['auxiliary'], auxiliary: {verb: 'be', modal: false}, forms: ['be']})
})

test('every word of a circuit in both shapes of a slot, and the circuit is left as it was', () => {
  // "Turn all the three lanterns into circles."
  const parsed = [{id: 'c1', type: 'syntax.clause', slots: [['form', 'imperative'], ['verb', '"Turn"'], ['complement', '$n1']]},
    {id: 'n1', type: 'syntax.nominal', slots: [['dependent', '"all"'], ['dependent', '"the"'], ['dependent', '"three"'], ['head', '"lanterns"']]},
    {id: 'r1', type: 'syntax.relation', slots: [['from', '$c1'], ['to', '$n2'], ['marker', '"into"']]},
    {id: 'n2', type: 'syntax.nominal', slots: [['head', '"night circles"']]}]
  const before = JSON.stringify(parsed), detail = detailOf(parsed)
  assert.equal(JSON.stringify(parsed), before)
  assert.deepEqual(detail.map(d => d.word), ['Turn', 'all', 'the', 'three', 'lanterns', 'into', 'night', 'circles'])
  const of = word => detail.find(d => d.word === word)
  assert.deepEqual([of('all').classes, of('the').classes, of('three').number.value], [['quantifier'], ['article'], 3])
  assert.deepEqual([of('circles').wire, of('circles').key, of('circles').at, of('circles').plural], ['n2', 'head', 1, true])
  // The same circuit as an application may hold it: [key, kind, value].
  const held = parsed.map(w => ({...w, slots: w.slots.map(([k, raw]) => raw[0] === '"' ? [k, 'str', JSON.parse(raw)] : raw[0] === '$' ? [k, 'ref', raw.slice(1)] : [k, 'atom', raw])}))
  assert.deepEqual(detailOf(held), detail)
})

test('the library stands alone: it imports only its own tables', () => {
  const here = fileURLToPath(new URL('../lib/words/', import.meta.url))
  for (const file of ['index.mjs', 'english.mjs', 'english-forms.mjs']) {
    const imports = [...readFileSync(here + file, 'utf8').matchAll(/^import .* from '([^']+)'/gmu)].map(m => m[1])
    assert.ok(imports.every(p => p === './english.mjs' || p === './english-forms.mjs'), file + ': ' + imports)
  }
})

test('the generated table of forms matches the lexicon', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../tools/words-forms.mjs', import.meta.url)), '--check'])
})
