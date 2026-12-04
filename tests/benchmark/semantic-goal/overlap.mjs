// An overlap score between goal circuits in the manner of Smatch (Cai and Knight 2013, "Smatch: an evaluation metric
// for semantic feature structures"). A circuit is read as triples:
//   (wire, "type", the wire type)            the instance triple of Smatch;
//   (wire, key, value)                       a word, number or atom value (attribute triples);
//   (wire, key, other wire)                  a reference (relation triples).
// The score of two circuits is the largest number of triples that agree under a one-to-one alignment of their wires,
// found by hill climbing from a greedy start and from a few seeded random starts (rows of more than 2,500 wire pairs: from
// the greedy start only), as Smatch does (the search is not
// exhaustive; the score is a lower bound of the best alignment). Precision is that number over the triples of the
// circuit tested, recall over the triples of the written circuit, F1 their harmonic mean.
// A row is scored as one graph: the union of its goal circuits, the wires of each goal kept apart (a copy of a linked
// goal inside a goal circuit counts again, in both the written and the tested goals).
import {parseGoalCircuit} from '../../../lib/semantic-goal.mjs'

/** The triples of a list of goal circuits: {nodes: [id], attrs: Map(id -> Map(triple -> count)), rels: [[from, key, to]]}. */
export function triplesOf(circuits) {
  const nodes = [], attrs = new Map(), rels = []
  circuits.forEach((sop, goal) => {
    let wires
    try { wires = parseGoalCircuit(sop) } catch { wires = [] }
    const id = w => goal + ':' + w
    for (const wire of wires) {
      const node = id(wire.id)
      if (attrs.has(node)) continue
      nodes.push(node)
      const own = new Map([['type=' + wire.type, 1]])
      for (const [key, raw] of wire.slots) {
        if (raw.startsWith('$')) rels.push([node, key, id(raw.slice(1))])
        else own.set(key + '=' + raw, (own.get(key + '=' + raw) ?? 0) + 1)
      }
      attrs.set(node, own)
    }
  })
  // A reference to a wire that is not in the circuit is kept as an attribute (it cannot be aligned).
  const known = new Set(nodes)
  for (let i = rels.length - 1; i >= 0; i--) {
    const [from, key, to] = rels[i]
    if (known.has(to)) continue
    attrs.get(from).set(key + '=?', (attrs.get(from).get(key + '=?') ?? 0) + 1)
    rels.splice(i, 1)
  }
  return {nodes, attrs, rels}
}
const countOf = triples => [...triples.attrs.values()].reduce((sum, m) => sum + [...m.values()].reduce((a, b) => a + b, 0), 0) + triples.rels.length

/** A small seeded random generator (mulberry32), so that a score is the same on every run. */
function random(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** The best number of matching triples between two triple sets found by the search, and the alignment. */
export function align(test, gold, {restarts = 4, seed = 1} = {}) {
  const A = test.nodes, B = gold.nodes
  // Attribute agreement of every pair of wires (multiset intersection, the type triple included).
  const pair = A.map(a => B.map(b => {
    let n = 0
    for (const [t, c] of test.attrs.get(a)) n += Math.min(c, gold.attrs.get(b).get(t) ?? 0)
    return n
  }))
  const goldRels = new Map()
  for (const [f, k, t] of gold.rels) goldRels.set(f + '\u0001' + k + '\u0001' + t, (goldRels.get(f + '\u0001' + k + '\u0001' + t) ?? 0) + 1)
  const indexA = new Map(A.map((a, i) => [a, i]))
  const relsA = test.rels.map(([f, k, t]) => [indexA.get(f), k, indexA.get(t)])
  const score = map => {
    let n = 0
    for (let i = 0; i < A.length; i++) if (map[i] >= 0) n += pair[i][map[i]]
    const used = new Map()
    for (const [f, k, t] of relsA) {
      if (map[f] < 0 || map[t] < 0) continue
      const key = B[map[f]] + '\u0001' + k + '\u0001' + B[map[t]]
      const have = goldRels.get(key) ?? 0
      if ((used.get(key) ?? 0) < have) { used.set(key, (used.get(key) ?? 0) + 1); n++ }
    }
    return n
  }
  // Hill climbing: change one wire's partner (to a free wire or to none) or swap the partners of two wires.
  const climb = start => {
    const map = [...start], taken = new Set(map.filter(b => b >= 0))
    let best = score(map), improved = true
    while (improved) {
      improved = false
      let move = null, gain = 0
      for (let i = 0; i < A.length; i++) {
        const old = map[i]
        for (let b = -1; b < B.length; b++) {
          if (b === old || (b >= 0 && taken.has(b))) continue
          map[i] = b
          const s = score(map) - best
          if (s > gain) { gain = s; move = ['set', i, b] }
        }
        map[i] = old
        for (let j = i + 1; j < A.length; j++) {
          if (map[i] === map[j]) continue
          ;[map[i], map[j]] = [map[j], map[i]]
          const s = score(map) - best
          if (s > gain) { gain = s; move = ['swap', i, j] }
          ;[map[i], map[j]] = [map[j], map[i]]
        }
      }
      if (move) {
        if (move[0] === 'set') { if (map[move[1]] >= 0) taken.delete(map[move[1]]); map[move[1]] = move[2]; if (move[2] >= 0) taken.add(move[2]) }
        else [map[move[1]], map[move[2]]] = [map[move[2]], map[move[1]]]
        best += gain; improved = true
      }
    }
    return {map, best}
  }
  // Greedy start: pairs by attribute agreement, highest first.
  const greedy = new Array(A.length).fill(-1), usedB = new Set()
  const pairs = []
  for (let i = 0; i < A.length; i++) for (let b = 0; b < B.length; b++) if (pair[i][b] > 0) pairs.push([pair[i][b], i, b])
  pairs.sort((x, y) => y[0] - x[0] || x[1] - y[1] || x[2] - y[2])
  for (const [, i, b] of pairs) if (greedy[i] < 0 && !usedB.has(b)) { greedy[i] = b; usedB.add(b) }
  let result = climb(greedy)
  const rand = random(seed)
  // Large rows: the greedy start only (random starts cost too much there; the score stays a lower bound).
  const tries = A.length * B.length > 2500 ? 0 : restarts
  for (let r = 0; r < tries && A.length && B.length; r++) {
    const order = B.map((b, k) => k).sort(() => rand() - 0.5)
    const start = A.map((a, i) => (i < order.length ? order[i] : -1))
    const next = climb(start)
    if (next.best > result.best) result = next
  }
  return {matched: result.best, map: result.map.map((b, i) => [A[i], b >= 0 ? B[b] : null])}
}

/** Smatch-style precision, recall and F1 of tested circuits against written ones (each a list of circuits). */
export function overlap(tested, written, options) {
  const test = triplesOf(tested), gold = triplesOf(written)
  const testCount = countOf(test), goldCount = countOf(gold)
  const {matched} = testCount && goldCount ? align(test, gold, options) : {matched: 0}
  const precision = testCount ? matched / testCount : 0, recall = goldCount ? matched / goldCount : 0
  return {matched, testTriples: testCount, goldTriples: goldCount, precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0}
}
