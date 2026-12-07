// Draws the development and measurement sets of the question-answer formaliser from the judged rows of
// webmeet-dataset syntax/train/general/real-segments/ (training texts of real user turns; never evaluation texts).
// Only rows a judge accepted (accepted_by judge, judge-codex-written, judge-deepseek-written) are drawn, so the label
// was read by a judge; rows settled by reader agreement are left out (their label is spaCy's circuit).
// The draw is fixed by a seed and stratified by length in words (wordsOf of lib/syntax.mjs): 1-10, 11-20, 21-40, 41+.
//   node strategies/qa-formaliser/dev-set.mjs <out folder> [dev per bucket = 10] [measure per bucket = 25]
// Writes <out>/dev.jsonl (for tuning the questions) and <out>/measure.jsonl (for the reported numbers):
// {id, text, sop, sop2, sop3, source, accepted_by, origin, words, bucket}.
import {readFileSync, readdirSync, writeFileSync, mkdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {bucketOf, BUCKETS} from './lib.mjs'

const [out, devPer = '10', measurePer = '25'] = process.argv.slice(2)
if (!out) { console.error('usage: dev-set.mjs <out folder> [dev per bucket] [measure per bucket]'); process.exit(2) }
const base = resolve(import.meta.dirname, '../../../webmeet-dataset/syntax/train/general/real-segments')
const judged = new Set(['judge', 'judge-codex-written', 'judge-deepseek-written'])
const rows = []
for (const origin of ['wildchat', 'oasst2', 'gsm8k']) for (const file of readdirSync(join(base, origin)).sort()) {
  const [header, ...records] = readCsv(readFileSync(join(base, origin, file), 'utf8'))
  for (const cells of records) {
    const r = Object.fromEntries(header.map((key, i) => [key, cells[i] ?? '']))
    if (!judged.has(r.accepted_by) || !r.text.trim()) continue
    const words = wordsOf(r.text).length
    rows.push({text: r.text, sop: r.sop, sop2: r.sop2 || undefined, sop3: r.sop3 || undefined, source: r.source, accepted_by: r.accepted_by, origin, words, bucket: bucketOf(words)})
  }
}
// a small linear congruential generator: the same draw on every run
let seed = 20261205
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const dev = [], measure = [], seen = new Set()
for (const bucket of BUCKETS) {
  const pool = rows.filter(r => r.bucket === bucket && !seen.has(r.text))
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
  const unique = pool.filter(r => !seen.has(r.text) && seen.add(r.text))
  dev.push(...unique.slice(0, +devPer)); measure.push(...unique.slice(+devPer, +devPer + +measurePer))
}
mkdirSync(out, {recursive: true})
const write = (name, list) => writeFileSync(join(out, name), list.map((r, i) => JSON.stringify({id: `${name[0]}${i + 1}`, ...r})).join('\n') + '\n')
write('dev.jsonl', dev); write('measure.jsonl', measure)
console.log(`judged rows ${rows.length}; dev ${dev.length}, measure ${measure.length}`)
