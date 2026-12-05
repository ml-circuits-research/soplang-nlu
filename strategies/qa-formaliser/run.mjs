// Runs the question-answer formaliser over a set of rows and scores it by exact core against the accepted labels.
//   node strategies/qa-formaliser/run.mjs <rows.jsonl> <out folder> [--model=vibe:deepseek-v4-1-flash-1017|agy:gemini-4-hydrogen-low|kiro:qwen3-coder-next|local:qwen4-35b-a3b]
//        [--models=<engine>,<engine>,... (each question asked of every engine, answers combined)] [--effort=<one for all>] [--size=8] [--words=220] [--width=4] [--budget=5] [--limit=N] [--name=<reading name>]
// rows: {id, text, sop?, sop2?, sop3?, bucket?} (dev-set.mjs writes them). Writes <out>/readings-<name>.jsonl
// ({id, text, sop, valid, problems, match}) and prints exact-core match by length bucket, with tokens, seconds and the
// estimated cost of the calls this run made (from <out>/cache/ledger.jsonl). Answers are cached in <out>/cache.
import {writeFileSync, mkdirSync, existsSync} from 'node:fs'
import {join} from 'node:path'
import {formalise} from './formalise.mjs'
import {readJsonl, matches, BUCKETS, bucketOf, ledgerTotals, DEFAULT_MODEL} from './lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'

const args = process.argv.slice(2), opt = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const [rowsFile, out] = args.filter(a => !a.startsWith('--'))
if (!rowsFile || !out) { console.error('usage: run.mjs <rows.jsonl> <out folder> [--model=..] [--effort=..] [--size=..] [--words=..] [--width=..] [--budget=..] [--limit=..] [--name=..]'); process.exit(2) }
const models = (opt('models') ?? opt('model') ?? DEFAULT_MODEL).split(','), model = models.join('+'), effort = opt('effort') ?? null
const name = opt('name') ?? model.replace(/[:/+]/gu, '-')
let rows = readJsonl(rowsFile)
if (opt('limit')) rows = rows.slice(0, +opt('limit'))
const cacheDir = join(out, 'cache'); mkdirSync(cacheDir, {recursive: true})
const ledger = join(cacheDir, 'ledger.jsonl'), before = ledgerTotals(ledger)
const started = Date.now()
const results = await formalise(rows.map(r => r.text), {cacheDir, models, effort, budget: +(opt('budget') ?? 5), size: +(opt('size') ?? 8), words: +(opt('words') ?? 220), width: +(opt('width') ?? 4), log: line => console.error(line)})
const seconds = (Date.now() - started) / 1000
const readings = rows.map((r, i) => ({id: r.id, text: r.text, bucket: r.bucket ?? bucketOf(wordsOf(r.text).length), sop: results[i].sop, valid: results[i].valid, problems: results[i].problems, agreement: results[i].agreement, match: r.sop ? matches(r, results[i].sop) : null}))
writeFileSync(join(out, `readings-${name}.jsonl`), readings.map(r => JSON.stringify(r)).join('\n') + '\n')
const after = ledgerTotals(ledger), spent = Object.fromEntries(Object.keys(after).map(k => [k, after[k] - before[k]]))
console.log(`${name}: ${rows.length} texts, ${seconds.toFixed(0)} s wall`)
for (const b of [...BUCKETS, 'all']) {
  const set = readings.filter(r => b === 'all' || r.bucket === b)
  if (!set.length) continue
  const valid = set.filter(r => r.valid).length, exact = set.filter(r => r.match).length, clean = set.filter(r => !r.problems.length).length
  console.log(`  ${b.padEnd(6)} n=${String(set.length).padStart(3)}  exact ${exact} (${(100 * exact / set.length).toFixed(1)}%)  valid ${valid}  no problem ${clean}`)
}
console.log(`  calls this run ${spent.calls}, input ${spent.input} (cached ${spent.cached}), output ${spent.output} tokens, call seconds ${spent.seconds.toFixed(0)}, est. $${spent.dollars.toFixed(3)}; ledger total est. $${after.dollars.toFixed(3)}`)
