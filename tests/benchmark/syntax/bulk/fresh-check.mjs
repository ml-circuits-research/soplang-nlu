#!/usr/bin/env node
// Bulk labelling: a fresh check of the auto-labelling rule on messages it has labelled (the rule and its estimator were
// chosen on the calibration sample, so the estimate may be optimistic).
//   node tests/benchmark/syntax/bulk/fresh-check.mjs draw [--size 400] [--seed bulk-fresh-check-2026-11-29]
//        a random sample of the messages in webmeet-dataset/annotations/syntax/v1/verified/2026-11-29-bulk-general-NN.jsonl,
//        stratified by corpus in proportion to the labelled messages, none from the calibration sample ->
//        eval-results/2026-11-29-bulk-general/fresh-check/sample.jsonl and packet-NN.csv (n, text, sop) for judge-batch
//   node tests/benchmark/syntax/bulk/fresh-check.mjs report
//        the share Codex accepted (L8), with the Jeffreys interval and one-sided 95% lower bound, overall and by corpus
//        -> fresh-check/summary.json and summary.md
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {packageRoot, readArguments, writeCsv} from '../lib.mjs'
import {rankOf} from './population.mjs'

const {words, named} = readArguments(process.argv.slice(2))
const out = packageRoot + '/eval-results/2026-11-29-bulk-general/fresh-check'
const verifiedDir = packageRoot + '/../webmeet-dataset/annotations/syntax/v1/verified'
const read = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))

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

if (words[0] === 'draw') {
  const size = Number(named.size ?? 400), seed = named.seed ?? 'bulk-fresh-check-2026-11-29'
  const corpus = new Map(read(packageRoot + '/.local-data/bulk-general/population.jsonl').map(m => [m.text, m.corpus]))
  const calibration = new Set(read(packageRoot + '/eval-results/2026-11-29-bulk-general/calibration/sample.jsonl').map(r => r.text))
  const labelled = readdirSync(verifiedDir).filter(f => /^2026-11-29-bulk-general-\d+\.jsonl$/u.test(f)).sort().flatMap(f => read(verifiedDir + '/' + f)).filter(r => !calibration.has(r.text)).map(r => ({...r, corpus: corpus.get(r.text), rank: rankOf(r.text, seed)}))
  const by = new Map()
  for (const r of labelled) { if (!by.has(r.corpus)) by.set(r.corpus, []); by.get(r.corpus).push(r) }
  // proportional allocation by largest remainders
  const quota = [...by].map(([c, rows]) => ({c, exact: size * rows.length / labelled.length}))
  quota.forEach(q => { q.n = Math.floor(q.exact) })
  let left = size - quota.reduce((s, q) => s + q.n, 0)
  for (const q of [...quota].sort((a, b) => (b.exact - b.n) - (a.exact - a.n))) if (left-- > 0) q.n++
  const sample = quota.flatMap(q => by.get(q.c).sort((a, b) => a.rank < b.rank ? -1 : 1).slice(0, q.n))
  sample.sort((a, b) => a.rank < b.rank ? -1 : 1).forEach((r, i) => { r.n = i + 1; delete r.rank })
  mkdirSync(out, {recursive: true})
  writeFileSync(out + '/sample.jsonl', sample.map(r => JSON.stringify(r)).join('\n') + '\n')
  for (let p = 0; p * 200 < sample.length; p++) writeFileSync(`${out}/packet-${String(p + 1).padStart(2, '0')}.csv`, writeCsv(['n', 'text', 'sop'], sample.slice(p * 200, (p + 1) * 200).map(r => [r.n, r.text, r.sop])))
  console.log(JSON.stringify({labelled: labelled.length, sample: sample.length, byCorpus: Object.fromEntries(quota.map(q => [q.c, q.n]))}))
} else if (words[0] === 'report') {
  const sample = read(out + '/sample.jsonl'), v = new Map()
  for (const f of readdirSync(out).filter(f => f.endsWith('.verdicts.jsonl'))) for (const x of read(out + '/' + f)) v.set(x.n, x)
  const judged = sample.filter(r => v.has(r.n)), acc = r => v.get(r.n).grade === 'L8'
  const all = jeffreys(judged.filter(acc).length, judged.length)
  const corpora = {}
  for (const r of judged) { corpora[r.corpus] ??= [0, 0]; corpora[r.corpus][1]++; if (acc(r)) corpora[r.corpus][0]++ }
  const by = Object.fromEntries(Object.entries(corpora).sort((a, b) => b[1][1] - a[1][1]).map(([c, [a, n]]) => [c, jeffreys(a, n)]))
  const pct = x => (100 * x).toFixed(1) + '%'
  const md = [`Fresh check of the auto-labelling rule: ${sample.length} messages drawn, ${judged.length} judged by Codex, ${all.accepted} accepted.\n`,
    '| Group | Judged | Accepted | Share (95%) | One-sided 95% lower bound |', '| --- | --- | --- | --- | --- |',
    `| all | ${all.n} | ${all.accepted} | ${pct(all.share)} (${pct(all.lo95)}-${pct(all.hi95)}) | ${pct(all.lower5)} |`,
    ...Object.entries(by).map(([c, u]) => `| ${c} | ${u.n} | ${u.accepted} | ${pct(u.share)} (${pct(u.lo95)}-${pct(u.hi95)}) | ${pct(u.lower5)} |`)]
  writeFileSync(out + '/summary.json', JSON.stringify({all, byCorpus: by, rejected: judged.filter(r => !acc(r)).map(r => ({text: r.text, corpus: r.corpus, score: r.score, grade: v.get(r.n).grade, note: v.get(r.n).note}))}, null, 1) + '\n')
  writeFileSync(out + '/summary.md', md.join('\n') + '\n')
  console.log(md.join('\n'))
} else { console.error('Usage: node fresh-check.mjs draw|report'); process.exit(2) }
