// Meaning conservation (independent audit of 2026-12-11, docs/results/2026-12-11-meaning-conservation): with a correct
// syntax reading, the conversion to goals must keep what the sentence says. Each case reads captured syntax (no LLM, no
// syntax model), with the noun-kind head and the linking-role scorer off, as the audit's probe did. A contrast pair must
// give different goals, and each case asserts the correct reading.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createGoalSession} from '../lib/goal-session.mjs'
import {validateSyntax} from '../lib/syntax.mjs'
import {checkForm} from '../lib/semantic-goal.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'

for (const k of Object.keys(process.env)) if (k.startsWith('SOP_GOAL_')) delete process.env[k]
process.env.SOP_GOAL_NOUNKIND = 'off'
process.env.SOP_GOAL_LINKSCORE = 'off'

const CASES = {
  'Open the door and close the window.': `@x0 syntax.coordination conjunction="and" conjunct=$x1 conjunct=$x3
@x1 syntax.clause form=imperative verb="Open" complement=$x2
@x2 syntax.nominal dependent="the" head="door"
@x3 syntax.clause form=imperative verb="close" complement=$x4
@x4 syntax.nominal dependent="the" head="window"`,
  'Open the door or close the window.': `@x0 syntax.coordination conjunction="or" conjunct=$x1 conjunct=$x3
@x1 syntax.clause form=imperative verb="Open" complement=$x2
@x2 syntax.nominal dependent="the" head="door"
@x3 syntax.clause form=imperative verb="close" complement=$x4
@x4 syntax.nominal dependent="the" head="window"`,
  'Send the report to Alice.': `@x0 syntax.clause form=imperative verb="Send" complement=$x1
@x1 syntax.nominal dependent="the" head="report"
@x2 syntax.nominal head="Alice"
@x3 syntax.relation marker="to" from=$x0 to=$x2`,
  'Send the report not to Alice.': `@x0 syntax.clause form=imperative verb="Send" complement=$x1
@x1 syntax.nominal dependent="the" head="report"
@x2 syntax.nominal head="Alice"
@x3 syntax.relation marker="to" negation="not" from=$x0 to=$x2`,
  'Write a Python program that takes a sequence of points and returns the shortest path.': `@x0 syntax.clause form=imperative verb="Write" complement=$x1
@x1 syntax.nominal dependent="a" dependent="Python" head="program"
@x2 syntax.relation marker="that" from=$x1 to=$x7
@x3 syntax.clause form=declarative verb="takes" complement=$x4
@x4 syntax.nominal dependent="a" head="sequence"
@x5 syntax.relation marker="of" from=$x4 to=$x6
@x6 syntax.nominal head="points"
@x7 syntax.coordination conjunction="and" conjunct=$x3 conjunct=$x8
@x8 syntax.clause form=declarative verb="returns" complement=$x9
@x9 syntax.nominal dependent="the" dependent="shortest" head="path"`,
  'John told Mary to leave.': `@x0 syntax.clause form=declarative subject=$x1 verb="told" complement=$x2
@x1 syntax.nominal head="John"
@x2 syntax.nominal head="Mary"
@x3 syntax.relation marker="to" from=$x0 to=$x4
@x4 syntax.clause form=nonfinite verb="leave"`,
  'John persuaded Mary to leave.': `@x0 syntax.clause form=declarative subject=$x1 verb="persuaded" complement=$x2
@x1 syntax.nominal head="John"
@x2 syntax.nominal head="Mary"
@x3 syntax.relation marker="to" from=$x0 to=$x4
@x4 syntax.clause form=nonfinite verb="leave"`,
  'John persuaded the woman to leave.': `@x0 syntax.clause form=declarative subject=$x1 verb="persuaded" complement=$x2
@x1 syntax.nominal head="John"
@x2 syntax.nominal dependent="the" head="woman"
@x3 syntax.relation marker="to" from=$x0 to=$x4
@x4 syntax.clause form=nonfinite verb="leave"`,
  'John promised Mary to leave.': `@x0 syntax.clause form=declarative subject=$x1 verb="promised" complement=$x2
@x1 syntax.nominal head="John"
@x2 syntax.nominal head="Mary"
@x3 syntax.relation marker="to" from=$x0 to=$x4
@x4 syntax.clause form=nonfinite verb="leave"`,
  'John told me to leave.': `@x0 syntax.clause form=declarative subject=$x1 verb="told" complement=$x2
@x1 syntax.nominal head="John"
@x2 syntax.nominal head="me"
@x3 syntax.relation marker="to" from=$x0 to=$x4
@x4 syntax.clause form=nonfinite verb="leave"`,
  'John enjoys singing and dancing.': `@x0 syntax.clause form=declarative subject=$x1 verb="enjoys" complement=$x2
@x1 syntax.nominal head="John"
@x2 syntax.coordination conjunction="and" conjunct=$x3 conjunct=$x4
@x3 syntax.clause form=nonfinite verb="singing"
@x4 syntax.clause form=nonfinite verb="dancing"`,
  'They elected John president.': `@x0 syntax.clause form=declarative subject=$x1 verb="elected" complement=$x2 complement=$x3
@x1 syntax.nominal head="They"
@x2 syntax.nominal head="John"
@x3 syntax.nominal head="president"`,
  'John gave Mary a book.': `@x0 syntax.clause form=declarative subject=$x1 verb="gave" complement=$x2 complement=$x3
@x1 syntax.nominal head="John"
@x2 syntax.nominal head="Mary"
@x3 syntax.nominal dependent="a" head="book"`,
  'John has been running.': `@x0 syntax.clause form=declarative subject=$x1 auxiliary="has" auxiliary="been" verb="running"
@x1 syntax.nominal head="John"`,
  'Use 2 liters.': `@x0 syntax.nominal dependent="2" head="liters"
@x1 syntax.clause form=imperative verb="Use" complement=$x0`,
  'Use 2.5 liters.': `@x0 syntax.nominal dependent="2.5" head="liters"
@x1 syntax.clause form=imperative verb="Use" complement=$x0`,
  'Use 0.5 liters.': `@x0 syntax.nominal dependent="0.5" head="liters"
@x1 syntax.clause form=imperative verb="Use" complement=$x0`,
  'Every student passed.': `@x0 syntax.nominal dependent="Every" head="student"
@x1 syntax.clause form=declarative verb="passed" subject=$x0`,
  'No student passed.': `@x0 syntax.nominal dependent="No" head="student"
@x1 syntax.clause form=declarative verb="passed" subject=$x0`,
  'Not every student passed.': `@x0 syntax.nominal dependent="Not" dependent="every" head="student"
@x1 syntax.clause form=declarative verb="passed" subject=$x0`,
  'A dog bit itself.': `@x0 syntax.nominal dependent="A" head="dog"
@x1 syntax.nominal head="itself"
@x2 syntax.clause form=declarative verb="bit" subject=$x0 complement=$x1`,
  'A dog bit a dog.': `@x0 syntax.nominal dependent="A" head="dog"
@x1 syntax.nominal dependent="a" head="dog"
@x2 syntax.clause form=declarative verb="bit" subject=$x0 complement=$x1`,
  // B12, calendar dates (syntax as brainVSS v24 reads it, 2026-12-11)
  "Which is the earliest report that Linden Research published since 2020-01-01?": `@x0 syntax.nominal head="Which"
@x1 syntax.clause form=interrogative verb="is" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="the" dependent="earliest" head="report"
@x3 syntax.relation marker="that" from=$x2 to=$x5
@x4 syntax.nominal dependent="Linden" head="Research"
@x5 syntax.clause form=nonfinite verb="published" subject=$x4
@x6 syntax.relation marker="since" from=$x5 to=$x7
@x7 syntax.nominal head="2020-01-01"`,
  "List the reports published before 2024-02-29.": `@x0 syntax.clause form=imperative verb="List" complement=$x1
@x1 syntax.nominal dependent="the" head="reports"
@x3 syntax.clause form=nonfinite verb="published"
@x4 syntax.relation marker="before" from=$x3 to=$x5
@x5 syntax.nominal head="2024-02-29"
@x2 syntax.relation from=$x1 to=$x3`,
  "Show the orders placed until 2023-02-30.": `@x0 syntax.clause form=imperative verb="Show" complement=$x1
@x1 syntax.nominal dependent="the" head="orders"
@x3 syntax.clause form=nonfinite verb="placed"
@x4 syntax.relation marker="until" from=$x3 to=$x5
@x5 syntax.nominal head="2023-02-30"
@x2 syntax.relation from=$x1 to=$x3`,
  "Which reports were published since January 2020?": `@x0 syntax.nominal dependent="Which" head="reports"
@x1 syntax.clause form=interrogative auxiliary="were" verb="published" subject=$x0
@x2 syntax.relation marker="since" from=$x1 to=$x3
@x3 syntax.nominal head="January"
@x5 syntax.nominal head="2020"
@x4 syntax.relation from=$x3 to=$x5`,
  "Which reports were published since 1 Jan 2020?": `@x0 syntax.nominal dependent="Which" head="reports"
@x1 syntax.clause form=interrogative auxiliary="were" verb="published" subject=$x0
@x2 syntax.relation marker="since" from=$x1 to=$x3
@x3 syntax.nominal dependent="1" head="Jan"
@x5 syntax.nominal head="2020"
@x4 syntax.relation from=$x3 to=$x5`,
  "Which reports were published since 2020?": `@x0 syntax.nominal dependent="Which" head="reports"
@x1 syntax.clause form=interrogative auxiliary="were" verb="published" subject=$x0
@x2 syntax.relation marker="since" from=$x1 to=$x3
@x3 syntax.nominal head="2020"`,
  "What is 2020 - 1?": `@x0 syntax.nominal head="What"
@x1 syntax.clause form=interrogative verb="is" complement=$x0 subject=$x2
@x2 syntax.nominal head="2020 - 1"`,
  "Show the reports published between 2021-03-15 and 2021-04-01.": `@x0 syntax.clause form=imperative verb="Show" complement=$x1
@x1 syntax.nominal dependent="the" head="reports"
@x3 syntax.clause form=nonfinite verb="published"
@x4 syntax.relation marker="between" from=$x3 to=$x6
@x5 syntax.nominal head="2021-03-15"
@x6 syntax.coordination conjunction="and" conjunct=$x5 conjunct=$x7
@x7 syntax.nominal head="2021-04-01"
@x2 syntax.relation from=$x1 to=$x3`,
  // B1, the three guard cases: a nominal shared by two clauses (a shared subgraph, no cycle).
  'Buy and sell stocks.': `@x0 syntax.coordination conjunction="and" conjunct=$x1 conjunct=$x2
@x1 syntax.clause form=imperative verb="Buy" complement=$x3
@x2 syntax.clause form=imperative verb="sell" complement=$x3
@x3 syntax.nominal head="stocks"`,
}

