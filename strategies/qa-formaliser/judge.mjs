// Judged acceptance of several readings of a row set: a reading is accepted when its core equals an accepted label
// (no judge needed) or when the judge accepts it. The circuits that match no label are judged once each (keyed by
// text and core, so two readers that wrote the same circuit share one verdict) with the project judge in verdict mode
// (tests/benchmark/syntax/codex/judge-batch.mjs, the rules of tests/benchmark/syntax/rules.md), by default DeepSeek
// Flash through Vibe, the judge that accepted the long-segment labels.
//   node strategies/qa-formaliser/judge.mjs <rows.jsonl> <work folder> <readings.jsonl>... [--engine=vibe] [--model=deepseek-v4-1-flash-1017] [--rows=40] [--dry]
// Readings: run.mjs files ({id, sop}) or reader files ({text, sop}), matched to rows by text. Writes
// <work>/to-judge.csv and <work>/verdicts.jsonl (kept across runs) and prints accepted readings by length bucket.
import {writeFileSync, existsSync, mkdirSync} from 'node:fs'
import {join, basename, resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {readJsonl, matches, coreForMatch, BUCKETS} from './lib.mjs'
import {csvCell} from '../../tests/benchmark/syntax/lib.mjs'

const args = process.argv.slice(2), opt = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const [rowsFile, work, ...files] = args.filter(a => !a.startsWith('--'))
const rows = readJsonl(rowsFile)
mkdirSync(work, {recursive: true})
const verdictsFile = join(work, 'verdicts.jsonl'), csv = join(work, 'to-judge.csv')
const known = new Map()  // text \0 core -> grade
const keyOf = (text, sop) => text + '\0' + coreForMatch(text, sop)
// earlier packets: n -> {text, sop}
const packets = existsSync(join(work, 'packets.jsonl')) ? readJsonl(join(work, 'packets.jsonl')) : []
const byN = new Map(packets.map(p => [p.n, p]))
if (existsSync(verdictsFile)) for (const v of readJsonl(verdictsFile)) { const p = byN.get(v.n); if (p) known.set(keyOf(p.text, p.sop), v.grade) }
const readings = files.map(f => ({name: basename(f, '.jsonl').replace(/^readings-/u, ''), by: new Map(readJsonl(f).map(r => [r.text, r]))}))
const todo = new Map()
for (const r of rows) for (const {by} of readings) {
  const sop = by.get(r.text)?.sop
  if (!sop || matches(r, sop) || !coreForMatch(r.text, sop)) continue
  const k = keyOf(r.text, sop)
  if (!known.has(k) && !todo.has(k)) todo.set(k, {text: r.text, sop})
}
if (todo.size && !args.includes('--dry')) {
  let n = packets.reduce((m, p) => Math.max(m, p.n), 0)
  const fresh = [...todo.values()].map(p => ({n: ++n, ...p}))
  writeFileSync(join(work, 'packets.jsonl'), [...packets, ...fresh].map(p => JSON.stringify(p)).join('\n') + '\n')
  writeFileSync(csv, 'n,text,sop\n' + fresh.map(p => [p.n, p.text, p.sop].map(csvCell).join(',')).join('\n') + '\n')
  console.error(`judging ${fresh.length} circuits`)
  const run = spawnSync(process.execPath, [resolve(import.meta.dirname, '../../tests/benchmark/syntax/codex/judge-batch.mjs'), csv, '--engine', opt('engine') ?? 'vibe',
    '--model', opt('model') ?? 'deepseek-v4-1-flash-1017', '--effort', 'low', '--mode', 'verdict', '--rows', opt('rows') ?? '40', '--out', verdictsFile], {stdio: ['ignore', 'inherit', 'inherit']})
  if (run.status !== 0) console.error('judge-batch exited with', run.status)
  for (const p of fresh) byN.set(p.n, p)
  for (const v of readJsonl(verdictsFile)) { const p = byN.get(v.n); if (p) known.set(keyOf(p.text, p.sop), v.grade) }
}
const ok = g => ['L8', 'L9', 'L10'].includes(g)
console.log(`| reading | ${BUCKETS.join(' | ')} | all | exact (all) | not judged |\n| --- | ${BUCKETS.map(() => '---:').join(' | ')} | ---: | ---: | ---: |`)
for (const {name, by} of readings) {
  let waiting = 0, exactAll = 0
  const cell = b => {
    const set = rows.filter(r => (b === 'all' || r.bucket === b) && by.has(r.text))
    let acc = 0
    for (const r of set) {
      const sop = by.get(r.text).sop
      if (sop && matches(r, sop)) { acc++; if (b === 'all') exactAll++; continue }
      const g = sop && coreForMatch(r.text, sop) ? known.get(keyOf(r.text, sop)) : 'L0'
      if (g === undefined && b === 'all') waiting++
      if (ok(g)) acc++
    }
    return set.length ? `${acc}/${set.length} (${(100 * acc / set.length).toFixed(0)}%)` : '-'
  }
  const cells = [...BUCKETS, 'all'].map(cell)
  console.log(`| ${name} | ${cells.join(' | ')} | ${exactAll} | ${waiting} |`)
}
