// The E1 reader decodes greedy and beam histories on CPU. A model-local first-reading.json
// ranks their valid circuits: either five weights (margin, greedy, wires, clauses, cosine) or
// {weights, window, segmenter}: weights over readings.mjs featuresOf + cosine + the syntacticSegmenter agreement
// (seg_scores.py), only greedy and the candidates within `window` nats of the best compete, and `segmenter` is the
// segmenter checkpoint folder relative to the model folder (eval-results/2026-12-06-reranker); "." when model.pt carries it. The remaining slots keep the historical greedy/one-nat beam order.
// Without fitted weights, greedy is preferred and a valid beam circuit can recover a failure.
//   options / environment:
//     modelPath  SOP_NLU_BRAINVSS_MODEL   default .local-data/brainvss/model/current (a folder with model.pt)
//     python     SOP_NLU_BRAINVSS_PYTHON  default python3 when it has torch, else ~/nlp-venv/bin/python
//     device     SOP_NLU_BRAINVSS_DEVICE  cpu (the only one supported; the GPU is never used)
//     readings   SOP_NLU_BRAINVSS_READINGS  1 to 3, best first; default 1
//     delta      SOP_NLU_BRAINVSS_DELTA   default 1 (nats)
//     beam       SOP_NLU_BRAINVSS_BEAM    default 8 (n-best 8, branch 4); 1 runs raw greedy alone
//     timeoutMs  default 600000 per message
import {spawn, spawnSync} from 'node:child_process'
import {existsSync, readFileSync, realpathSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {readerInput} from '../../lib/syntax.mjs'
import {stationPosteriors} from '../../lib/stations.mjs'
import {candidatePool, readingIndices, starInputs, featuresOf, bestIndex} from './readings.mjs'
import {wordLabels} from '../syntactic-segmenter/labels.mjs'
import {readerUnitKinds, unitGroups, unitWorker} from '../../lib/reader-units.mjs'
export {circuitOf, chooseReadings} from './readings.mjs'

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

export const SELECTOR_FEATURES = ['margin', 'greedy', 'wires', 'clauses', 'cosine', 'coordinations', 'relations', 'fragments',
  'parts', 'segTag', 'segStart', 'segNp', 'segSlot', 'segTie']
export function loadSelector(modelPath) {
  const file = join(modelPath, 'first-reading.json')
  if (!existsSync(file)) return null
  const json = JSON.parse(readFileSync(file, 'utf8'))
  const old = ['margin', 'greedy', 'wires', 'clauses', 'cosine']
  const flat = json && !json.weights
  const weights = flat ? json : json?.weights
  const names = Object.keys(weights ?? {})
  if (!weights || (flat ? names.length !== old.length || !old.every(k => k in weights) : !names.every(k => SELECTOR_FEATURES.includes(k)))
    || !names.every(k => Number.isFinite(weights[k]))) throw Error('brainvss: invalid selector coefficients in ' + file)
  const segmenter = !flat && json.segmenter ? join(modelPath, json.segmenter) : null
  // segmenter "." = the model folder itself, when model.pt carries the segmenter as its word-role channel (c21)
  if (names.some(k => k.startsWith('seg')) && !(segmenter && (existsSync(join(segmenter, 'tagger.pt')) || existsSync(join(segmenter, 'model.pt'))))) throw Error('brainvss: selector needs a segmenter checkpoint: ' + file)
  return {weights, window: flat ? Infinity : Number(json.window ?? Infinity), segmenter, star: 'cosine' in weights}
}

export async function openWorker({python = defaultPython(), modelPath = process.env.SOP_NLU_BRAINVSS_MODEL ?? installedModel,
  device = process.env.SOP_NLU_BRAINVSS_DEVICE ?? 'cpu', timeoutMs = 600000} = {}) {
  if (device !== 'cpu') throw Error(`brainvss: device ${device} is not supported (CPU only)`)
  // the GPU is hidden from the worker: the reader runs on the CPU only
  const child = spawn(python, ['-u', workerPath, '--model', modelPath, '--device', 'cpu'], {stdio: ['pipe', 'pipe', 'pipe'], env: {...process.env, CUDA_VISIBLE_DEVICES: '', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1'}})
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
  get defaultReadings() { return Number(process.env.SOP_NLU_BRAINVSS_READINGS ?? 1) },
  async open(options = {}) {
    const env = process.env
    const max = Number(options.readings ?? brainvss.defaultReadings)
    if (!(Number.isInteger(max) && max >= 1 && max <= 3)) throw RangeError('brainvss: readings must be 1, 2 or 3')
    const delta = Number(options.delta ?? env.SOP_NLU_BRAINVSS_DELTA ?? 1)
    const beam = Number(options.beam ?? env.SOP_NLU_BRAINVSS_BEAM ?? 8)
    const configuredPath = options.modelPath ?? env.SOP_NLU_BRAINVSS_MODEL ?? installedModel
    // Pin the checkpoint and its selector together if the installation's current link changes.
    const modelPath = existsSync(configuredPath) ? realpathSync(configuredPath) : configuredPath
    const selector = beam > 1 ? loadSelector(modelPath) : null
    // reader units (lib/reader-units.mjs): "i.e.", "such as" as one input word; opt-in (SOP_NLU_READER_UNITS or options.units)
    const units = readerUnitKinds(options.units ?? []), worker = unitWorker(await openWorker({...options, modelPath}))
    const diagnostics = {projector: 'brainvss', device: 'cpu', model: worker.ready.model, readings: max, delta, beam}
    async function analyse(text) {
      try {
        const input = inputOf(text), groups = units.length ? unitGroups(text, units) : []
        if (groups.length) input.units = groups
        if (!input.words.length) throw Object.assign(Error('The message has no words.'), {status: 'no-graph'})
        const stations = stationPosteriors(text).post
        async function decode(input) {
          const request = {...input, stations, greedyBranch: 3, nbest: beam, branch: 4}
          const useBeam = beam > 1 && (selector !== null || max > 1)
          const res = await worker.ask({...request, greedy: true, beam: useBeam ? beam : 0})
          if (res.error) throw Error(res.error)
          let {candidates, greedyError} = candidatePool(text, res.greedy, res.nbest)
          if (!useBeam && beam > 1 && !candidates.length) {
            const fallback = await worker.ask({...request, greedy: false, beam})
            if (fallback.error) throw Error(fallback.error)
            Object.assign(res, {nbest: fallback.nbest, nbestError: fallback.nbestError, ms_beam: fallback.ms_beam})
            candidates = candidatePool(text, null, res.nbest).candidates
          }
          let first = 0
          if (selector && candidates.length > 1) {
            let cosines = candidates.map(() => 1)
            if (selector.star) {
              const r = await worker.ask({stars: starInputs(text, candidates)})
              if (r.error) throw Error(r.error)
              cosines = r.cosines
            }
            const features = featuresOf(candidates)
            if (selector.segmenter) {
              const labels = candidates.map(c => { try { const L = wordLabels(text, c.sop); return L && {tags: L.tags, starts: L.starts, np: L.np, slot: L.slot, tf: L.tf, tt: L.tt} } catch { return null } })
              const plain = inputOf(text)
              const r = await worker.ask({seg: {words: plain.words, gaps: plain.gaps.map(g => g.slice(0, 3)), labels}, segmenter: selector.segmenter})
              if (r.error) throw Error(r.error)
              r.segScores.forEach((s, i) => Object.assign(features[i], s))
            }
            first = bestIndex(features, cosines, selector.weights, selector.window)
          }
          const readings = readingIndices(candidates, first, max, delta).map(i => candidates[i].sop)
          return {res, readings, greedyError}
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
    // cutLongPieces: lib/segmented-reader.mjs reads a piece of 21+ words in parts (lib/long-piece-cut.mjs).
    return {analyse, propose: analyse, close: worker.close, maxReadings: max, cutLongPieces: true}
  }
}
export default brainvss