/** Read one text with its captured syntax: {goals, stats, text}. switches: SOP_GOAL_<NAME> values for this read. */
async function read(input, {switches = {}, syntax = CASES[input], validate = true} = {}) {
  const old = Object.fromEntries(Object.keys(switches).map(k => [k, process.env[k]]))
  Object.assign(process.env, switches)
  try {
    if (validate) assert.equal(validateSyntax(input, syntax).valid, true, input + ': invalid fixture syntax')
    const reader = {async propose(text) { return text === input ? {candidates: [{sop: syntax}]} : {candidates: [], error: 'no fixture'} }}
    const session = await createGoalSession({strategy: goalRules, reader})
    const response = await session.send({role: 'request', text: input})
    const goals = response.goals.map(g => g.sop), stats = {...session.memory.stats}
    await session.close()
    return {goals, stats, text: goals.join('\n')}
  } finally { for (const [k, v] of Object.entries(old)) if (v === undefined) delete process.env[k]; else process.env[k] = v }
}
// The defects not fixed yet run as todo tests (reported, not failing); each fix removes its name from this list.
const OPEN = new Set(['B6'])
/** A test of the defects named at the start of its title ("B1/B6: …"): todo while one of them is open. */
const check = (title, fn) => {
  const open = title.split(':')[0].split('/').filter(b => OPEN.has(b))
  return test(title, open.length ? {todo: open.join(', ') + ' open'} : {}, fn)
}
const differ = async (a, b) => assert.notDeepEqual((await read(a)).goals, (await read(b)).goals, `"${a}" and "${b}" give the same goals`)
const formOk = goals => assert.deepEqual(goals.flatMap(g => checkForm(g)), [])
/** The wire of a circuit text whose line matches re: its id. */
const wireOf = (text, re) => text.split('\n').find(l => re.test(l))?.match(/^@(\w+)/u)?.[1]
const line = (text, id) => text.split('\n').find(l => l.startsWith('@' + id + ' ')) ?? ''

