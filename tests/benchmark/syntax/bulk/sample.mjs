#!/usr/bin/env node
// Bulk labelling, step 4a: a stratified random sample of spaCy circuits of the bulk population for the Codex judge.
//   node tests/benchmark/syntax/bulk/sample.mjs [--size 1500] [--floor 40] [--seed bulk-general-2026-11-29]
// Strata: corpus x agree (spaCy and rVSS write the same core) x verifier score bin of spaCy's circuit. The candidates
// are the messages of chunk 00 (the first 1,000 of every corpus by a random rank, population.mjs), so the messages of
// a cell among them are a simple random sample of the cell. Every corpus gets a share growing with the square root
// of its size (at least --floor rows); inside a corpus 70% go to the agreeing messages (where an auto-labelling rule
// can lie), split over finer bins near the top, 30% to the disagreeing ones; a cell gets at least MIN rows or all its
// candidates. Writes $SOP_NLU_RUNS/2026-11-29-bulk-general/calibration/sample.jsonl, strata.json and the judge parts
// parts/part-XX.csv (n, text, sop: spaCy's circuit) and parts-rvss/part-XX.csv (rVSS's circuit where it differs).
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {packageRoot, readArguments, writeCsv} from '../lib.mjs'
import {rankOf} from './population.mjs'
import {LOCAL_DATA, RUNS} from '../../../../lib/local-paths.mjs'

const args = readArguments(process.argv.slice(2)).named
const size = Number(args.size ?? 1500), floor = Number(args.floor ?? 40), seed = args.seed ?? 'bulk-general-2026-11-29'
const MIN = 4, PART = 143
export const AGREE_EDGES = [0, 0.9, 0.97, 0.99, 0.995, 0.998, 1.0001]
export const DISAGREE_EDGES = [0, 0.9, 0.99, 1.0001]
const AGREE_WEIGHT = [0.8, 1, 1.2, 1.3, 1.3, 1.4], DISAGREE_WEIGHT = [1, 1, 1]
export const binOf = (score, edges) => { for (let b = edges.length - 2; b >= 0; b--) if ((score ?? 0) >= edges[b]) return b; return 0 }
export const cellOf = m => `${m.corpus}|${m.agree ? 'agree' : 'disagree'}|${binOf(m.spacyScore, m.agree ? AGREE_EDGES : DISAGREE_EDGES)}`
const results = RUNS + '/2026-11-29-bulk-general/calibration'
const read = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const corpusSize = new Map()
  for (const m of read(LOCAL_DATA + '/bulk-general/population.jsonl')) corpusSize.set(m.corpus, (corpusSize.get(m.corpus) ?? 0) + 1)
  const candidates = read(LOCAL_DATA + '/bulk-general/chunks/messages-00.jsonl').filter(m => m.spacy)
  const cells = new Map(), perCorpus = new Map()
  for (const m of candidates) {
    const key = cellOf(m)
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push({...m, rank: rankOf(m.text, seed + '/sample')})
    perCorpus.set(m.corpus, (perCorpus.get(m.corpus) ?? 0) + 1)
  }
  const roots = [...corpusSize.values()].reduce((s, n) => s + Math.sqrt(n), 0)
  const plan = []
  for (const [corpus, N] of corpusSize) {
    const share = Math.max(floor, Math.round(size * Math.sqrt(N) / roots)), seen = perCorpus.get(corpus) ?? 0
    for (const [agree, edges, weights, part] of [[true, AGREE_EDGES, AGREE_WEIGHT, 0.7], [false, DISAGREE_EDGES, DISAGREE_WEIGHT, 0.3]]) {
      const keys = edges.slice(0, -1).map((_, b) => `${corpus}|${agree ? 'agree' : 'disagree'}|${b}`).filter(k => cells.has(k))
      const wsum = keys.reduce((s, k) => s + weights[Number(k.split('|')[2])] * Math.sqrt(cells.get(k).length), 0)
      for (const key of keys) {
        const rows = cells.get(key), b = Number(key.split('|')[2])
        const want = Math.round(share * part * weights[b] * Math.sqrt(rows.length) / wsum)
        plan.push({key, corpus, agree, bin: b, low: edges[b], high: Math.min(1, edges[b + 1]), candidates: rows.length,
          estimatedN: Math.round(N * rows.length / seen), n: Math.min(rows.length, Math.max(MIN, want))})
      }
    }
  }
  const sample = []
  for (const cell of plan) for (const r of cells.get(cell.key).sort((a, b) => a.rank < b.rank ? -1 : 1).slice(0, cell.n))
    sample.push({cell: cell.key, corpus: r.corpus, agree: r.agree, bin: cell.bin, text: r.text, sop: r.spacy, score: r.spacyScore, rvss: r.rvss, rvssError: r.rvssError, rvssScore: r.rvssScore, file: r.file})
  const order = new Map(sample.map(r => [r.text, rankOf(r.text, seed + '/parts')]))
  sample.sort((a, b) => order.get(a.text) < order.get(b.text) ? -1 : 1)
  sample.forEach((r, i) => { r.n = i + 1 })
  mkdirSync(results + '/parts', {recursive: true}); mkdirSync(results + '/parts-rvss', {recursive: true})
  writeFileSync(results + '/strata.json', JSON.stringify({seed, size: sample.length, agreeEdges: AGREE_EDGES, disagreeEdges: DISAGREE_EDGES, floor, min: MIN, cells: plan.sort((a, b) => a.key < b.key ? -1 : 1)}, null, 1) + '\n')
  writeFileSync(results + '/sample.jsonl', sample.map(r => JSON.stringify(r)).join('\n') + '\n')
  const write = (folder, rows, circuit) => { for (let p = 0; p * PART < rows.length; p++) writeFileSync(`${results}/${folder}/part-${String(p + 1).padStart(2, '0')}.csv`, writeCsv(['n', 'text', 'sop'], rows.slice(p * PART, (p + 1) * PART).map(r => [r.n, r.text, circuit(r)]))) }
  write('parts', sample, r => r.sop)
  write('parts-rvss', sample.filter(r => !r.agree && r.rvss), r => r.rvss)
  console.log(JSON.stringify({sample: sample.length, rvssRows: sample.filter(r => !r.agree && r.rvss).length, cells: plan.length,
    perCorpus: Object.fromEntries([...corpusSize.keys()].map(c => [c, sample.filter(r => r.corpus === c).length]))}))
}
