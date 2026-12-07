// The E1 reader decodes greedy and beam histories on CPU. A model-local first-reading.json
// ranks their valid circuits: either five weights (margin, greedy, wires, clauses, cosine) or
// {weights, window, segmenter}: weights over readings.mjs featuresOf + cosine + the syntacticSegmenter agreement
// (seg_scores.py), only greedy and the candidates within `window` nats of the best compete, and `segmenter` is the
// segmenter checkpoint folder relative to the model folder (docs/results/2026-12-06-reranker); "." when model.pt carries it. The remaining slots keep the historical greedy/one-nat beam order.
// Without fitted weights, greedy is preferred and a valid beam circuit can recover a failure.
//   options / environment:
//     modelPath  SOP_NLU_BRAINVSS_MODEL   default $SOP_NLU_LOCAL_DATA/brainvss/model/current (a folder with model.pt)
//     python     SOP_NLU_BRAINVSS_PYTHON  default python3 when it has torch, else ~/nlp-venv/bin/python
//     device     SOP_NLU_BRAINVSS_DEVICE  cpu (the only one supported; the GPU is never used)
//     readings   SOP_NLU_BRAINVSS_READINGS  1 to 3, best first; default 1
//     delta      SOP_NLU_BRAINVSS_DELTA   default 1 (nats)
//     beam       SOP_NLU_BRAINVSS_BEAM    default 8 (n-best 8, branch 4); 1 runs raw greedy alone
//     timeoutMs  default 600000 per message
//     ensemble   SOP_NLU_BRAINVSS_ENSEMBLE  1: the ensemble chooser (ensemble.mjs, docs/results/2026-12-06-ensemble-chooser): an
//                rVSS worker (rvssModel / SOP_NLU_RVSS_MODEL, default its installed model) reads every text too; its readings join
//                the pool and <model>/first-reading-ens.json ranks them all. Default off since 2026-12-06 (owner decision:
//                brainVSS alone here; the combination is its own strategy, strategies/combvss, which sets ensemble 1).
//                Needs beam > 1 (beam 1 stays the fast greedy path).
//     lazyBeam   SOP_NLU_BRAINVSS_LAZY_BEAM  1 (with the ensemble only; off by default, changes readings): when brainVSS's greedy
//                reading and rVSS's first reading have the same core, that is the answer and the beam is skipped
//                (docs/results/2026-12-06-speed). The worker decodes the beam first and greedy from its cache (same readings).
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
import {ENSEMBLE_FEATURES, rvssCandidates, ensembleCandidates, chooseIndex} from './ensemble.mjs'
import {derive} from '../rvss/hierarchy-checks/v2/oracle2.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
export {circuitOf, chooseReadings} from './readings.mjs'

const workerPath = fileURLToPath(new URL('./worker.py', import.meta.url))
export const installedModel = join(LOCAL_DATA, 'brainvss/model/current')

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

// <model>/first-reading-ens.json: {weights over ENSEMBLE_FEATURES, window, mode, segmenter}. mode: 'all' = every rVSS beam
// reading competes, those outside brainVSS's pool scored by forced decoding; 'all-noforce' = the same without forced
// decoding (an outside candidate gets the margin MISS_MARGIN); 'pick' = rVSS's reading alone, forced.
export function loadEnsemble(modelPath) {
  const file = join(modelPath, 'first-reading-ens.json')
  if (!existsSync(file)) throw Error('brainvss: the ensemble needs ' + file)
  const json = JSON.parse(readFileSync(file, 'utf8'))
  const names = Object.keys(json.weights ?? {})
  if (!names.length || !names.every(k => ENSEMBLE_FEATURES.includes(k) && Number.isFinite(json.weights[k]))) throw Error('brainvss: invalid ensemble weights in ' + file)
  const segmenter = json.segmenter ? join(modelPath, json.segmenter) : null
  if (!segmenter) throw Error('brainvss: the ensemble needs a segmenter: ' + file)
  const mode = ['pick', 'all', 'all-noforce'].includes(json.mode) ? json.mode : 'all'
  return {weights: json.weights, window: Number(json.window ?? 3), mode, segmenter}
}

