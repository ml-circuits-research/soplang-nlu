// Scores goal judges against the train-data audit of 2026-12-08 (docs/results/2026-12-08-train-data-audit): 623 goals,
// each with DeepSeek's verdict and, for the 375 DeepSeek rejected, Claude's reading (adjudication.txt: R = the goal is
// wrong, F = DeepSeek was wrong, the goal is fine, M = minor or arguable, G = the unseen-reply form used for a reply the
// session shows, a form question not decided).
//   node tests/benchmark/semantic-goal/judge-vs-audit.mjs [--m fine|wrong|skip] [--g skip|fine|wrong] [--only keys.json] [--dump f] [--refs f] [verdicts.jsonl ...]
// Truth per goal: DeepSeek accepted -> fine (not read; a spot check of 24 found about 1 in 5 wrong, so this truth favours
// DeepSeek and lets a stricter judge look worse than it is); R -> wrong; F -> fine; M and G as --m / --g say (default:
// left out). Each verdicts file holds lines {context, input, sop, verdict: accepted|rejected|incomplete|null} (the
// output of devin-judge.mjs wires); the store's local Qwen verdicts under the same rules (judge-rules ce7ef15a1c83) and
// DeepSeek's own verdicts are scored too. Per judge: goals scored, no verdict, precision and recall of "wrong",
// agreement with the truth, and the confusion counts. --dump f writes every scored goal with truth and verdicts.
// --refs f.jsonl (the output of devin-judge.mjs refs, one or more files a comma apart): the reference entries have no
// per-entry reading in the audit, so they are compared with the label and with DeepSeek's blind answer (refs-all.jsonl):
// agreement with the label, same class as DeepSeek, and what the judge says where DeepSeek disagreed with the label.
import {readFileSync, writeFileSync} from 'node:fs'
import {join, resolve, basename} from 'node:path'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'
import {readJudged} from './judged-store.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const AUDIT = join(LOCAL_DATA, 'semantic-goal/train-audit'), RULES = 'judge-rules ce7ef15a1c83'
const lines = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const adj = new Map(readFileSync(join(AUDIT, 'adjudication.txt'), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => { const [id, v, kind] = l.split(/\s+/); return [id, {v, kind, why: l.split(/\s+/).slice(3).join(' ')}] }))
const goals = [...lines(join(AUDIT, 'goals.jsonl')), ...lines(join(AUDIT, 'goals2.jsonl'))]
const key = g => JSON.stringify([g.context ?? '', g.input, g.sop])
// the ids of adjudication.txt, as summary.mjs of the audit gives them: per route in file order, A<n> for routes ending in "+"
const idx = {}
let a = 0
const treat = {M: named.m ?? 'skip', G: named.g ?? 'skip', R: 'wrong', F: 'fine'}
for (const g of goals) {
  g.ds = g.verdict
  if (g.verdict === 'accepted') { g.truth = 'fine'; g.call = 'DS-ok'; continue }
  const id = g.route.endsWith('+') ? 'A' + (++a) : `${g.route}-${idx[g.route] = (idx[g.route] ?? 0) + 1}`
  const d = adj.get(id)
  if (!d) throw new Error('no adjudication for ' + id)
  g.id = id; g.call = d.v; g.kind = d.kind; g.why = d.why; g.truth = treat[d.v]
}
// --only keys.json: score only these goals (a list of [context, input, sop], as devin-judge.mjs --only takes)
if (named.only) { const keep = new Set(JSON.parse(readFileSync(resolve(named.only), 'utf8')).map(k => JSON.stringify(k))); for (const g of goals) if (!keep.has(key(g))) g.truth = 'out' }
const byKey = new Map(goals.map(g => [key(g), g]))

// the local Qwen verdicts in the store under the same rules (these goals are in training because Qwen accepted them)
const qwen = new Map()
for (const r of readJudged({kind: 'goal', inputs: new Set(goals.map(g => g.input))}))
  if (r.rules === RULES && !r.appeal && /qwen/i.test(r.judge) && byKey.has(key(r))) qwen.set(key(r), r.verdict)

