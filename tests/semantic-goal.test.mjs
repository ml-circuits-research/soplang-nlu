// The semantic-goal layer, draft 1: the checker, the session and the rules baseline (goal-rules).
// The syntax of the seed parts comes from the spaCy reader, kept in tests/fixtures/semantic-goal/seed-syntax.sop.
import assert from 'node:assert/strict'
import test from 'node:test'
import {checkForm, goalCore, validateGoals} from '../lib/semantic-goal.mjs'
import {createGoalSession, goalsOf, messagesOf} from '../lib/goal-session.mjs'
import {goalRules, piecesOf} from '../strategies/goal-rules/index.mjs'
import {seedRows, seedSyntax, stubReader} from './fixtures/semantic-goal/seed.mjs'
import {measureSeed} from './benchmark/semantic-goal/seed.mjs'

const rows = seedRows()
const syntax = seedSyntax()
const row = n => rows[n - 1]
const codes = result => result.findings.map(f => f.code)
const edit = (sop, from, to) => { assert.ok(sop.includes(from), `fixture holds ${from}`); return sop.replace(from, to) }
const check = (n, goals) => validateGoals({context: row(n).context, input: row(n).input, goals})
const one = (n, goal, from, to) => check(n, row(n).goals.map((g, i) => i === goal ? edit(g, from, to) : g))

test('the seed has 26 rows and 41 circuits, and the checker accepts every row, also against syntax', () => {
  assert.equal(rows.length, 26)
  assert.equal(rows.reduce((n, r) => n + r.goals.length, 0), 41)
  for (const {row: n, context, input, goals} of rows) {
    assert.deepEqual(validateGoals({context, input, goals}).findings, [], `row ${n}`)
    const parts = piecesOf(input).filter(p => !p.attachment).map(p => syntax.get(p.text))
    assert.deepEqual(validateGoals({context, input, goals, syntax: parts}).findings, [], `row ${n} with syntax`)
  }
})

test('form: each broken variant is rejected with its own finding', () => {
  const g = row(1).goals[0]
  const form = sop => checkForm(sop).map(f => f.code)
  // Row 1 goal 1 is "I live in Rome" (profile since the type conversion of 2026-12-07).
  assert.ok(form(edit(g, 'semantic-goal.profile', 'semantic-goal.statement')).includes('unknown-type'))
  assert.ok(form(edit(g, 'location=', 'place=')).includes('unknown-key'))
  // No linking word is a key (settled case 23).
  assert.ok(form(edit(g, 'location=', 'in=')).includes('linking-word-key'))
  assert.ok(form(edit(g, 'location="Rome"', 'location=$i1') + '\n@i1 semantic-goal.info concept="Rome" relation=nearby').includes('unknown-value'))
  assert.ok(form(edit(g, 'location="Rome"', 'location="in Rome"')).includes('several-words'))
  assert.ok(form(edit(g, 'agent=$q1', 'agent=$q9')).includes('missing-wire'))
  assert.ok(form(edit(g, 'tense=present agent=$q1', 'agent=$q1 tense=present')).includes('key-order'))
  assert.ok(form(edit(g, 'tense=present', 'tense=later')).includes('unknown-value'))
  assert.ok(form(edit(g, 'agent=$q1', 'agent=someone')).includes('unknown-value'))
  assert.ok(form(edit(g, 'agent=$q1', 'agent=$q1 agent=$g1')).includes('goal-referred'))
  assert.ok(form(g + '\n@q2 semantic-goal.query concept="brother"').includes('loose-wire'))
  assert.ok(form(edit(g, 'concept="live"', 'concept="live" concept="stay"')).includes('repeated-key'))
  assert.ok(form(edit(g, 'concept="live"', 'concept=7')).includes('wrong-value-kind'))
  assert.ok(form(edit(g, 'possessor=user', 'possessor=user text="x"')).includes('text-outside-attachment'))
  const attachment = row(9).goals[1]
  assert.ok(form(attachment.replace(/ text=".*"$/u, '')).includes('attachment-without-text'))
  const copy = row(2).goals[0]
  assert.ok(form(edit(copy, 'location="Rome"', 'location="Rome" given=$q1')).includes('links-on-a-copy'))
  assert.deepEqual(checkForm('@g1 semantic-goal.info concept="x" junk'), [{code: 'not-a-circuit', message: 'Line 1 has text that is no key=value pair'}])
})