export async function openWorker({python = defaultPython(), modelPath = process.env.SOP_NLU_BRAINVSS_MODEL ?? installedModel,
  device = process.env.SOP_NLU_BRAINVSS_DEVICE ?? 'cpu', timeoutMs = 600000, preload = []} = {}) {
  if (device !== 'cpu') throw Error(`brainvss: device ${device} is not supported (CPU only)`)
  // the GPU is hidden from the worker: the reader runs on the CPU only
  const child = spawn(python, ['-u', workerPath, '--model', modelPath, '--device', 'cpu', ...(preload.length ? ['--preload', preload.join(',')] : [])], {stdio: ['pipe', 'pipe', 'pipe'], env: {...process.env, CUDA_VISIBLE_DEVICES: '', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1'}})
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
    // off by default (brainVSS alone); strategies/combvss passes ensemble: '1', SOP_NLU_BRAINVSS_ENSEMBLE=1 turns it on here
    const ens = beam > 1 && String(options.ensemble ?? env.SOP_NLU_BRAINVSS_ENSEMBLE ?? '0') === '1' ? loadEnsemble(modelPath) : null
    // lazyBeam (SOP_NLU_BRAINVSS_LAZY_BEAM=1, combVSS only; off by default, changes readings): the beam only when brainVSS's
    // greedy reading and rVSS's first reading differ (docs/results/2026-12-06-speed)
    const lazy = ens !== null && String(options.lazyBeam ?? env.SOP_NLU_BRAINVSS_LAZY_BEAM ?? '0') === '1'
    // reader units (lib/reader-units.mjs): "i.e.", "such as" as one input word; opt-in (SOP_NLU_READER_UNITS or options.units)
    // what the selector and the ensemble need is loaded when the worker starts (worker.py --preload), not at the first text
    const preload = [...new Set([selector?.segmenter, ens?.segmenter].filter(Boolean).map(d => 'seg=' + d))]
    if (selector?.star || (ens && 'cosine' in ens.weights)) preload.push('stars')
    const units = readerUnitKinds(options.units ?? []), worker = unitWorker(await openWorker({...options, modelPath, preload}))
    let rvssWorker = null
    if (ens) {
      const {openWorker: openRvss} = await import('../rvss/index.mjs')
      rvssWorker = await openRvss({python: options.rvssPython ?? env.SOP_NLU_RVSS_PYTHON ?? (options.python ?? defaultPython()),
        modelPath: options.rvssModel ?? env.SOP_NLU_RVSS_MODEL ?? undefined, device: 'cpu', timeoutMs: options.timeoutMs ?? 600000})
    }
    // hints (SOP_NLU_SEGMENTER_HINTS=<hints.pt>, read by the worker): the semantic-goal hint heads of syntacticSegmenter, from
    // the same encoder pass as brainVSS's word-role channel (strategies/syntactic-segmenter/hints.py); the reading is unchanged
    const hintsOn = !!(options.hints ?? env.SOP_NLU_SEGMENTER_HINTS), hintLog = []
    const diagnostics = {projector: options.projector ?? 'brainvss', device: 'cpu', model: worker.ready.model, readings: max, delta, beam, ...(ens ? {ensemble: rvssWorker.ready.model} : {})}
    // the syntacticSegmenter's agreement with each candidate (seg_scores.py through the worker)
    async function segScores(text, list, segmenter) {
      const labels = list.map(c => { try { const L = wordLabels(text, c.sop); return L && {tags: L.tags, starts: L.starts, np: L.np, slot: L.slot, tf: L.tf, tt: L.tt} } catch { return null } })
      const plain = inputOf(text)
      const r = await worker.ask({seg: {words: plain.words, gaps: plain.gaps.map(g => g.slice(0, 3)), labels}, segmenter})
      if (r.error) throw Error(r.error)
      return r.segScores
    }
    async function analyse(text) {
      try {
        const input = inputOf(text), groups = units.length ? unitGroups(text, units) : []
        if (groups.length) input.units = groups
        if (!input.words.length) throw Object.assign(Error('The message has no words.'), {status: 'no-graph'})
        const stations = stationPosteriors(text).post
        // the ensemble: rVSS reads the text while brainVSS decodes it ([] when rVSS has no valid reading)
        const rvssRead = ens ? rvssWorker.ask({...input, stations, alts: true}).then(r => r.error ? [] : rvssCandidates(text, r.alts)).catch(() => []) : null
        let ensInfo = null
        async function decode(input) {
          const request = {...input, stations, greedyBranch: 3, nbest: beam, branch: 4, ...(hintsOn ? {hints: true} : {})}
          const useBeam = beam > 1 && (selector !== null || max > 1 || ens !== null)
          let res
          if (lazy && useBeam) {
            // lazyBeam (opt-in, behaviour-changing): greedy alone first; when rVSS's first reading has the same core, that
            // reading is the answer and the beam is never decoded; otherwise the beam on the same worker cache
            res = await worker.ask({...request, greedy: true, beam: 0})
            if (res.error) throw Error(res.error)
            const g = candidatePool(text, res.greedy, null).candidates[0]
            const r0 = g && (await rvssRead)[0]
            if (g && r0 && r0.core === g.core) { ensInfo = {lazy: 'agree'}; return {res, readings: [g.sop], greedyError: null} }
            const b = await worker.ask({...request, greedy: false, beam, reuse: true})
            if (b.error) throw Error(b.error)
            Object.assign(res, {nbest: b.nbest, nbestError: b.nbestError, ms_beam: b.ms_beam})
          } else res = await worker.ask({...request, greedy: true, beam: useBeam ? beam : 0})
          if (res.error) throw Error(res.error)
          let {candidates, greedyError} = candidatePool(text, res.greedy, res.nbest)
          if (!useBeam && beam > 1 && !candidates.length) {
            const fallback = await worker.ask({...request, greedy: false, beam})
            if (fallback.error) throw Error(fallback.error)
            Object.assign(res, {nbest: fallback.nbest, nbestError: fallback.nbestError, ms_beam: fallback.ms_beam})
            candidates = candidatePool(text, null, res.nbest).candidates
          }
          const rvssAll = ens ? await rvssRead : []
          if (ens && rvssAll.length) {
            const rc = (ens.mode === 'pick' ? rvssAll.slice(0, 1) : rvssAll).map(x => ({...x}))
            const inPool = new Set(candidates.map(c => c.core))
            const add = rc.filter(x => !inPool.has(x.core))
            if (add.length && ens.mode !== 'all-noforce') {
              const moves = add.map(c => { try { return derive(text, c.sop, {late: true}).moves } catch { return null } })
              const f = await worker.ask({...input, stations, force: moves, beam: 4})
              if (f.error) throw Error(f.error)
              add.forEach((x, k) => { x.forced = f.forced?.[k] ?? null })
            }
            let cosines = candidates.map(() => 1)
            if (candidates.length > 1 && 'cosine' in ens.weights) {
              const r = await worker.ask({stars: starInputs(text, candidates)})
              if (r.error) throw Error(r.error)
              cosines = r.cosines
            }
            const E = ensembleCandidates(candidates, cosines, rc, ens.window)
            ;(await segScores(text, E.candidates, ens.segmenter)).forEach((sc, i) => Object.assign(E.features[i], sc))
            const firstE = chooseIndex(E.features, E.compete, ens.weights)
            // the installed selector's choice over the pool alone, for the diagnostics (changed = the ensemble chose otherwise)
            const n = candidates.length
            const poolFirst = selector && n > 1 ? bestIndex(E.features.slice(0, n), cosines, selector.weights, selector.window) : 0
            ensInfo = {changed: n ? firstE !== poolFirst : true, outside: E.candidates[firstE].outside === 1, rvssAgrees: n > 0 && rvssAll[0].core === candidates[poolFirst].core}
            const rest = n ? readingIndices(candidates, Math.max(poolFirst, 0), max, delta).map(i => candidates[i].sop) : []
            const readings = [E.candidates[firstE].sop, ...rest.filter(sop => sop !== E.candidates[firstE].sop)].slice(0, max)
            return {res, readings, greedyError}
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
        if (hintsOn && res.hints) hintLog.push({text, ...res.hints})
        const info = {...diagnostics, ...(usedOriginalListGaps ? {usedOriginalListGaps: true} : {}), ...(ensInfo ? {ensembleChoice: ensInfo} : {}), status: 'ok', msGreedy, msBeam, greedyLogp: res.greedy?.logp ?? null,
          nbest: res.nbest?.length ?? null, greedyError, nbestError: res.nbestError ?? null}
        if (!readings.length) throw Object.assign(Error(greedyError ?? res.nbestError ?? 'no valid circuit'), {info})
        return {analyses: readings.map(sop => ({sop})), analysisDiagnostics: info}
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return {analyses: [], error: message, analysisDiagnostics: {...(error?.info ?? diagnostics), status: error?.status ?? 'error', error: message}}
      }
    }
    // cutLongPieces: lib/segmented-reader.mjs reads a piece of 21+ words in parts (lib/long-piece-cut.mjs).
    // cutShortPieces: a piece of 20 words or fewer is cut at a bracketed passage (paren) and before a line wholly in
    // square brackets (line); on by default since 2026-12-06 (docs/results/2026-12-06-small-fixes-stack/; the colon
    // cut stays off). SOP_NLU_SHORT_CUTS=0 turns it off.
    const close = async () => { await worker.close(); await rvssWorker?.close() }
    // takeHints(): the semantic-goal hints of every text read since the last call ([{text, words, act, person, ref}], one per
    // part read: a long piece read in parts gives one per part), then forgotten
    const takeHints = () => hintLog.splice(0)
    return {analyse, propose: analyse, close, takeHints, maxReadings: max, cutLongPieces: true, cutShortPieces: ['paren', 'line']}
  }
}
export default brainvss
