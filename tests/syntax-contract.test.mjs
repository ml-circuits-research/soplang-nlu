// The contract every formalizer of the `syntax` schema is held to. It must pass with no
// knowledge repository: run with SOP_KNOWLEDGE_DIR unset.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createReader, validateSyntax, writeCircuit, coreOf} from '../lib/index.mjs'

const codes = (text, sop) => validateSyntax(text, sop).findings.map(finding => finding.code)
const whole = `@c1 syntax.clause form=imperative verb="move" complement=$n1
@n1 syntax.nominal dependent="the" dependent="blue" head="box"
@r1 syntax.relation from=$c1 to=$n2 marker="next to" attachment=ambiguous
@n2 syntax.nominal dependent="the" dependent="red" head="circle"
@c2 syntax.clause form=imperative verb="make" complement=$n3 modifier="bigger"
@n3 syntax.nominal head="it"
@k1 syntax.coordination conjunct=$c1 conjunct=$c2 conjunction="and"`

test('a correct circuit passes and punctuation needs no wire', () => {
  assert.deepEqual(codes('move the blue box next to the red circle, and make it bigger.', whole), [])
})

test('a circuit that leaves a word out is rejected', () => {
  const sop = '@c1 syntax.clause form=imperative verb="move" complement=$n1\n@n1 syntax.nominal head="box"'
  assert.deepEqual(codes('move the box', sop), ['uncovered-words'])
  assert.equal(validateSyntax('move the box', sop).valid, false)
})

test('the schema is closed: unknown keys, values and wires are rejected', () => {
  assert.deepEqual(codes('move it', '@c1 syntax.clause form=command verb="move" complement=$n1\n@n1 syntax.nominal head="it"'), ['unknown-value'])
  assert.deepEqual(codes('move it', '@c1 syntax.clause form=imperative verb="move" object=$n1\n@n1 syntax.nominal head="it"'), ['unknown-key'])
  assert.deepEqual(codes('move it', '@c1 syntax.clause form=imperative verb="move" complement=$n2\n@n1 syntax.nominal head="it"'), ['missing-wire'])
  assert.deepEqual(codes('move it', '@c1 syntax.clause form=fragment verb="move" complement=$n1\n@n1 syntax.nominal head="it"'), ['fragment-with-verb'])
  assert.deepEqual(codes('it', '@n1 syntax.nominal head="it"'), ['no-clause'])
  assert.deepEqual(codes('move it now', '@c1 syntax.clause form=imperative verb="move" complement=$n1 modifier="later"\n@n1 syntax.nominal head="it"'), ['words-not-in-message', 'uncovered-words'])
})

test('repeated words are claimed in the order the circuit is written', () => {
  const text = 'put the box on the box'
  const sop = `@c1 syntax.clause form=imperative verb="put" complement=$n1
@n1 syntax.nominal dependent="the" head="box"
@r1 syntax.relation from=$c1 to=$n2 marker="on" attachment=ambiguous
@n2 syntax.nominal dependent="the" head="box"`
  const check = validateSyntax(text, sop)
  assert.equal(check.valid, true)
  assert.deepEqual(check.placements.filter(place => place.key === 'head').map(place => [place.wire, place.first]), [['n1', 2], ['n2', 5]])
  // the other order of the two nominals is another reading
  const swapped = sop.split('\n'); [swapped[1], swapped[3]] = [swapped[3], swapped[1]]
  assert.notEqual(coreOf(text, swapped.join('\n')), coreOf(text, sop))
})

test('a shared verb is stated with ellipsis; a fragment without it shares nothing', () => {
  const gapped = `@c1 syntax.clause form=imperative verb="make" complement=$n1 modifier="blue"
@n1 syntax.nominal head="A"
@c2 syntax.clause form=fragment complement=$n2 modifier="green" ellipsis=$c1
@n2 syntax.nominal head="B"
@k1 syntax.coordination conjunct=$c1 conjunct=$c2 conjunction="and"`
  assert.deepEqual(codes('make A blue and B green', gapped), [])
  const thanks = `@c1 syntax.clause form=imperative verb="move" complement=$n1
@n1 syntax.nominal dependent="the" head="box"
@c2 syntax.clause form=fragment discourse="thanks"
@k1 syntax.coordination conjunct=$c1 conjunct=$c2 conjunction="and"`
  assert.deepEqual(codes('move the box, and thanks', thanks), [])
  assert.deepEqual(codes('move the box, and thanks', thanks.replace('discourse="thanks"', 'discourse="thanks" ellipsis=$c2')), ['refers-to-itself', 'ellipsis-of-a-clause-without-verb'])
})

