// Runs the label pipeline (pipeline.mjs) over rows and reports what is kept.
//   node strategies/qa-formaliser/run-pipeline.mjs <rows.jsonl> <out folder> [--models=a,b,c] [--name=pilot] [--budget=15]
//        [--size=8] [--words=220] [--width=agy:4,vibe:6,local:1] [--limit=N]
// rows: {id, text, bucket?, ...} (tools/real-turns/new-sources.mjs of webmeet-dataset writes them).
// Writes <out>/pipeline-<name>.jsonl: the row's fields plus status (unanimous | repaired | dropped), why, stage, sop,
// disputes per question. Prints kept rates by length bucket and the calls, tokens, seconds and estimated dollars per
// engine (from <out>/cache/ledger.jsonl).
import {writeFileSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {pipeline} from './pipeline.mjs'
import {readJsonl, BUCKETS, bucketOf, ledgerTotals} from './lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'

const args = process.argv.slice(2), opt = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const [rowsFile, out] = args.filter(a => !a.startsWith('--'))
if (!rowsFile || !out) { console.error('usage: run-pipeline.mjs <rows.jsonl> <out folder> [--models=..] [--name=..]'); process.exit(2) }
const models = (opt('models') ?? 'agy:gemini-4-hydrogen-low,vibe:deepseek-v4-1-flash-1017,local:qwen4-35b-a3b').split(',')
const name = opt('name') ?? 'pilot'
const width = {}
for (const m of models) width[m] = m.startsWith('local:') ? 1 : m.startsWith('vibe:') ? 6 : 4
for (const p of (opt('width') ?? '').split(',').filter(Boolean)) { const [route, n] = p.split(':').length === 2 ? p.split(':') : [p.split(':').slice(0, -1).join(':'), p.split(':').at(-1)]; for (const m of models) if (m.startsWith(route)) width[m] = +n }
let rows = readJsonl(rowsFile)
if (opt('limit')) rows = rows.slice(0, +opt('limit'))
const cacheDir = join(out, 'cache'); mkdirSync(cacheDir, {recursive: true})
const ledger = join(cacheDir, 'ledger.jsonl'), before = Object.fromEntries(models.map(m => [m, ledgerTotals(ledger, r => r.model === m)]))
const started = Date.now()
const results = await pipeline(rows.map(r => r.text), {cacheDir, models, budget: +(opt('budget') ?? 15), size: +(opt('size') ?? 8), words: +(opt('words') ?? 220), width, log: line => console.error(`[${((Date.now() - started) / 1000).toFixed(0)} s] ${line}`)})
const seconds = (Date.now() - started) / 1000
const readings = rows.map((r, i) => ({...r, bucket: r.bucket ?? bucketOf(wordsOf(r.text).length), status: results[i].status, why: results[i].why, stage: results[i].stage, disputes: results[i].disputes, sop: results[i].sop, valid: results[i].valid}))
writeFileSync(join(out, `pipeline-${name}.jsonl`), readings.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(`${name}: ${rows.length} texts, engines ${models.join(', ')}, ${seconds.toFixed(0)} s wall`)
const pct = (k, n) => `${k} (${n ? (100 * k / n).toFixed(1) : '-'}%)`
for (const b of [...BUCKETS, 'all']) {
  const set = readings.filter(r => b === 'all' || r.bucket === b)
  if (!set.length) continue
  const c = s => set.filter(r => r.status === s).length
  console.log(`  ${b.padEnd(6)} n=${String(set.length).padStart(4)}  unanimous ${pct(c('unanimous'), set.length)}  repaired ${pct(c('repaired'), set.length)}  dropped ${pct(c('dropped'), set.length)}`)
}
const why = {}
for (const r of readings.filter(r => r.status === 'dropped')) { const k = `${r.stage}: ${r.why.replace(/".*"/u, '"…"')}`; why[k] = (why[k] ?? 0) + 1 }
for (const [k, n] of Object.entries(why).sort((a, b) => b[1] - a[1])) console.log(`  dropped at ${k}: ${n}`)
for (const m of models) {
  const after = ledgerTotals(ledger, r => r.model === m), b = before[m]
  console.log(`  ${m}: calls ${after.calls - b.calls}, input ${after.input - b.input}, output ${after.output - b.output} tokens, call seconds ${(after.seconds - b.seconds).toFixed(0)}, est. $${(after.dollars - b.dollars).toFixed(3)}`)
}
