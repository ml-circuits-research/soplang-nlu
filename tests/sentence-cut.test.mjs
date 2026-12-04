// Unit tests for cutting a text into the pieces that the syntax readers read one at a time
// (readerInput(text, {segments: true}) of lib/syntax.mjs). Syntax is judged on short pieces (owner, 2026-12-04),
// so a wrong cut is not seen by the benchmark: these tests are where the cutting is checked.
// Layout cases (lists, headings, quoted passages, fenced literals) are in tests/document-input.test.mjs.
import assert from 'node:assert/strict'
import test from 'node:test'
import {readerInput, wordsOf} from '../lib/syntax.mjs'

/** The pieces of a text, as written. Also checks that no word is lost or repeated by the cut. */
function cut(text) {
  const {segments} = readerInput(text, {segments: true})
  const pieces = segments.map(({start, end}) => text.slice(start, end).trim())
  assert.deepEqual(pieces.flatMap(piece => wordsOf(piece).map(word => word.text)), wordsOf(text).map(word => word.text))
  return pieces
}

test('a full stop, a question mark or an exclamation mark before a capital ends a piece', () => {
  assert.deepEqual(cut('I met Mr. Smith yesterday. He was late.'), ['I met Mr. Smith yesterday.', 'He was late.'])
  assert.deepEqual(cut('Is it A or B? C is not an option.'), ['Is it A or B?', 'C is not an option.'])
  assert.deepEqual(cut('Really?! Yes. No way!!'), ['Really?!', 'Yes.', 'No way!!'])
  assert.deepEqual(cut('It costs $5. That is cheap.'), ['It costs $5.', 'That is cheap.'])
})

test('a text with no end marks is one piece', () => {
  assert.deepEqual(cut('Hello there how are you I am fine'), ['Hello there how are you I am fine'])
})

test('a dot inside a number, an address or a file name does not cut', () => {
  assert.deepEqual(cut('The price is 3.50 dollars. It rose by 2.5 percent.'), ['The price is 3.50 dollars.', 'It rose by 2.5 percent.'])
  assert.deepEqual(cut('Visit www.example.com for details. Then call me.'), ['Visit www.example.com for details.', 'Then call me.'])
  assert.deepEqual(cut('Open the file report.final.pdf now. Send it to bob@example.com please.'),
    ['Open the file report.final.pdf now.', 'Send it to bob@example.com please.'])
})

test('the dot of a title or a short form does not cut', () => {
  assert.deepEqual(cut('Use fruit, e.g. apples and pears. Avoid sugar.'), ['Use fruit, e.g. apples and pears.', 'Avoid sugar.'])
  assert.deepEqual(cut('Tom vs. Jerry is old. I like it.'), ['Tom vs. Jerry is old.', 'I like it.'])
  assert.deepEqual(cut('St. Peter is a church. Version 2.0 is out.'), ['St. Peter is a church.', 'Version 2.0 is out.'])
  assert.deepEqual(cut('We arrived at 5 p.m. and left at 7.'), ['We arrived at 5 p.m. and left at 7.'])
})

test('a short form at the end of a sentence still ends the piece', () => {
  assert.deepEqual(cut('We arrived at 5 p.m. The show had started.'), ['We arrived at 5 p.m.', 'The show had started.'])
  assert.deepEqual(cut('I live in the U.S. My sister lives in Rome.'), ['I live in the U.S.', 'My sister lives in Rome.'])
})

test('a semicolon and a colon inside a sentence do not cut', () => {
  assert.deepEqual(cut('Buy milk; call mom; pay rent.'), ['Buy milk; call mom; pay rent.'])
  assert.deepEqual(cut('She said: I will come. He agreed.'), ['She said: I will come.', 'He agreed.'])
})

test('sentences inside quotation marks in running text stay with their sentence', () => {
  assert.deepEqual(cut('He said "Stop. Go back." and left. We stayed.'), ['He said "Stop. Go back." and left.', 'We stayed.'])
})

// Known wrong cuts on 2026-12-04, to fix in lib/syntax.mjs when no benchmark reading is running.
// Each test states the wanted pieces; `todo` keeps the suite green until the fix lands.
test('a dot followed by a word in lower case does not cut', {todo: 'cuts after "Jr.", "Inc." and "..."'}, () => {
  assert.deepEqual(cut('Martin Luther King Jr. gave a speech. It was long.'), ['Martin Luther King Jr. gave a speech.', 'It was long.'])
  assert.deepEqual(cut('She works at Acme Inc. in Boston. He works there too.'), ['She works at Acme Inc. in Boston.', 'He works there too.'])
  assert.deepEqual(cut('Wait... what happened? I do not know!'), ['Wait... what happened?', 'I do not know!'])
})

test('the initials of a name do not cut', {todo: 'cuts after "J."'}, () => {
  assert.deepEqual(cut('J. K. Rowling wrote it. I read it twice.'), ['J. K. Rowling wrote it.', 'I read it twice.'])
})

test('a short form before a number does not cut', {todo: 'cuts after "fig." and "p."'}, () => {
  assert.deepEqual(cut('See fig. 3 on p. 12. It shows the result.'), ['See fig. 3 on p. 12.', 'It shows the result.'])
})

test('a sentence inside round brackets stays with the sentence around it', {todo: 'cuts inside the brackets and after them'}, () => {
  assert.deepEqual(cut('The meeting (see the notes. They are long.) starts now. Come in.'),
    ['The meeting (see the notes. They are long.) starts now.', 'Come in.'])
})
