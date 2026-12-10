import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {readerInput} from '../../lib/syntax.mjs'
import {stationPosteriors} from '../../lib/stations.mjs'
import {openWorker as openReference} from '../../strategies/rvss/index.mjs'
import {loadRvssModel, openWorker as openPortable, rvss} from './index.mjs'

const archive = process.env.SOP_NLU_RVSS_PORTABLE_MODEL ?? new URL('../dist/rvss.zip', import.meta.url)
const inputs = [
  'Draw a red circle.',
  'Move the meeting to Thursday.',
  'The dog chased the ball.',
  'Open the file and show its details.',
  'They are ready because the clock is running.',
  'Show sales over orders, by region as a column chart',
  'Please book the Cedar Room at 10 am and email Marco when it is confirmed.',
  'I need the report before noon. Could you send it to Sarah?',
]

test('rVSS browser pilots match the native checkpoint and beam hypotheses', async t => {
  const model = await loadRvssModel(await readFile(archive))
  const venv = join(homedir(), 'nlp-venv/bin/python')
  const python = process.env.SOP_NLU_RVSS_PYTHON ?? process.env.SOP_PORTABLE_PYTHON ?? (existsSync(venv) ? venv : 'python3')
  const [reference, portable] = await Promise.all([openReference({python}), openPortable({model})])
  t.after(async () => Promise.all([reference.close(), portable.close()]))
  for (const text of inputs) {
    const input = {...readerInput(text), stations: stationPosteriors(text).post, alts: true}
    const [expected, actual] = await Promise.all([reference.ask(input), portable.ask(input)])
    assert.equal(expected.error, undefined, text)
    assert.equal(actual.error, undefined, text)
    assert.deepEqual(actual.nodes, expected.nodes, text)
    assert.equal(actual.readback, expected.readback, text)
    assert.equal(actual.forced, expected.forced, text)
    assert.equal(actual.alts.length, expected.alts.length, text)
    for (const [i, {score, ...hypothesis}] of actual.alts.entries()) {
      const {score: expectedScore, ...expectedHypothesis} = expected.alts[i]
      assert.deepEqual(hypothesis, expectedHypothesis, text)
      assert.ok(Math.abs(score - expectedScore) <= 0.00011, text)
    }
  }
  const strategy = await rvss.open({model})
  t.after(() => strategy.close())
  assert.equal((await strategy.analyse(' ')).analysisDiagnostics.status, 'no-graph')
  const result = await strategy.propose(inputs[0])
  assert.equal(result.analysisDiagnostics.status, 'ok')
  assert.match(result.analyses[0].sop, /syntax\.clause/u)
})
