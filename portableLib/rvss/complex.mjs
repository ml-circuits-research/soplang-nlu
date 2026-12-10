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

export function dot(a, b, start = 0) {
  // Re(a · conj(b)); the imaginary cross terms cancel from the score.
  let total = 0
  for (let i = 0; i < a.length; i++) total += a[i] * b[start + i]
  return total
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
