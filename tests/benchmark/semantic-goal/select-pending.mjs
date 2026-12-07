// Order the unlabelled real rows of webmeet-dataset/semantic-goal/real-pending/ for the Codex writer (write-goals.mjs).
//   node tests/benchmark/semantic-goal/select-pending.mjs <out.jsonl> [--pilot 100] [--skip <rows.jsonl> …]
// --pilot N: N rows spread over the sources (oasst2, wildchat, gsm8k) and the length bands (under 20 words, 20 to 99,
// 100 to 299, 300 or more), taking turns over the source-and-band cells. Without --pilot: every row not in a --skip
// file, short and medium rows first, rows over 300 words last.
// Left out: a row whose input is an input of a benchmark-*/ folder or of real-pending-eval/ (compared by text), and a
// row that holds a credential or contact details (the patterns of sample.mjs). Order inside a band: the SHA-256 of a
// fixed salt and the row's text, so the draw is the same every time.
// Output: JSON lines {key, source, source_id, words, context, input}; key = rowKey(context, input) of sample.mjs.
import {createHash} from 'node:crypto'
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readCsv} from '../syntax/lib.mjs'
import {datasetRoot, rowKey, unsafe, wordCount} from './sample.mjs'

const args = process.argv.slice(2), named = {skip: []}, files = []
for (let i = 0; i < args.length; i++) { if (args[i] === '--skip') named.skip.push(resolve(args[++i])); else if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(resolve(args[i])) }
const [out] = files
if (!out) { console.error('Usage: node select-pending.mjs <out.jsonl> [--pilot 100] [--skip file]'); process.exit(2) }
const sha = text => createHash('sha256').update('semantic-goal-train-v1\0' + text, 'utf8').digest('hex')

function csvRows(folder) {
  if (!existsSync(folder)) return []
  return readdirSync(folder, {withFileTypes: true}).flatMap(e => {
    const path = join(folder, e.name)
    if (e.isDirectory()) return csvRows(path).map(r => ({...r, source: r.source ?? e.name}))
    if (!e.name.endsWith('.csv')) return []
    const [header, ...rows] = readCsv(readFileSync(path, 'utf8'))
    return rows.filter(r => r.length > 1).map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])))
  })
}
const held = new Set([...readdirSync(datasetRoot).filter(n => /^benchmark-|^real-pending-eval$|^official-eval$/u.test(n)).flatMap(n => csvRows(join(datasetRoot, n)).map(r => r.input.trim()))])
const skip = new Set(named.skip.filter(existsSync).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).key)))
const band = n => n < 20 ? 0 : n < 100 ? 1 : n < 300 ? 2 : 3
const rows = csvRows(join(datasetRoot, 'real-pending'))
  .filter(r => r.input.trim() && !held.has(r.input.trim()) && !unsafe(r.context + '\n' + r.input))
  .map(r => ({key: rowKey(r.context, r.input), source: r.source, source_id: r.source_id, words: wordCount(r.input), context: r.context, input: r.input}))
  .filter(r => !skip.has(r.key))
  .sort((a, b) => band(a.words) - band(b.words) || (sha(a.context + '\0' + a.input) < sha(b.context + '\0' + b.input) ? -1 : 1))
let picked = rows
if (named.pilot) {
  const cells = new Map()
  for (const r of [...rows].sort((a, b) => sha(a.key) < sha(b.key) ? -1 : 1)) { const c = `${r.source}/${band(r.words)}`; if (!cells.has(c)) cells.set(c, []); cells.get(c).push(r) }
  picked = []
  for (let i = 0; picked.length < Number(named.pilot); i++) {
    let any = false
    for (const list of [...cells.keys()].sort().map(k => cells.get(k))) if (i < list.length && picked.length < Number(named.pilot)) { picked.push(list[i]); any = true }
    if (!any) break
  }
}
writeFileSync(out, picked.map(r => JSON.stringify(r)).join('\n') + '\n')
const count = {}
for (const r of picked) count[`${r.source}/${['<20', '20-99', '100-299', '300+'][band(r.words)]}`] = (count[`${r.source}/${['<20', '20-99', '100-299', '300+'][band(r.words)]}`] ?? 0) + 1
console.log(`${picked.length} rows -> ${out} (${rows.length} candidates; ${held.size} held-out inputs): ${JSON.stringify(count)}`)
