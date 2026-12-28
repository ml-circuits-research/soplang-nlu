// chunker.mjs: portable syntacticChunker inference for Node and the browser (zero dependencies, zero Node imports).
// Loads the single-file weight bundle produced by export.py (raw or gzip-compressed 'SC01') and runs the exact encoder
// and decoder of model.py to emit syntactic-chunk wires straight from message words.
//   const chunker = await loadChunker(arrayBufferOrUint8Array)
//   const res = chunker.read(text)          // {text, words, gaps, marks, chunks, wires}
//   const res = chunker.readWords(text, words, gaps)  // from pre-tokenized words/gaps (model.py write parity)
import {readerInput, wordsOf} from '../../lib/reader-input.mjs'

export const KIND = ['verb', 'nominal', 'auxiliary', 'modifier', 'negation', 'marker', 'conjunction', 'discourse', 'symbol']
export const FORM = ['', 'imperative', 'declarative', 'interrogative', 'nonfinite']
export const ROLE = ['', 'subject', 'complement']
const CLASS_SIZES = [2, KIND.length, 2, FORM.length, ROLE.length, 2]
const CLASS_NAMES = ['first', 'kind', 'negated', 'form', 'role', 'request']
const POINTERS = ['verb', 'near', 'marker']
const MAXPOS = 256, NHASH = 20011, WIDE = 64, EPS = 1e-5

// Standard IEEE 802.3 CRC-32 matching Python zlib.crc32 (for hashed character n-grams).
const CRC = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
  CRC[i] = c >>> 0
}
const UTF8 = new TextEncoder(), DEC = new TextDecoder()
function crc32(str) {
  const b = UTF8.encode(str)
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// IEEE 754 binary16 -> float32 lookup table (65,536 entries, exact for normals, subnormals, zeros, inf, NaN).
let F16 = null
function f16Table() {
  if (F16) return F16
  F16 = new Float32Array(65536)
  for (let h = 0; h < 65536; h++) {
    const s = (h >>> 15) ? -1 : 1, e = (h >>> 10) & 31, f = h & 1023
    F16[h] = e === 0 ? s * f * 5.960464477539063e-8 : e === 31 ? (f ? NaN : s * Infinity) : s * Math.pow(2, e - 15) * (1 + f / 1024)
  }
  return F16
}

// Python-compatible character shape classification (strategies/brainvss/ctxrole/tagger.py shape_of).
const HAS_DIGIT = /\p{Nd}/u, ONLY_NUM = /^[\p{Nd}.,]+$/u, HAS_ALPHA = /\p{L}/u
const HAS_UPPER = /\p{Lu}/u, HAS_LOWER = /\p{Ll}/u, HAS_TITLE = /\p{Lt}/u
const isUpper = s => HAS_UPPER.test(s) && !HAS_LOWER.test(s) && !HAS_TITLE.test(s)
const isLower = s => HAS_LOWER.test(s) && !HAS_UPPER.test(s) && !HAS_TITLE.test(s)
export function shapeOf(w) {
  if (HAS_DIGIT.test(w)) return ONLY_NUM.test(w) ? 1 : 2
  if (!HAS_ALPHA.test(w)) return 3
  const chars = [...w]
  if (isUpper(w) && chars.length > 1) return 4
  if (isUpper(chars[0])) return chars.length === 1 || isLower(chars.slice(1).join('')) ? 5 : 6
  return isLower(w) ? 7 : 0
}

const gramCache = new Map()
export function gramsOf(lw) {
  let g = gramCache.get(lw)
  if (g) return g
  const chars = [...lw], s = ['<', ...chars, '>'], seen = new Set()
  for (const n of [3, 4, 5]) {
    for (let i = 0; i <= s.length - n; i++) seen.add(crc32(s.slice(i, i + n).join('')) % NHASH)
  }
  for (const k of [1, 2, 3]) seen.add(crc32('P:' + chars.slice(0, k).join('')) % NHASH)
  for (const k of [1, 2, 3, 4]) seen.add(crc32('S:' + chars.slice(-k).join('')) % NHASH)
  g = Uint16Array.from([...seen].sort((a, b) => a - b))
  if (gramCache.size > 65536) gramCache.clear()
  gramCache.set(lw, g)
  return g
}

async function maybeGunzip(input) {
  const u8 = input instanceof Uint8Array ? input : ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input)
  if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
    const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  return u8
}

