// Adds brainVSS r0b to this run: brainvss-r0b.jsonl and its entry in summary.json.
//   node eval-results/2026-11-29-nlu-benchmark/add-brainvss.mjs
// How the circuits were made (nothing retrained; the commands are in brainvss/README.md of this run):
//   1. strategies/rvss/data/stations.mjs: the station-HMM posteriors of the 16,000 texts (1.6 s)
//   2. strategies/brainvss/r0b/moves-of.mjs circuits rvss.jsonl: this run's rVSS a19b circuits turned into moves
//   3. strategies/brainvss/r0b/decode.py with the B1 route book full-beacon-raw-s1, in 16 chunks of 1,000 messages
//      (one process at a time, 3 CPU threads, peak 9.2 GB)
//   4. strategies/brainvss/r0b/write.mjs: the joint keys written as circuits; where the joint circuit is invalid or
//      the message has no grouping, rVSS's own circuit (rows with "from": "rvss")
import {readFileSync, writeFileSync, copyFileSync, mkdirSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../..'), B = join(root, '.local-data/brainvss/r0b/nlu')
const readJsonl = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
const rows = readJsonl(join(B, 'a-rvss.joint-fallback.jsonl')).map(({id, text, sop, error, from}) => ({id, text, sop, error, ms: null, ...from ? {from: 'rvss'} : {}}))
writeFileSync(join(here, 'brainvss-r0b.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n')
mkdirSync(join(here, 'brainvss'), {recursive: true})
for (const [from, to] of [['a-rvss.json', 'write.json'], ['a-rvss.md', 'write.md'], ['rvss.count.json', 'decode.count.json']]) copyFileSync(join(B, from), join(here, 'brainvss', to))
const summary = JSON.parse(readFileSync(join(here, 'summary.json'), 'utf8'))
const fallback = rows.filter(r => r.from).length
summary.strategies['brainvss-r0b'] = {status: 'ran', file: 'brainvss-r0b.jsonl',
  model: 'brainVSS r0b (strategies/brainvss/r0b/README.md): the grouping of this run\'s rVSS a19b circuits, keys from the B1 route book full-beacon-raw-s1 chosen jointly per wire (legal assignment); never trained on nlu',
  note: `rVSS's own circuit where the joint circuit is invalid or there is no grouping (${fallback} messages, rows with "from": "rvss")`,
  fallbackToRvss: fallback, messages: rows.length, valid: rows.filter(r => r.sop).length,
  errors: rows.filter(r => !r.sop).reduce((all, r) => ({...all, [r.error ?? 'none']: (all[r.error ?? 'none'] ?? 0) + 1}), {})}
summary.strategies.rvss.model = '.local-data/rvss/model/current = vsa2k2hmm-a19b (beam 4 from reading.json, CPU, one thread); never trained on nlu'
summary.strategies.spacy.model = 'strategies/spacy (en_core_web_trf 3.8.0, CPU, one thread)'
writeFileSync(join(here, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')
console.log(`brainvss-r0b.jsonl: ${rows.length} rows, ${rows.filter(r => r.sop).length} valid, ${fallback} from rVSS`)
