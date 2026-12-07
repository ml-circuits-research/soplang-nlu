// Cluster the first-reading discrepancies and retain the complete word-aligned core deltas.
import {createHash} from 'node:crypto'
import {openSync, writeSync, closeSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {readCsv, normalForm, alignedWires} from '../lib.mjs'
import {indexGraph} from './representations.mjs'
import {abstract} from './probe-features.mjs'
import {allFeatures} from './probe-all.mjs'
import {loadNames} from './name-context.mjs'

const [out, data] = process.argv.slice(2)
const names = loadNames(out, 'syntactic')
const rows = [0, 1, 2]
  .flatMap((n) =>
    readFileSync(join(out, 'probe-' + n + '.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(JSON.parse)
  )
  .sort((a, b) => a.index - b.index)
if (
  rows.length !== 4000 ||
  rows.some((row, i) => row.index !== i) ||
  new Set(rows.map((row) => row.text)).size !== rows.length
)
  throw Error('Expected all 4,000 distinct sampled training-export rows')
const fd = openSync(join(out, 'diffs.jsonl'), 'w')
const clusters = {},
  stats = {drawn: rows.length, internalDev: 0, training: 0, exact: 0, noReading: 0, byCorpus: {}}
// Compare against the baseline primary CSV as well as the archived moves.
const files = Map.groupBy(rows, (row) => row.file)
const sourceDifferences = []
for (const [file, sample] of files) {
  const records = readCsv(readFileSync(join(data, 'syntax/train', file), 'utf8'))
  for (const {text, row, index, gold} of sample) {
    if (records[row]?.[0] !== text) throw Error('Training source mismatch in ' + file + ' at ' + row)
    if (normalForm(text, records[row][1])?.core !== normalForm(text, gold)?.core) sourceDifferences.push(index)
  }
}
stats.sourceDifferences = sourceDifferences
const write = (o) => writeSync(fd, JSON.stringify(o) + '\n')
for (const row of rows) {
  const {text, index, corpus} = row
  if (parseInt(createHash('sha1').update(text).digest('hex').slice(0, 8), 16) % 100 === 0) {
    stats.internalDev++
    continue
  }
  stats.training++
  const c = (stats.byCorpus[corpus] ??= {rows: 0, exact: 0})
  c.rows++
  if (row.exact) {
    stats.exact++
    c.exact++
    continue
  }
  const graph = (sop) => {
    const normal = normalForm(text, sop)
    return {core: normal.core.split('\n'), graph: indexGraph(alignedWires(text, normal.sop))}
  }
  const gold = graph(row.gold)
  if (!row.first) {
    stats.noReading++
    write({
      index,
      text,
      error: row.error,
      goldOnly: gold.core,
      firstOnly: [],
      anchors: gold.graph.tokens.map((t, i) => abstract(gold.graph.words[i].text, t)),
      disagreements: []
    })
    continue
  }
  const first = graph(row.first)
  const previous = new Map(),
    disagreements = [],
    seen = new Set()
  allFeatures(text, gold.graph, names, (name, i, value) => previous.set(name + '\t' + i, value))
  allFeatures(text, first.graph, names, (name, i, reading) => {
    const label = previous.get(name + '\t' + i)
    if (!label || label === reading) return
    disagreements.push({name, i, label, reading})
    const group = (clusters[name] ??= {occurrences: 0, rows: 0, pairs: {}})
    group.occurrences++
    if (!seen.has(name)) {
      group.rows++
      seen.add(name)
    }
    const pair = JSON.stringify([label, reading])
    const bucket = (group.pairs[pair] ??= {count: 0, index, i})
    bucket.count++
  })
  const diff = (a, b) => a.filter((f) => !b.has(f))
  write({
    index,
    text,
    goldOnly: diff(gold.core, new Set(first.core)),
    firstOnly: diff(first.core, new Set(gold.core)),
    anchors: gold.graph.tokens.map((t, i) => [
      abstract(gold.graph.words[i].text, t),
      abstract(first.graph.words[i].text, first.graph.tokens[i])
    ]),
    disagreements
  })
}
closeSync(fd)
writeFileSync(join(out, 'clusters.json'), JSON.stringify(clusters, null, 2) + '\n')
writeFileSync(join(out, 'probe-stats.json'), JSON.stringify(stats, null, 2) + '\n')
