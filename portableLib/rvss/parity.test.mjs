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
import {inputs, signedInputs} from './fixtures.mjs'
import {frozenPanel} from '../evaluation/decision-panel.mjs'

const archive = process.env.SOP_NLU_RVSS_PORTABLE_MODEL ?? new URL('../dist/rvss.zip', import.meta.url)


test('rVSS browser pilots match the native checkpoint and beam hypotheses', async t => {
  const model = await loadRvssModel(await readFile(archive))
  const venv = join(homedir(), 'nlp-venv/bin/python')
  const python = process.env.SOP_NLU_RVSS_PYTHON ?? process.env.SOP_PORTABLE_PYTHON ?? (existsSync(venv) ? venv : 'python3')
  const [reference, portable] = await Promise.all([openReference({python}), openPortable({model})])
  t.after(async () => Promise.all([reference.close(), portable.close()]))
  const dataset = process.env.SOP_NLU_RVSS_PARITY_DATASET
  const panel = dataset ? (await frozenPanel(dataset)).rows.map(row => row.text) : []
  let maximumScoreDelta = 0
  for (const text of [...inputs, ...signedInputs, ...panel]) {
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
      const delta = Math.abs(score - expectedScore)
      maximumScoreDelta = Math.max(maximumScoreDelta, delta)
      assert.ok(delta <= 0.00011, text)
    }
  }
  t.diagnostic(inputs.length + signedInputs.length + panel.length + ' messages. Maximum rounded beam score delta: ' + maximumScoreDelta.toFixed(4))
  const strategy = await rvss.open({model, readings: 3})
  t.after(() => strategy.close())
  assert.equal((await strategy.analyse(' ')).analysisDiagnostics.status, 'no-graph')
  const result = await strategy.propose(inputs[0])
  assert.equal(result.analysisDiagnostics.status, 'ok')
  assert.match(result.analyses[0].sop, /syntax\.clause/u)
})

test('signed numeric arguments survive as independently citable values', async t => {
  const model = await loadRvssModel(await readFile(archive))
  const strategy = await rvss.open({model})
  t.after(() => strategy.close())
  for (const text of signedInputs) {
    const {analyses} = await strategy.propose(text)
    for (const value of text.match(/[+-]\d+/g)) {
      assert.ok(analyses[0].sop.includes('="' + value + '"'), text)
    }
  }
})