test('relations can be coordinated and a negation stays on its own relation', () => {
  const sop = `@c1 syntax.clause form=imperative verb="put" complement=$n1
@n1 syntax.nominal head="it"
@r1 syntax.relation from=$c1 to=$n2 marker="near"
@n2 syntax.nominal head="Ben"
@r2 syntax.relation from=$c1 to=$n3 marker="behind" negation="not"
@n3 syntax.nominal head="Jo"
@k1 syntax.coordination conjunct=$r1 conjunct=$r2 conjunction="but"`
  assert.deepEqual(codes('put it near Ben but not behind Jo', sop), [])
})

test('the writer orders wires so that every value gets its own words back', () => {
  const text = 'make the red box red.'
  const wires = [
    {id: 'c1', type: 'syntax.clause', slots: [{key: 'form', value: 'imperative'}, {key: 'verb', span: [0, 0]}, {key: 'modifier', span: [4, 4]}, {key: 'complement', ref: 'n1'}]},
    {id: 'n1', type: 'syntax.nominal', slots: [{key: 'dependent', span: [1, 1]}, {key: 'dependent', span: [2, 2]}, {key: 'head', span: [3, 3]}]}
  ]
  const sop = writeCircuit(text, wires)
  const check = validateSyntax(text, sop)
  assert.equal(check.valid, true)
  assert.deepEqual(check.placements.find(place => place.key === 'modifier'), {wire: 'c1', key: 'modifier', first: 4, last: 4})
  assert.throws(() => writeCircuit(text, [wires[0]]), /not covered/)
  assert.throws(() => writeCircuit(text, [wires[0], {...wires[1], slots: [...wires[1].slots, {key: 'dependent', span: [4, 4]}]}]), /claimed twice/)
})

test('quoted spans retain matching brackets without stealing punctuation or changing word offsets', () => {
  for (const [text, expected] of [
    ['"Dina (manager"', 'Dina (manager'],
    ['"Dina (manager)".', 'Dina (manager)'],
    ['“Dina (manager).”', 'Dina (manager)'],
    ['«Dina [(manager)]»', 'Dina [(manager)]'],
    ['"Dina (manager]",', 'Dina (manager'],
    ['"Dina manager)"', 'Dina manager'],
    ['(Dina manager).', 'Dina manager'],
    ['“Dina (manager)', 'Dina (manager']
  ]) {
    const command = 'Select ' + text
    const sop = writeCircuit(command, [
      {id: 'c1', type: 'syntax.clause', slots: [{key: 'form', value: 'imperative'}, {key: 'verb', span: [0, 0]}, {key: 'complement', ref: 'n1'}]},
      {id: 'n1', type: 'syntax.nominal', slots: [{key: 'head', span: [1, 2]}]}
    ])
    assert.equal(sop.split('\n')[1], '@n1 syntax.nominal head=' + JSON.stringify(expected))
    const check = validateSyntax(command, sop)
    assert.equal(check.valid, true)
    assert.deepEqual(check.placements.at(-1), {wire: 'n1', key: 'head', first: 1, last: 2})
  }
})

test('the common reader checks a syntax strategy with no knowledge repository', async () => {
  assert.equal(process.env.SOP_KNOWLEDGE_DIR, undefined, 'run this test with SOP_KNOWLEDGE_DIR unset')
  const good = '@c1 syntax.clause form=imperative verb="move" complement=$n1\n@n1 syntax.nominal head="it"'
  const strategy = sop => ({name: 'stub', schema: 'syntax', open: async () => ({analyse: async () => ({analyses: [{sop}]}), close() {}})})
  const reader = await createReader({strategy: strategy(good)})
  const passed = await reader.propose('move it')
  assert.equal(passed.candidates.length, 1)
  assert.equal(passed.candidates[0].check.valid, true)
  const lacking = await (await createReader({strategy: strategy('@c1 syntax.clause form=imperative verb="move"')})).propose('move it')
  assert.equal(lacking.candidates.length, 0)
  assert.equal(lacking.rejected.length, 1)
  assert.match(lacking.error, /failed the syntax check/)
})

