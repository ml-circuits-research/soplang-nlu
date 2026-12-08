// The asking route of the semantic-goal training data (tests/benchmark/semantic-goal/ask-lib.mjs, flow/ask-engine.mjs,
// workflows/pworker/sg-ask.md): the judged syntax circuit cut per sentence, the questions, the answers read in two
// orders, the filler, and the whole workflow on a fake model (no Qwen).
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {loadTask} from '../../external/Ploinky-Worker/lib/pworker/task.mjs'
import {checkComplete, checkForm} from '../lib/semantic-goal.mjs'
import {agreed, answerWords, askItem, fill, parseAsk, questionsOf, splitGold} from './benchmark/semantic-goal/ask-lib.mjs'
import {analyse} from './benchmark/semantic-goal/ask-select.mjs'
import {AskFlow, fakeClient} from './benchmark/semantic-goal/flow/ask-engine.mjs'
import {pickLines, storeFolder} from './benchmark/semantic-goal/train-ask.mjs'

const LAPTOP = ['I bought a new laptop. It is slow and they never fixed it.', `@n1 syntax.nominal head="I"
@n2 syntax.nominal dependent="a" dependent="new" head="laptop"
@c1 syntax.clause form=declarative subject=$n1 verb="bought" complement=$n2
@n3 syntax.nominal head="It"
@c2 syntax.clause form=declarative subject=$n3 verb="is" modifier="slow"
@n4 syntax.nominal head="they"
@n5 syntax.nominal head="it"
@c3 syntax.clause form=declarative subject=$n4 modifier="never" verb="fixed" complement=$n5
@k1 syntax.coordination conjunct=$c2 conjunct=$c3 conjunction="and"`]

test('the judged circuit of a line is cut per sentence; a coordination stays with its sentence', () => {
  const [text, sop] = LAPTOP
  const {byPiece, missing} = splitGold(text, sop, [{text: 'I bought a new laptop.'}, {text: 'It is slow and they never fixed it.'}])
  assert.deepEqual(missing, [])
  assert.match(byPiece.get('I bought a new laptop.'), /^@n1 .*\n@n2 .*\n@c1 /u)
  assert.equal(byPiece.get('It is slow and they never fixed it.').split('\n').length, 6)
  assert.match(byPiece.get('It is slow and they never fixed it.'), /@k1 syntax\.coordination/u)
})

const SHOPS = ['The shops sold me a laptop and a phone. It is slow and they never fixed it.', `@n1 syntax.nominal dependent="The" head="shops"
@n2 syntax.nominal head="me"
@n3 syntax.nominal dependent="a" head="laptop"
@n4 syntax.nominal dependent="a" head="phone"
@k0 syntax.coordination conjunct=$n3 conjunct=$n4 conjunction="and"
@c1 syntax.clause form=declarative subject=$n1 verb="sold" object=$n2 complement=$k0
@n5 syntax.nominal head="It"
@c2 syntax.clause form=declarative subject=$n5 verb="is" modifier="slow"
@n6 syntax.nominal head="they"
@n7 syntax.nominal head="it"
@c3 syntax.clause form=declarative subject=$n6 modifier="never" verb="fixed" complement=$n7
@k1 syntax.coordination conjunct=$c2 conjunct=$c3 conjunction="and"`]

test('questions: all found, then only those the text can answer (focus); the rules\' certain links not checked', async () => {
  // "they" has no plural thing in the text (the shop is outside it: the rules' job); "it" has one thing only (certain)
  const a = await analyse(...LAPTOP)
  const all = questionsOf(a.read, a.cands)
  assert.deepEqual(all.map(x => [x.kind, x.word, x.chosen ?? null, x.targets.length]), [['ref', 'they', null, 1], ['ref', 'it', 'laptop', 0], ['ref', 'it', 'laptop', 0]])
  assert.match(all[0].text, /«they» refer to \(the agent of «fix»\)/u)
  assert.deepEqual(a.questions, [])
  assert.deepEqual(a.dropped, {outside: 1, certainBound: 2, overMax: 0})
  // two singular things before "it": the rules' choice is uncertain, checked; "they" has one plural thing: certain
  const b = await analyse(...SHOPS)
  assert.deepEqual(b.questions.map(x => [x.id, x.word, x.chosen]), [['Q1', 'it', 'phone'], ['Q2', 'it', 'phone']])
  assert.deepEqual(b.signals, {'bound-uncertain': 2, long: 1})
  assert.equal(b.score, 5); assert.equal(b.band, 'middle')
  const item = askItem(b.read.pieces, b.cands, b.questions)
  assert.match(item, /^2\. «laptop» \(sentence 1\)$/mu)
  assert.match(item, /QUESTIONS \(2\):/u)
})

