import {dot, linear, softmax} from '../brainvss/model/math.mjs'
import {transformer} from '../brainvss/model/segment.mjs'

const REF_SPECIAL = ['none', 'outside']
const round = value => Math.round(value * 1000) / 1000

export function classify(row, classes) {
  const max = Math.max(...row), i = row.indexOf(max)
  return [classes[i] ?? i - classes.length, round(max)]
}

export function pointers(projected, i, base, width, special, maskSelf = false) {
  const query = projected[i].subarray(base, base + width), scale = Math.sqrt(width)
  const score = key => dot(query, key) / scale
  return softmax(Float32Array.from([...special.map(score), ...projected.map((row, j) =>
    maskSelf && i === j ? -1e4 : score(row.subarray(base + width, base + 2 * width)))]))
}

export function decodeHints(hidden, tables, cfg) {
  const x = transformer(hidden, tables, 'hints.', cfg)
  const projected = x.map(row => linear(row, tables, 'hints.ptr'))
  return {
    act: x.map(row => classify(softmax(linear(row, tables, 'hints.act')), cfg.acts)),
    person: x.map(row => classify(softmax(linear(row, tables, 'hints.person')), cfg.persons)),
    ref: x.map((_, i) => classify(pointers(projected, i, 0, cfg.dk, tables['hints.special']), REF_SPECIAL))
  }
}
