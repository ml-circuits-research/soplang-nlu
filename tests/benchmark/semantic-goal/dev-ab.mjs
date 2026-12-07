// A/B of two rule versions on a development sample of TRAINING-side rows (never an evaluation draw): the rows whose
// goals or reference decisions differ are judged by the local Qwen judge (local-wire-judge.mjs, through pworker when
// SOP_LLM_URL says so), and the two versions are compared on those rows only, by the judge's first verdict (no appeal).
//   node tests/benchmark/semantic-goal/dev-ab.mjs <A baseline.jsonl> <B baseline.jsonl> <run> [--judge] [--limit N] [--show N]
// A and B: two outputs of `run-baseline.mjs goals` on the same rows (e.g. --tag base and --tag r2-1).
// --completeness on  judges under the rules of complete wires (as the official benchmark) and counts incomplete wires.
// --judge  first sends the goals of the changed rows with no verdict yet, and their reference decisions, to the
//          local judge (verdicts go to the cache, webmeet-dataset/semantic-goal/verdicts/, run <run>).
// --limit N  only the first N changed rows (in the order of the sample).
// Prints: rows changed; wrong wires, rejected goals and reference decisions right in A and in B on those rows; rows
// better / worse; and with --show N, N rows that got worse (to read why).
// The input rows must be training-side: a row whose input is in semantic-goal/eval is refused.
import {spawnSync} from 'node:child_process'
import {mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {checkComplete, goalCore} from '../../../lib/semantic-goal.mjs'
import {SG_EVAL} from '../../../lib/dataset-paths.mjs'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'
import {readCsv} from '../syntax/lib.mjs'
import {finalGoals, readJudged, refKey} from './judged-store.mjs'
import {judgeRules, REF_RULES} from './judge-rules.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--judge') named.judge = true
  else if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]
  else files.push(args[i])
}
const [fileA, fileB, run] = files
// --completeness on: the judge rules of complete wires (judge-rules.mjs COMPLETENESS), as the official benchmark uses.
const COMPLETE = named.completeness === 'on'
if (!fileA || !fileB || !run) { console.error('Usage: dev-ab.mjs <A baseline.jsonl> <B baseline.jsonl> <run> [--judge] [--show N]'); process.exit(2) }
const jsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const key = r => JSON.stringify([r.context ?? '', r.input])
const core = s => { try { return goalCore(s) } catch { return null } }
const REF_KINDS = new Set(['reference', 'definite', 'one-anaphora', 'fragment'])
const refsOf = r => (r.decisions ?? []).filter(d => REF_KINDS.has(d.kind) && !(d.kind === 'fragment' && !d.count) && d.piece && r.pieces?.includes(d.piece))

// Training side only.
const csvFiles = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
const evalInputs = new Set(csvFiles(SG_EVAL).flatMap(f => { const [h, ...rows] = readCsv(readFileSync(f, 'utf8')); const i = h.indexOf('input'); return rows.map(r => (r[i] ?? '').trim()) }))

const A = new Map(jsonl(fileA).map(r => [key(r), r])), B = jsonl(fileB)
for (const r of B) if (evalInputs.has(r.input.trim())) { console.error('refused: an evaluation input is in the sample: ' + r.input.slice(0, 80)); process.exit(1) }
const sig = r => JSON.stringify([r.goals, refsOf(r).map(d => [d.kind, d.word, d.chosen ?? null])])
const changed = B.filter(b => A.has(key(b)) && sig(A.get(key(b))) !== sig(b)).map(b => ({a: A.get(key(b)), b})).slice(0, Number(named.limit ?? Infinity))