check('B1: a coordination of two nonfinite clauses keeps both activities, with no false cycle', async () => {
  const r = await read('John enjoys singing and dancing.')
  assert.match(r.text, /concept="sing"/u)
  assert.match(r.text, /concept="dance"/u)
  assert.equal(r.stats.syntaxCycles ?? 0, 0)
  formOk(r.goals)
})

check('B1: a shared subgraph is converted again, not taken for a cycle', async () => {
  const r = await read('Buy and sell stocks.')
  assert.equal(r.goals.length, 2)
  for (const g of r.goals) assert.match(g, /concept="stock"/u)
  assert.equal(r.stats.syntaxCycles ?? 0, 0)
  assert.ok((r.stats.syntaxShared ?? 0) >= 1)
})

check('B1: a real cycle in the syntax is cut once and counted', async () => {
  // A relation from a nominal back to itself: the only way to reach the wire again is through itself.
  const syntax = `@x0 syntax.clause form=imperative verb="Send" complement=$x1
@x1 syntax.nominal head="UK"
@x2 syntax.relation marker="to" from=$x1 to=$x1`
  const r = await read('Send UK to UK.', {syntax, validate: false})
  assert.ok((r.stats.syntaxCycles ?? 0) >= 1)
  assert.match(r.text, /concept="send"/u)
})

