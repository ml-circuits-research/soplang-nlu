#!/usr/bin/env node
// Calibration, rVSS for comparison: the rVSS circuits of a random half of the sampled messages where spaCy and rVSS
// disagree (where they agree, rVSS's circuit has spaCy's core and spaCy's verdict holds for it).
//   node sample-rvss.mjs [--share 0.5] [--rows 150]
// Writes $SOP_NLU_RUNS/2026-11-28-calibration/parts-rvss/part-XX.csv (n, text, sop; n is the sample's n) and
// sample-rvss.jsonl (the rows chosen).
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {packageRoot, writeCsv, readArguments} from '../lib.mjs'
import {rankOf} from './sample.mjs'
import {RUNS} from '../../../../lib/local-paths.mjs'

const args = readArguments(process.argv.slice(2)).named
const share = Number(args.share ?? 0.5), per = Number(args.rows ?? 150)
const results = RUNS + '/2026-11-28-calibration'
const sample = readFileSync(results + '/sample.jsonl', 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const cells = new Map()
for (const r of sample.filter(r => !r.agree && r.rvss)) { if (!cells.has(r.cell)) cells.set(r.cell, []); cells.get(r.cell).push(r) }
const chosen = []
for (const rows of cells.values()) chosen.push(...rows.map(r => ({...r, rank: rankOf(r.text, 'calibration-2026-11-28/rvss')})).sort((a, b) => a.rank < b.rank ? -1 : 1).slice(0, Math.max(1, Math.round(rows.length * share))))
chosen.sort((a, b) => a.rank < b.rank ? -1 : 1)
mkdirSync(results + '/parts-rvss', {recursive: true})
writeFileSync(results + '/sample-rvss.jsonl', chosen.map(({rank, ...r}) => JSON.stringify(r)).join('\n') + '\n')
const parts = Math.ceil(chosen.length / per), size = Math.ceil(chosen.length / parts)
for (let p = 0; p < parts; p++) writeFileSync(`${results}/parts-rvss/part-${String(p + 1).padStart(2, '0')}.csv`, writeCsv(['n', 'text', 'sop'], chosen.slice(p * size, (p + 1) * size).map(r => [r.n, r.text, r.rvss])))
console.log(JSON.stringify({disagreeRows: [...cells.values()].reduce((s, r) => s + r.length, 0), chosen: chosen.length, parts}))
