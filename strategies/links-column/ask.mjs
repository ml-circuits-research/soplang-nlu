// Asks the links question (core.mjs) for the rows of the syntactic CSVs that have linking words and no answer yet,
// and appends the answers to an answers file. Idempotent: a row whose key (text and circuit) has an answer is skipped,
// and the model answers are cached by prompt. A row is written only when every linking word got a valid value; rows
// left incomplete by their batch are asked once more alone.
//   node strategies/links-column/ask.mjs --answers=<answers.jsonl> [--dirs=general/real-segments,...] [--not=<dirs>]
//        [--model=vibe:deepseek-v4-1-flash-1017|local:qwen4-35b-a3b] [--cache=<folder>] [--budget=30] [--size=10]
//        [--width=4] [--limit=<rows>] [--sample=<rows> --seed=<n>] [--shard=<i>/<n>] [--chunk=<rows>] [--rows-out=<jsonl>]
// --dirs: folders (or files) under webmeet-dataset/syntax/train (default: all); --not: folders left out (same paths).
// --shard=i/n: only rows whose key falls in shard i of n (disjoint shards for engines running in parallel);
// --skip-shard=i/n: leave out the rows of shard i of n (the shard another engine takes).
// --rows-out: also write the asked rows with text, links shown and answer (for a pilot).
// --budget: dollars, over this cache's ledger (paid routes only).
// Answers file lines: {key, links: {wire id: value}, model}.
import {appendFileSync, existsSync, readFileSync, readdirSync, statSync} from 'node:fs'
import {join} from 'node:path'
import {ask, pool, ledgerTotals, DEFAULT_MODEL} from '../qa-formaliser/lib.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {linksOf, prompt, readAnswer, rowKey, loadAnswers} from './core.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const args = process.argv.slice(2), opt = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const W = opt('dataset') ?? join(import.meta.dirname, '../../../webmeet-dataset'), base = join(W, 'syntax/train')
const answersFile = opt('answers'); if (!answersFile) { console.error('--answers=<file> is needed'); process.exit(2) }
const model = opt('model') ?? DEFAULT_MODEL, cacheDir = opt('cache') ?? join(LOCAL_DATA, 'links-column/cache')
const effort = opt('effort') ?? (model.startsWith('local:') || model.startsWith('kiro:') ? 'none' : 'low')   // none: no thinking (a thinking Qwen ran to the token cap)
const budget = +(opt('budget') ?? 30), size = +(opt('size') ?? 10), width = +(opt('width') ?? 4), maxLinks = 40
const dirs = opt('dirs')?.split(',') ?? readdirSync(base).filter(d => statSync(join(base, d)).isDirectory())
const not = new Set(opt('not')?.split(',') ?? [])
const log = s => process.stderr.write(`[${new Date().toISOString()}] ${s}\n`)

const csvFiles = d => { const p = join(base, d); if (!existsSync(p) || not.has(d)) return []; if (statSync(p).isFile()) return [p]
  return readdirSync(p).sort().flatMap(f => { const q = join(p, f), rel = join(d, f); if (not.has(rel)) return []; return statSync(q).isDirectory() ? csvFiles(rel) : f.endsWith('.csv') ? [q] : [] }) }
const done = loadAnswers(existsSync(answersFile) ? readFileSync(answersFile, 'utf8').split('\n') : [])
const [si, sn] = (opt('shard') ?? '0/1').split('/').map(Number), [xi, xn] = (opt('skip-shard') ?? '0/0').split('/').map(Number)
let rows = []
const seen = new Set()
let scanned = 0
for (const d of dirs) for (const f of csvFiles(d)) {
  const [h, ...b] = readCsv(readFileSync(f, 'utf8')); const ti = h.indexOf('text'), so = h.indexOf('sop')
  if (ti < 0 || so < 0) continue
  for (const r of b) {
    const text = r[ti] ?? '', sop = r[so] ?? ''; scanned++
    if (!sop || !/ (marker|conjunction)=/u.test(sop)) continue
    const key = rowKey(text, sop)
    if (done.has(key) || seen.has(key) || parseInt(key.slice(0, 8), 16) % sn !== si || (xn && parseInt(key.slice(0, 8), 16) % xn === xi)) continue
    seen.add(key)
    rows.push({key, text, sop, file: f.slice(base.length + 1)})
  }
}
if (opt('sample')) {   // a seeded sample (pilot)
  let s = +(opt('seed') ?? 1); const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
  rows = rows.map(r => [rnd(), r]).sort((a, b) => a[0] - b[0]).slice(0, +opt('sample')).map(x => x[1])
}
if (opt('limit')) rows = rows.slice(0, +opt('limit'))
log(`${model}: ${scanned} rows scanned in ${dirs.join(',')}, ${rows.length} to ask (shard ${si}/${sn}, ${done.size} answered before)`)

// batches: up to `size` rows and `maxLinks` linking words (a row with more goes alone)
const batchesOf = list => { const out = []; let cur = [], n = 0
  for (const r of list) { if (cur.length && (cur.length >= size || n + r.links.length > maxLinks)) { out.push(cur); cur = []; n = 0 } cur.push(r); n += r.links.length }
  if (cur.length) out.push(cur); return out }
const rowsOut = opt('rows-out'), started = Date.now()
let written = 0, incomplete = [], stopped = false
async function run(batch, stage) {
  if (stopped) return
  let answer = ''
  try { answer = await ask(prompt(batch), {stage, cacheDir, model, effort, budget}) } catch (e) { log(String(e.message ?? e)); stopped = true; return }
  readAnswer(answer, batch).forEach((a, i) => {
    const r = batch[i]
    if (rowsOut) appendFileSync(rowsOut, JSON.stringify({key: r.key, file: r.file, text: r.text, links: r.links, values: a.values, complete: a.complete, bad: a.bad, stage}) + '\n')
    if (a.complete) { appendFileSync(answersFile, JSON.stringify({key: r.key, links: a.values, model}) + '\n'); written++ }
    else if (stage === 'links') incomplete.push(r)
  })
}
const step = +(opt('chunk') ?? 400)
for (let at = 0; at < rows.length && !stopped; at += step) {
  const part = rows.slice(at, at + step).map(r => ({...r, links: linksOf(r.text, r.sop)})).filter(r => r.links.length)   // the linking words, per chunk (memory)
  await pool(batchesOf(part).map(b => () => run(b, 'links')), width)
  const min = (Date.now() - started) / 60000
  log(`${model}: ${Math.min(at + step, rows.length)}/${rows.length} rows asked, ${written} written, ${incomplete.length} incomplete, ${(written / min).toFixed(1)} rows/min, $${ledgerTotals(join(cacheDir, 'ledger.jsonl'), l => l.model === model).dollars.toFixed(2)}`)
}
if (incomplete.length && !stopped) {
  const again = incomplete; incomplete = []
  await pool(again.map(r => () => run([r], 'links-alone')), width)
  log(`${model}: asked ${again.length} incomplete rows alone; ${written} written in all`)
}
log(`${model}: done, ${written} rows written in ${((Date.now() - started) / 60000).toFixed(1)} min`)