check('B1/B6: the relative clauses of "a program that takes … and returns …" are kept', async () => {
  const r = await read('Write a Python program that takes a sequence of points and returns the shortest path.')
  assert.match(r.text, /concept="take"/u)
  assert.match(r.text, /concept="return"/u)
  assert.equal(r.stats.syntaxCycles ?? 0, 0)
})

check('B2: a thing referred to twice stays one wire; two mentions of the same concept stay two', async () => {
  await differ('A dog bit itself.', 'A dog bit a dog.')
  const self = (await read('A dog bit itself.')).text
  const m = self.match(/agent=\$(\w+) theme=\$(\w+)/u)
  assert.ok(m && m[1] === m[2], self)
  assert.match(line(self, m[1]), /concept="dog"/u)
  const two = (await read('A dog bit a dog.')).text
  assert.doesNotMatch(two, /agent=\$(\w+) theme=\$\1(?=\s|$)/u)
})

check('B3: "or" between two requests keeps the alternative; "and" does not', async () => {
  await differ('Open the door and close the window.', 'Open the door or close the window.')
  const or = await read('Open the door or close the window.'), and = await read('Open the door and close the window.')
  // one goal that lists the two requests as alternatives (settled case 33), as "or" between things does
  assert.equal(or.goals.length, 1)
  const [, a, b] = or.text.match(/^@g1 semantic-goal\.task either=\$(\w+) either=\$(\w+)$/mu) ?? []
  assert.ok(a && b, or.text)
  assert.match(line(or.text, a), /semantic-goal\.task concept="open" agent=assistant/u)
  assert.match(line(or.text, b), /semantic-goal\.task concept="close" agent=assistant/u)
  assert.equal(and.goals.length, 2)
  assert.doesNotMatch(and.text, /either=/u)
  formOk(or.goals)
})

check('B4: a negated linking word negates its thing, not the action', async () => {
  await differ('Send the report to Alice.', 'Send the report not to Alice.')
  const r = (await read('Send the report not to Alice.')).text
  const g = line(r, 'g1')
  assert.doesNotMatch(g, /polarity=negative/u)
  const dest = g.match(/destination=\$(\w+)/u)?.[1]
  assert.ok(dest, r)
  assert.match(line(r, dest), /name="Alice".*polarity=negative/u)
})

check('B5: "not every" keeps the quantifier under the negation; "no" stays none', async () => {
  await differ('No student passed.', 'Not every student passed.')
  const notEvery = await read('Not every student passed.')
  const student = line(notEvery.text, wireOf(notEvery.text, /concept="student"/u))
  assert.match(student, /quantity=all/u)
  assert.match(student, /polarity=negative/u)
  assert.doesNotMatch(line(notEvery.text, 'g1'), /polarity=negative/u)
  assert.equal(notEvery.stats.repeatedValuesDropped ?? 0, 0)
  assert.match((await read('No student passed.')).text, /quantity=none/u)
  assert.match((await read('Every student passed.')).text, /quantity=all/u)
})

check('B5: the writer reports two different values of a single-value key, never keeps the first silently', async () => {
  const {writeGoal} = await import('../strategies/goal-rules/write.mjs')
  const {node, put} = await import('../strategies/goal-rules/decisions.mjs')
  const memory = {stats: {}, decisions: []}
  const n = node('event', {concept: 'pass', type: 'info'}); n.isGoal = true
  put(n, 'quantity', {atom: 'none'}); put(n, 'quantity', {atom: 'all'})
  const sop = writeGoal(memory, {node: n, given: [], depends: [], alternatives: []})
  assert.match(sop, /quantity=none/u)
  assert.match(sop, /quantity=all/u)
  assert.equal(memory.stats.valueConflicts, 1)
  assert.equal(memory.stats.repeatedValuesDropped ?? 0, 0)
})

