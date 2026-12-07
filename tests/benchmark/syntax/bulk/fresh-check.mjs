#!/usr/bin/env node
// Bulk labelling: a fresh check of the auto-labelling rule on messages it has labelled (the rule and its estimator were
// chosen on the calibration sample, so the estimate may be optimistic).
//   node tests/benchmark/syntax/bulk/fresh-check.mjs draw [--size 400] [--seed bulk-fresh-check-2026-11-29]
//        a random sample of the messages in webmeet-dataset/legacy/annotations-syntax-v1/verified/2026-11-29-bulk-general-NN.jsonl,
//        stratified by corpus in proportion to the labelled messages, none from the calibration sample ->
//        $SOP_NLU_RUNS/2026-11-29-bulk-general/fresh-check/sample.jsonl and packet-NN.csv (n, text, sop) for judge-batch
//   node tests/benchmark/syntax/bulk/fresh-check.mjs report
//        the share Codex accepted (L8), with the Jeffreys interval and one-sided 95% lower bound, overall and by corpus
//        -> fresh-check/summary.json and summary.md
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {packageRoot, readArguments, writeCsv} from '../lib.mjs'
import {rankOf} from './population.mjs'
import {jeffreys} from './stats.mjs'
import {LOCAL_DATA, RUNS} from '../../../../lib/local-paths.mjs'

const {words, named} = readArguments(process.argv.slice(2))
const out = RUNS + '/2026-11-29-bulk-general/fresh-check'
const verifiedDir = packageRoot + '/../webmeet-dataset/legacy/annotations-syntax-v1/verified'
const read = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))


if (words[0] === 'draw') {
  const size = Number(named.size ?? 400), seed = named.seed ?? 'bulk-fresh-check-2026-11-29'
  const corpus = new Map(read(LOCAL_DATA + '/bulk-general/population.jsonl').map(m => [m.text, m.corpus]))
  const calibration = new Set(read(RUNS + '/2026-11-29-bulk-general/calibration/sample.jsonl').map(r => r.text))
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
