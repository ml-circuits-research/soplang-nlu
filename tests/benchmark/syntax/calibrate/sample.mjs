#!/usr/bin/env node
// Calibration step 3: a stratified sample of spaCy circuits (the circuit that would become the label) for the judge.
//   node sample.mjs [--size 3000] [--seed calibration-2026-11-28] [--parts 20]
// Strata: verifier score bin of the spaCy circuit x agree (spaCy and rVSS write the same core) x state (unlabelled;
// agreement label equal to spaCy's circuit; agreement label written by another strategy). The bins are finer near the
// top, where a labelling threshold would lie. Every cell gets a share of the sample from its bin's weight, split inside
// the bin by the square root of the cell sizes, at least FLOOR rows (or the whole cell).
// Two phases (order.mjs): rVSS has decoded the candidates (the first 600 of every bin x state group by a random rank);
// the cell sizes are estimated from them, and a cell's sample is the first n_cell candidates by rank that fall in it,
// a simple random sample of the cell. The sampling weight N_cell / n_cell is recomputed by calibrate.py from the
// whole decoded population. Writes $SOP_NLU_LOCAL_DATA/calibrate/strata.json, $SOP_NLU_RUNS/2026-11-28-calibration/sample.jsonl and the
// judge parts $SOP_NLU_RUNS/2026-11-28-calibration/parts/part-XX.csv (n, text, sop; the rows shuffled across strata).
import {createReadStream, readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {createHash} from 'node:crypto'
import {packageRoot, writeCsv, readArguments, normalForm} from '../lib.mjs'
import {LOCAL_DATA, RUNS} from '../../../../lib/local-paths.mjs'

const args = readArguments(process.argv.slice(2)).named
const size = Number(args.size ?? 3000), seed = args.seed ?? 'calibration-2026-11-28', parts = Number(args.parts ?? 20)
const dir = LOCAL_DATA + '/calibrate', results = RUNS + '/2026-11-28-calibration'
export const EDGES = [0, 0.5, 0.8, 0.9, 0.95, 0.97, 0.98, 0.985, 0.99, 0.995, 0.998, 1.0001]
// relative share of the sample per bin: more where the curve matters (the high bins near a labelling threshold)
const BIN_WEIGHT = [0.8, 0.8, 1, 1, 1.2, 1.3, 1.3, 1.4, 1.4, 1.4, 1.4]
const FLOOR = 15
export const rankOf = (text, s = seed) => createHash('sha256').update(s + '\u0000' + text).digest('hex')
export const binOf = score => { for (let b = EDGES.length - 2; b >= 0; b--) if (score >= EDGES[b]) return b; return 0 }
export const stateOf = m => m.state === 'unlabelled' ? 'unlabelled' : m.labelIsSpacy ? 'agreement-same' : 'agreement-other'
export const cellOf = m => `${binOf(m.spacyScore)}|${m.agree ? 'agree' : 'disagree'}|${stateOf(m)}`

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const lines = async function* (file) { for await (const line of createInterface({input: createReadStream(file), crlfDelay: Infinity})) if (line.trim()) yield JSON.parse(line) }
  const rvss = new Map()
  for await (const row of lines(dir + '/chunks/outputs-00.jsonl')) rvss.set(row.text, row)
  const score = new Map()
  for await (const row of lines(dir + '/scored-spacy-label.jsonl')) if (row.kind === 'spacy') score.set(row.text, row.score)
  const groups = new Map()
  for await (const m of lines(dir + '/population.jsonl')) {
    m.spacyScore = score.get(m.text)
    const key = binOf(m.spacyScore) + '|' + stateOf(m)
    if (!groups.has(key)) groups.set(key, {N: 0, candidates: []})
    const g = groups.get(key); g.N++
    const r = rvss.get(m.text)
    if (r) {
      const rvssCore = r.sop ? normalForm(m.text, r.sop)?.core ?? null : null
      g.candidates.push({text: m.text, sop: m.spacy, score: m.spacyScore, agree: rvssCore !== null && rvssCore === m.spacyCore, state: stateOf(m), rvss: r.sop, rvssError: r.error, inTraining: m.inTraining, rank: rankOf(m.text)})
    }
  }
  const cells = new Map()
  for (const [key, g] of groups) {
    g.candidates.sort((a, b) => a.rank < b.rank ? -1 : 1)
    for (const agree of [true, false]) {
      const rows = g.candidates.filter(c => c.agree === agree)
      if (!rows.length) continue
      const [b, st] = key.split('|')
      cells.set(`${b}|${agree ? 'agree' : 'disagree'}|${st}`, {rows, estimatedN: Math.round(g.N * rows.length / g.candidates.length)})
    }
  }
  const bins = EDGES.length - 1
  const plan = []
  const weightSum = BIN_WEIGHT.reduce((a, b) => a + b, 0)
  for (let b = 0; b < bins; b++) {
    const inBin = [...cells.entries()].filter(([key]) => Number(key.split('|')[0]) === b)
    const target = size * BIN_WEIGHT[b] / weightSum, roots = inBin.reduce((s, [, c]) => s + Math.sqrt(c.estimatedN), 0)
    for (const [key, c] of inBin) plan.push({key, estimatedN: c.estimatedN, candidates: c.rows.length, n: Math.min(c.rows.length, Math.max(FLOOR, Math.round(target * Math.sqrt(c.estimatedN) / roots)))})
  }
  const sample = []
  for (const cell of plan) for (const r of cells.get(cell.key).rows.slice(0, cell.n)) sample.push({cell: cell.key, bin: Number(cell.key.split('|')[0]), estimatedWeight: cell.estimatedN / cell.n, ...r})
  // the judge sees the rows in another random order (by a second rank), so that a part mixes all strata
  const order = new Map(sample.map(r => [r.text, rankOf(r.text, seed + '/parts')]))
  sample.sort((a, b) => order.get(a.text) < order.get(b.text) ? -1 : 1)
  sample.forEach((r, i) => { r.n = i + 1; delete r.rank })
  mkdirSync(results + '/parts', {recursive: true})
  writeFileSync(dir + '/strata.json', JSON.stringify({seed, size: sample.length, edges: EDGES, binWeight: BIN_WEIGHT, floor: FLOOR, cells: plan.sort((a, b) => a.key < b.key ? -1 : 1)}, null, 1) + '\n')
  writeFileSync(results + '/strata.json', readFileSync(dir + '/strata.json'))
  writeFileSync(results + '/sample.jsonl', sample.map(r => JSON.stringify(r)).join('\n') + '\n')
  const per = Math.ceil(sample.length / parts)
  for (let p = 0; p < parts; p++) {
    const rows = sample.slice(p * per, (p + 1) * per)
    if (rows.length) writeFileSync(`${results}/parts/part-${String(p + 1).padStart(2, '0')}.csv`, writeCsv(['n', 'text', 'sop'], rows.map(r => [r.n, r.text, r.sop])))
  }
  console.log(JSON.stringify({sample: sample.length, cells: plan.length, short: plan.filter(c => c.n < FLOOR).map(c => c.key + ':' + c.n)}))
}
