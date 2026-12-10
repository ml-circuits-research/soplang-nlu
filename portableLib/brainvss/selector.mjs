import {seeded, wordStar} from './model/stars.mjs'
import {asset} from 'portable:assets'

const permutation = JSON.parse(asset('brainvss/selector-permutation'))

const TAGS = ['clause.verb.declarative', 'clause.verb.imperative', 'clause.verb.interrogative', 'clause.verb.nonfinite',
  'clause.verb.fragment', 'clause.auxiliary', 'clause.negation', 'clause.modifier', 'clause.discourse',
  'nominal.head', 'nominal.dependent', 'relation.marker', 'relation.negation', 'coordination.conjunction']

const tagIndex = new Map(TAGS.map((tag, index) => [tag, index]))
function normalized(rows) {
  return rows.map(row => {
    const max = Math.max(...row)
    const norm = Math.log(row.reduce((sum, x) => sum + Math.exp(x - max), 0))
    return Float32Array.from(row, x => x - max - norm)
  })
}
export function segmentScores(heads, labels) {
  const headsByName = heads && Object.fromEntries(['tag', 'start', 'np', 'slot', 'tf', 'tt'].map(name => [name, normalized(heads[name])]))
  return labels.map(labels => {
    const scores = {segTag: 0, segStart: 0, segNp: 0, segSlot: 0, segTie: 0, segOk: 0}
    if (!headsByName || !labels) return scores
    const {tag, start, np, slot, tf, tt} = headsByName
    const n = tag.length
    scores.segOk = 1
    for (let i = 0; i < Math.min(n, labels.tags.length); i++) {
      scores.segTag += tag[i][tagIndex.get(labels.tags[i])]
      scores.segStart += start[i][labels.starts[i]]
      scores.segNp += np[i][labels.np[i]]
      if (labels.slot[i] >= 0) scores.segSlot += slot[i][labels.slot[i]]
      if (labels.tf[i] >= 0 && labels.tf[i] < n) scores.segTie += tf[i][labels.tf[i]]
      if (labels.tt[i] >= 0 && labels.tt[i] < n) scores.segTie += tt[i][labels.tt[i]]
    }
    return scores
  })
}

const D = permutation.length
const size = D * 2
const keys = ['head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse',
  'rel', 'to', 'conjunct', 'subject', 'complement', 'ellipsis', 'top', 'att']
const types = ['nominal', 'relation', 'coordination', 'clause.imperative', 'clause.declarative', 'clause.interrogative',
  'clause.fragment', 'clause.nonfinite', 'word']

let fixed
async function stars() {
  const values = await Promise.all([...keys.map(key => seeded('sop-stars-v1:key:' + key, D)),
    ...types.map(type => seeded('sop-stars-v1:type:' + type, D)),
    seeded('sop-stars-v1:value:ambiguous', D), seeded('sop-stars-v1:position', D)])
  const positions = values.at(-1)
  const phase = Float32Array.from(permutation, (_, i) => Math.atan2(positions[i * 2 + 1], positions[i * 2]))
  return {
    keys: Object.fromEntries(keys.map((key, i) => [key, values[i]])),
    types: Object.fromEntries(types.map((type, i) => [type, values[keys.length + i]])),
    ambiguous: values.at(-2), phase
  }
}

function condense(vector) {
  const result = new Float32Array(size)
  for (let i = 0; i < D; i++) {
    const source = 2 * permutation[i]
    const re = vector[source], im = vector[source + 1], mag = Math.hypot(re, im)
    result[2 * i] = mag > 1e-9 ? re / mag : 1
    result[2 * i + 1] = mag > 1e-9 ? im / mag : 0
  }
  return result
}

function addProduct(target, vectors) {
  for (let i = 0; i < size; i += 2) {
    let real = vectors[0][i], imag = vectors[0][i + 1]
    for (let j = 1; j < vectors.length; j++) {
      const x = vectors[j][i], y = vectors[j][i + 1]
      const next = Math.fround(real * x - imag * y)
      imag = Math.fround(real * y + imag * x)
      real = next
    }
    target[i] += real
    target[i + 1] += imag
  }
}

export async function starScores(items) {
  if (items.length <= 1) return items.map(() => 1)
  fixed ??= stars()
  const table = await fixed, positions = new Map(), seededCache = new Map(), words = new Map()
  const typeOf = name => table.types[name] ?? (name.startsWith('clause') ? table.types['clause.fragment'] : table.types[name.split('.')[0]])
  function position(distance) {
    if (!positions.has(distance)) {
      const vector = new Float32Array(size)
      for (let i = 0; i < D; i++) {
        const phase = Math.fround(distance * table.phase[i])
        vector[2 * i] = Math.cos(phase)
        vector[2 * i + 1] = Math.sin(phase)
      }
      positions.set(distance, vector)
    }
    return positions.get(distance)
  }
  const cachedSeed = (name, dimension) => {
    if (!seededCache.has(name)) seededCache.set(name, seeded(name, dimension))
    return seededCache.get(name)
  }
  const allWords = new Set(items.flatMap(item => item.tree?.words ?? []))
  await Promise.all([...allWords].map(async word => words.set(word, await wordStar(word, D, cachedSeed))))
  function compile(tree) {
    if (!tree) return new Float32Array(size)
    const cache = [], busy = new Set()
    function compileWire(i, depth = 0) {
      if (cache[i]) return cache[i]
      if (depth > 60) throw new RangeError('Circuit too deep')
      busy.add(i)
      const wire = tree.wires[i], v = new Float32Array(size)
      for (const [p, key] of wire.w) addProduct(v, [table.keys[key], table.types.word, position(p - wire.a), words.get(tree.words[p])])
      for (const [key, child] of [...wire.c, ...wire.p]) {
        if (!busy.has(child)) addProduct(v, [table.keys[key], typeOf(tree.wires[child].t),
          position(tree.wires[child].a - wire.a), compileWire(child, depth + 1)])
      }
      busy.delete(i)
      if (wire.amb) addProduct(v, [table.keys.att, table.ambiguous])
      cache[i] = condense(v)
      return cache[i]
    }
    const v = new Float32Array(size)
    try {
      tree.wires.forEach((_, i) => compileWire(i))
      for (const i of tree.top) addProduct(v, [table.keys.top, typeOf(tree.wires[i].t), position(tree.wires[i].a), cache[i]])
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      return new Float32Array(size)
    }
    return condense(v)
  }
  const vectors = items.map(item => compile(item.tree))
  const beamScores = items.flatMap(item => item.beamScores)
  const best = beamScores.length ? Math.max(...beamScores) : 0
  const weights = items.map(({beamScores}) => beamScores.reduce((sum, score) => sum + Math.exp(score - best), 0))
  const mixture = Float64Array.from(vectors[0], (_, i) => vectors.reduce((sum, v, j) => sum + weights[j] * v[i], 0))
  const norm = Math.sqrt(mixture.reduce((sum, x) => sum + x * x, 0) * D)
  return vectors.map(v => norm ? v.reduce((sum, x, i) => sum + x * mixture[i], 0) / norm : 0)
}
