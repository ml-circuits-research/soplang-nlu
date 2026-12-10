import {seeded, wordStar} from '../brainvss/model/stars.mjs'
import {addScaled, bind, dot, normalise} from './complex.mjs'

const WORD_KEYS = {
  nominal: ['head', 'dependent'],
  relation: ['marker', 'negation'],
  coordination: ['conjunction'],
  clause: ['verb', 'auxiliary', 'negation', 'modifier', 'discourse'],
}
const REF_KEYS = {
  nominal: ['rel'],
  relation: ['to'],
  coordination: ['conjunct', 'rel'],
  clause: ['subject', 'complement', 'rel', 'ellipsis', 'conjunct', 'to'],
  M: ['top'],
}
const TYPES = ['nominal', 'relation', 'coordination', 'clause.imperative', 'clause.declarative',
  'clause.interrogative', 'clause.fragment', 'clause.nonfinite']
const ALL_KEYS = new Set(['att', ...Object.values(WORD_KEYS).flat(), ...Object.values(REF_KEYS).flat()])

export function explicitNodes(state) {
  return Object.fromEntries([...state.nodes].map(([h, node]) => [h, {
    type: node.t,
    words: node.words,
    atoms: node.atoms,
    refs: node.refs,
    parent: node.parent,
    key: node.key,
  }]))
}

function atlasWires(state) {
  const handles = [...state.nodes.keys()].sort((a, b) => a - b)
  const index = new Map(handles.map((h, i) => [h, i]))
  const origins = new Map()
  function origin(h) {
    if (!origins.has(h)) {
      const node = state.node(h)
      origins.set(h, Math.min(1e9, ...node.words.map(([p]) => p), ...node.children.map(origin)))
    }
    return origins.get(h)
  }
  return handles.map(h => {
    const node = state.node(h)
    return {
      type: node.t === 'clause' ? 'clause.' + (node.atoms.find(([k]) => k === 'form')?.[1] ?? 'fragment') : node.t,
      anchor: origin(h),
      words: node.words,
      children: node.children.map(c => [state.node(c).key, index.get(c)]),
      refs: node.refs.map(([key, y]) => [key, index.get(y)]),
      ambiguous: node.atoms.some(([key, value]) => key === 'attachment' && value === 'ambiguous'),
      parent: node.parent === 'M' || node.parent === null ? node.parent : index.get(node.parent),
      key: node.key,
    }
  })
}

function sameMap(first, second, valueEqual = (a, b) => a === b) {
  return first.size === second.size && [...first].every(([key, value]) => second.has(key) && valueEqual(value, second.get(key)))
}

const edgeKey = (parent, key, child) => [parent, key, child].join(':')
const pythonEdge = ([parent, key, child]) => `(${parent === 'M' ? "'M'" : parent}, '${key}', ${child})`

