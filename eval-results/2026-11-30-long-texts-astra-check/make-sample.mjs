// The sample of the independent check of the held-out long-text labels (webmeet-dataset/nlu/long-texts/): 60 labelled
// rows, seeded, stratified by source (each source gets its share of 60 by largest remainder, at least one row; within
// a source the rows come first in the order of sha256("astra-check\0<seed>\0<text>")). Writes sample.jsonl
// ({n, id, source, words, text, sop, accepted_by}) and judging/part-1.csv (n, text, sop) for judge-batch.mjs.
//   node eval-results/2026-11-30-long-texts-astra-check/make-sample.mjs [--seed 1] [--size 60]
import {readFileSync, writeFileSync, mkdirSync, readdirSync, statSync} from 'node:fs'
import {join, dirname, relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {readCsv, writeCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d }
const seed = opt('seed', '1'), size = Number(opt('size', 60))
const dir = join(here, '../../../webmeet-dataset/nlu/long-texts')
const walk = d => readdirSync(d).sort().flatMap(e => { const p = join(d, e); return statSync(p).isDirectory() ? walk(p) : e.endsWith('.csv') ? [p] : [] })
const rows = []
for (const file of walk(dir)) {
  const [header, ...records] = readCsv(readFileSync(file, 'utf8'))
  const col = name => header.indexOf(name), rel = relative(dir, file)
  records.forEach((r, k) => { if ((r[0] ?? '').trim() && r[col('sop')]) rows.push({id: `nlu/long-texts/${rel}#${k + 1}`, source: rel.split('/')[0], words: wordsOf(r[0]).length, text: r[0], sop: r[col('sop')], accepted_by: r[col('accepted_by')]}) })
}
const place = row => createHash('sha256').update(`astra-check\0${seed}\0${row.text}`).digest('hex')
const bySource = new Map()
for (const row of rows) (bySource.get(row.source) ?? bySource.set(row.source, []).get(row.source)).push(row)
const quota = new Map([...bySource].map(([s, list]) => [s, Math.max(1, Math.floor(size * list.length / rows.length))]))
const left = () => size - [...quota.values()].reduce((a, b) => a + b, 0)
const remainders = [...bySource].map(([s, list]) => [s, size * list.length / rows.length - Math.floor(size * list.length / rows.length)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
for (let i = 0; left() > 0; i++) quota.set(remainders[i % remainders.length][0], quota.get(remainders[i % remainders.length][0]) + 1)
const sample = [...bySource].flatMap(([s, list]) => list.map(row => ({row, p: place(row)})).sort((a, b) => a.p < b.p ? -1 : 1).slice(0, quota.get(s)).map(x => x.row))
  .map((row, k) => ({n: k + 1, ...row}))
writeFileSync(join(here, 'sample.jsonl'), sample.map(r => JSON.stringify(r)).join('\n') + '\n')
mkdirSync(join(here, 'judging'), {recursive: true})
writeFileSync(join(here, 'judging/part-1.csv'), writeCsv(['n', 'text', 'sop'], sample.map(r => [r.n, r.text, r.sop])))
console.log(`${sample.length} of ${rows.length} labelled rows:`, Object.fromEntries([...quota]))
