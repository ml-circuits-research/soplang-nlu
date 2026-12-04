// Run shards independently. Only the locked v11 development records supply labels.
import assert from 'node:assert/strict'
import {createReader} from '../../lib/index.mjs'
import {stationPosteriors} from '../../lib/stations.mjs'
import {openWorker, circuitOf} from '../../strategies/brainvss/index.mjs'
import {rvss} from '../../strategies/rvss/index.mjs'
import {readJsonl, normalForm} from '../../tests/benchmark/syntax/lib.mjs'

const [shard, shards] = process.argv.slice(2).map(Number)
assert(Number.isInteger(shard) && shard >= 0 && shard < shards)
const dev = readJsonl('.local-data/brainvss/e1/v11/dev.inputs.jsonl')
// FIRST_READING_MODEL fits the ranker of another checkpoint; the default is the recorded c7 run.
const allowed = new Set(readJsonl('.local-data/brainvss/first-reading/allowed.jsonl'))
const python = process.env.SOP_NLU_BRAINVSS_PYTHON
const worker = await openWorker({python, modelPath: process.env.FIRST_READING_MODEL ?? '.local-data/brainvss/model/v10-ka-c7-slim'})
const peer = await createReader({strategy: rvss, python, device: 'cpu', modelPath: '.local-data/rvss/model/vsa2k2hmm-d20-e8'})
try {
  for (let i = shard; i < dev.length; i += shards) {
    const {id, text, words, gaps, moves} = dev[i]
    if (!allowed.has(id)) continue
    const gold = normalForm(text, circuitOf(text, moves).sop)?.core
    assert(gold, `Invalid dev label: ${id}`)
    const res = await worker.ask({words, gaps, stations: stationPosteriors(text).post,
      greedy: true, greedyBranch: 3, beam: 8, nbest: 8, branch: 4})
    assert(!res.error, res.error)
    const {candidates} = await peer.propose(text)
    console.log(JSON.stringify({id, text, gold,
      peer: candidates[0] && normalForm(text, candidates[0].sop)?.core, greedy: res.greedy, nbest: res.nbest ?? []}))
  }
} finally { await worker.close(); await peer.close() }