export async function openAtlas(permutation, getWord) {
  const D = permutation.length, width = 2 * D, threshold = 5 / Math.sqrt(2 * D)
  const inverse = new Uint32Array(D)
  for (let i = 0; i < D; i++) inverse[permutation[i]] = i

  const [keyRows, typeRows, typeWord, ambiguous, position] = await Promise.all([
    Promise.all([...ALL_KEYS].map(async key => [key, await seeded('sop-stars-v1:key:' + key, D)])),
    Promise.all(TYPES.map(async type => [type, await seeded('sop-stars-v1:type:' + type, D)])),
    seeded('sop-stars-v1:type:word', D),
    seeded('sop-stars-v1:value:ambiguous', D),
    seeded('sop-stars-v1:position', D),
  ])
  const keyStars = new Map(keyRows), typeStars = new Map(typeRows)
  const ambiguousStar = bind(keyStars.get('att'), ambiguous)
  const phi = Float32Array.from({length: D}, (_, i) => Math.atan2(position[2 * i + 1], position[2 * i]))

  function permute(vector, order) {
    const out = new Float32Array(width)
    for (let i = 0; i < D; i++) {
      const from = order[i] * 2
      out[2 * i] = vector[from]
      out[2 * i + 1] = vector[from + 1]
    }
    return out
  }

  return async function readback(state) {
    const wires = atlasWires(state), n = state.n
    const tops = wires.flatMap((wire, i) => wire.parent === 'M' ? [i] : [])
    const positions = new Map()
    function positionStar(offset) {
      if (!positions.has(offset)) {
        const vector = new Float32Array(width)
        for (let i = 0; i < D; i++) {
          const angle = Math.fround(phi[i] * offset)
          vector[2 * i] = Math.cos(angle)
          vector[2 * i + 1] = Math.sin(angle)
        }
        positions.set(offset, vector)
      }
      return positions.get(offset)
    }

    const words = await Promise.all(state.words.map(word => getWord ? getWord(word) : wordStar(word, D)))
    const encoded = []
    function encode(i, trace = new Set()) {
      if (encoded[i]) return encoded[i]
      if (trace.has(i) || trace.size > 60) return null
      const wire = wires[i], vector = new Float32Array(width)
      trace.add(i)
      for (const [p, key] of wire.words) {
        const binding = bind(bind(keyStars.get(key), typeWord), positionStar(p - wire.anchor))
        addScaled(vector, bind(binding, words[p]))
      }
      for (const [key, c] of [...wire.children, ...wire.refs]) {
        const child = encode(c, trace)
        if (!child) return null
        const binding = bind(bind(keyStars.get(key), typeStars.get(wires[c].type)), positionStar(wires[c].anchor - wire.anchor))
        addScaled(vector, bind(binding, child))
      }
      if (wire.ambiguous) addScaled(vector, ambiguousStar)
      trace.delete(i)
      return encoded[i] = permute(normalise(vector, 1e-9, 1), permutation)
    }
    for (let i = 0; i < wires.length; i++) if (!encode(i)) return ['cycle', null]

    const top = new Float32Array(width)
    for (const i of tops) {
      const type = wires[i].type
      addScaled(top, bind(bind(bind(keyStars.get('top'), typeStars.get(type)), positionStar(wires[i].anchor)), encoded[i]))
    }
    normalise(top, 1e-9, 1)

    const candidates = words.map((word, p) => bind(bind(typeWord, positionStar(p)), word))
    for (const [i, wire] of wires.entries()) {
      candidates.push(bind(bind(typeStars.get(wire.type), positionStar(wire.anchor)), encoded[i]))
    }
    const frontier = [['M', top, 'M', 0]], bestWord = new Map(), scores = new Map()
    const found = new Map(), amb = new Map(), edges = new Map()
    for (let step = 0; frontier.length && step < 600; step++) {
      const [i, vector, type, anchor] = frontier.pop()
      const base = type.split('.')[0], keys = [...(WORD_KEYS[base] ?? []), ...REF_KEYS[base]]
      for (const key of keys) {
        const query = bind(bind(vector, keyStars.get(key), true), positionStar(anchor))
        for (const [j, candidate] of candidates.entries()) {
          const score = dot(query, candidate) / D
          if (score <= threshold) continue
          if (j < n) {
            if (!scores.has(j) || score > scores.get(j)) {
              scores.set(j, score)
              bestWord.set(j, [i, key])
            }
            continue
          }
          const child = j - n, childType = wires[child].type
          edges.set(edgeKey(i, key, child), [i, key, child])
          if (found.has(child)) continue
          found.set(child, childType)
          const restored = permute(encoded[child], inverse)
          if (dot(ambiguousStar, restored) / D > threshold) amb.set(child, true)
          frontier.push([child, restored, childType, wires[child].anchor])
        }
      }
    }

    const goldNodes = new Map(), goldWords = new Map(), goldEdges = new Map(), goldAmb = new Map(), goldHold = new Set()
    for (const i of tops) goldEdges.set(edgeKey('M', 'top', i), true)
    for (const [i, wire] of wires.entries()) {
      goldNodes.set(i, wire.type)
      for (const [p, key] of wire.words) goldWords.set(p, [i, key])
      for (const [key, child] of [...wire.children, ...wire.refs]) goldEdges.set(edgeKey(i, key, child), true)
      if (wire.ambiguous) goldAmb.set(i, true)
      if (wire.parent !== null) goldHold.add(edgeKey(wire.parent, wire.key, i))
    }
    if (sameMap(goldNodes, found) && sameMap(goldWords, bestWord, (a, b) => a[0] === b[0] && a[1] === b[1]) &&
        sameMap(goldEdges, edges, () => true) && sameMap(goldAmb, amb)) return ['same', null]
    if (bestWord.size < n) return ['differs (word lost; explicit kept)', null]

    const hold = new Map(), refs = new Map()
    const ordered = [...edges].sort(([a, first], [b, second]) => {
      const holdOrder = Number(goldHold.has(b)) - Number(goldHold.has(a))
      if (holdOrder) return holdOrder
      return pythonEdge(first) < pythonEdge(second) ? -1 : 1
    })
    for (const [, [parent, key, child]] of ordered) {
      if (!hold.has(child)) hold.set(child, [parent, key])
      else {
        if (!refs.has(parent)) refs.set(parent, [])
        refs.get(parent).push([key, child])
      }
    }
    const out = {}
    for (const [i, type] of found) {
      if (!hold.has(i)) return ['differs (unheld wire; explicit kept)', null]
      const [parent, key] = hold.get(i), [base, form] = type.split('.')
      const atoms = form ? [['form', form]] : []
      if (amb.has(i)) atoms.push(['attachment', 'ambiguous'])
      out[i] = {
        type: base,
        words: [...bestWord].flatMap(([p, [owner, k]]) => owner === i ? [[p, k]] : []).sort(([a], [b]) => a - b),
        atoms,
        refs: refs.get(i) ?? [],
        parent,
        key,
      }
    }
    return ['differs', out]
  }
}