if (named.judge && changed.length) {
  const dir = join(LOCAL_DATA, 'semantic-goal', 'dev-ab', run)
  mkdirSync(dir, {recursive: true})
  const rows = changed.flatMap(({a, b}) => [a, b])
  writeFileSync(join(dir, 'changed.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n')
  const env = {...process.env}
  for (const mode of ['wires', 'refs']) {
    const out = spawnSync(process.execPath, [join(here, 'local-wire-judge.mjs'), mode, join(dir, 'changed.jsonl'), run, '--source', `dev-ab ${run}`,
      ...(COMPLETE ? ['--completeness', 'on'] : [])],
      {encoding: 'utf8', env, maxBuffer: 1 << 26})
    console.log(`${mode}: ${(out.stdout ?? '').trim().split('\n').at(-1)}${out.status ? ' (ended with ' + out.status + ')' : ''}`)
  }
}

// First (Qwen) verdict of each goal; reference probes.
const finals = finalGoals(judgeRules(undefined, {complete: COMPLETE}).name)
const refs = new Map(readJudged({kind: 'reference'}).filter(r => r.rules === REF_RULES).map(r => [refKey(r), r]))
function measure(r) {
  const m = {wrong: 0, wires: 0, rejected: 0, open: 0, refs: 0, refsRight: 0, causes: {}, incomplete: 0}
  for (const sop of new Set(r.goals)) m.incomplete += new Set(checkComplete(sop).map(f => f.wire)).size
  for (const c of new Set(r.goals.map(core))) {
    const e = c && finals.get(JSON.stringify([r.context ?? '', r.input, c]))
    const v = e?.first ?? e?.final
    if (!v) { m.open++; continue }
    if (v.verdict !== 'accepted') m.rejected++
    for (const w of v.wires ?? []) if (w.ok !== null && w.ok !== undefined) { m.wires++; if (!w.ok) { m.wrong++; m.causes[w.cause ?? 'other'] = (m.causes[w.cause ?? 'other'] ?? 0) + 1 } }
  }
  for (const d of refsOf(r)) {
    const v = refs.get(refKey({context: r.context, input: r.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_RULES}))
    if (!v || v.verdict === 'incomplete') continue
    m.refs++; if (v.verdict === 'accepted') m.refsRight++
  }
  return m
}
const sum = {A: {wrong: 0, wires: 0, rejected: 0, open: 0, refs: 0, refsRight: 0, causes: {}, incomplete: 0}, B: {wrong: 0, wires: 0, rejected: 0, open: 0, refs: 0, refsRight: 0, causes: {}, incomplete: 0}}
let better = 0, worse = 0
const worseRows = []
for (const {a, b} of changed) {
  const ma = measure(a), mb = measure(b)
  for (const [s, m] of [[sum.A, ma], [sum.B, mb]]) {
    for (const k of ['wrong', 'wires', 'rejected', 'open', 'refs', 'refsRight', 'incomplete']) s[k] += m[k]
    for (const [c, n] of Object.entries(m.causes)) s.causes[c] = (s.causes[c] ?? 0) + n
  }
  const sa = ma.wrong + ma.rejected + (ma.refs - ma.refsRight), sb = mb.wrong + mb.rejected + (mb.refs - mb.refsRight)
  if (sb < sa) better++
  else if (sb > sa) { worse++; worseRows.push({a, b}) }
}
console.log(`rows ${B.length}, changed ${changed.length}: better ${better}, worse ${worse}`)
for (const s of ['A', 'B']) console.log(`${s}: wrong wires ${sum[s].wrong} of ${sum[s].wires}, rejected goals ${sum[s].rejected}, not judged ${sum[s].open}, references right ${sum[s].refsRight} of ${sum[s].refs}, incomplete wires (checker) ${sum[s].incomplete}; causes ${JSON.stringify(sum[s].causes)}`)
for (const {a, b} of worseRows.slice(0, Number(named.show ?? 0))) {
  console.log('\n### ' + b.input.slice(0, 240).replace(/\n/gu, ' '))
  const before = new Set(a.goals), after = new Set(b.goals)
  for (const [tag, r, other] of [['-', a, after], ['+', b, before]]) for (const s of r.goals) if (!other.has(s)) {
    const e = finals.get(JSON.stringify([r.context ?? '', r.input, core(s)])), v = e?.first ?? e?.final
    console.log(`${tag} ${v?.verdict ?? 'open'} ${s.replace(/\n/gu, ' | ').slice(0, 360)}`)
    for (const w of v?.wires ?? []) if (w.ok === false) console.log(`     ${w.id} ${w.cause}: «${w.words ?? ''}» ${w.why ?? ''}`)
  }
}
