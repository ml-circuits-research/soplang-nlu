import {openModel} from './model/index.mjs'
import {Decoder} from './decode.mjs'
import {segmentScores, starScores} from './selector.mjs'

const wordKey = (words, gaps) => JSON.stringify([words, gaps.map(gap => Array.from(gap ?? '').slice(0, 3).join(''))])
const elapsed = start => Math.round((performance.now() - start) * 10) / 10
const errorText = error => error instanceof Error ? error.message : String(error)
function workerError(error) {
  const message = errorText(error)
  // The reference worker serializes the terminal decoder exception by Python type.
  return message === 'no finished reading' ? 'RuntimeError: ' + message : message
}

export async function openWorker(options = {}) {
  const model = await openModel(options)
  let prepared = null
  let pending = Promise.resolve(), closed = false
  async function run(request) {
    try {
      if (request.seg) {
        const {words, gaps, labels} = request.seg
        let heads
        if (words.length) {
          const key = wordKey(words, gaps)
          const current = prepared?.wordKey === key ? prepared.message : await model.prepare(words, gaps, [])
          heads = current.segmentHeads
        }
        return {segScores: segmentScores(heads, labels)}
      }
      if (request.stars) return {cosines: await starScores(request.stars)}
      const {words, gaps, stations, greedy = true, beam = 0, nbest = 8, branch = 4, greedyBranch = 3} = request
      const key = JSON.stringify([words, gaps, stations])
      if (!request.reuse || prepared?.key !== key) prepared = {
        key, wordKey: wordKey(words, gaps), message: await model.prepare(words, gaps, stations)
      }
      const {message} = prepared
      async function decode(beamWidth, branchLimit, oracle) {
        const decoder = new Decoder(message, {beam: beamWidth, branch: branchLimit, oracle, branchAtoms: options.branchAtoms})
        try { return {paths: await decoder.read(words, gaps), endGather: false} }
        catch (error) {
          if (errorText(error) !== 'no finished reading') throw error
          decoder.endGather = true
          return {paths: await decoder.read(words, gaps), endGather: true}
        }
      }
      if (request.force) {
        const started = performance.now(), forced = []
        for (const moves of request.force) {
          try {
            const {paths} = moves ? await decode(beam, 1e9, moves) : {paths: []}
            forced.push(paths[0]?.logp ?? null)
          } catch { forced.push(null) }
        }
        return {forced, ms_force: elapsed(started)}
      }
      const result = {}
      if (beam > 1) {
        const started = performance.now()
        try {
          const {paths, endGather} = await decode(beam, branch)
          result.nbest = paths.slice(0, nbest)
          if (endGather) result.nbestEndGather = true
        } catch (error) {
          result.nbest = null
          result.nbestError = workerError(error)
        }
        result.ms_beam = elapsed(started)
      }
      if (greedy) {
        const started = performance.now()
        try {
          const {paths, endGather} = await decode(1, greedyBranch)
          result.greedy = {...paths[0], ...(endGather && {endGather})}
        } catch (error) { result.greedy = {error: workerError(error)} }
        result.ms_greedy = elapsed(started)
      }
      if (request.hints && message.hints) result.hints = {words, ...message.hints}
      return result
    } catch (error) { return {error: workerError(error)} }
  }
  return {
    ready: {ready: true, device: 'cpu', model: model.name ?? 'brainvss'},
    ask(request) {
      if (closed) throw Error('The brainVSS reader is closed.')
      const next = pending.then(() => run(request))
      pending = next.catch(() => {})
      return next
    },
    async close() {
      closed = true
      await pending
      prepared = null
      await model.close?.()
    }
  }
}