function decodeTensor(bytes, info, keepCompact) {
  const {shape, dtype, offset, bytes: len} = info
  const slice = bytes.subarray(offset, offset + len)
  // Align via copy only if unaligned (export.py always 4-byte aligns offsets).
  const buf = (slice.byteOffset & 3) ? slice.slice() : slice
  if (dtype === 'f32') return {kind: 'f32', shape, data: new Float32Array(buf.buffer, buf.byteOffset, len >>> 2)}
  const rows = shape[0], cols = shape.length > 1 ? shape[1] : 1
  if (dtype === 'i8') {
    const scales = new Float32Array(buf.buffer, buf.byteOffset, rows)
    const q = new Int8Array(buf.buffer, buf.byteOffset + rows * 4, rows * cols)
    if (keepCompact) return {kind: 'i8', shape, scales, q}
    const out = new Float32Array(rows * cols)
    for (let r = 0; r < rows; r++) {
      const s = scales[r], base = r * cols
      for (let c = 0; c < cols; c++) out[base + c] = q[base + c] * s
    }
    return {kind: 'f32', shape, data: out}
  }
  if (dtype === 'f16') {
    const u16 = new Uint16Array(buf.buffer, buf.byteOffset, rows * cols)
    const tab = f16Table()
    if (keepCompact) return {kind: 'f16', shape, u16}
    const out = new Float32Array(rows * cols)
    for (let i = 0; i < out.length; i++) out[i] = tab[u16[i]]
    return {kind: 'f32', shape, data: out}
  }
  throw Error('Unknown tensor dtype: ' + dtype)
}

function addEmbRow(dst, off, table, idx, scale = 1) {
  const cols = table.shape[1], base = idx * cols
  if (table.kind === 'i8') {
    const s = table.scales[idx] * scale, q = table.q
    for (let c = 0; c < cols; c++) dst[off + c] += q[base + c] * s
  } else if (table.kind === 'f16') {
    const tab = f16Table(), u = table.u16
    for (let c = 0; c < cols; c++) dst[off + c] += tab[u[base + c]] * scale
  } else {
    const d = table.data
    for (let c = 0; c < cols; c++) dst[off + c] += d[base + c] * scale
  }
}

// Fast linear projection Y[L, M] = X[L, D] @ W[M, D]^T + b[M] with 4-token weight reuse tiling.
function linear(x, L, D, w, b, M, out) {
  const y = out ?? new Float32Array(L * M), d4 = D & ~3, d8 = D & ~7
  let i = 0
  for (; i + 3 < L; i += 4) {
    const x0 = i * D, x1 = x0 + D, x2 = x1 + D, x3 = x2 + D
    const y0 = i * M, y1 = y0 + M, y2 = y1 + M, y3 = y2 + M
    for (let r = 0; r < M; r++) {
      const wr = r * D, bv = b ? b[r] : 0
      let a0 = bv, a1 = bv, a2 = bv, a3 = bv, c = 0
      for (; c < d4; c += 4) {
        const w0 = w[wr + c], w1 = w[wr + c + 1], w2 = w[wr + c + 2], w3 = w[wr + c + 3]
        a0 += x[x0 + c] * w0 + x[x0 + c + 1] * w1 + x[x0 + c + 2] * w2 + x[x0 + c + 3] * w3
        a1 += x[x1 + c] * w0 + x[x1 + c + 1] * w1 + x[x1 + c + 2] * w2 + x[x1 + c + 3] * w3
        a2 += x[x2 + c] * w0 + x[x2 + c + 1] * w1 + x[x2 + c + 2] * w2 + x[x2 + c + 3] * w3
        a3 += x[x3 + c] * w0 + x[x3 + c + 1] * w1 + x[x3 + c + 2] * w2 + x[x3 + c + 3] * w3
      }
      for (; c < D; c++) {
        const wc = w[wr + c]
        a0 += x[x0 + c] * wc; a1 += x[x1 + c] * wc; a2 += x[x2 + c] * wc; a3 += x[x3 + c] * wc
      }
      y[y0 + r] = a0; y[y1 + r] = a1; y[y2 + r] = a2; y[y3 + r] = a3
    }
  }
  for (; i < L; i++) {
    const xi = i * D, yi = i * M
    for (let r = 0; r < M; r++) {
      const wr = r * D
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, s5 = 0, s6 = 0, s7 = 0, c = 0
      for (; c < d8; c += 8) {
        s0 += x[xi + c] * w[wr + c]; s1 += x[xi + c + 1] * w[wr + c + 1]
        s2 += x[xi + c + 2] * w[wr + c + 2]; s3 += x[xi + c + 3] * w[wr + c + 3]
        s4 += x[xi + c + 4] * w[wr + c + 4]; s5 += x[xi + c + 5] * w[wr + c + 5]
        s6 += x[xi + c + 6] * w[wr + c + 6]; s7 += x[xi + c + 7] * w[wr + c + 7]
      }
      let s = (s0 + s1) + (s2 + s3) + (s4 + s5) + (s6 + s7)
      for (; c < D; c++) s += x[xi + c] * w[wr + c]
      y[yi + r] = b ? s + b[r] : s
    }
  }
  return y
}

