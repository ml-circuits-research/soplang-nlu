// The faster paths of the browser reader give the values of the plain ones, bit for bit.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {matrixKernel} from '../brainvss/model/matrix.mjs'
import * as math from '../brainvss/model/math.mjs'
import {dot, dots, addTo, addScaled} from './complex.mjs'

let seed = 7
const random = () => (seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0, ((seed >>> 0) / 2 ** 32 - 0.5) * 10 ** ((seed >>> 7) % 7 - 3))
const vector = n => Float32Array.from({length: n}, random)
const same = (a, b) => assert.ok(a.length === b.length && Array.from(a).every((x, i) => Object.is(x, b[i])))

test('a row of the kernel has the same product alone and beside three others', () => {
  const compile = matrixKernel()
  for (let height = 1; height <= 11; height++) for (const width of [1, 3, 4, 7, 16, 130, 2048]) {
    const rows = Array.from({length: height}, () => vector(width)), x = vector(width)
    same(compile(rows)(x), Float32Array.from(rows, row => compile([row])(x)[0]))
  }
})
test('four products side by side are the products one by one', () => {
  for (const count of [1, 2, 3, 4, 5, 8, 9]) {
    const width = 64, a = vector(width), matrix = vector(width * count)
    const rows = Array.from({length: count}, (_, i) => matrix.subarray(i * width, (i + 1) * width))
    same(dots(a, matrix, count), rows.map((_, i) => dot(a, matrix, i * width)))
    same(math.dots(a, rows), rows.map(row => math.dot(a, row)))
  }
})
test('an addition without a scale is an addition with a scale of one', () => {
  const a = vector(300), b = a.slice(), x = vector(300)
  addTo(a, x)
  addScaled(b, x)
  same(a, b)
})
