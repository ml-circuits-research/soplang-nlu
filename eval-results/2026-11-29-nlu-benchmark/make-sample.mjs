// Builds the sample of this run: every message of the held-out set webmeet-dataset/nlu/ (16,000 messages), and the
// labels before the run (key/labels-before.jsonl): the nlu labels, written by Codex (gpt-6.2-sol) and self-checked.
//   node eval-results/2026-11-29-nlu-benchmark/make-sample.mjs
// Ids are nlu/<source>/<file>#k (k counts the rows of the file from 1). sample.lock.json records the dataset commit.
import {readFileSync, writeFileSync, readdirSync, existsSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {readCsv, writeJsonl} from '../../tests/benchmark/syntax/lib.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const dataset = join(here, '../../../webmeet-dataset'), nlu = join(dataset, 'nlu')
if (existsSync(join(here, 'sample.json.gz'))) { console.log('sample.json.gz exists: kept'); process.exit(0) }
const sample = [], labels = [], seen = new Set(), bySource = {}
for (const source of readdirSync(nlu, {withFileTypes: true}).filter(e => e.isDirectory()).map(e => e.name).sort()) {
  for (const file of readdirSync(join(nlu, source)).filter(f => /^\d+\.csv$/u.test(f)).sort()) {
    const [header, ...rows] = readCsv(readFileSync(join(nlu, source, file), 'utf8'))
    if (header[0] !== 'text' || header[1] !== 'sop') throw new Error(`${source}/${file}: unexpected columns`)
    rows.filter(r => r.length > 1 || r[0]).forEach(([text, sop = '', src = '', accepted_by = ''], k) => {
      if (seen.has(text)) throw new Error(`duplicate text: ${text}`)
      seen.add(text)
      sample.push({id: `nlu/${source}/${file}#${k + 1}`, text})
      bySource[source] = (bySource[source] ?? 0) + 1
      if (sop) labels.push({text, label: sop, source: src, accepted_by})
    })
  }
}
writeFileSync(join(here, 'sample.json.gz'), gzipSync(JSON.stringify(sample)))
writeJsonl(join(here, 'key/labels-before.jsonl'), labels)
const commit = execFileSync('git', ['-C', dataset, 'log', '-1', '--format=%H', '--', 'nlu'], {encoding: 'utf8'}).trim()
writeFileSync(join(here, 'sample.lock.json'), JSON.stringify({messages: sample.length, labelled: labels.length, bySource, dataset: 'webmeet-dataset/nlu', commit, drawn: '2026-11-29', how: 'every message of nlu/, in folder and file order'}, null, 1) + '\n')
console.log(`${sample.length} messages, ${labels.length} labels`, bySource)