function layerNorm(x, L, D, gamma, beta, out) {
  const y = out ?? new Float32Array(L * D)
  for (let i = 0; i < L; i++) {
    const o = i * D
    let mean = 0
    for (let c = 0; c < D; c++) mean += x[o + c]
    mean /= D
    let v = 0
    for (let c = 0; c < D; c++) { const t = x[o + c] - mean; v += t * t }
    const inv = 1 / Math.sqrt(v / D + EPS)
    for (let c = 0; c < D; c++) y[o + c] = (x[o + c] - mean) * inv * gamma[c] + beta[c]
  }
  return y
}

// Exact GELU via Abramowitz & Stegun 7.1.26 erf (max error < 1.5e-7, matches PyTorch nn.GELU default).
function geluInPlace(a) {
  for (let i = 0; i < a.length; i++) {
    const x = a[i], z = Math.abs(x) * Math.SQRT1_2, t = 1 / (1 + 0.3275911 * z)
    const v = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t
    a[i] = 0.5 * x * (1 + Math.sign(x) * (1 - v * Math.exp(-z * z)))
  }
  return a
}

function logSoftmaxRow(src, off, len, dst, dstOff) {
  let mx = -Infinity
  for (let i = 0; i < len; i++) if (src[off + i] > mx) mx = src[off + i]
  let sum = 0
  for (let i = 0; i < len; i++) sum += Math.exp(src[off + i] - mx)
  const lse = mx + Math.log(sum)
  for (let i = 0; i < len; i++) dst[dstOff + i] = src[off + i] - lse
}

function argmax(arr, off, len) {
  let best = 0, mx = arr[off]
  for (let i = 1; i < len; i++) if (arr[off + i] > mx) { mx = arr[off + i]; best = i }
  return best
}