check('B8: a decimal amount is a measure, a whole number a count', async () => {
  const two = (await read('Use 2 liters.')).text, half = (await read('Use 2.5 liters.')).text
  assert.match(two, /quantity=2(?=\s|$)/u)
  assert.match(half, /measure=2\.5(?=\s|$)/u)
  assert.doesNotMatch(half, /property="2\.5"|quantity=several/u)
  assert.match((await read('Use 0.5 liters.')).text, /measure=0\.5(?=\s|$)/u)
  for (const t of ['Use 2.5 liters.', 'Use 0.5 liters.']) formOk((await read(t)).goals)
})

check('B9: the perfect progressive keeps both aspects', async () => {
  const r = (await read('John has been running.')).text
  assert.match(r, /aspect=perfect aspect=progressive/u)
})

check('B7: object control: the one told or persuaded does the infinitive', async () => {
  for (const t of ['John told Mary to leave.', 'John persuaded Mary to leave.', 'John persuaded the woman to leave.']) {
    const r = (await read(t)).text
    const leave = line(r, wireOf(r, /concept="leave"/u))
    assert.ok(leave, r)
    assert.doesNotMatch(leave, /agent="John"/u, t + '\n' + r)
    const doer = leave.match(/agent=(\S+)/u)?.[1]
    assert.ok(doer, r)
    const object = doer.startsWith('$') ? line(r, doer.slice(1)) : doer
    assert.match(object, /Mary|woman/u, t + '\n' + r)
  }
  assert.match((await read('John told me to leave.')).text, /concept="leave" agent=user/u)
})

check('B7: subject control and the double object stay as they were', async () => {
  const promise = (await read('John promised Mary to leave.')).text
  const leave = line(promise, wireOf(promise, /concept="leave"/u))
  const doer = leave.match(/agent=(\S+)/u)?.[1] ?? ''
  assert.match(doer.startsWith('$') ? line(promise, doer.slice(1)) : doer, /John/u, promise)
  const gave = (await read('John gave Mary a book.')).text
  assert.match(gave, /recipient=("Mary"|\$\w+)/u)
  assert.match(gave, /theme="book"/u)
})

check('B7: an object predicative is the result, not a recipient', async () => {
  const r = (await read('They elected John president.')).text
  assert.doesNotMatch(r, /recipient=/u)
  assert.match(r, /result="president"/u)
  assert.match(r, /theme=("John"|\$\w+)/u)
  formOk((await read('They elected John president.')).goals)
})

check('B12: an ISO 8601 date is one date wire with its parts and its relation, never a subtraction', async () => {
  const r = (await read('Which is the earliest report that Linden Research published since 2020-01-01?')).text
  assert.doesNotMatch(r, /subtract/u)
  assert.match(r, /concept="date" year=2020 month=1 day=1 relation=since/u)
  // the ordering word stays on the thing it orders (the report), not on the publishing
  assert.match(line(r, 'g1'), /concept="report"[^\n]* most="early"/u)
  const between = (await read('Show the reports published between 2021-03-15 and 2021-04-01.')).text
  assert.match(between, /concept="date" year=2021 month=3 day=15/u)
  assert.match(between, /concept="date" year=2021 month=4 day=1(?=\s|$)/mu)
  for (const t of ['Which is the earliest report that Linden Research published since 2020-01-01?', 'Show the reports published between 2021-03-15 and 2021-04-01.']) formOk((await read(t)).goals)
})

check('B12: a leap day is a day; an impossible date is kept as written and unresolved', async () => {
  assert.match((await read('List the reports published before 2024-02-29.')).text, /concept="date" year=2024 month=2 day=29 relation=before/u)
  const bad = (await read('Show the orders placed until 2023-02-30.')).text
  assert.match(bad, /semantic-goal\.query concept="date" name="2023-02-30" relation=until/u)
  assert.doesNotMatch(bad, /day=|month=3|subtract/u)
})

check('B12: precision stays: a year alone is a year, a month with its year a month', async () => {
  assert.match((await read('Which reports were published since 2020?')).text, /concept="date" year=2020 relation=since/u)
  assert.match((await read('Which reports were published since January 2020?')).text, /concept="date" year=2020 month=1 relation=since/u)
  assert.match((await read('Which reports were published since 1 Jan 2020?')).text, /concept="date" year=2020 month=1 day=1 relation=since/u)
})

check('B12: a real subtraction stays a subtraction (negative control)', async () => {
  assert.match((await read('What is 2020 - 1?')).text, /concept="subtract" theme=2020 theme=1/u)
})
