// Unit tests for cutting a long piece (more than 20 words) at quoted and bracketed passages, colons and line breaks,
// and for joining the circuits of its parts (lib/long-piece-cut.mjs, docs/results/2026-12-06-long-piece-cuts/).
import assert from 'node:assert/strict'
import test from 'node:test'
import {analyseLong, longPieceParts} from '../lib/long-piece-cut.mjs'
import {analyseSegments} from '../lib/segmented-reader.mjs'
import {parseCircuit, validateSyntax} from '../lib/syntax.mjs'

/** What the reader reads: the host texts (a quoted passage as X) and the passages. */
function readings(text) {
  const parts = longPieceParts(text)
  if (!parts) return null
  const hosts = parts.hosts.map(h => h.spans.map(([a, b], k) => text.slice(a, b) +
    (h.holes[k] ? (parts.passages[h.holes[k].passage].kind === 'quote' ? ' X ' : ' ') : '')).join('').replace(/\s+/gu, ' ').trim())
  return {hosts, passages: parts.passages.map(p => [p.kind, text.slice(p.start, p.end)])}
}

const QUOTE_NOMINAL = 'Please write a short story for my class and include the phrase "the quiet garden at night" somewhere in the second paragraph of it.'
const QUOTE_CLAUSE = 'When the meeting ends, the teacher always says "please put your chairs back under the tables" and then she leaves the room quickly.'
const PAREN_COLON = 'We need three things for the trip tomorrow morning: warm clothes (two jackets and a scarf each) and enough water for the whole long walk.'

test('a piece of 20 words or fewer is not cut', () => {
  assert.equal(longPieceParts('He said "please put the chairs back" and left (as usual): we stayed.'), null)
})

test('a quoted passage of 3+ words is read by itself and stands as X in its host', () => {
  assert.deepEqual(readings(QUOTE_NOMINAL), {
    hosts: ['Please write a short story for my class and include the phrase X somewhere in the second paragraph of it.'],
    passages: [['quote', 'the quiet garden at night']]})
})

test('a quoted or bracketed passage of 1-2 words stays in its host', () => {
  const text = 'Please write a short story for my class and include the word "garden" twice (or more) in the second paragraph of the story, thanks.'
  assert.equal(longPieceParts(text), null)
})

test('a bracketed passage of 3+ words is left out of its host; a colon after 3+ words cuts', () => {
  assert.deepEqual(readings(PAREN_COLON), {
    hosts: ['We need three things for the trip tomorrow morning:', 'warm clothes and enough water for the whole long walk.'],
    passages: [['paren', 'two jackets and a scarf each']]})
})

test('a colon after fewer than 3 words, a clock time and an address do not cut', () => {
  const text = 'Note: the bus leaves at 10:30 from the main square, and the full plan is on https://example.com/plan for everyone who asked about it.'
  assert.equal(longPieceParts(text), null)
})

test('a line break cuts a long piece', () => {
  const text = 'The first line of this message talks about the weather today\nand the second line talks about the long trip we planned for the summer.'
  assert.deepEqual(readings(text).hosts, ['The first line of this message talks about the weather today',
    'and the second line talks about the long trip we planned for the summer.'])
})

test('a passage that would leave its host with no words is not cut out', () => {
  const text = 'Here is the full text that you asked me to correct for you:\n"the dog run fast to the house and he were very happy about it"'
  assert.deepEqual(readings(text), {hosts: ['Here is the full text that you asked me to correct for you:',
    '"the dog run fast to the house and he were very happy about it"'], passages: []})
})