test('the contract reads nothing outside this package', () => {
  // lib/syntax.mjs, lib/reader-input.mjs and the generic checker (lib/schema.mjs) read only node:fs and each other
  for (const [file, imports] of [['syntax.mjs', ['node:fs', './schema.mjs', './reader-input.mjs']], ['reader-input.mjs', []], ['schema.mjs', ['node:fs']]]) {
    const source = readFileSync(new URL('../lib/' + file, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /knowledgeDir|sop-knowledge-worlds|sopworld|SOP_KNOWLEDGE_DIR/u)
    assert.deepEqual([...source.matchAll(/^import .* from '([^']+)'/gmu)].map(match => match[1]), imports)
  }
})

test('readerInput leaves abbreviation dots and spaced clock colons out of the gaps, never changes the words', async () => {
  const {readerInput, wordsOf} = await import('../lib/syntax.mjs')
  const gapsAfter = (text, word) => { const {words, gaps} = readerInput(text); return gaps[words.indexOf(word) + 1] }
  for (const [text, word] of [['i want to hear the last news from c. n. n.', 'c'], ['please give me detail of o. zaalima song', 'o'],
    ['Show Oma Y. Ayoub Moms upcoming birthdays', 'Y'], ['The ATM on High St. Kensington kept my card.', 'St'],
    ['play music in nash f. m. ninety two', 'm'], ['Change the brunch to 10: 30 am.', '10'], ['Who wrote it, H. P. Lovecraft?', 'P']])
    assert.equal(gapsAfter(text, word), '', text)
  for (const [text, word] of [['Hey, link Power grid to Substation A. That would help.', 'A'], ['Okay, at 10:20 p.m. Actually, fine.', 'm'],
    ['type in new values for Series 2: 19, 21, 23', '2'], ['its kinda fake to e. i really do not like it', 'e'], ['I prefer Lyft. I also have one.', 'Lyft']])
    assert.notEqual(gapsAfter(text, word), '', text)
  const text = 'Mr. Ross met Dr. J. Doe at 9: 30 a.m. Then he left.'
  const {words, gaps} = readerInput(text)
  assert.deepEqual(words, wordsOf(text).map(w => w.text))
  assert.equal(gaps.length, words.length + 1)
  assert.equal(gaps[words.indexOf('Then')], '.')
})

test('readerInput puts enumeration boundaries before the line labels', async () => {
  const {readerInput, wordsOf} = await import('../lib/syntax.mjs')
  for (const [first, second] of [['A.', 'B.'], ['a)', 'b)'], ['10.', '11.']]) {
    const text = `Choose?\r\n  ${first} green glass\r\n  ${second} "blue stone".`
    const {words, gaps} = readerInput(text)
    assert.deepEqual(words, wordsOf(text).map(w => w.text))
    assert.deepEqual(gaps, ['', '?', '', '', ';', '"', '', '".'])
    assert.deepEqual(readerInput(text, {listBoundaries: false}), readerInput(text.replace(/[\r\n]/gu, ' ')))
  }
  for (const text of ['Route A. Continue.', 'Choose\nA. Blue', 'A. Blue\nC. Grey',
    'A. Blue\nsome prose\nB. Grey']) assert.deepEqual(readerInput(text), readerInput(text.replaceAll('\n', ' ')), text)
})

test('a sign belongs to a standalone integer and cannot be lost during replay', async () => {
  const {readerInput, wordsOf} = await import('../lib/syntax.mjs')
  const {tokenize} = await import('../lib/station-model/tokens.mjs')
  const text = 'Set x to -20 and y to +13.'
  assert.deepEqual(readerInput(text).words, ['Set', 'x', 'to', '-20', 'and', 'y', 'to', '+13'])
  assert.deepEqual(wordsOf(text), tokenize(text).slice(0, -1))
  for (const w of wordsOf(text)) assert.equal(text.slice(w.start, w.end), w.text)
  assert.deepEqual(readerInput('(-2, +3) -0.25 +.5 1-4 AB-6 2026-12-16 10:15 3+5 - 9').words,
    ['-2', '+3', '-0.25', '+.5', '1', '4', 'AB', '6', '2026-12-16', '10:15', '3', '+', '5', '9'])
  const message = 'Report -30.'
  const sop = '@c syntax.clause form=imperative verb="Report" complement=$v\n@v syntax.nominal head="-30"'
  assert.deepEqual(codes(message, sop), [])
  assert.ok(codes(message, sop.replace('-30', '30')).includes('uncovered-words'))
})
