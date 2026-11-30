// The development set for spaCy writer repairs: 2,000 judged rows of webmeet-dataset/syntactic/general (250 from
// each of eight corpora like NLU's), none of whose texts is in nlu/. Labels accepted by judge, written or codex only.
// Seeded and fixed: node eval-results/2026-11-30-spacy-errors/devset.mjs  ->  devset.jsonl {text, corpus, file, labels}
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readCsv, SYNTACTIC_HEADER, VARIANT_COLUMNS} from '../../tests/benchmark/syntax/lib.mjs'
import {nluMessages} from '../../tests/benchmark/syntax/official/official-lib.mjs'
const here = dirname(fileURLToPath(import.meta.url))
const dataset = join(here, '../../../webmeet-dataset')
const CORPORA = ['presto', 'smcalflow', 'taskmaster', 'sgd', 'clinc150', 'topv2', 'snips-nlu-benchmark', 'magicbrush']
const PER = 250, ACCEPTED = new Set(['judge', 'written', 'codex'])
const nlu = new Set(nluMessages(join(dataset, 'nlu')).map(m => m.text))
// a small seeded generator (mulberry32), so the set is the same on every run
let seed = 20261130
const random = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const out = [], seen = new Set()
for (const corpus of CORPORA) {
  const pool = []
  const dir = join(dataset, 'syntactic/general', corpus)
  for (const file of readdirSync(dir).filter(f => f.endsWith('.csv')).sort()) {
    const [header, ...rows] = readCsv(readFileSync(join(dir, file), 'utf8'))
    const places = [SYNTACTIC_HEADER.slice(1), ...VARIANT_COLUMNS].map(names => names.map(name => header.indexOf(name)))
    for (const cells of rows) {
      const text = cells[0]
      if (!text || nlu.has(text) || seen.has(text) || !cells[1] || !ACCEPTED.has(cells[header.indexOf('accepted_by')])) continue
      const labels = places.filter(([s]) => s >= 0 && cells[s]).map(([s]) => cells[s])
      pool.push({text, corpus, file: corpus + '/' + file, labels})
    }
  }
  for (let i = 0; i < PER && pool.length; i++) { const [m] = pool.splice(Math.floor(random() * pool.length), 1); if (seen.has(m.text)) { i--; continue } seen.add(m.text); out.push(m) }
}
writeFileSync(join(here, 'devset.jsonl'), out.map(m => JSON.stringify(m)).join('\n') + '\n')
console.log(out.length, 'messages; excluded nlu texts:', nlu.size)
