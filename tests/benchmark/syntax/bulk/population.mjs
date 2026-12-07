#!/usr/bin/env node
// Bulk labelling of syntax/train/general, step 0: the population and the order in which the readers run.
//   node tests/benchmark/syntax/bulk/population.mjs [--seed bulk-general-2026-11-29] [--first 1000] [--chunk 25000]
// Population: every message of webmeet-dataset/syntax/train/general/ without a label (empty sop cell). Messages are
// found by text; nlu/ and legacy/ are never read. Every message gets a random rank (sha256 of seed and text). The
// first --first messages of every corpus by rank form chunk 00 (the calibration candidates: a simple random sample of
// every corpus), the rest follow by rank in chunks of --chunk. Both readers run in this order, so the calibration
// sample can be drawn before the whole population is read.
// Earlier spaCy circuits at the same writer code (spacy-run-general-3f13f69, the unchanged writer at 3f13f69) are
// reused by text: they seed the spaCy run file so that run-spacy.mjs skips those messages.
// Writes $SOP_NLU_LOCAL_DATA/bulk-general/population.jsonl {text, file, corpus, rank, chunk}, spacy-messages.jsonl (the
// run-spacy.mjs --messages input, in reading order), spacy-run/run.jsonl (seeded), rvss/inputs-XX.jsonl.
import {createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync, createWriteStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {packageRoot, readArguments, readCsv} from '../lib.mjs'
import {csvFilesOf} from '../../../../strategies/rvss/data/run-spacy.mjs'
import {input} from '../../../../strategies/rvss/model/io.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'

const args = readArguments(process.argv.slice(2)).named
const seed = args.seed ?? 'bulk-general-2026-11-29', first = Number(args.first ?? 1000), chunk = Number(args.chunk ?? 25000)
export const out = LOCAL_DATA + '/bulk-general'
export const rankOf = (text, s = seed) => createHash('sha256').update(s + '\u0000' + text).digest('hex')

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const dir = packageRoot + '/../webmeet-dataset/syntax/train/general'
  const seen = new Set(), messages = []
  for (const file of csvFilesOf(dir)) {
    const [header, ...records] = readCsv(readFileSync(join(dir, file), 'utf8'))
    if (header?.[0] !== 'text' || header[1] !== 'sop') throw Error(file + ': not a syntactic file')
    records.forEach((cells, index) => {
      const text = cells[0]
      if (!text || seen.has(text)) return
      seen.add(text)
      if (!cells[1]) messages.push({text, file: 'general/' + file, row: index + 1, corpus: file.split('/')[0], rank: rankOf(text)})
    })
  }
  messages.sort((a, b) => a.rank < b.rank ? -1 : 1)
  const byCorpus = new Map()
  for (const m of messages) { const n = byCorpus.get(m.corpus) ?? 0; m.chunk = n < first ? 0 : -1; byCorpus.set(m.corpus, n + 1) }
  const ordered = [...messages.filter(m => m.chunk === 0), ...messages.filter(m => m.chunk !== 0)]
  let k = 0
  for (const m of ordered) if (m.chunk !== 0) { m.chunk = 1 + Math.floor(k / chunk); k++ }
  mkdirSync(out + '/rvss', {recursive: true}); mkdirSync(out + '/spacy-run', {recursive: true})
  writeFileSync(out + '/population.jsonl', ordered.map(({text, file, row, corpus, rank, chunk: c}) => JSON.stringify({text, file, row, corpus, rank, chunk: c})).join('\n') + '\n')
  writeFileSync(out + '/spacy-messages.jsonl', ordered.map(({file, row, text}) => JSON.stringify({file, row, text})).join('\n') + '\n')
  const chunks = new Map()
  for (const m of ordered) { if (!chunks.has(m.chunk)) chunks.set(m.chunk, []); chunks.get(m.chunk).push(m) }
  for (const [c, items] of chunks) writeFileSync(`${out}/rvss/inputs-${String(c).padStart(2, '0')}.jsonl`, items.map(m => JSON.stringify({text: m.text, file: m.file, row: m.row, ...input(m.text)})).join('\n') + '\n')
  // seed the spaCy run with the earlier circuits of the same writer, keyed by this run's file and row
  const runFile = out + '/spacy-run/run.jsonl'
  let seeded = 0
  if (!existsSync(runFile)) {
    const key = new Map(ordered.map(m => [m.text, m])), w = createWriteStream(runFile)
    const earlier = LOCAL_DATA + '/rvss/spacy-run-general-3f13f69/run.jsonl'
    for await (const line of createInterface({input: createReadStream(earlier), crlfDelay: Infinity})) {
      if (!line.trim()) continue
      const row = JSON.parse(line), m = key.get(row.text)
      if (!m || !row.sop) continue
      key.delete(row.text)
      w.write(JSON.stringify({...row, file: m.file, row: m.row, reused: 'spacy-run-general-3f13f69'}) + '\n'); seeded++
    }
    await new Promise(done => w.end(done))
  }
  const counts = Object.fromEntries([...byCorpus].sort((a, b) => b[1] - a[1]))
  console.log(JSON.stringify({population: ordered.length, chunk0: chunks.get(0).length, chunks: chunks.size, spacySeeded: seeded, byCorpus: counts}, null, 1))
}