test('batches: long texts by score, short lines at most 15%', () => {
  const rows = [...Array.from({length: 30}, (_, i) => ({text: 'l' + i, long: true, score: i % 7})), ...Array.from({length: 30}, (_, i) => ({text: 's' + i, long: false, score: 9}))]
  const p = pickLines(rows, 20)
  assert.equal(p.filter(r => !r.long).length, 3)
  assert.deepEqual(p.filter(r => r.long).map(r => r.score).slice(0, 4), [6, 6, 6, 6])
  assert.equal(pickLines(rows.filter(r => !r.long), 20).length, 20)   // no long text left: short lines fill the batch
})

test('answers: both orders must name the same thing', () => {
  const cands = [{n: 1, phrase: 'new laptop', head: 'laptop', piece: 0}, {n: 2, phrase: 'shop', head: 'shop', piece: 1}]
  const qs = [{id: 'Q1', kind: 'ref'}, {id: 'Q2', kind: 'doer'}, {id: 'Q3', kind: 'object'}]
  const f = parseAsk('1 | user | 2', qs, cands, 'forward'), r = parseAsk('2 | user | 2', qs, cands, 'reverse')
  assert.equal(f[0].value.head, 'laptop'); assert.equal(r[0].value.head, 'laptop')
  const {ok, differ} = agreed(qs, f, r)
  assert.deepEqual(ok.map(x => x.question.id), ['Q1', 'Q2'])
  assert.deepEqual(differ.map(x => x.id), ['Q3'])
  assert.equal(parseAsk('1 | user', qs, cands), null)              // one answer missing
  assert.equal(parseAsk('1 | none | 2', qs, cands), null)          // "none" is no doer
  assert.equal(parseAsk('3 | user | 2', qs, cands), null)          // no thing 3
})

test('the validate block of sg-ask.md accepts and refuses what parseAsk does', async () => {
  const task = await loadTask(new URL('../workflows/pworker/sg-ask.md', import.meta.url).pathname)
  const qs = [{id: 'Q1', kind: 'ref'}, {id: 'Q2', kind: 'doer'}]
  const cands = [{n: 1, phrase: 'x', head: 'x', piece: 0}, {n: 2, phrase: 'y', head: 'y', piece: 0}]
  const state = {qCount: 2, nCands: 2, words: qs.map(answerWords)}
  for (const phase of ['begin', 'askAgain']) {
    const validate = new Function('result', task[phase].validate)
    for (const answer of ['1 | user', '0 | assistant', 'none | 2', '1 | none', '3 | user', '1', 'ok | user']) {
      const v = validate.call(state, answer) === true, p = parseAsk(answer, qs, cands) !== null
      assert.equal(v, p, `${phase}: ${answer}`)
    }
  }
})

test('the filler: a doer and an object marked inferred, a thing for an unresolved pronoun; the checks pass', () => {
  const read = {pieces: ['Eat a sandwich now.', 'Ana sent it.'], decisions: [], goals: [
    '@g1 semantic-goal.info concept="eat" theme=$q1 time="now"\n@q1 semantic-goal.query concept="sandwich"',
    '@g1 semantic-goal.info concept="send" tense=past agent=$q1 theme=$q2\n@q1 semantic-goal.query name="Ana"\n@q2 semantic-goal.query quantity=1 animacy=nonhuman']}
  const cands = [{n: 1, phrase: 'sandwich', head: 'sandwich', piece: 0}, {n: 2, phrase: 'Ana', head: 'Ana', piece: 1, name: true}]
  const qs = questionsOf(read, cands)
  assert.deepEqual(qs.map(x => x.kind).sort(), ['doer', 'ref'])
  const answers = qs.map(x => ({question: x, value: x.kind === 'doer' ? cands[1] : cands[0]}))
  const {goals} = fill(read, cands, answers)
  const eat = goals.find(g => g.goal === 0), send = goals.find(g => g.goal === 1)
  assert.match(eat.sop, /concept="eat" agent=\$qa1 theme=\$q1 time="now" inferred=agent/u)
  assert.match(eat.sop, /@qa1 semantic-goal\.query name="Ana"/u)
  assert.match(send.sop, /@q2 semantic-goal\.query concept="sandwich"/u)
  assert.doesNotMatch(send.sop, /inferred/u)                       // a pronoun resolved is said, not inferred
  for (const g of [eat, send]) { assert.deepEqual(g.findings, []); assert.deepEqual(checkForm(g.sop), []); assert.deepEqual(checkComplete(g.sop), []) }
  assert.deepEqual(eat.touched.sort(), ['g1', 'qa1'])
  assert.deepEqual(send.touched, ['q2'])
})