test('content, grammar, invented, vague, order and syntax: each broken variant is rejected', () => {
  // Content words: "Rome" left out.
  assert.ok(codes(one(1, 0, ' location="Rome"', '')).includes('content-word-missing'))
  // Grammar words: "not" became nothing.
  assert.ok(codes(one(16, 0, ' polarity=negative', '')).includes('grammar-word-unaccounted'))
  // Nothing invented: a word of no message of the session.
  assert.ok(codes(one(1, 0, 'location="Rome"', 'location="Paris"')).includes('invented-word'))
  // No vague word: a pronoun as a value of a statement.
  assert.ok(codes(one(17, 0, 'possessor="Kendall"', 'possessor="her"')).includes('vague-word'))
  // ... but a query for an undecided reference may hold one.
  assert.deepEqual(codes(check(10, row(10).goals)), [])
  // Order: a standing constraint of the session missing from a later request of the same text.
  const [write, use, mention] = row(5).goals
  assert.ok(codes(check(5, [write, use, mention, edit(write, 'given=$g2 given=$g3', 'given=$g2').replace(/\n@g3.*$/u, '')]))
    .includes('standing-constraint-missing'))
  // Against syntax: "short" and "poem" of one nominal on two wires.
  const split = edit(write, 'concept="poem" property="short" topic="autumn"', 'concept="poem" topic="autumn" property=$t2') + '\n@t2 semantic-goal.task concept="short"'
  const parts = piecesOf(row(5).input).map(p => syntax.get(p.text))
  assert.ok(codes(validateGoals({context: '', input: row(5).input, goals: [split, use, mention], syntax: parts})).includes('split-from-syntax'))
})

test('goalCore ignores wire names, the order of wires and of repeated values, and sees every other change', () => {
  const g = row(14).goals[0]
  const renamed = g.replaceAll('$q1', '$x7').replaceAll('@q1', '@x7').replaceAll('$i1', '$y2').replaceAll('@i1', '@y2')
  assert.equal(goalCore(renamed), goalCore(g))
  const lines = row(5).goals[0].split('\n')
  const reordered = [lines[0].replace('given=$g2 given=$g3', 'given=$g3 given=$g2'), ...lines.slice(1).reverse()].join('\n')
  assert.equal(goalCore(reordered), goalCore(row(5).goals[0]))
  assert.notEqual(goalCore(edit(g, 'property="birthday"', 'property="wedding"')), goalCore(g))
  assert.notEqual(goalCore(edit(g, 'semantic-goal.query', 'semantic-goal.info')), goalCore(g))
  // The words of a name keep their order.
  const name = row(18).goals[0]
  assert.notEqual(goalCore(edit(name, 'name="William" name="Shakespeare"', 'name="Shakespeare" name="William"')), goalCore(name))
})

test('session: requests return goals; responses and system texts return none but are kept', async () => {
  const session = await createGoalSession({strategy: goalRules, reader: stubReader()})
  const system = await session.send({role: 'system', text: 'Answer in at most two sentences.'})
  assert.deepEqual(system.goals, [])
  assert.equal(system.error, null)
  assert.equal((await session.send({role: 'request', text: 'Who wrote Hamlet?'})).goals.length, 1)
  assert.deepEqual((await session.send({role: 'response', text: 'William Shakespeare wrote Hamlet around 1600.'})).goals, [])
  const {goals} = await session.send({role: 'request', text: 'When was he born?'})
  // "in at most two sentences" after "answer", a verb of saying (verbs.sop express=yes): manner, as the seed says
  // (settled case 23; before 2026-12-08 the rules took the first candidate role of "in", location).
  assert.equal(goalCore(goals[0].sop), goalCore(row(18).goals[0]))
  assert.match((await session.send({role: 'reply', text: 'x'})).error, /Unknown role/u)
  await session.close()
  assert.match((await session.send('Who wrote Hamlet?')).error, /closed/u)
  assert.deepEqual(messagesOf(row(18).context).map(m => m.role), ['system', 'request', 'response'])
})

test('session: a constraint stays in force for later requests until one with the same concept and roles replaces it', async () => {
  const known = new Map(syntax)
  known.set('From now on, answer in French.', syntax.get('From now on, answer in Romanian.').replace('Romanian', 'French'))
  const session = await createGoalSession({strategy: goalRules, reader: stubReader(known)})
  await session.send('From now on, answer in Romanian.')
  const first = (await session.send('What is the capital of Australia?')).goals[0].sop
  assert.match(first, /given=\$g2/u)
  assert.match(first, /constraint concept="answer"/u)
  const later = (await session.send('How many days are there in February?')).goals[0].sop
  assert.match(later, /constraint concept="answer"/u)
  assert.equal(session.memory.standing.length, 1)
  await session.send('From now on, answer in French.')
  const replaced = (await session.send('What is the capital of Australia?')).goals[0].sop
  // "in" after a verb of saying is the manner (linking.sop express_verb, 2026-12-08; settled case 23).
  assert.match(replaced, /manner="French"/u)
  assert.doesNotMatch(replaced, /Romanian/u)
  await session.close()
})

