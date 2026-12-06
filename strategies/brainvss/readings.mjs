// Replay and rank the distinct, schema-valid circuits of one message.
import {parseCircuit, validateSyntax} from '../../lib/syntax.mjs'
import {normalForm} from '../../tests/benchmark/syntax/lib.mjs'
import {replay} from '../rvss/hierarchy-checks/v2/oracle2.mjs'
import {treeOf} from './e7/tree.mjs'

/** decoded moves -> {sop} or {error}, as e1/write.mjs */
export function circuitOf(text, moves) {
  try {
    const sop = replay(text, moves), v = validateSyntax(text, sop)
    return v.valid ? {sop} : {error: 'invalid circuit: ' + (v.findings?.[0]?.code ?? 'invalid')}
  } catch (e) { return {error: 'replay: ' + e.message} }
}

// Greedy first when valid, followed by every valid beam core in descending log probability.
export function candidatePool(text, greedy, nbest) {
  const byCore = new Map()
  let greedyError = greedy?.error ?? null
  function add(path, isGreedy) {
    if (!path?.moves) return
    const {sop, error} = circuitOf(text, path.moves)
    if (isGreedy && error) greedyError = error
    if (!sop) return
    let form
    try { form = normalForm(text, sop) } catch { return }
    if (!form?.core) return
    let c = byCore.get(form.core)
    if (!c) {
      c = {core: form.core, canonical: form.sop, sop, logp: path.logp, greedy: isGreedy, beamScores: []}
      byCore.set(form.core, c)
    }
    c.logp = Math.max(c.logp, path.logp)
    if (!isGreedy) c.beamScores.push(path.logp)
  }
  add(greedy, true)
  for (const path of [...(nbest ?? [])].sort((a, b) => b.logp - a.logp)) add(path, false)
  return {candidates: [...byCore.values()], greedyError}
}

export function starInputs(text, pool) {
  return pool.map(c => ({tree: treeOf(text, c.canonical), beamScores: c.beamScores}))
}

// Reserve the previous alternatives after choosing first from the whole pool.
export function readingIndices(pool, first, max = 3, delta = 1) {
  if (!pool.length) return []
  const best = Math.max(...pool.flatMap(c => c.beamScores))
  const indices = [first]
  for (const [i, c] of pool.entries()) {
    if (i !== first && (c.greedy || c.beamScores.some(score => score >= best - delta))) indices.push(i)
  }
  return indices.slice(0, max)
}

// Circuit shape: counts of wires by type, fragment clauses, and parts (groups of wires joined by any reference,
// relations included: more than 1 = pieces left untied to each other).
export function shapeOf(sop) {
  const wires = parseCircuit(sop), up = new Map(wires.map(w => [w.id, w.id]))
  const find = x => { while (up.get(x) !== x) x = up.get(x); return x }
  for (const w of wires) for (const [, raw] of w.slots) if (raw.startsWith('$') && up.has(raw.slice(1))) up.set(find(raw.slice(1)), find(w.id))
  const type = t => wires.filter(w => w.type === t)
  return {wires: wires.length, clauses: type('syntax.clause').length, coordinations: type('syntax.coordination').length,
    relations: type('syntax.relation').length,
    fragments: type('syntax.clause').filter(w => w.slots.some(([k, v]) => k === 'form' && v === 'fragment')).length,
    parts: new Set(wires.map(w => find(w.id))).size}
}

export function featuresOf(pool, peerCore) {
  const best = Math.max(...pool.map(c => c.logp))
  return pool.map(c => ({margin: c.logp - best, greedy: Number(c.greedy), ...shapeOf(c.sop),
    agreement: Number(c.core === peerCore)}))
}

// Strict comparison retains greedy, then beam order, on a score tie. With a window, only greedy and the candidates
// within `window` nats of the best one compete.
export function bestIndex(candidates, cosines, weights, window = Infinity) {
  let best = -1, bestScore = -Infinity
  for (const [i, candidate] of candidates.entries()) {
    if (!candidate.greedy && candidate.margin < -window) continue
    const score = Object.entries(weights).reduce((sum, [name, weight]) =>
      sum + weight * (name === 'cosine' ? cosines[i] : candidate[name]), 0)
    if (score > bestScore) { bestScore = score; best = i }
  }
  return best
}

// Historical greedy-first ordering, also used to verify the archived decoder.
export function chooseReadings(text, greedy, nbest, {delta = 1, max = 3} = {}) {
  const {candidates, greedyError} = candidatePool(text, greedy, nbest)
  return {readings: readingIndices(candidates, 0, max, delta).map(i => candidates[i].sop), greedyError}
}
