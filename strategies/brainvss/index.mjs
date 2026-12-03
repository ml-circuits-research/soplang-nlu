// The brainvss strategy: the E1 reader of brainVSS (README.md, e1/README.md) behind the library API. A Python worker
// (worker.py) loads the model once and decodes each message with e1/decode.py: greedy, and (for more than one reading)
// a beam with an n-best list. The decoded moves become circuits here with the same code as e1/write.mjs (oracle2.mjs
// replay, checked by validateSyntax), and the readings are chosen as the official benchmark's nbest-readings.mjs does:
// the greedy circuit first, then every other valid circuit of the n-best whose log-score is within `delta` of the n-best's
// best, each circuit once, at most `readings` in all. The station posteriors per word (the HMM input of the reader) are
// computed per message by lib/stations.mjs (default station model webmeet-2026-11-27, the one the reader was trained with).
//   options / environment:
//     modelPath  SOP_NLU_BRAINVSS_MODEL   default .local-data/brainvss/model/current (a folder with model.pt)
//     python     SOP_NLU_BRAINVSS_PYTHON  default python3 when it has torch, else ~/nlp-venv/bin/python
//     device     SOP_NLU_BRAINVSS_DEVICE  cpu (the only one supported; the GPU is never used)
//     readings   SOP_NLU_BRAINVSS_READINGS  1 (greedy only, fast) to 3; default 3
//     delta      SOP_NLU_BRAINVSS_DELTA   default 1 (nats)
//     beam       SOP_NLU_BRAINVSS_BEAM    default 8 (n-best 8, branch 4, as the official run)
//     timeoutMs  default 600000 per message
import {spawn, spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {readerInput, validateSyntax} from '../../lib/syntax.mjs'
import {stationPosteriors} from '../../lib/stations.mjs'
import {replay} from '../rvss/hierarchy-checks/v2/oracle2.mjs'
import {normalForm} from '../../tests/benchmark/syntax/lib.mjs'

const workerPath = fileURLToPath(new URL('./worker.py', import.meta.url))
export const installedModel = fileURLToPath(new URL('../../.local-data/brainvss/model/current', import.meta.url))

// the reader's words and gaps: lib/syntax.mjs readerInput (the same as the training records, rvss model/export.mjs)
export const inputOf = readerInput

function defaultPython() {
  if (process.env.SOP_NLU_BRAINVSS_PYTHON) return process.env.SOP_NLU_BRAINVSS_PYTHON
  const venv = join(homedir(), 'nlp-venv/bin/python')
  const hasTorch = spawnSync('python3', ['-c', 'import torch'], {stdio: 'ignore'}).status === 0
  return hasTorch || !existsSync(venv) ? 'python3' : venv
}

/** decoded moves -> {sop} or {error}, as e1/write.mjs */
export function circuitOf(text, moves) {
  try {
    const sop = replay(text, moves), v = validateSyntax(text, sop)
    return v.valid ? {sop} : {error: 'invalid circuit: ' + (v.findings?.[0]?.code ?? 'invalid')}
  } catch (e) { return {error: 'replay: ' + e.message} }
}
const coreOf = (text, sop) => { try { return normalForm(text, sop)?.core ?? null } catch { return null } }

/** the readings of one decoded message, as nbest-readings.mjs --greedy: [sop, ...] */
export function chooseReadings(text, greedy, nbest, {delta = 1, max = 3} = {}) {
  const picked = [], cores = []
  const g = greedy?.moves ? circuitOf(text, greedy.moves) : null
  if (g?.sop) { const c = coreOf(text, g.sop); if (c) { picked.push(g.sop); cores.push(c) } }
  if (max > 1 && nbest?.length) {
    const nb = nbest.map(r => { const c = circuitOf(text, r.moves); return c.sop ? {sop: c.sop, core: coreOf(text, c.sop), logp: r.logp} : null })
      .filter(r => r && r.core).sort((a, b) => b.logp - a.logp)
    const best = nb.length ? nb[0].logp : 0
    for (const r of nb) if (r.logp >= best - delta && !cores.includes(r.core) && picked.length < max) { picked.push(r.sop); cores.push(r.core) }
  }
  return {readings: picked, greedyError: g?.error ?? greedy?.error ?? null}
}

export async function openWorker({python = defaultPython(), modelPath = process.env.SOP_NLU_BRAINVSS_MODEL ?? installedModel,
  device = process.env.SOP_NLU_BRAINVSS_DEVICE ?? 'cpu', timeoutMs = 600000} = {}) {
  if (device !== 'cpu') throw Error(`brainvss: device ${device} is not supported (CPU only)`)
  // the GPU is hidden from the worker: the reader runs on the CPU only
  const child = spawn(python, ['-u', workerPath, '--model', modelPath, '--device', 'cpu'], {stdio: ['pipe', 'pipe', 'pipe'], env: {...process.env, CUDA_VISIBLE_DEVICES: ''}})
  let stderr = ''
  child.stderr.setEncoding('utf8').on('data', c => { stderr = (stderr + c).slice(-2000) })
  child.stdin.on('error', () => {})
  const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]()
  const read = async (what, ms) => {
    let timer
    const r = await Promise.race([lines.next(), new Promise((_, no) => { timer = setTimeout(() => no(Error('brainvss ' + what + ' timed out')), ms) })]).finally(() => clearTimeout(timer))
    if (r.done) throw Error('brainvss worker exited: ' + stderr.trim())
    return JSON.parse(r.value)
  }
  const ready = await read('startup', Math.max(timeoutMs, 300000))
  if (ready.ready !== true) throw Error('brainvss worker not ready: ' + stderr.trim())
  let pending = Promise.resolve(), id = 0
  function ask(input) {
    const next = pending.then(async () => {
      const req = {id: ++id, ...input}
      child.stdin.write(JSON.stringify(req) + '\n')
      const res = await read('reading', timeoutMs)
      if (res.id !== req.id) throw Error('brainvss worker answered another request')
      return res
    })
    pending = next.catch(() => {})
    return next
  }
  return {ask, ready, close: async () => { child.stdin.end(); child.kill() }}
}

