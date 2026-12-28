// Portable syntacticChunker (strategies/syntactic-chunk/chunker.mjs) and pure-JS readerInput (lib/reader-input.mjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {readerInput, wordsOf} from '../lib/reader-input.mjs'
import {formatChunks, gramsOf, loadChunker, shapeOf} from '../strategies/syntactic-chunk/chunker.mjs'

// Build a minimal valid SC01 binary buffer (1-layer, d=8, 2 heads, ff=8) to test loadChunker without external weights.
function tinyWeights(mode = 'i8', compress = false) {
  const D = 8, NL = 1, NH = 2, FF = 8, NW = 4, NG = 3, WIDE = 64
  const shapes = [
    ['none', [3, WIDE], 'f32'],
    ['body.word.weight', [NW, D], mode],
    ['body.shape.weight', [8, D], mode],
    ['body.grams.weight', [20011, D], mode],
    ['body.gb.weight', [NG, D], mode],
    ['body.ga.weight', [NG, D], mode],
    ['body.pos.weight', [256, D], mode],
    ['body.enc.layers.0.self_attn.in_proj_weight', [3 * D, D], mode],
    ['body.enc.layers.0.self_attn.in_proj_bias', [3 * D], 'f32'],
    ['body.enc.layers.0.self_attn.out_proj.weight', [D, D], mode],
    ['body.enc.layers.0.self_attn.out_proj.bias', [D], 'f32'],
    ['body.enc.layers.0.linear1.weight', [FF, D], mode],
    ['body.enc.layers.0.linear1.bias', [FF], 'f32'],
    ['body.enc.layers.0.linear2.weight', [D, FF], mode],
    ['body.enc.layers.0.linear2.bias', [D], 'f32'],
    ['body.enc.layers.0.norm1.weight', [D], 'f32'],
    ['body.enc.layers.0.norm1.bias', [D], 'f32'],
    ['body.enc.layers.0.norm2.weight', [D], 'f32'],
    ['body.enc.layers.0.norm2.bias', [D], 'f32'],
    ['body.norm.weight', [D], 'f32'],
    ['body.norm.bias', [D], 'f32'],
    ['say.weight', [23, D], mode],
    ['say.bias', [23], 'f32'],
    ['point.weight', [2 * WIDE * 3, D], mode],
    ['point.bias', [2 * WIDE * 3], 'f32']
  ]
  const meta = [], chunks = []
  let off = 0
  for (const [name, shape, dt] of shapes) {
    if (off % 4) { chunks.push(new Uint8Array(4 - (off % 4))); off += 4 - (off % 4) }
    const rows = shape[0], cols = shape[1] ?? 1
    let buf
    if (dt === 'f32') {
      const a = new Float32Array(rows * cols)
      if (name.endsWith('norm1.weight') || name.endsWith('norm2.weight') || name === 'body.norm.weight') a.fill(1)
      if (name === 'say.bias') { a[1] = 2; a[2] = 3 } // first=1, kind=verb
      buf = new Uint8Array(a.buffer)
    } else if (dt === 'i8') {
      buf = new Uint8Array(rows * 4 + rows * cols)
      new Float32Array(buf.buffer, 0, rows).fill(0.01)
    } else {
      buf = new Uint8Array(rows * cols * 2)
    }
    meta.push({name, shape, dtype: dt, offset: off, bytes: buf.byteLength})
    chunks.push(buf); off += buf.byteLength
  }
  const hdr = new TextEncoder().encode(JSON.stringify({
    arch: 'syntactic-chunker', mode, cfg: {d: D, layers: NL, heads: NH, ff: FF},
    words: ['<pad>', '<unk>', 'delete', 'kiln'], gaps: ['', '<unk>', '.'], tensors: meta
  }))
  const pad = (4 - (8 + hdr.byteLength) % 4) % 4
  const out = new Uint8Array(8 + hdr.byteLength + pad + off)
  out.set(new TextEncoder().encode('SC01'), 0)
  new DataView(out.buffer).setUint32(4, hdr.byteLength, true)
  out.set(hdr, 8)
  let p = 8 + hdr.byteLength + pad
  for (const c of chunks) { out.set(c, p); p += c.byteLength }
  return compress ? gzipSync(out) : out
}

test('shapeOf matches tagger.py character shape classes', () => {
  assert.equal(shapeOf('42.5'), 1)
  assert.equal(shapeOf('A1'), 2)
  assert.equal(shapeOf('->'), 3)
  assert.equal(shapeOf('ABC'), 4)
  assert.equal(shapeOf('Mill'), 5)
  assert.equal(shapeOf('A'), 5)
  assert.equal(shapeOf("O'Brien"), 6)
  assert.equal(shapeOf('red'), 7)
})

test('gramsOf produces deterministic hashed character n-grams in [0, 20011)', () => {
  const g = gramsOf('kiln')
  assert.ok(g.length > 0 && g.every(v => v >= 0 && v < 20011))
  assert.deepEqual([...g], [...gramsOf('kiln')])
  assert.notDeepEqual([...g], [...gramsOf('mill')])
})

test('readerInput and wordsOf work without Node imports', () => {
  const {words, gaps} = readerInput('Delete Mill, keep Mr. Ross.')
  assert.deepEqual(words, ['Delete', 'Mill', 'keep', 'Mr', 'Ross'])
  assert.deepEqual(gaps, ['', '', ',', '', '', '.'])
  assert.equal(wordsOf('a-b').map(w => w.text).join(' '), 'a b')
})

test('formatChunks writes syntactic-chunk wires matching model.py format', () => {
  const text = 'Delete Mill.'
  const marks = {
    first: [1, 1], kind: [0, 1], negated: [0, 0], form: [1, 0],
    role: [0, 2], request: [1, 0], verb: [0, 1], near: [0, 1], marker: [0, 0]
  }
  const {wires, chunks} = formatChunks(text, ['Delete', 'Mill'], marks)
  assert.equal(wires, '@k1 syntactic-chunk text="Delete" kind=verb request=1 form=imperative\n@k2 syntactic-chunk text="Mill" kind=nominal request=1 verb=$k1 role=complement')
  assert.equal(chunks.length, 2)
})

test('loadChunker runs raw and gzipped i8 and f16 bundles end to end', async () => {
  for (const [mode, gz] of [['i8', false], ['i8', true], ['f16', true]]) {
    const ck = await loadChunker(tinyWeights(mode, gz))
    const out = ck.read('Delete Kiln.')
    assert.deepEqual(out.words, ['Delete', 'Kiln'])
    assert.equal(out.chunks.length, 2)
    assert.match(out.wires, /^@k1 syntactic-chunk text="Delete" kind=verb request=1/)
    assert.deepEqual(ck.read('').chunks, [])
  }
})
