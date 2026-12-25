import {seeded, wordStar} from '../brainvss/model/stars.mjs'
import {matrixKernel} from '../brainvss/model/matrix.mjs'
import {bind, addScaled, addTo, dot, dots, normalise} from './complex.mjs'
import {NOFF, OFFCLIP} from './state.mjs'

const KINDS = ['claim', 'reopen', 'point', 'gather']
const CANDIDATE = 7
const CACHE_VECTOR_BYTES = 4 * 1024 * 1024
// A bounded cache that drops what was used longest ago. The states of a search look at what they built last: a cache
// that takes nothing more once it is full made 5,734 of 7,511 bundles of an 81-word message again, and with each the
// prototype scores that hang on it. What a cache holds never changes a value, only how often it is computed.
class Recent {
  constructor(size) {
    this.size = size
    this.map = new Map()
  }
  get(key) {
    const value = this.map.get(key)
    if (value !== undefined) {
      this.map.delete(key)
      this.map.set(key, value)
    }
    return value
  }
  set(key, value) {
    if (this.map.size >= this.size) this.map.delete(this.map.keys().next().value)
    this.map.set(key, value)
  }
}
const crcTable = Uint32Array.from({length: 256}, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0)
  return i
})
const encoder = new TextEncoder()
function atomId(text) {
  let crc = -1
  for (const b of encoder.encode(text)) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8)
  return ~crc & ((1 << 20) - 1)
}

export function logSumExp(values) {
  const max = Math.max(...values)
  return max + Math.log(values.reduce((sum, v) => sum + Math.exp(v - max), 0))
}

function mix(logits, basis, width) {
  const max = Math.max(...logits)
  const weights = logits.map(x => Math.exp(x - max))
  const total = weights.reduce((sum, v) => sum + v, 0)
  const out = new Float32Array(width)
  for (let r = 0; r < weights.length; r++) addScaled(out, basis.subarray(r * width, (r + 1) * width), weights[r] / total)
  return out
}

function compilePrototypes(tables, width) {
  let compile
  try {
    compile = matrixKernel()
  } catch {
    // The scalar path also supports hosts without WebAssembly SIMD.
    return (table, start, count, vector) =>
      Array.from({length: count}, (_, i) => dot(vector, tables[table], start + i * width))
  }
  const compiled = new Map()
  return (table, start, count, vector) => {
    const key = table + ':' + start
    let rows = compiled.get(key)
    if (!rows) {
      const matrix = tables[table]
      rows = compile(Array.from({length: count}, (_, i) =>
        matrix.subarray(start + i * width, start + (i + 1) * width)))
      compiled.set(key, rows)
    }
    return rows(vector)
  }
}

export class Scorer {
  constructor(metadata, weights, wordCache) {
    this.config = metadata.config
    this.D = this.config.D
    this.width = 2 * this.D
    this.sqrtD = Math.sqrt(this.D)
    this.cacheVectors = Math.floor(CACHE_VECTOR_BYTES / (this.width * Float32Array.BYTES_PER_ELEMENT))
    this.labels = metadata.labels.length
    this.parts = this.config.view >= 3 ? [0, 1, 2, 3, 4, 5, 6, 8, 9] : [0, 1, 2, 3, 4, 5, 6]
    this.actPrototypes = metadata.tensors.Pr.shape[2]
    this.candPrototypes = metadata.tensors.G.shape[2]
    this.w = weights
    this.prototypeDots = compilePrototypes(weights, this.width)
    this.atoms = new Map()
    this.atomIds = new Map()
    this.words = wordCache ?? new Map()
    this.named = new Map()
    this.readCaches = new WeakMap()
  }

  namedStar(name) {
    if (!this.named.has(name)) this.named.set(name, seeded(name, this.D))
    return this.named.get(name)
  }

  word(word) {
    if (!this.words.has(word)) this.words.set(word, wordStar(word, this.D, name => this.namedStar(name)))
    return this.words.get(word)
  }

  // The vector of an atom: itself once it is made, a promise of it the first time.
  atom(atom) {
    if (!this.atomIds.has(atom)) this.atomIds.set(atom, atomId(atom))
    const id = this.atomIds.get(atom)
    if (!this.atoms.has(id)) {
      this.atoms.set(id, seeded('rvss-atom-id:' + id, this.D).then(vector => {
        this.atoms.set(id, vector)
        return vector
      }))
    }
    return this.atoms.get(id)
  }

  async kinds(words, stations, roles) {
    const {config, D, width, w} = this
    const vectors = await Promise.all(words.map(word => this.word(word)))
    const stationVectors = config.hmm && stations.map(row => {
      const out = new Float32Array(width)
      for (const [index, p] of row) addScaled(out, w.Hs.subarray(index * width, (index + 1) * width), p)
      return out
    })
    function windows(rows, basis, lambda, beta, extra) {
      const size = basis.length / width
      return rows.map((_, position) => {
        const window = new Float32Array(width)
        for (let j = 0; j < 7; j++) {
          const q = position + j - 3
          if (q < 0 || q >= rows.length) continue
          const row = rows[q], scale = lambda[j], order = j * D
          for (let i = 0; i < D; i++) {
            const perm = 2 * w.rho[order + i]
            window[2 * i] += scale * row[perm]
            window[2 * i + 1] += scale * row[perm + 1]
          }
          if (!extra) continue
          // Each component takes its word and then its station, window after window, as in one loop.
          const station = stationVectors[q], stationScale = w.lamh[j]
          for (let i = 0; i < D; i++) {
            const perm = 2 * w.rho[order + i]
            window[2 * i] += stationScale * station[perm]
            window[2 * i + 1] += stationScale * station[perm + 1]
          }
        }
        normalise(window)
        const logits = dots(window, basis, size).map(value => beta * value / D)
        if (extra && config.seg) {
          const role = roles[position]
          for (let k = 0; k < role.length; k++) {
            for (let r = 0; r < size; r++) logits[r] += role[k] * w.TRC[k * size + r]
          }
        }
        return mix(logits, basis, width)
      })
    }
    const kinds = windows(vectors, w.K, w.lam, w.beta_k[0], true)
    if (config.k2) {
      const next = windows(kinds, w.K2, w.lam2, w.beta_k2[0], false)
      for (let p = 0; p < kinds.length; p++) addScaled(kinds[p], next[p], w.g2[0])
    }
    if (config.lex && w.gam[0]) {
      for (let p = 0; p < kinds.length; p++) addScaled(kinds[p], vectors[p], w.gam[0])
    }
    const none = new Float32Array(width)
    for (let i = 0; i < width; i += 2) none[i] = 1
    return [...kinds, none]
  }