// A reader with canned circuits for the texts above (whitespace normalised).
const canned = new Map(Object.entries({
  'Please write a short story for my class and include the phrase X somewhere in the second paragraph of it.': `
@c1 syntax.clause form=imperative discourse="Please" verb="write" complement=$n1
@n1 syntax.nominal dependent="a" dependent="short" head="story"
@r1 syntax.relation marker="for" from=$n1 to=$n2
@n2 syntax.nominal dependent="my" head="class"
@k syntax.coordination conjunction="and" conjunct=$c1 conjunct=$c2
@c2 syntax.clause form=imperative verb="include" complement=$n3
@n3 syntax.nominal dependent="the" head="phrase"
@n4 syntax.nominal head="X"
@r2 syntax.relation from=$n3 to=$n4
@c3 syntax.clause form=fragment modifier="somewhere"
@r3 syntax.relation marker="in" from=$c2 to=$n5
@n5 syntax.nominal dependent="the" dependent="second" head="paragraph"
@r4 syntax.relation marker="of" from=$n5 to=$n6
@n6 syntax.nominal head="it"`,
  'the quiet garden at night': `
@f syntax.clause form=fragment complement=$g
@g syntax.nominal dependent="the" dependent="quiet" head="garden"
@r syntax.relation marker="at" from=$g to=$h
@h syntax.nominal head="night"`,
  'When the meeting ends, the teacher always says X and then she leaves the room quickly.': `
@a syntax.clause form=declarative verb="ends" subject=$m
@m syntax.nominal dependent="the" head="meeting"
@r syntax.relation marker="When" from=$b to=$a
@b syntax.clause form=declarative modifier="always" verb="says" subject=$t complement=$x
@t syntax.nominal dependent="the" head="teacher"
@x syntax.nominal head="X"
@k syntax.coordination conjunction="and" conjunct=$b conjunct=$c
@c syntax.clause form=declarative modifier="then" verb="leaves" modifier="quickly" subject=$s complement=$o
@s syntax.nominal head="she"
@o syntax.nominal dependent="the" head="room"`,
  'please put your chairs back under the tables': `
@q syntax.clause form=imperative discourse="please" verb="put" modifier="back" complement=$y
@y syntax.nominal dependent="your" head="chairs"
@u syntax.relation marker="under" from=$q to=$z
@z syntax.nominal dependent="the" head="tables"`,
  'We need three things for the trip tomorrow morning:': `
@c syntax.clause form=declarative verb="need" subject=$w complement=$t
@w syntax.nominal head="We"
@t syntax.nominal dependent="three" head="things"
@r syntax.relation marker="for" from=$t to=$p
@p syntax.nominal dependent="the" head="trip"
@m syntax.nominal dependent="tomorrow" head="morning"
@r2 syntax.relation from=$c to=$m`,
  'warm clothes and enough water for the whole long walk.': `
@f syntax.clause form=fragment complement=$k
@k syntax.coordination conjunction="and" conjunct=$a conjunct=$b
@a syntax.nominal dependent="warm" head="clothes"
@b syntax.nominal dependent="enough" head="water"
@r syntax.relation marker="for" from=$b to=$l
@l syntax.nominal dependent="the" dependent="whole" dependent="long" head="walk"`,
  'two jackets and a scarf each': `
@g syntax.clause form=fragment complement=$k2
@k2 syntax.coordination conjunction="and" conjunct=$j conjunct=$s
@j syntax.nominal dependent="two" head="jackets"
@s syntax.nominal dependent="a" head="scarf" dependent="each"`}))

function cannedEngine(seen = [], missing = new Set()) {
  return {cutLongPieces: true, async analyse(text) {
    const key = text.replace(/\s+/gu, ' ').trim()
    seen.push(key)
    const sop = missing.has(key) ? undefined : canned.get(key)?.trim()
    return sop ? {analyses: [{sop}]} : {analyses: [], error: 'no reading'}
  }}
}

/** The ties of a circuit, written with the words of their ends: "phrase -> the quiet garden [marker]". */
function ties(text, sop) {
  assert.ok(validateSyntax(text, sop).valid, sop)
  const wires = parseCircuit(sop), byId = new Map(wires.map(w => [w.id, w]))
  const words = id => {
    const w = byId.get(id)
    if (w.type === 'syntax.coordination') return w.slots.filter(([k]) => k === 'conjunct').map(([, v]) => words(v.slice(1))).join(' + ')
    return w.slots.filter(([, v]) => v.startsWith('"')).map(([, v]) => JSON.parse(v)).join(' ')
  }
  return wires.filter(w => w.type === 'syntax.relation').map(w => {
    const get = k => w.slots.find(s => s[0] === k)?.[1]
    return `${words(get('from').slice(1))} -> ${words(get('to').slice(1))}${get('marker') ? ' [' + JSON.parse(get('marker')) + ']' : ''}`
  })
}

test('a nominal passage takes the place of X', async () => {
  const sop = await analyseLong(cannedEngine(), QUOTE_NOMINAL)
  const t = ties(QUOTE_NOMINAL, sop)
  assert.ok(t.includes('the phrase -> the quiet garden'), t.join('\n'))
  assert.ok(!/head="X"/u.test(sop))
})

test('a clause passage is tied to the clause that held X by a relation without a marker', async () => {
  const sop = await analyseLong(cannedEngine(), QUOTE_CLAUSE)
  const t = ties(QUOTE_CLAUSE, sop)
  assert.ok(t.includes('always says -> please put back'), t.join('\n'))
  const says = parseCircuit(sop).find(w => w.slots.some(([k, v]) => k === 'verb' && v === '"says"'))
  assert.ok(!says.slots.some(([k]) => k === 'complement'))
})

test('a bracketed passage is tied to the wire of the word before the bracket; colon parts stand side by side', async () => {
  const sop = await analyseLong(cannedEngine(), PAREN_COLON)
  const t = ties(PAREN_COLON, sop)
  assert.ok(t.includes('warm clothes -> two jackets + a scarf each'), t.join('\n'))
  // wires keep the order of the message
  assert.ok(sop.indexOf('"need"') < sop.indexOf('"clothes"') && sop.indexOf('"clothes"') < sop.indexOf('"jackets"') && sop.indexOf('"jackets"') < sop.indexOf('"water"'))
})

