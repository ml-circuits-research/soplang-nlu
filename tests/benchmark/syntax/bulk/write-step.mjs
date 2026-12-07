#!/usr/bin/env node
// Bulk labelling, step 5d (owner 2026-11-29): Codex writes the circuits of messages the readers have not reached yet, so
// Codex and the CPU readers run in parallel. The next --size messages from the END of the reading order
// (population.mjs) that are not read yet (no routed chunk), have no label and were not given to an earlier step.
//   node tests/benchmark/syntax/bulk/write-step.mjs <NN> [--size 50000] [--packet 200]
// Writes $SOP_NLU_LOCAL_DATA/bulk-general/codex/write-NN/rows.jsonl and packet-NNNN.csv (n, text) for codex/write-batch.mjs;
// publish-written.mjs then writes every valid circuit as the label (source codex, accepted_by codex), no judge pass.
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {packageRoot, readArguments, readLabels, writeCsv, defaultSyntacticDir} from '../lib.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'

const {words, named} = readArguments(process.argv.slice(2))
const step = String(words[0] ?? '').padStart(2, '0'), size = Number(named.size ?? 50000), per = Number(named.packet ?? 200)
if (!/^\d+$/u.test(step)) { console.error('Usage: node write-step.mjs <NN> [--size 50000] [--packet 200]'); process.exit(2) }
const dir = LOCAL_DATA + '/bulk-general', base = dir + '/codex', out = `${base}/write-${step}`
if (existsSync(out + '/rows.jsonl')) { console.error(out + ' exists'); process.exit(1) }
const read = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
mkdirSync(base, {recursive: true})
const given = new Set()
for (const s of readdirSync(base).filter(n => /^(step|write)-\d+$/u.test(n))) if (existsSync(`${base}/${s}/rows.jsonl`)) for (const r of read(`${base}/${s}/rows.jsonl`)) given.add(r.text)
const routed = new Set(readdirSync(dir + '/routed').filter(f => /^codex-\d+\.jsonl$/u.test(f)).map(f => Number(f.slice(6, -6))))
const labels = readLabels(defaultSyntacticDir)
const population = read(dir + '/population.jsonl')
const rows = []
for (let i = population.length - 1; i >= 0 && rows.length < size; i--) {
  const m = population[i]
  if (routed.has(m.chunk) || given.has(m.text) || labels.get(m.text) || !labels.files.has(m.text)) continue
  rows.push({n: rows.length + 1, text: m.text, corpus: m.corpus, chunk: m.chunk})
}
// --min m: fewer rows than m -> nothing is written (the caller waits for more)
if (rows.length < Number(named.min ?? 1)) { console.log(JSON.stringify({step: 'write-' + step, rows: 0, available: rows.length})); process.exit(0) }
mkdirSync(out, {recursive: true})
writeFileSync(out + '/rows.jsonl', rows.map(r => JSON.stringify(r)).join('\n') + '\n')
for (let p = 0; p * per < rows.length; p++) writeFileSync(`${out}/packet-${String(p + 1).padStart(4, '0')}.csv`, writeCsv(['n', 'text'], rows.slice(p * per, (p + 1) * per).map(r => [r.n, r.text])))
console.log(JSON.stringify({step: 'write-' + step, rows: rows.length, chunks: [rows.at(-1)?.chunk, rows[0]?.chunk]}))