export const brainvss = {
  name: 'brainvss',
  schema: 'syntax',
  async open(options = {}) {
    const env = process.env
    const max = Number(options.readings ?? env.SOP_NLU_BRAINVSS_READINGS ?? 3)
    if (!(Number.isInteger(max) && max >= 1 && max <= 3)) throw RangeError('brainvss: readings must be 1, 2 or 3')
    const delta = Number(options.delta ?? env.SOP_NLU_BRAINVSS_DELTA ?? 1)
    const beam = Number(options.beam ?? env.SOP_NLU_BRAINVSS_BEAM ?? 8)
    const worker = await openWorker(options)
    const diagnostics = {projector: 'brainvss', device: 'cpu', model: worker.ready.model, readings: max, delta, beam}
    async function analyse(text) {
      try {
        const input = inputOf(text)
        if (!input.words.length) throw Object.assign(Error('The message has no words.'), {status: 'no-graph'})
        const stations = stationPosteriors(text).post
        async function decode(input) {
          const res = await worker.ask({...input, stations, greedy: true, greedyBranch: 3,
            beam: max > 1 ? beam : 0, nbest: beam, branch: 4})
          if (res.error) throw Error(res.error)
          return {res, ...chooseReadings(text, res.greedy, res.nbest, {delta, max})}
        }
        let result = await decode(input)
        let usedOriginalListGaps = false
        let msGreedy = result.res.ms_greedy, msBeam = result.res.ms_beam ?? null
        // A legal reading can depend on keeping the original punctuation around the labels.
        // Retry that representation only when the marked list yielded no valid candidate.
        if (!result.readings.length && text.includes('\n')) {
          const original = inputOf(text, {listBoundaries: false})
          if (original.gaps.some((gap, i) => gap !== input.gaps[i])) {
            const retry = await decode(original)
            msGreedy += retry.res.ms_greedy
            if (msBeam !== null) msBeam += retry.res.ms_beam
            if (retry.readings.length) { result = retry; usedOriginalListGaps = true }
          }
        }
        const {res, readings, greedyError} = result
        const info = {...diagnostics, ...(usedOriginalListGaps ? {usedOriginalListGaps: true} : {}), status: 'ok', msGreedy, msBeam, greedyLogp: res.greedy?.logp ?? null,
          nbest: res.nbest?.length ?? null, greedyError, nbestError: res.nbestError ?? null}
        if (!readings.length) throw Object.assign(Error(greedyError ?? res.nbestError ?? 'no valid circuit'), {info})
        return {analyses: readings.map(sop => ({sop})), analysisDiagnostics: info}
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return {analyses: [], error: message, analysisDiagnostics: {...(error?.info ?? diagnostics), status: error?.status ?? 'error', error: message}}
      }
    }
    return {analyse, propose: analyse, close: worker.close, maxReadings: max}
  }
}
export default brainvss
