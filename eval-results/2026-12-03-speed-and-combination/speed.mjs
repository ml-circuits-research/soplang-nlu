// Run each mode in a fresh Node coordinator with one persistent Python inference worker.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync, statSync, realpathSync} from 'node:fs'
import {homedir, loadavg} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'

const root = fileURLToPath(new URL('../../', import.meta.url))
const source = join(root, 'eval-results/2026-11-30-official-1')
const [mode, countArg = '1600'] = process.argv.slice(2)
assert(['spacy', 'rvss', 'greedy', 'beam'].includes(mode))
const count = Number(countArg)
assert(Number.isInteger(count) && count >= 1 && count <= 1600)
Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
  OPENBLAS_NUM_THREADS: '1', TORCH_NUM_THREADS: '1', NUMEXPR_NUM_THREADS: '1', TOKENIZERS_PARALLELISM: 'false',
  SOP_STATIONS: 'webmeet-2026-11-27'})
const name = ['greedy', 'beam'].includes(mode) ? 'brainvss' : mode
const trf = join(homedir(), 'models/sop-nlu-trf')
const model = realpathSync(mode === 'spacy' ? process.env.SOP_NLU_SYNTAX_MODEL ??
  join(trf, 'venv/lib/python3.12/site-packages/en_core_web_trf/en_core_web_trf-3.8.0') :
  join(root, '.local-data', name, 'model/current'))
const python = mode === 'spacy' ? process.env.SOP_NLU_SYNTAX_PYTHON ?? join(trf, 'python-trf-one') : join(homedir(), 'nlp-venv/bin/python')
const options = {python, model, modelPath: model, device: 'cpu', readings: mode === 'beam' ? 3 : 1, beam: mode === 'greedy' ? 1 : 8, delta: 1}
const sample = JSON.parse(gunzipSync(readFileSync(join(source, 'sample.json.gz'))))
const hash = s => createHash('sha256').update(s).digest('hex')
assert.equal(hash(JSON.stringify(sample.map(m => m.id))), JSON.parse(readFileSync(join(source, 'sample.lock.json'))).sampleSha256)
const ordered = sample.map(m => ({...m, rank: hash('speed-20261203\0' + m.id)})).sort((a,b) => a.rank.localeCompare(b.rank))
function bytes(path) {
  const s = statSync(path)
  return s.isDirectory() ? readdirSync(path).reduce((n, f) => n + bytes(join(path, f)), 0) : s.size
}
const modelBytes = bytes(model)
const stationBytes = name === 'spacy' ? 0 : bytes(join(root, 'models/stations/webmeet-2026-11-27/model.json'))
const loadStart = loadavg()
const start = performance.now()
const {createReader} = await import('../../lib/index.mjs')
const strategy = (await import('../../strategies/' + name + '/index.mjs'))[name]
const reader = await createReader({strategy, ...options})
const loadMs = performance.now() - start
try {
  for (const {text} of ordered.slice(-12)) await reader.propose(text)
  const timings = []
  let noReading = 0, readings = 0
  for (const {text} of ordered.slice(0, count)) {
    const t = performance.now()
    const result = await reader.propose(text)
    timings.push(performance.now() - t)
    readings += result.candidates.length
    if (!result.candidates.length) noReading++
  }
  assert(readings > 0)
  timings.sort((a,b) => a-b)
  const median = (timings[Math.floor((count-1)/2)] + timings[Math.floor(count/2)]) / 2
  console.log(JSON.stringify({mode, count, model, modelBytes, stationBytes, loadMs, median,
    p90: timings[Math.ceil(.9*count)-1], readings, noReading, loadStart, loadEnd: loadavg()}))
} finally { await reader.close() }
