import {PilotState, legalMoves} from './state.mjs'
import {Scorer, logSumExp} from './scorer.mjs'
import {explicitNodes, openAtlas} from './readback.mjs'
import {registerMatrices} from '../brainvss/model/math.mjs'

function bestIndex(scores) {
  let best = 0
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i
  return best
}

export async function openPilot(metadata, buffer, makeRoles, weightOffset = 0) {
  const weights = {}, segmentWeights = {}
  for (const [key, {offset, length, shape, index}] of Object.entries(metadata.tensors)) {
    const data = index ? new Uint32Array(buffer, weightOffset + offset, length) : new Float32Array(buffer, weightOffset + offset, length)
    if (key.startsWith('seg.')) {
      segmentWeights[key] = shape.length === 2
        ? Array.from({length: shape[0]}, (_, i) => data.subarray(i * shape[1], (i + 1) * shape[1]))
        : data
    } else weights[key] = data
  }
  // Segment projections reuse the same SIMD kernel as the portable brainVSS
  // model. The scalar math also works in browsers without SIMD.
  if (typeof WebAssembly !== 'undefined') {
    try { registerMatrices(segmentWeights) } catch (error) {
      if (!(error instanceof WebAssembly.CompileError)) throw error
    }
  }
  const scorer = new Scorer(metadata, weights)
  const atlas = await openAtlas(weights.atlasPermutation, scorer.D === weights.atlasPermutation.length ? word => scorer.word(word) : null)
  const labels = metadata.labels
  const allowed = new Map(Object.entries(metadata.allowed).map(([type, ops]) => [type, new Set(ops)]))
  const beam = metadata.reading.beam ?? 1, sync = metadata.reading.sync ?? false

  async function expand(state, kinds, nextId, context) {
    let legal = legalMoves(state, labels, allowed)
    if (!legal.length) {
      context.forced++
      legal = legalMoves(state, labels, allowed, true)
      if (!legal.length) return []
    }
    const [word, top] = state.binders()
    const scores = await scorer.act(kinds, state.view(metadata.config.view || 1), word, legal, context.roles)
    const partition = logSumExp(scores)
    const order = legal.map((_, i) => i).sort((a, b) => scores[b] - scores[a]).slice(0, beam === 1 ? 1 : 3)
    const moves = []
    for (const i of order) {
      const [op, arg, at] = labels[legal[i]].split(':')
      let id = nextId, move
      if (op === 'place') move = {op, key: arg}
      else if (op === 'close') move = {op, atoms: arg ? arg.split(',').map(x => x.split('=')) : []}
      else if (op === 'open') move = {op, t: arg, at, h: id++}
      else if (op === 'coord') {
        const candidates = state.gatherCands().filter(([h]) => state.node(h).t !== 'coordination')
        const terms = candidates.map(([h, depth, how]) => state.candidateTerms('gather', h, depth, how, arg))
        const scores = await scorer.candidates(kinds, 'gather', terms, word, top)
        const gather = candidates.flatMap(([h], i) => scores[i] > 0 ? [h] : [])
        if (!gather.length && candidates.length) gather.push(candidates[bestIndex(scores)][0])
        gather.sort((a, b) => state.opener(state.node(a)) - state.opener(state.node(b)))
        move = {op, h: id++, at: arg, gather}
      } else {
        const candidates = op === 'claim' ? state.heldItems().filter(([, depth]) => depth > 0) :
          op === 'point' ? state.pointCands() : state.closedReachable()
        if (!candidates.length) continue
        const terms = candidates.map(([h, depth, how]) => state.candidateTerms(op, h, depth, how, op === 'reopen' ? '' : arg))
        const candidateScores = await scorer.candidates(kinds, op, terms, word, top)
        const [h] = candidates[bestIndex(candidateScores)]
        if (op === 'claim') move = {op, item: h, key: arg}
        else if (op === 'point') move = {op, key: arg, target: h}
        else move = {op, chain: state.chainTo(h)}
      }
      moves.push([scores[i] - partition, move, id])
    }
    return moves
  }

  async function read({words, gaps, stations, alts}) {
    if (!words.length) throw Error('The message has no words.')
    if (!Array.isArray(gaps) || gaps.length !== words.length + 1) throw Error('Invalid word gaps')
    if (metadata.config.hmm && stations === undefined) throw Error('no station posteriors for this message')
    const start = performance.now(), n = words.length
    const roles = metadata.config.seg ? await makeRoles(words, gaps, segmentWeights, metadata.segment) : null
    const kinds = await scorer.kinds(words, stations, roles)
    const context = {roles, forced: 0}
    let live = [{score: 0, state: new PilotState(words, gaps), moves: 0, id: 0}], steps = 0
    while (live.some(item => !item.state.done())) {
      if (++steps > (10 * n + 40) * (sync ? beam : 1)) throw Error('too many moves')
      const next = []
      const earliest = Math.min(...live.flatMap(({state}) => state.done() ? [] : [state.p]))
      for (const item of live) {
        const {state, score, moves, id} = item
        if (state.done() || (sync && state.p > earliest)) {
          next.push(item)
          continue
        }
        for (const [delta, move, nextId] of await expand(state, kinds, id, context)) {
          const copy = beam === 1 ? state : state.clone()
          copy.apply(move)
          if (beam > 1 && copy.sincePlace > 12 && next.length + live.length > 1) continue
          next.push({score: score + delta, state: copy, moves: moves + 1, id: nextId})
        }
      }
      if (!next.length) throw Error('no legal move')
      next.sort((a, b) => b.score - a.score)
      if (sync) {
        const buckets = new Map()
        for (const item of next) {
          const bucket = item.state.done() ? 'done' : item.state.p
          if (!buckets.has(bucket)) buckets.set(bucket, [])
          if (buckets.get(bucket).length < beam) buckets.get(bucket).push(item)
        }
        live = [...buckets.values()].flat()
      } else live = next.slice(0, beam)
    }
    const best = live.reduce((a, b) => b.score > a.score ? b : a)
    const beforeAtlas = performance.now()
    const [readback, nodes] = await atlas(best.state)
    const result = {
      nodes: nodes ?? explicitNodes(best.state),
      readback,
      forced: context.forced,
      ms_pilot: beforeAtlas - start,
      ms_readback: performance.now() - beforeAtlas,
    }
    if (alts) {
      result.alts = await Promise.all(live.map(async ({state, score, moves}) => {
        const [, fromAtlas] = state === best.state ? [readback, nodes] : await atlas(state)
        return {nodes: fromAtlas ?? explicitNodes(state), score: Number(score.toFixed(4)), moves}
      }))
    }
    return result
  }

  return {read}
}