test('when a part has no reading the piece is read whole', async () => {
  const seen = []
  const engine = cannedEngine(seen, new Set(['two jackets and a scarf each']))
  assert.equal(await analyseLong(engine, PAREN_COLON), null)
  await analyseSegments(engine, PAREN_COLON, 1)
  assert.equal(seen.at(-1), PAREN_COLON)
})

test('an engine that does not declare cutLongPieces reads a long piece whole', async () => {
  const seen = []
  await analyseSegments({analyse: cannedEngine(seen).analyse}, QUOTE_CLAUSE, 1)
  assert.deepEqual(seen, [QUOTE_CLAUSE])
})

test('the segmented reader uses the cut for a long piece; SOP_NLU_LONG_CUTS=0 reads it whole', async () => {
  const seen = []
  const {analyses, longCut} = await analyseSegments(cannedEngine(seen), QUOTE_CLAUSE, 1)
  assert.equal(longCut, true)
  assert.ok(validateSyntax(QUOTE_CLAUSE, analyses[0].sop).valid)
  process.env.SOP_NLU_LONG_CUTS = '0'
  try {
    seen.length = 0
    await analyseSegments(cannedEngine(seen), QUOTE_CLAUSE, 1)
    assert.deepEqual(seen, [QUOTE_CLAUSE])
  } finally { delete process.env.SOP_NLU_LONG_CUTS }
})

// Short pieces (20 words or fewer): cut only when asked, at a bracketed passage, a colon, and a line break before a
// line wholly in square brackets (docs/results/2026-12-06-short-cuts-abbr/).
const SHORT = ['paren', 'colon', 'line']
function shortReadings(text, options) {
  const parts = longPieceParts(text, options)
  if (!parts) return null
  return {hosts: parts.hosts.map(h => h.spans.map(([a, b]) => text.slice(a, b)).join(' ').replace(/\s+/gu, ' ').trim()),
    passages: parts.passages.map(p => [p.kind, text.slice(p.start, p.end)])}
}

test('a short piece is cut only with the short option, and only by the cuts it names', () => {
  const text = 'The dog (a big brown one) barked at us: we ran home.'
  assert.equal(longPieceParts(text), null)
  assert.deepEqual(shortReadings(text, {short: SHORT}), {hosts: ['The dog barked at us:', 'we ran home.'], passages: [['paren', 'a big brown one']]})
  assert.deepEqual(shortReadings(text, {short: ['paren']}), {hosts: ['The dog barked at us: we ran home.'], passages: [['paren', 'a big brown one']]})
  assert.deepEqual(shortReadings(text, {short: ['colon']}), {hosts: ['The dog (a big brown one) barked at us:', 'we ran home.'], passages: []})
})

test('a short piece: a line wholly in square brackets is cut from the line before; quotes and other line breaks are not cut', () => {
  assert.deepEqual(shortReadings('Timeline\n[put details here]', {short: SHORT}), {hosts: ['Timeline', '[put details here]'], passages: []})
  assert.equal(longPieceParts('first line here\nsecond line here', {short: SHORT}), null)
  assert.equal(longPieceParts('He said "please sit down now" and left.', {short: SHORT}), null)
  assert.equal(longPieceParts('Fill in [your name here] below.', {short: SHORT}), null)
  assert.equal(longPieceParts('Your task: create four prompts.', {short: SHORT}), null)
  assert.deepEqual(shortReadings('Your task: create four prompts.', {short: SHORT, minBeforeColon: 2}).hosts, ['Your task:', 'create four prompts.'])
})

const SHORT_TEXT = 'We need warm clothes (two jackets and a scarf each) for the walk.'
canned.set('We need warm clothes for the walk.', `@c syntax.clause form=declarative subject=$s verb="need" complement=$n
@s syntax.nominal head="We"
@n syntax.nominal dependent="warm" head="clothes"
@r syntax.relation marker="for" from=$c to=$w
@w syntax.nominal dependent="the" head="walk"`)

test('the segmented reader cuts a short piece for an engine that declares cutShortPieces; SOP_NLU_SHORT_CUTS overrides', async () => {
  const seen = []
  const engine = {...cannedEngine(seen), cutShortPieces: true}
  const {analyses, longCut} = await analyseSegments(engine, SHORT_TEXT, 1)
  assert.equal(longCut, true)
  assert.ok(ties(SHORT_TEXT, analyses[0].sop).includes('warm clothes -> two jackets + a scarf each'))
  seen.length = 0
  await analyseSegments(cannedEngine(seen), SHORT_TEXT, 1)
  assert.deepEqual(seen, [SHORT_TEXT])
  for (const [env, whole] of [['0', true], ['colon', true], ['paren', false]]) {
    process.env.SOP_NLU_SHORT_CUTS = env
    try {
      seen.length = 0
      await analyseSegments({...cannedEngine(seen), cutShortPieces: true}, SHORT_TEXT, 1)
      assert.equal(seen.includes(SHORT_TEXT), whole, env)
    } finally { delete process.env.SOP_NLU_SHORT_CUTS }
  }
})
