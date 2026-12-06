// The ensemble chooser (eval-results/2026-12-06-ensemble-chooser): brainVSS's candidate pool plus rVSS's readings
// (its pick and the other finished hypotheses of its beam), ranked by one weighted sum of features across both readers.
// Used by index.mjs (option ensemble) and by the offline fitting scripts, so that both compute the same numbers.
import {validateSyntax} from '../../lib/syntax.mjs'
import {normalForm} from '../../tests/benchmark/syntax/lib.mjs'
import {writeNodes} from '../rvss/writer.mjs'
import {shapeOf} from './readings.mjs'

// margin given to a candidate that brainVSS cannot reach by forced decoding, and the floor of rVSS's score gap
export const MISS_MARGIN = -20
export const GAP_FLOOR = -10

export const ENSEMBLE_FEATURES = ['margin', 'greedy', 'wires', 'clauses', 'cosine', 'coordinations', 'relations', 'fragments',
  'parts', 'segTag', 'segStart', 'segNp', 'segSlot', 'segTie',
  'rvssPick', 'rvssAlt', 'rvssGap', 'rvssOverlap', 'outside', 'forcedMiss', 'greedyAgree']

/** rVSS worker answer {alts: [{nodes, score}]} -> distinct valid cores [{core, sop, score}], best score first */
export function rvssCandidates(text, alts) {
  const byCore = new Map()
  for (const a of alts ?? []) {
    let sop, form
    try { sop = writeNodes(text, a.nodes) } catch { continue }
    if (!validateSyntax(text, sop).valid) continue
    try { form = normalForm(text, sop) } catch { continue }
    if (!form?.core) continue
    const c = byCore.get(form.core)
    if (!c || c.score < a.score) byCore.set(form.core, {core: form.core, sop, score: a.score})
  }
  return [...byCore.values()].sort((a, b) => b.score - a.score)
}

/** share of core lines two circuits have in common (intersection over union) */
export function overlap(a, b) {
  const A = new Set(a.split('\n')), B = new Set(b.split('\n'))
  let k = 0
  for (const x of A) if (B.has(x)) k++
  return k / (A.size + B.size - k || 1)
}

/**
 * pool: brainVSS candidates [{core, sop, logp, greedy}] (candidatePool order); cosines: their star cosines (or 1s);
 * rc: rvssCandidates, each one not in the pool with forced (brainVSS's forced log probability or null).
 * -> {candidates: [{core, sop, outside}], features: [per candidate, without the seg* scores], compete: [booleans]}
 * The pool keeps its order; rVSS cores not in the pool are appended. Competing: greedy, every pool candidate within
 * `window` nats of the pool's best, and every rVSS candidate.
 */
export function ensembleCandidates(pool, cosines, rc, window = 3) {
  const best = pool.length ? Math.max(...pool.map(c => c.logp)) : 0
  const pick = rc[0]?.core ?? null
  const byCore = new Map(rc.map(x => [x.core, x]))
  const inPool = new Set(pool.map(c => c.core))
  const list = [...pool.map((c, i) => ({core: c.core, sop: c.sop, greedy: Number(!!c.greedy), logp: c.logp, cosine: cosines[i] ?? 1, outside: 0})),
    ...rc.filter(x => !inPool.has(x.core)).map(x => ({core: x.core, sop: x.sop, greedy: 0, logp: x.forced ?? null, cosine: 0, outside: 1}))]
  const features = list.map(c => {
    const x = byCore.get(c.core)
    const margin = c.logp === null ? MISS_MARGIN : Math.max(MISS_MARGIN, c.logp - best)
    return {margin, greedy: c.greedy, ...shapeOf(c.sop), cosine: c.cosine,
      rvssPick: Number(!!pick && c.core === pick), rvssAlt: Number(!!x && c.core !== pick),
      rvssGap: x ? Math.max(GAP_FLOOR, x.score - rc[0].score) : GAP_FLOOR, rvssOverlap: pick ? overlap(c.core, pick) : 0,
      outside: c.outside, forcedMiss: Number(c.outside === 1 && c.logp === null), greedyAgree: Number(c.greedy === 1 && !!pick && c.core === pick)}
  })
  const compete = list.map((c, i) => c.greedy === 1 || byCore.has(c.core) || (c.outside === 0 && features[i].margin >= -window))
  return {candidates: list.map(({core, sop, outside}) => ({core, sop, outside})), features, compete}
}

/** the competing candidate with the highest weighted sum (the first one on a tie: greedy, then pool order) */
export function chooseIndex(features, compete, weights) {
  let best = -1, bestScore = -Infinity
  for (const [i, f] of features.entries()) {
    if (!compete[i]) continue
    let s = 0
    for (const [name, w] of Object.entries(weights)) s += w * (f[name] ?? 0)
    if (s > bestScore) { bestScore = s; best = i }
  }
  return best
}
