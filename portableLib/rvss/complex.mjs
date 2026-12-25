// Interleaved real and imaginary components in complex64 vectors.
export function bind(a, b, conjugate = false) {
  const out = new Float32Array(a.length)
  for (let i = 0; i < out.length; i += 2) {
    const re = b[i], im = conjugate ? -b[i + 1] : b[i + 1]
    out[i] = a[i] * re - a[i + 1] * im
    out[i + 1] = a[i] * im + a[i + 1] * re
  }
  return out
}

export function addScaled(out, vector, scale = 1) {
  for (let i = 0; i < out.length; i++) out[i] += vector[i] * scale
}

export function addTo(out, vector) {
  for (let i = 0; i < out.length; i++) out[i] += vector[i]
}

export function dot(a, b, start = 0) {
  // Re(a · conj(b)); the imaginary cross terms cancel from the score.
  let total = 0
  for (let i = 0; i < a.length; i++) total += a[i] * b[start + i]
  return total
}

// The products of one vector with the first `count` rows of a matrix. Four rows go side by side; each keeps the order
// of its own additions, so every value is the one that dot gives.
export function dots(a, matrix, count) {
  const width = a.length, out = new Array(count)
  let row = 0
  for (; row + 4 <= count; row += 4) {
    const first = row * width, second = first + width, third = second + width, fourth = third + width
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0
    for (let i = 0; i < width; i++) {
      const value = a[i]
      s0 += value * matrix[first + i]
      s1 += value * matrix[second + i]
      s2 += value * matrix[third + i]
      s3 += value * matrix[fourth + i]
    }
    out[row] = s0
    out[row + 1] = s1
    out[row + 2] = s2
    out[row + 3] = s3
  }
  for (; row < count; row++) out[row] = dot(a, matrix, row * width)
  return out
}

export function normalise(vector, min = 1e-6, fallback = 0) {
  for (let i = 0; i < vector.length; i += 2) {
    const mag = Math.hypot(vector[i], vector[i + 1])
    if (mag < min && fallback === 1) {
      vector[i] = 1
      vector[i + 1] = 0
    } else {
      vector[i] /= Math.max(mag, min)
      vector[i + 1] /= Math.max(mag, min)
    }
  }
  return vector
}