// Exact port of model.py decode(out, n).
function decode(sayLogits, ptrLogits, n) {
  const totalCls = 23
  const p = {}
  let col = 0
  for (let ci = 0; ci < CLASS_NAMES.length; ci++) {
    const name = CLASS_NAMES[ci], K = CLASS_SIZES[ci], arr = new Float32Array(n * K)
    for (let i = 0; i < n; i++) logSoftmaxRow(sayLogits, i * totalCls + col, K, arr, i * K)
    p[name] = arr; col += K
  }
  for (let pi = 0; pi < POINTERS.length; pi++) {
    const name = POINTERS[pi], K = n + 1, src = ptrLogits[pi], arr = new Float32Array(n * K)
    for (let i = 0; i < n; i++) logSoftmaxRow(src, i * K, K, arr, i * K)
    p[name] = arr
  }
  const first = new Int32Array(n), begin = []
  for (let i = 0; i < n; i++) {
    first[i] = (i === 0 || argmax(p.first, i * 2, 2) === 1) ? 1 : 0
    if (first[i]) begin.push(i)
  }
  const G = begin.length, end = begin.map((_, g) => g + 1 < G ? begin[g + 1] : n)
  const of = new Int32Array(n)
  for (let g = 0; g < G; g++) for (let i = begin[g]; i < end[g]; i++) of[i] = g
  const total = (name, K) => {
    const src = p[name], out = new Float64Array(G * K)
    for (let g = 0; g < G; g++) {
      for (let i = begin[g]; i < end[g]; i++) {
        for (let k = 0; k < K; k++) out[g * K + k] += src[i * K + k]
      }
    }
    return out
  }
  const kindT = total('kind', KIND.length), kindG = new Int32Array(G)
  for (let g = 0; g < G; g++) kindG[g] = argmax(kindT, g * KIND.length, KIND.length)
  const negT = total('negated', 2), formT = total('form', FORM.length), roleT = total('role', ROLE.length)
  const marks = {
    first,
    kind: new Int32Array(n),
    request: new Int32Array(n),
    negated: new Int32Array(n),
    form: new Int32Array(n),
    role: new Int32Array(n),
    verb: new Int32Array(n),
    near: new Int32Array(n),
    marker: new Int32Array(n)
  }
  for (let i = 0; i < n; i++) marks.request[i] = i === 0 ? 1 : first[i] ? argmax(p.request, i * 2, 2) : 0
  for (let g = 0; g < G; g++) {
    const kg = kindG[g], ng = argmax(negT, g * 2, 2)
    const fg = kg === 0 ? argmax(formT, g * FORM.length, FORM.length) : 0
    const rg = (kg < 2 || kg === 8) ? argmax(roleT, g * ROLE.length, ROLE.length) : 0
    for (let i = begin[g]; i < end[g]; i++) {
      marks.kind[i] = kg; marks.negated[i] = ng; marks.form[i] = fg; marks.role[i] = rg
    }
  }
  for (const k of POINTERS) {
    const t = total(k, n + 1), to = new Int32Array(G), sure = new Float64Array(G)
    for (let g = 0; g < G; g++) {
      let best = 0, mx = t[g * (n + 1)]
      for (let h = 0; h < G; h++) {
        if (h === g) continue
        const kh = kindG[h]
        const fits = k === 'verb' ? kh === 0 : k === 'near' ? kh < 2 : kh === 5
        if (!fits) continue
        const s = t[g * (n + 1) + begin[h] + 1]
        if (s > mx) { mx = s; best = h + 1 }
      }
      to[g] = best; sure[g] = mx
    }
    if (k !== 'marker') {
      for (let g = 0; g < G; g++) {
        const path = []
        let h = g
        while (h >= 0 && !path.includes(h)) { path.push(h); h = to[h] - 1 }
        if (h >= 0) {
          let weak = path[path.indexOf(h)]
          for (let j = path.indexOf(h) + 1; j < path.length; j++) {
            if (sure[path[j]] < sure[weak]) weak = path[j]
          }
          to[weak] = 0
        }
      }
    }
    for (let g = 0; g < G; g++) {
      const target = to[g] > 0 ? begin[to[g] - 1] + 1 : 0
      for (let i = begin[g]; i < end[g]; i++) marks[k][i] = target
    }
  }
  return marks
}