const judges = [['DeepSeek v4.1 flash (audit)', new Map(goals.map(g => [key(g), g.ds]))], ['Qwen local (store)', qwen]]
for (const f of files) judges.push([basename(f, '.jsonl'), new Map(lines(resolve(f)).map(l => [key(l), l.verdict]))])

const pct = (x, n) => n ? (100 * x / n).toFixed(0) + '%' : '-'
console.log(`truth: ${goals.filter(g => g.truth === 'wrong').length} wrong, ${goals.filter(g => g.truth === 'fine').length} fine, ${goals.filter(g => g.truth === 'skip').length} left out (M: ${treat.M}, G: ${treat.G})`)
console.log('| Judge | Goals with a verdict | No verdict | Precision of "wrong" | Recall of "wrong" | Agreement | TP FP FN TN |')
console.log('| --- | --- | --- | --- | --- | --- | --- |')
for (const [name, v] of judges) {
  let tp = 0, fp = 0, fn = 0, tn = 0, none = 0, seen = 0
  for (const g of goals) {
    if (g.truth === 'skip' || g.truth === 'out' || !v.has(key(g))) continue
    seen++
    const x = v.get(key(g))
    if (x !== 'accepted' && x !== 'rejected') { none++; continue }
    const w = x === 'rejected'
    if (g.truth === 'wrong') w ? tp++ : fn++; else w ? fp++ : tn++
  }
  const n = tp + fp + fn + tn
  console.log(`| ${name} | ${n} of ${seen} | ${none} | ${pct(tp, tp + fp)} | ${pct(tp, tp + fn)} | ${pct(tp + tn, n)} | ${tp} ${fp} ${fn} ${tn} |`)
}
if (named.dump) writeFileSync(resolve(named.dump), goals.map(g => JSON.stringify({id: g.id ?? null, route: g.route, call: g.call, kind: g.kind ?? null, why: g.why ?? null, truth: g.truth,
  context: g.context, input: g.input, sop: g.sop, ds: g.ds, dsNote: g.note, qwen: qwen.get(key(g)) ?? null,
  ...Object.fromEntries(judges.slice(2).map(([name, v]) => [name, v.get(key(g)) ?? null]))})).join('\n') + '\n')

if (named.refs) {
  const CLASS = {SAME: 'same', BEFORE: 'outside', NOTSHOWN: 'outside', NONE: 'none'}
  const rkey = r => JSON.stringify([r.context ?? '', r.input, r.entry.piece, r.entry.kind, r.entry.word, r.entry.n ?? 1])
  const ds = new Map(lines(join(AUDIT, 'refs-all.jsonl')).map(r => [rkey(r), r]))
  console.log('\n| Judge | Entries | Unanswered | Agrees with label | Same class as DeepSeek | Same place as DeepSeek | Where DeepSeek disagreed with the label: judge agrees with label / with DeepSeek |')
  console.log('| --- | --- | --- | --- | --- | --- | --- |')
  const dsRows = [...ds.values()], dsAns = dsRows.filter(r => r.agrees !== null)
  console.log(`| DeepSeek (audit) | ${dsRows.length} | ${dsRows.length - dsAns.length} | ${pct(dsAns.filter(r => r.agrees).length, dsAns.length)} | - | - | - |`)
  for (const f of named.refs.split(',')) {
    const rs = lines(resolve(f)), ans = rs.filter(r => r.agrees !== null)
    let sameCls = 0, samePlace = 0, both = 0, dis = 0, disLabel = 0, disDs = 0
    for (const r of ans) {
      const d = ds.get(rkey(r)); if (!d?.answer) continue
      both++
      if (CLASS[d.answer.place] === CLASS[r.answer.place]) sameCls++
      if (d.answer.place === r.answer.place) samePlace++
      if (d.agrees === false) { dis++; if (r.agrees) disLabel++; else if (CLASS[d.answer.place] === CLASS[r.answer.place]) disDs++ }
    }
    console.log(`| ${basename(f, '.jsonl')} | ${rs.length} | ${rs.length - ans.length} | ${pct(ans.filter(r => r.agrees).length, ans.length)} | ${pct(sameCls, both)} | ${pct(samePlace, both)} | ${disLabel} / ${disDs} of ${dis} |`)
  }
}
