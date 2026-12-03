// Compare public API results against the frozen, graded c7 replay, in locked sample order.
import assert from 'node:assert/strict'
import {createReader} from '../../lib/index.mjs'
import {brainvss} from '../../strategies/brainvss/index.mjs'
import {candidatePool} from '../../strategies/brainvss/readings.mjs'
import {normalForm, readJsonl} from '../../tests/benchmark/syntax/lib.mjs'

const [shard, shards] = process.argv.slice(2).map(Number)
const inputs = readJsonl('.local-data/brainvss/first-reading/official.inputs.jsonl')
const rows = readJsonl(new URL('./official.jsonl', import.meta.url))
const options = {strategy: brainvss, python: process.env.SOP_NLU_BRAINVSS_PYTHON,
  modelPath: '.local-data/brainvss/model/v10-ka-c7-slim'}
const multi = await createReader({...options, readings: 3})
const single = await createReader(options)
try {
  for (let i = shard; i < rows.length; i += shards) {
    const {id, text, greedy, nbest} = inputs[i]
    assert.equal(rows[i].id, id)
    const {candidates} = candidatePool(text, greedy, nbest)
    const expected = rows[i].brain.indices.map(j => candidates[j].core)
    const result = await multi.propose(text)
    const cores = result.candidates.map(c => normalForm(text, c.sop).core)
    const matches = JSON.stringify(cores) === JSON.stringify(expected)
    // Check single mode on changes, empty output and a systematic sample of the rest.
    const checkSingle = !matches || !expected.length || rows[i].brain.indices[0] !== 0 || i % 64 === 0
    if (checkSingle) {
      const first = await single.propose(text)
      assert.deepEqual(first.candidates.map(c => normalForm(text, c.sop).core), cores.slice(0, 1), id)
    }
    console.log(JSON.stringify({id, matches, checkSingle, ...(!matches && {sops: result.candidates.map(c => c.sop), error: result.error})}))
  }
} finally { await multi.close(); await single.close() }
