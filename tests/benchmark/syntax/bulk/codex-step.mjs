#!/usr/bin/env node
// Bulk labelling, step 5b: one Codex step, the next --size rows of the Codex queue (routed/codex-XX.jsonl), lowest
// verifier score first, as packets for codex/judge-batch.mjs --mode full and vibe/publish-opus.mjs.
//   node tests/benchmark/syntax/bulk/codex-step.mjs <NN> [--size 50000] [--packet 150] [--hold 0.9]
// --hold t: rows where spaCy and rVSS agree with a score >= t are held back (a later rule may label them without a judge).
// Rows already given to an earlier judge step and messages that have a label now (other than a provisional pick) are left out. Writes
// $SOP_NLU_LOCAL_DATA/bulk-general/codex/step-NN/rows.jsonl and packet-NNNN.csv (n, text, sop, alt: rVSS's circuit where it
// differs from spaCy's); the rows whose sop is rVSS's circuit (no valid spaCy circuit) go to step-NN/rvss/ (published
// with --source rvss).
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {packageRoot, readArguments, readLabels, writeCsv, defaultSyntacticDir} from '../lib.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'

const {words, named} = readArguments(process.argv.slice(2))
const step = String(words[0] ?? '').padStart(2, '0'), size = Number(named.size ?? 50000), per = Number(named.packet ?? 150)
if (!/^\d+$/u.test(step)) { console.error('Usage: node codex-step.mjs <NN> [--size 50000] [--packet 150]'); process.exit(2) }
const hold = named.hold === undefined ? Infinity : Number(named.hold)
const dir = LOCAL_DATA + '/bulk-general', base = dir + '/codex', out = `${base}/step-${step}`
if (existsSync(out + '/rows.jsonl')) { console.error(out + ' exists'); process.exit(1) }
const read = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
mkdirSync(base, {recursive: true})
const given = new Set()
// rows of write steps count only once published (their written circuits are labels then; the rest stays for the judge)
for (const s of readdirSync(base).filter(n => /^step-\d+$/u.test(n))) if (existsSync(`${base}/${s}/rows.jsonl`)) for (const r of read(`${base}/${s}/rows.jsonl`)) given.add(r.text)
const labels = readLabels(defaultSyntacticDir)
const queue = []
for (const f of readdirSync(dir + '/routed').filter(f => /^codex-\d+\.jsonl$/u.test(f)).sort())
  for (const r of read(`${dir}/routed/${f}`)) if (!given.has(r.text) && !(labels.get(r.text) && labels.get(r.text).accepted_by !== 'pick') && labels.files.has(r.text) && !(r.agree && r.score >= hold)) queue.push(r)
queue.sort((a, b) => a.score - b.score || (a.text < b.text ? -1 : 1))
const rows = queue.slice(0, size).map((r, i) => ({n: i + 1, ...r}))
// --min m: fewer rows than m -> nothing is written (the caller waits for more)
if (rows.length < Number(named.min ?? 1)) { console.log(JSON.stringify({step, rows: 0, available: rows.length})); process.exit(0) }
mkdirSync(out + '/rvss', {recursive: true})
writeFileSync(out + '/rows.jsonl', rows.map(r => JSON.stringify(r)).join('\n') + '\n')
const packets = (folder, items) => { for (let p = 0; p * per < items.length; p++) writeFileSync(`${folder}/packet-${String(p + 1).padStart(4, '0')}.csv`, writeCsv(['n', 'text', 'sop', 'alt'], items.slice(p * per, (p + 1) * per).map(r => [r.n, r.text, r.sop, r.alt]))) }
packets(out, rows.filter(r => r.kind !== 'rvss')); packets(out + '/rvss', rows.filter(r => r.kind === 'rvss'))
const kinds = {}; for (const r of rows) kinds[r.kind] = (kinds[r.kind] ?? 0) + 1
console.log(JSON.stringify({step, rows: rows.length, queueLeft: queue.length - rows.length, kinds, scoreRange: rows.length ? [rows[0].score, rows.at(-1).score] : null}))