// Structured chunks + wire text identical to model.py wires(text, words, marks).
export function formatChunks(text, words, marks) {
  if (!words.length) return {chunks: [], wires: ''}
  let at = 0
  const spans = words.map(w => { const s = text.indexOf(w, at); at = s + w.length; return [s, at] })
  const begin = []
  for (let i = 0; i < words.length; i++) if (marks.first[i]) begin.push(i)
  const end = begin.map((_, g) => g + 1 < begin.length ? begin[g + 1] : words.length)
  const byBegin = new Map(begin.map((b, i) => [b, i]))
  const name = b => 'k' + (byBegin.get(b) + 1)
  let request = 0
  const chunks = [], lines = []
  for (let g = 0; g < begin.length; g++) {
    const b = begin[g], e = end[g]
    request += marks.request[b]
    const spanText = text.slice(spans[b][0], spans[e - 1][1])
    const kind = KIND[marks.kind[b]], near = marks.near[b], role = ROLE[marks.role[b]]
    const neg = Boolean(marks.negated[b]), form = FORM[marks.form[b]]
    const mkIdx = marks.marker[b]
    let marker = ''
    if (mkIdx) {
      const mg = byBegin.get(mkIdx - 1)
      marker = words.slice(mkIdx - 1, end[mg]).join(' ').toLowerCase()
    }
    const id = 'k' + (g + 1)
    const verb = near ? name(near - 1) : undefined
    const c = {id, text: spanText, kind, request, first: b, last: e - 1, start: spans[b][0], end: spans[e - 1][1]}
    if (verb) c.verb = verb
    if (role) c.role = role
    if (marker) c.marker = marker
    if (neg) c.negated = true
    if (form) c.form = form
    chunks.push(c)
    lines.push(`@${id} syntactic-chunk text=${JSON.stringify(spanText)} kind=${kind} request=${request}` +
      (verb ? ` verb=$${verb}` : '') + (role ? ` role=${role}` : '') +
      (marker ? ` marker=${JSON.stringify(marker)}` : '') + (neg ? ' negated=true' : '') +
      (form ? ` form=${form}` : ''))
  }
  return {chunks, spans, wires: lines.join('\n')}
}

