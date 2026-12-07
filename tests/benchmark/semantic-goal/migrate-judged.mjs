// Moves the semantic-goal verdicts that were kept in soplang-nlu (2026-12-07: step 1 and step 2 of the semantic-goal
// rules, the type conversion of the labels, and the local judge's goal caches) into the store of judged circuits of the
// dataset (judged-store.mjs: webmeet-dataset/annotations/semantic-goal/judged/). Idempotent: a goal or reference the
// store already holds under the same rules is not written again (de-duplicated by text and circuit).
//   node tests/benchmark/semantic-goal/migrate-judged.mjs [--dry-run]
// Which rules judged what: step 1, step 2 fix0 … fix6, fix6-kept and final were judged under the six-type rules
// (judge-rules 4391197806dc); step 2 kept20 and final20 under the twenty-type rules (judge-rules c0e2561f51ee). The goal
// caches are named by the hash of their rules.
import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {appendJudged, conversionRecord, goalKey, goalRecord, readJudged, refKey, refRecord} from './judged-store.mjs'
import {REF_RULES} from './judge-rules.mjs'

const root = resolve(new URL('../../..', import.meta.url).pathname)
const dryRun = process.argv.includes('--dry-run')
const jl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const SIX = 'judge-rules 4391197806dc', TWENTY = 'judge-rules c0e2561f51ee', date = '2026-12-07'
const step = n => join(root, `eval-results/2026-12-07-semantic-goal-step${n}`)

const keyOf = r => r.kind === 'reference' ? refKey(r) : goalKey(r)
const known = new Set(readJudged().map(keyOf))
// Of the lines with one key, the first whose judge answered in full is kept (else the first); it goes to its run.
const chosen = new Map(), counts = {}
function put(run, records) {
  counts[run] ??= {read: 0, written: 0}
  counts[run].read += records.length
  for (const r of records) {
    const k = keyOf(r), old = chosen.get(k)
    if (known.has(k)) continue
    if (!old || old.verdict === 'incomplete' && r.verdict !== 'incomplete') chosen.set(k, r)
  }
}

for (const [n, tags] of [[1, ['combvss', 'spacy', 'gold', 'goldcombvss']],
  [2, ['fix0', 'fix1', 'fix2', 'fix3', 'fix4', 'fix5', 'fix6', 'fix6-kept', 'final', 'kept20', 'final20']]]) {
  const run = `${date}-semantic-goal-step${n}`
  for (const tag of tags) {
    const rules = tag.endsWith('20') ? TWENTY : SIX
    const source = `goal-rules ${tag} (step ${n}${n === 1 ? ', syntax ' + tag : ''})`
    put(run, jl(join(step(n), `wires.${tag}.jsonl`)).map(v => goalRecord(v, {rules, date, run, source})))
    put(run, jl(join(step(n), `refs.${tag}.jsonl`)).map(d => refRecord(d, {rules: REF_RULES, date, run, source})))
  }
}
// The goal caches of the local judge: every goal judged in full, by the hash of the rules (what the steps above did
// not hold: goals of trial runs).
const cacheDir = join(root, '.local-data/semantic-goal/local-judge')
for (const f of existsSync(cacheDir) ? readdirSync(cacheDir).filter(f => /^goals\.\w+\.jsonl$/u.test(f)) : []) {
  const rules = 'judge-rules ' + f.split('.')[1], run = `${date}-semantic-goal-judge-cache`
  put(run, jl(join(cacheDir, f)).map(v => goalRecord(v, {rules, date, run, source: 'goal-rules (a trial run of step 1 or 2)'})))
}
// The type conversion of the labels.
{
  const run = `${date}-convert-types`
  put(run, jl(join(root, '.local-data/semantic-goal/convert-types/verdicts.jsonl')).map(v => conversionRecord(v, {date, run})))
}
const byRun = new Map()
for (const r of chosen.values()) (byRun.get(r.run) ?? byRun.set(r.run, []).get(r.run)).push(r)
for (const [run, records] of byRun) counts[run].written = dryRun ? records.length : appendJudged(run, records, known)
const verdicts = {}
for (const r of chosen.values()) verdicts[`${r.kind} ${r.verdict}`] = (verdicts[`${r.kind} ${r.verdict}`] ?? 0) + 1
console.log(JSON.stringify({dryRun, counts, verdicts}, null, 1))
