import assert from 'node:assert/strict'
import test from 'node:test'
import {goalCore, partsOf, validateGoals} from '../lib/semantic-goal.mjs'
import {createGoalSession, goalsOf} from '../lib/goal-session.mjs'
import {goalRules} from '../strategies/goal-rules/index.mjs'
import {seedRows, seedSyntax, stubReader} from './fixtures/semantic-goal/seed.mjs'

const rows = seedRows()
const syntax = seedSyntax()
const row = n => rows[n - 1]
const codes = result => result.findings.map(f => f.code)
const cores = goals => goals.map(g => goalCore(typeof g === 'string' ? g : g.sop))
const edit = (sop, from, to) => { assert.ok(sop.includes(from), `fixture holds ${from}`); return sop.replace(from, to) }

async function sessionGoals(texts, reader = stubReader()) {
  const session = await createGoalSession({strategy: goalRules, reader})
  const out = []
  for (const text of texts) {
    const {goals, error} = await session.send(text)
    assert.equal(error, null)
    out.push(goals)
  }
  await session.close()
  return out
}

test('the checker accepts every seed row, with and without the syntax of the input parts', () => {
  assert.equal(rows.length, 14)
  for (const {row: n, context, input, goals} of rows) {
    assert.deepEqual(validateGoals({context, input, goals}).findings, [], `row ${n}`)
    const parts = partsOf(input).map(part => syntax.get(part.text))
    assert.deepEqual(validateGoals({context, input, goals, syntax: parts}).findings, [], `row ${n} with syntax`)
  }
})

test('the checker rejects a broken variant of a seed row for each check', () => {
  const check = (n, goals, extra = {}) => validateGoals({context: row(n).context, input: row(n).input, goals, ...extra})
  const [a, b, c] = row(5).goals
  // Schema and references.
  assert.ok(codes(check(1, [edit(row(1).goals[0], 'content=$c1', 'contents=$c1')])).includes('unknown-key'))
  assert.ok(codes(check(1, [edit(row(1).goals[0], 'content=$c1', 'content=$c9')])).includes('missing-wire'))
  const material = row(9).goals[1]
  assert.ok(codes(check(9, [row(9).goals[0], edit(material, 'content=$c2', 'content=$c2 given=$c1')])).includes('unknown-key'))
  // Exactly one goal wire.
  assert.ok(codes(check(1, [row(1).goals[0] + '\n@g2 semantic-goal.info content=$c1'])).includes('goal-wire-count'))
  // Own and copied part: a wire tied to neither.
  assert.ok(codes(check(1, [row(1).goals[0] + '\n@n9 syntax.nominal head="Rome"'])).includes('loose-wire'))
  // Coverage: a goal left out leaves words uncovered; a goal given twice claims words that are already taken.
  assert.ok(codes(check(5, [a, b])).includes('uncovered-word'))
  assert.ok(codes(check(5, [a, b, c, c])).includes('own-words-not-in-input'))
  // Provenance: a copied clause that no sentence of the session holds.
  assert.ok(codes(check(2, [edit(row(2).goals[0], 'head="Rome"', 'head="Paris"')])).includes('copy-not-from-one-sentence'))
  // No free reference: a pronoun that is neither an anaphor nor unresolved.
  assert.ok(codes(check(2, [edit(row(2).goals[0], '@a1 semantic-goal.anaphora anaphor=$n1 antecedent=$n2\n', '')])).includes('free-reference'))
  assert.ok(codes(check(10, [edit(row(10).goals[0], ' unresolved=$n2', '')])).includes('free-reference'))
  // Agreement is a warning: "it" bound to "at most eight lines".
  const plural = edit(row(6).goals[0], 'antecedent=$n3', 'antecedent=$n9') + '\n@n9 syntax.nominal dependent="at" dependent="most" dependent="eight" head="lines"'
  const agreement = check(6, [plural])
  assert.deepEqual(codes(agreement), ['number-disagreement'])
  assert.equal(agreement.valid, true)
  // Same syntax: the own part differs from the syntax circuit of its part ("in Rome" tied to the nominal).
  const otherSyntax = [edit(syntax.get('My sister Anna lives in Rome.'), 'from=$c1 to=$n3', 'from=$n1 to=$n3')]
  assert.ok(codes(check(1, row(1).goals, {syntax: otherSyntax})).includes('not-the-syntax-of-its-clause'))
})

test('goalCore ignores wire names and the order of wires, and sees a changed word or kind', () => {
  const sop = row(2).goals[0]
  const renamed = sop.replaceAll('$n2', '$x7').replaceAll('@n2 ', '@x7 ').replaceAll('$c2', '$y').replaceAll('@c2 ', '@y ')
  const shuffled = renamed.split('\n').reverse().join('\n')
  assert.equal(goalCore(shuffled), goalCore(sop))
  assert.notEqual(goalCore(edit(sop, 'head="Rome"', 'head="Paris"')), goalCore(sop))
  assert.notEqual(goalCore(edit(sop, 'semantic-goal.query', 'semantic-goal.task')), goalCore(sop))
})