export async function loadChunker(source, {wasm} = {}) {
  const bytes = await maybeGunzip(source)
  if (bytes.length < 8 || DEC.decode(bytes.subarray(0, 4)) !== 'SC01') throw Error('Invalid syntacticChunker weight file')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const hlen = view.getUint32(4, true)
  const header = JSON.parse(DEC.decode(bytes.subarray(8, 8 + hlen)))
  const base = 8 + hlen + ((4 - (8 + hlen) % 4) % 4)
  const payload = bytes.subarray(base)
  const compact = new Set(['body.word.weight', 'body.grams.weight'])
  const T = {}
  for (const info of header.tensors) T[info.name] = decodeTensor(payload, info, compact.has(info.name))
  const {d: D, layers: NL, heads: NH, ff: FF} = header.cfg, dh = D / NH, scale = 1 / Math.sqrt(dh)
  const wordMap = new Map(header.words.map((w, i) => [w, i]))
  const gapMap = new Map(header.gaps.map((g, i) => [g, i]))

  // Optional WASM linear kernel (wireVM-webmeet/models/common/assets/kernels.wasm): linear(out, w, x, b, n, d), d % 8 === 0.
  let runLinear = linear
  let wasmStore = null
  if (wasm && D % 8 === 0 && FF % 8 === 0) {
    const {memory, linear: wasmLinear, __heap_base: heap} = (await WebAssembly.instantiate(wasm)).instance.exports
    const maxIn = Math.max(D, FF), maxOut = Math.max(3 * D, FF, 2 * WIDE * POINTERS.length, 23)
    const matSpecs = []
    const addSpec = (wKey, bKey, M, K) => {
      const w = T[wKey].data, b = T[bKey].data
      matSpecs.push({w, b, M, K})
      return matSpecs.length - 1
    }
    const layerIdx = Array.from({length: NL}, (_, l) => {
      const p = `body.enc.layers.${l}.`
      return {
        inM: addSpec(p + 'self_attn.in_proj_weight', p + 'self_attn.in_proj_bias', 3 * D, D),
        outM: addSpec(p + 'self_attn.out_proj.weight', p + 'self_attn.out_proj.bias', D, D),
        l1M: addSpec(p + 'linear1.weight', p + 'linear1.bias', FF, D),
        l2M: addSpec(p + 'linear2.weight', p + 'linear2.bias', D, FF)
      }
    })
    const sayM = addSpec('say.weight', 'say.bias', 23, D)
    const ptM = addSpec('point.weight', 'point.bias', 2 * WIDE * POINTERS.length, D)
    const heapBase = Number(heap)
    const xPtr = heapBase
    const yPtr = xPtr + maxIn * 4
    let ptr = yPtr + maxOut * 4
    let totalBytes = ptr
    for (const s of matSpecs) totalBytes += (s.w.length + s.b.length) * 4
    if (totalBytes > memory.buffer.byteLength) {
      memory.grow(Math.ceil((totalBytes - memory.buffer.byteLength) / 65536))
    }
    const mats = matSpecs.map(s => {
      const wPtr = ptr
      new Float32Array(memory.buffer, wPtr, s.w.length).set(s.w)
      ptr += s.w.length * 4
      const bPtr = ptr
      new Float32Array(memory.buffer, bPtr, s.b.length).set(s.b)
      ptr += s.b.length * 4
      return {wPtr, bPtr, M: s.M, K: s.K}
    })
    const xView = new Float32Array(memory.buffer, xPtr, maxIn)
    const yView = new Float32Array(memory.buffer, yPtr, maxOut)
    runLinear = (x, L, K, mat, _b, M, out) => {
      const y = out ?? new Float32Array(L * M)
      for (let i = 0; i < L; i++) {
        xView.set(x.subarray(i * K, i * K + K))
        wasmLinear(yPtr, mat.wPtr, xPtr, mat.bPtr, M, K)
        y.set(yView.subarray(0, M), i * M)
      }
      return y
    }
    wasmStore = {mats, layerIdx, sayM, ptM}
  }

  const layers = Array.from({length: NL}, (_, l) => {
    const p = `body.enc.layers.${l}.`
    if (wasmStore) {
      const li = wasmStore.layerIdx[l], m = wasmStore.mats
      return {
        n1w: T[p + 'norm1.weight'].data, n1b: T[p + 'norm1.bias'].data,
        inW: m[li.inM], inB: null, outW: m[li.outM], outB: null,
        n2w: T[p + 'norm2.weight'].data, n2b: T[p + 'norm2.bias'].data,
        l1W: m[li.l1M], l1B: null, l2W: m[li.l2M], l2B: null
      }
    }
    return {
      n1w: T[p + 'norm1.weight'].data, n1b: T[p + 'norm1.bias'].data,
      inW: T[p + 'self_attn.in_proj_weight'].data, inB: T[p + 'self_attn.in_proj_bias'].data,
      outW: T[p + 'self_attn.out_proj.weight'].data, outB: T[p + 'self_attn.out_proj.bias'].data,
      n2w: T[p + 'norm2.weight'].data, n2b: T[p + 'norm2.bias'].data,
      l1W: T[p + 'linear1.weight'].data, l1B: T[p + 'linear1.bias'].data,
      l2W: T[p + 'linear2.weight'].data, l2B: T[p + 'linear2.bias'].data
    }
  })
  const normW = T['body.norm.weight'].data, normB = T['body.norm.bias'].data
  const sayW = wasmStore ? wasmStore.mats[wasmStore.sayM] : T['say.weight'].data
  const sayB = wasmStore ? null : T['say.bias'].data
  const ptW = wasmStore ? wasmStore.mats[wasmStore.ptM] : T['point.weight'].data
  const ptB = wasmStore ? null : T['point.bias'].data
  const noneW = T['none'].data
  const embW = T['body.word.weight'], embS = T['body.shape.weight'], embG = T['body.grams.weight']
  const embGB = T['body.gb.weight'], embGA = T['body.ga.weight'], embP = T['body.pos.weight']

  function forward(words, gaps) {
    const L = words.length
    const x = new Float32Array(L * D)
    for (let i = 0; i < L; i++) {
      const w = words[i], lw = w.toLowerCase(), off = i * D
      addEmbRow(x, off, embW, wordMap.get(lw) ?? 1)
      addEmbRow(x, off, embS, shapeOf(w))
      const gs = gramsOf(lw), inv = 1 / gs.length
      for (let j = 0; j < gs.length; j++) addEmbRow(x, off, embG, gs[j], inv)
      addEmbRow(x, off, embGB, gapMap.get(gaps[i]) ?? 1)
      addEmbRow(x, off, embGA, gapMap.get(gaps[i + 1]) ?? 1)
      addEmbRow(x, off, embP, Math.min(i, MAXPOS - 1))
    }
    const u = new Float32Array(L * D), qkv = new Float32Array(L * 3 * D)
    const ctx = new Float32Array(L * D), proj = new Float32Array(L * D)
    const ff = new Float32Array(L * FF), att = new Float32Array(L)
    for (let l = 0; l < NL; l++) {
      const ly = layers[l]
      layerNorm(x, L, D, ly.n1w, ly.n1b, u)
      runLinear(u, L, D, ly.inW, ly.inB, 3 * D, qkv)
      ctx.fill(0)
      for (let h = 0; h < NH; h++) {
        const ho = h * dh
        for (let i = 0; i < L; i++) {
          const qi = i * 3 * D + ho
          let mx = -Infinity
          for (let j = 0; j < L; j++) {
            const kj = j * 3 * D + D + ho
            let s = 0
            for (let k = 0; k < dh; k++) s += qkv[qi + k] * qkv[kj + k]
            s *= scale; att[j] = s; if (s > mx) mx = s
          }
          let sum = 0
          for (let j = 0; j < L; j++) { const e = Math.exp(att[j] - mx); att[j] = e; sum += e }
          const inv = 1 / sum, ci = i * D + ho
          for (let j = 0; j < L; j++) {
            const a = att[j] * inv, vj = j * 3 * D + 2 * D + ho
            for (let k = 0; k < dh; k++) ctx[ci + k] += a * qkv[vj + k]
          }
        }
      }
      runLinear(ctx, L, D, ly.outW, ly.outB, D, proj)
      for (let i = 0; i < x.length; i++) x[i] += proj[i]
      layerNorm(x, L, D, ly.n2w, ly.n2b, u)
      runLinear(u, L, D, ly.l1W, ly.l1B, FF, ff)
      geluInPlace(ff)
      runLinear(ff, L, FF, ly.l2W, ly.l2B, D, proj)
      for (let i = 0; i < x.length; i++) x[i] += proj[i]
    }
    const h = layerNorm(x, L, D, normW, normB, u)
    const sayLogits = runLinear(h, L, D, sayW, sayB, 23)
    const pt = runLinear(h, L, D, ptW, ptB, 2 * WIDE * POINTERS.length)
    const ptrLogits = [], invW = 1 / Math.sqrt(WIDE)
    for (let p = 0; p < POINTERS.length; p++) {
      const out = new Float32Array(L * (L + 1)), qBase = p * 2 * WIDE, kBase = qBase + WIDE, nBase = p * WIDE
      for (let i = 0; i < L; i++) {
        const qi = i * 2 * WIDE * POINTERS.length + qBase, oi = i * (L + 1)
        let s0 = 0
        for (let c = 0; c < WIDE; c++) s0 += pt[qi + c] * noneW[nBase + c]
        out[oi] = s0 * invW
        for (let j = 0; j < L; j++) {
          const kj = j * 2 * WIDE * POINTERS.length + kBase
          let s = 0
          for (let c = 0; c < WIDE; c++) s += pt[qi + c] * pt[kj + c]
          out[oi + j + 1] = s * invW
        }
      }
      ptrLogits.push(out)
    }
    return {sayLogits, ptrLogits}
  }

  function readWords(text, words, gaps) {
    if (!words.length) return {text, words: [], spans: [], gaps: gaps ?? [''], marks: null, chunks: [], wires: ''}
    const {sayLogits, ptrLogits} = forward(words, gaps)
    const marks = decode(sayLogits, ptrLogits, words.length)
    const {chunks, spans, wires} = formatChunks(text, words, marks)
    return {text, words, spans, gaps, marks, chunks, wires}
  }

  function read(text) {
    const {words, gaps} = readerInput(text)
    return readWords(text, words, gaps)
  }

  return {cfg: header.cfg, mode: header.mode, read, readWords}
}