  readCache(kinds) {
    // Nothing in this cache can escape the originating sequence of kind vectors.
    let cache = this.readCaches.get(kinds)
    if (!cache) {
      cache = {bundles: new Recent(this.cacheVectors), bound: new Recent(this.cacheVectors), actions: new WeakMap(), contextual: new WeakMap()}
      this.readCaches.set(kinds, cache)
    }
    return cache
  }

  // The sum of the terms of one part: at once when every atom of it is made, else when they are.
  bundlePart(kinds, terms, cache) {
    const key = JSON.stringify(terms)
    const memo = cache.bundles.get(key)
    if (memo) return memo
    const waiting = terms.map(([atom]) => this.atom(atom)).filter(vector => vector instanceof Promise)
    if (waiting.length) return Promise.all(waiting).then(() => cache.bundles.get(key) ?? this.sumTerms(key, kinds, terms, cache))
    return this.sumTerms(key, kinds, terms, cache)
  }

  sumTerms(key, kinds, terms, {bundles, bound}) {
    const out = new Float32Array(this.width)
    for (const [atom, offset, token] of terms) {
      const needsBinding = offset !== NOFF || token >= 0
      const term = needsBinding && offset + ':' + token + ':' + atom
      let vector = needsBinding ? bound.get(term) : undefined
      if (!vector) {
        vector = this.atom(atom)
        if (offset !== NOFF) {
          const start = (offset + OFFCLIP) * this.width
          vector = bind(vector, this.w.Zs.subarray(start, start + this.width))
        }
        if (token >= 0) vector = bind(vector, kinds[token])
        if (needsBinding) bound.set(term, vector)
      }
      addTo(out, vector)
    }
    if (terms.length > 1) {
      const divisor = Math.sqrt(terms.length)
      for (let i = 0; i < this.width; i++) out[i] /= divisor
    }
    bundles.set(key, out)
    return out
  }

  async act(kinds, terms, word, legal, roles) {
    const cache = this.readCache(kinds)
    const features = Array.from({length: 10}, () => [])
    for (const [part, ...term] of terms) features[part].push(term)
    let parts = this.parts.map(part => this.bundlePart(kinds, features[part], cache))
    if (parts.some(part => part instanceof Promise)) parts = await Promise.all(parts)
    for (const part of [1, 2, 3]) {
      const input = parts[part]
      let byWord = cache.contextual.get(input)
      if (!byWord) {
        byWord = new Map()
        cache.contextual.set(input, byWord)
      }
      let contextual = byWord.get(word)
      if (!contextual) {
        contextual = bind(input, kinds[word])
        // Held by its bundle: it goes when the bundle does.
        byWord.set(word, contextual)
      }
      parts.push(contextual)
    }
    const {w, width, actPrototypes: count} = this
    const scored = parts.map((vector, part) => {
      let byPart = cache.actions.get(vector)
      if (!byPart) {
        byPart = new Map()
        cache.actions.set(vector, byPart)
      }
      let values = byPart.get(part)
      if (!values) {
        values = new Float64Array(this.labels).fill(NaN)
        byPart.set(part, values)
      }
      return values
    })
    return legal.map(label => {
      let score = w.bias[label]
      for (let part = 0; part < parts.length; part++) {
        const values = scored[part]
        let weighted = values[label]
        if (Number.isNaN(weighted)) {
          const base = (label * parts.length + part) * count * width
          const beta = w.beta[part]
          const scores = this.prototypeDots('Pr', base, count, parts[part]).map(value => beta * value / this.sqrtD)
          weighted = w.u[part] * logSumExp(scores) / beta
          values[label] = weighted
        }
        score += weighted
      }
      const n = kinds.length - 1
      if (this.config.seg && word < n) {
        const next = Math.min(word + 1, n - 1)
        for (let k = 0; k < this.config.seg; k++) {
          score += roles[word][k] * w.TRA[k * this.labels + label]
          score += roles[next][k] * w.TRA[(this.config.seg + k) * this.labels + label]
        }
      }
      return score
    })
  }

  async candidates(kinds, kind, terms, word, top) {
    const move = KINDS.indexOf(kind)
    const {w, width, candPrototypes: count} = this
    return Promise.all(terms.map(async termsForCandidate => {
      const terms = termsForCandidate.filter(([part]) => part === CANDIDATE).map(([, ...term]) => term)
      const v = await this.bundlePart(kinds, terms, this.readCache(kinds))
      const parts = [v, bind(v, kinds[top]), bind(v, kinds[word])]
      let score = w.biasg[move]
      for (const [part, vector] of parts.entries()) {
        const k = move * 3 + part
        const beta = w.betag[k]
        const scores = this.prototypeDots('G', k * count * width, count, vector).map(score => beta * score / this.sqrtD)
        score += w.ug[k] * logSumExp(scores) / beta
      }
      return score
    }))
  }
}