test('goal-rules with the seed syntax writes the seed goals', async () => {
  for (const {row: n, context, input, goals} of rows) {
    const result = await goalsOf({context, input, strategy: goalRules, reader: stubReader()})
    assert.equal(result.error, null)
    assert.deepEqual(cores(result.goals), cores(goals), `row ${n}`)
    assert.ok(validateGoals({context, input, goals: result.goals.map(g => g.sop)}).valid, `row ${n} passes the checker`)
  }
})

test('the session gives the same goals when the earlier text is sent in one piece or sentence by sentence', async () => {
  for (const {row: n, context, input} of rows) {
    if (!context) continue
    const whole = (await sessionGoals([context, input])).at(-1)
    const split = (await sessionGoals([...partsOf(context).map(p => p.text), input])).at(-1)
    const session = (await sessionGoals([context, input])).flat()
    // Draft 0 ties a constraint to the tasks of the same text, and material runs to the end of its text. Both depend
    // on where texts are cut, so sessions with constraints or material are left out (reported as open).
    if (session.some(g => g.kind === 'constraint' || g.kind === 'material')) continue
    assert.deepEqual(cores(split), cores(whole), `row ${n}`)
  }
})

test('a whole session sent sentence by sentence gives the goals of the one-piece session', async () => {
  let compared = 0
  for (const {row: n, context, input} of rows) {
    const texts = [context, input].filter(Boolean)
    const whole = (await sessionGoals(texts)).flat()
    if (whole.some(g => g.kind === 'constraint' || g.kind === 'material')) continue
    const split = (await sessionGoals(texts.flatMap(t => partsOf(t).map(p => p.text)))).flat()
    assert.deepEqual(cores(split), cores(whole), `row ${n}`)
    compared++
  }
  assert.equal(compared, 9)
})

test('changed input: renaming a person changes only the name', async () => {
  for (const n of [2, 4]) {
    const change = text => text.replaceAll('Anna', 'Ioana').replaceAll('Mara', 'Ilinca')
    const {context, input, goals} = row(n)
    const result = await goalsOf({context: change(context), input: change(input), strategy: goalRules, reader: stubReader(syntax, change)})
    assert.deepEqual(cores(result.goals), cores(goals.map(change)), `row ${n}`)
  }
})

test('changed input: an unrelated statement added to the context changes nothing', async () => {
  const unrelated = 'The museum opens at nine.'
  const reader = stubReader(new Map([...syntax, [unrelated, '@c1 syntax.clause form=declarative verb="opens" subject=$n1\n' +
    '@n1 syntax.nominal dependent="The" head="museum"\n@r1 syntax.relation from=$c1 to=$n2 marker="at"\n@n2 syntax.nominal head="nine"']]))
  for (const {row: n, context, input, goals} of rows) {
    // A pronoun with no antecedent takes any agreeing referent the new statement brings: goal-rules cannot tell an
    // unrelated statement from a related one there, so rows with an unresolved reference are left out (reported).
    if (goals.some(sop => sop.includes('unresolved='))) continue
    const result = await goalsOf({context: [unrelated, context].filter(Boolean).join(' '), input, strategy: goalRules, reader})
    assert.deepEqual(cores(result.goals), cores(goals), `row ${n}`)
  }
})

test('changed input: without the statement that holds the antecedent, the anaphor is unresolved', async () => {
  for (const [n, word] of [[2, 'she'], [6, 'it']]) {
    const {input} = row(n)
    const {goals} = await goalsOf({context: '', input, strategy: goalRules, reader: stubReader()})
    assert.equal(goals.length, 1)
    assert.deepEqual(goals[0].unresolved, [word], `row ${n}`)
    assert.ok(!goals[0].sop.includes('semantic-goal.anaphora') && !goals[0].sop.includes('given='), `row ${n}`)
    assert.ok(validateGoals({input, goals: [goals[0].sop]}).valid)
  }
})

test('input of any length is read part by part, and a part the reader cannot read is reported', async () => {
  // Material runs to the end of its text in draft 0, so the row with material is left out of the long text.
  const plain = rows.filter(r => !r.goals.some(sop => sop.includes('semantic-goal.material')))
  const text = plain.map(r => r.input).join('\n\n')
  const [goals] = await sessionGoals([text])
  assert.equal(goals.length, plain.reduce((sum, r) => sum + r.goals.length, 0))
  assert.deepEqual(validateGoals({input: text, goals: goals.map(g => g.sop)}).findings, [])
  const session = await createGoalSession({strategy: goalRules, reader: stubReader()})
  const {goals: some, error} = await session.send('Where does she live? Nobody wrote this sentence.')
  assert.equal(some.length, 1)
  assert.match(error, /Nobody wrote/u)
  await session.close()
})