test('the workflow on a fake model: asked twice, filled, judged on the touched wires, nothing written', async () => {
  const home = mkdtempSync(join(tmpdir(), 'sg-ask-'))
  try {
    const a = await analyse(...SHOPS)
    const client = fakeClient()
    const flow = new AskFlow({run: '2026-12-08-train-ask-test', source: 'test', dryRun: true, size: 4, client, home})
    const results = await flow.runRows([{row: {text: SHOPS[0], folder: 'general/test'}, a}])
    await flow.close()
    assert.equal(results.length, 1); assert.ok(results[0].ok, results[0].error)
    assert.equal(flow.counts.rows, 1); assert.equal(flow.counts.questions, 2); assert.equal(flow.counts.answered, 1)
    const k = flow.counts.checks
    assert.equal(k.asked, 2); assert.equal(k.agree + k.differ + k.unsettled, 2)   // the rules' uncertain links: agreed, differed or unsettled
    assert.ok(client.calls.length >= 2)                             // ask and ask again (and the judge when a goal changed)
    const it = [...flow.items.values()][0]
    assert.equal(it.refs.length, flow.counts.agreed)
  } finally { rmSync(home, {recursive: true, force: true}) }
})

test('the rules\' link compared at the end of its chain; a thing is copied only from a thing wire', () => {
  const read = {pieces: ['He sang.', 'Then he left.'], decisions: [], goals: []}
  const x = {id: 'Q1', kind: 'ref', word: 'he', piece: 1, chosen: 'he', decision: {piece: 'Then he left.', word: 'he', n: 1, kind: 'reference'}, targets: []}
  assert.equal(fill(read, [], [{question: x, value: 0}]).refs[0].rules, 'agree')            // "he" ... "he": both outside
  const mary = {n: 1, phrase: 'Mistress Mary', head: 'Mary', piece: 0, name: true}
  assert.equal(fill(read, [mary], [{question: {...x, chosen: 'Mistress Mary'}, value: mary}]).refs[0].rules, 'agree')
  assert.equal(fill(read, [mary], [{question: {...x, chosen: 'lady'}, value: mary}]).refs[0].rules, 'differ')
  // "martha" is the concept of a statement in another goal: the thing is a new query wire, not a copy of that statement
  const r2 = {pieces: ['Her name was martha.', 'She left.'], decisions: [], goals: [
    '@g1 semantic-goal.info concept="leave" tense=past agent=$q1\n@q1 semantic-goal.query quantity=1 animacy=human gender=female',
    '@g1 semantic-goal.info concept="say" agent=user theme=$i1\n@i1 semantic-goal.info concept="martha" tense=past condition=$q2\n@q2 semantic-goal.query modality=possibility']}
  const martha = {n: 1, phrase: 'martha', head: 'martha', piece: 0}
  const [g] = fill(r2, [martha], [{question: {id: 'Q1', kind: 'ref', piece: 1, targets: [{goal: 0, wire: 'q1'}]}, value: martha}]).goals
  assert.equal(g.sop, '@g1 semantic-goal.info concept="leave" tense=past agent=$q1\n@q1 semantic-goal.query concept="martha"')
  assert.deepEqual(g.findings, [])
})

test('the folder of a stored row', () => {
  assert.equal(storeFolder('general/long-texts/oasst2', true), 'texts/long-texts-oasst2')
  assert.equal(storeFolder('general/clinc150', false), 'sentences/clinc150')
  assert.equal(storeFolder('drawing', false), 'sentences/webmeet-drawing')
})
