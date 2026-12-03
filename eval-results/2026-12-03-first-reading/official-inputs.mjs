// Reuse the official decoder's moves and verify the published circuits before reranking.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readJsonl, readSample} from '../../tests/benchmark/syntax/lib.mjs'
import {readingsOf, sopsOfRow} from '../../tests/benchmark/syntax/official/official-lib.mjs'
import {candidatePool, readingIndices} from '../../strategies/brainvss/readings.mjs'

const name = '2026-11-30-official-1'
const run = join('eval-results', name), archive = join('.local-data/official', name)
const index = path => new Map(readJsonl(path).map(row => [row.id, row]))
const greedy = index(join(archive, 'v10-ka-c7-n-decoded.jsonl'))
const beam = index(join(archive, 'v10kac7nb-decoded.jsonl'))
const old = index(join(run, 'readers/brainvss-v10kac7gb.sample.jsonl'))
const rvss = index(join(run, 'readers/rvss-d20.sample.jsonl'))
for (const {text, id} of readSample(join(run, 'sample.json.gz'))) {
  const g = greedy.get(id), b = beam.get(id), r = rvss.get(id), prior = old.get(id)
  assert([g, b, r, prior].every(row => row.text === text))
  const nbest = b.nbest ?? (b.moves ? [b] : [])
  const {candidates: pool} = candidatePool(text, g, nbest)
  assert.deepEqual(readingIndices(pool, 0).map(i => pool[i].core),
    readingsOf(text, sopsOfRow(prior)).map(c => c.core), id)
  console.log(JSON.stringify({id, text, greedy: g, nbest, peer: readingsOf(text, sopsOfRow(r))[0]?.core}))
}
