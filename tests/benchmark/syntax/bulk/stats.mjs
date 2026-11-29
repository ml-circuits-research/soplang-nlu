// Bulk labelling: the Jeffreys interval of a share (Beta(a + 1/2, n - a + 1/2)), shared by the checks.
// Jeffreys Beta(a + 1/2, n - a + 1/2): quantiles by bisection on the regularized incomplete beta (continued fraction)
function betacf(a, b, x) {
  let c = 1, d = 1 - (a + b) * x / (a + 1); d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); let h = d
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m
    let aa = m * (b - m) * x / ((a - 1 + m2) * (a + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; h *= d * c
    aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + 1 + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; h *= d * c
  }
  return h
}
const lgamma = z => { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let x = z, y = z, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const c of g) s += c / ++y; return -t + Math.log(2.5066282746310005 * s / x) }
const ibeta = (a, b, x) => { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b }
const quantile = (a, b, q) => { let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (ibeta(a, b, mid) < q) lo = mid; else hi = mid } return (lo + hi) / 2 }
export const jeffreys = (acc, n) => ({n, accepted: acc, share: acc / n, lo95: quantile(acc + 0.5, n - acc + 0.5, 0.025), hi95: quantile(acc + 0.5, n - acc + 0.5, 0.975), lower5: quantile(acc + 0.5, n - acc + 0.5, 0.05)})
