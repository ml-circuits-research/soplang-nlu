// The whole candidate pool of a brainVSS model for a list of texts, on the CPU, decoded exactly as
// strategies/brainvss/index.mjs does with a selector (greedy branch 3 + beam 8, n-best 8, branch 4; the retry with the
// original list gaps when a text with a line break has no valid circuit), plus the star cosine of every candidate.
//   node run-scripts/2026-12-06-reranker/decode.mjs <model dir> <texts.jsonl> <out.jsonl> [i/n]
// texts.jsonl: lines {text, ...}; every other field is copied. out.jsonl: the input fields plus
// {candidates: [{core, sop, logp, greedy, beamScores}], cosines, greedyError, retried}. A text already in out.jsonl is skipped.
import {appendFileSync, existsSync, readFileSync, realpathSync} from 'node:fs'
import {inputOf, openWorker} from '../../strategies/brainvss/index.mjs'
import {candidatePool, starInputs} from '../../strategies/brainvss/readings.mjs'
import {stationPosteriors} from '../../lib/stations.mjs'

const [modelDir, inFile, outFile, shard = '0/1'] = process.argv.slice(2)
const [si, sn] = shard.split('/').map(Number)
const done = new Set(existsSync(outFile) ? readFileSync(outFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).text) : [])
const rows = readFileSync(inFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter((r, i) => i % sn === si && !done.has(r.text))
const worker = await openWorker({modelPath: realpathSync(modelDir)})
async function decode(text, input, stations) {
  const res = await worker.ask({...input, stations, greedyBranch: 3, nbest: 8, branch: 4, greedy: true, beam: 8})
  if (res.error) throw Error(res.error)
  return candidatePool(text, res.greedy, res.nbest)
}
for (const row of rows) {
  const text = row.text, t0 = Date.now()
  try {
    const stations = stationPosteriors(text).post
    let input = inputOf(text), pool = await decode(text, input, stations), retried = false
    if (!pool.candidates.length && text.includes('\n')) {
      const original = inputOf(text, {listBoundaries: false})
      if (original.gaps.some((g, i) => g !== input.gaps[i])) {
        const again = await decode(text, original, stations)
        if (again.candidates.length) { pool = again; retried = true }
      }
    }
    const {candidates, greedyError} = pool
    let cosines = candidates.map(() => 1)
    if (candidates.length > 1) {
      const r = await worker.ask({stars: starInputs(text, candidates)})
      if (r.error) throw Error(r.error)
      cosines = r.cosines
    }
    appendFileSync(outFile, JSON.stringify({...row, ms: Date.now() - t0, greedyError, retried, cosines,
      candidates: candidates.map(c => ({core: c.core, sop: c.sop, logp: c.logp, greedy: c.greedy, beamScores: c.beamScores}))}) + '\n')
  } catch (e) {
    appendFileSync(outFile, JSON.stringify({...row, ms: Date.now() - t0, error: String(e.message ?? e), candidates: [], cosines: []}) + '\n')
  }
}
await worker.close()
