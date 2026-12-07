// brainvss strategy check: the library strategy (index.mjs, worker.py) against the official run's brainVSS outputs,
// which were decoded from precomputed files ($SOP_NLU_LOCAL_DATA/official/2026-11-30-official-1: decode-v8a-ls.sh greedy ->
// v8a-ls-outputs.jsonl; decode-v8alsnb.sh n-best + nbest-readings.mjs --greedy --delta 1 -> v8alsg-d1-outputs.jsonl).
//   node strategies/brainvss/verify-official.mjs [--model <dir>] [--from 0] [--count 200] [--jobs 3] [--readings 3] [--out <file.jsonl>] [--greedy-ref v8a-ls-outputs.jsonl] [--readings-ref v8alsg-d1-outputs.jsonl] (file names in the official folder)
// Checks, per message: the words and gaps equal inputs.jsonl; the station posteriors computed now equal
// stations-fresh.jsonl; the greedy circuit equals v8a-ls-outputs.jsonl; the readings equal v8alsg-d1-outputs.jsonl
// (readings 3 only). Every worker is one process on the CPU, one thread. Prints a summary with ms per message.
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {openWorker, inputOf, circuitOf, chooseReadings, installedModel} from './index.mjs'
import {stationPosteriors} from '../../lib/stations.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const O = LOCAL_DATA + '/official/2026-11-30-official-1/'
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d }
const modelPath = opt('--model', installedModel), from = +opt('--from', 0), count = +opt('--count', 200), jobs = +opt('--jobs', 3)
const max = +opt('--readings', 3), outFile = opt('--out', null)
const jsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const inputs = jsonl(O + 'inputs.jsonl').slice(from, from + count)
const stations = new Map(jsonl(O + 'stations-fresh.jsonl').map(o => [o.key, JSON.stringify(o.post)]))
const greedyRef = new Map(jsonl(O + opt('--greedy-ref', 'v8a-ls-outputs.jsonl')).map(o => [o.text, o]))
const readRef = new Map(jsonl(O + opt('--readings-ref', 'v8alsg-d1-outputs.jsonl')).map(o => [o.text, o]))

const results = new Array(inputs.length)
let next = 0
async function run() {
  const w = await openWorker({modelPath})
  while (next < inputs.length) {
    const i = next++, o = inputs[i], t = Date.now()
    const input = inputOf(o.text), st = stationPosteriors(o.text)
    const res = await w.ask({...input, stations: st.post, greedy: true, greedyBranch: 3, beam: max > 1 ? 8 : 0, nbest: 8, branch: 4})
    const ms = Date.now() - t
    const g = res.greedy?.moves ? circuitOf(o.text, res.greedy.moves) : {error: res.greedy?.error}
    const {readings} = chooseReadings(o.text, res.greedy, res.nbest, {delta: 1, max})
    const G = greedyRef.get(o.text), Rr = readRef.get(o.text)
    results[i] = {id: o.id, text: o.text, ms, msGreedy: res.ms_greedy, msBeam: res.ms_beam ?? null,
      sameInput: JSON.stringify(input) === JSON.stringify({words: o.words, gaps: o.gaps}),
      sameStations: stations.get(o.words.join('\u0001')) === JSON.stringify(st.post),
      sameGreedy: (g.sop ?? null) === (G?.sop ?? null),
      sameReadings: max > 1 ? JSON.stringify(readings) === JSON.stringify(Rr?.readings ?? []) : null,
      sop: g.sop ?? null, error: g.error ?? null, readings, refSop: G?.sop ?? null, refError: G?.error ?? null, refReadings: Rr?.readings ?? null}
  }
  await w.close()
}
const t0 = Date.now()
await Promise.all(Array.from({length: jobs}, run))
const n = results.length, cnt = k => results.filter(r => r[k] === true).length
const ms = k => { const v = results.map(r => r[k]).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? {median: v[v.length >> 1], mean: Math.round(v.reduce((a, b) => a + b, 0) / v.length)} : null }
if (outFile) writeFileSync(outFile, results.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(JSON.stringify({model: modelPath, messages: n, from, sameInput: cnt('sameInput'), sameStations: cnt('sameStations'), sameGreedy: cnt('sameGreedy'),
  sameReadings: max > 1 ? cnt('sameReadings') : null, msGreedy: ms('msGreedy'), msBeam: ms('msBeam'), msTotal: ms('ms'), wallSeconds: Math.round((Date.now() - t0) / 1000), jobs,
  differ: results.filter(r => !r.sameGreedy || r.sameReadings === false || !r.sameStations || !r.sameInput).map(r => r.id)}, null, 1))