// 34 before 2026-12-04 21:45, when an undecided linking word stayed a key in the seed and in the rules alike; now the
// rules take the first candidate role of "in" and "for" where the seed has the role by meaning (manner, time, cause,
// purpose), which no table of function words decides.
// 28 since the session rules of 2026-12-07 (docs/results/2026-12-07-semantic-goal-step2): after an unseen reply,
// "Great, thank you!" is about that reply (row 20, two circuits) and "translate it" finds the poem without depending on
// the earlier request (row 6); the seed circuits of these rows predate the rule.
// 25 since the 20 wire types (2026-12-07): the seed circuits are read with their judge-accepted types (column `typed`),
// and the type rules of the baseline differ on three: "My laptop is slow" (profile by the rules, info in the seed),
// "She loves dinosaurs" said of the user's daughter (info by the rules, profile in the seed) and "I am planning a party"
// (intention by the rules, info in the seed, copied into row 14). All three readings are plausible; they are left open.
test('rules: the seed circuits written exactly by goal-rules (25 of 41 with spaCy syntax); decision points are logged', async () => {
  const {exact, total, valid} = await measureSeed({log: () => {}})
  assert.equal(total, 41)
  assert.ok(exact >= 25, `exact ${exact}`)
  assert.equal(valid, 26)
  const session = await createGoalSession({strategy: goalRules, reader: stubReader()})
  await session.send('My laptop is slow. I have 8 GB of memory.')
  await session.send('Why is it slow?')
  const reference = session.memory.decisions.find(d => d.kind === 'reference')
  assert.ok(reference.count >= 2, 'a pronoun with several candidates')
  assert.equal(reference.chosen, 'laptop')
  // "8 GB of memory": "of" has several candidate roles; the decision is logged (no linking word is a key). Since the
  // linking-role scorer and linkroles (2026-12-09) the choice is unit (form.md: concept="memory" quantity=8 unit="gb").
  assert.ok(session.memory.decisions.some(d => d.kind === 'linking-role' && d.labels.includes('whole') && ['possessor', 'unit'].includes(d.chosen)))
})

test('changed input: renaming a person throughout changes only that name', async () => {
  const rename = text => text.replaceAll('Anna', 'Maria')
  for (const n of [1, 2, 25]) {
    const {context, input} = row(n)
    const before = await goalsOf({context, input, strategy: goalRules, reader: stubReader()})
    const after = await goalsOf({context: rename(context), input: rename(input), strategy: goalRules, reader: stubReader(syntax, rename)})
    assert.deepEqual(after.goals.map(g => g.sop), before.goals.map(g => rename(g.sop)), `row ${n}`)
  }
})

test('changed input: without the sentence that names a thing, its later mention becomes an unresolved query with its criteria', async () => {
  const {goals} = await goalsOf({context: '', input: 'Where does she live?', strategy: goalRules, reader: stubReader()})
  assert.equal(goalCore(goals[0].sop), goalCore('@g1 semantic-goal.query concept="live" tense=present agent=$q1 location=asked\n@q1 semantic-goal.query quantity=1 animacy=human gender=female'))
  const fix = await goalsOf({context: '', input: 'Can you fix it?', strategy: goalRules, reader: stubReader()})
  assert.equal(goalCore(fix.goals[0].sop), goalCore(row(10).goals[0]))
})

test('attachments: by a colon after "the following", and by a code block next to "this code"', () => {
  assert.deepEqual(piecesOf(row(9).input).map(p => !!p.attachment), [false, true])
  assert.deepEqual(piecesOf(row(21).input).map(p => !!p.attachment), [true, false, false])
  assert.deepEqual(piecesOf('From now on, answer in Romanian.').map(p => !!p.attachment), [false])
  const fenced = piecesOf('Explain this:\n\n```\nx = 1\n```')
  assert.deepEqual(fenced.map(p => p.attachment ? p.cue : p.text), ['Explain this:', 'code block'])
})
