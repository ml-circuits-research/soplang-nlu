// Paired comparison of two rule versions on the same rows, judging ONLY the goal circuits that differ, through pworker's
// virtual model `judge` as one `pworker job batch` (many goals of several rows in one call), with the official rules of
// complete wires (judge-rules.mjs, as run-official.mjs judge). Verdicts go to the store of judged circuits
// (judged-store.mjs; set SEMANTIC_GOAL_JUDGED to a store of the experiment's own).
//   node tests/benchmark/semantic-goal/judge-differing.mjs prepare <A baseline.jsonl> <B baseline.jsonl> <dir> [--per 10] [--chars 24000]  [--rules <judge-rules file>]
//        -> <dir>/items.jsonl (the differing goals not judged yet), <dir>/requests.jsonl (one chat request per call)
//   pworker job batch --model judge --kind goal-judge --in <dir>/requests.jsonl --out <dir>/answers.jsonl --purpose semantic-goal-judge
//   node tests/benchmark/semantic-goal/judge-differing.mjs store <dir> <run name>     (answers -> verdict store)
//   node tests/benchmark/semantic-goal/judge-differing.mjs compare <A baseline.jsonl> <B baseline.jsonl> [--show 5] [--level flexible]
// A goal differs when its core (goalCore) is in one version of a row and not in the other. compare: goals accepted only
// in A's differing goals and only in B's; per row the net change (accepted in B's minus in A's); a two-sided exact sign
// test over the rows whose net change is not zero.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {goalCore, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {buildCalls, itemLines, ownIds, readWires, requestLines, rowKey} from './judge-batch.mjs'
import {LOCAL_JUDGE, appendJudged, finalGoals, goalKey, goalRecord, readJudged} from './judged-store.mjs'
import {judgeRules} from './judge-rules.mjs'
import {levelOf} from './levels.mjs'
import {engineLabel, mergeEngines} from '../llm-engine.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode] = files
const RULES_OF = judgeRules(named.rules, {complete: true}), RULES_NAME = RULES_OF.name
const jsonl = f => readFileSync(resolve(f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const core = s => { try { return goalCore(s) } catch { return null } }

// --links ignore (compare only; 2026-12-09, goal segmentation): a goal differs only when its own wires differ, not when
// only its given/depends links changed (a new statement before a request adds a given link to the request; judging
// that request again measured the judge's variance, not the change)
const ownCore = sop => {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return core(sop) }
  const own = new Set(ownIds(wires))
  return JSON.stringify(wires.filter(w => own.has(w.id)).map(w => [w.id, w.type, w.slots.filter(([k]) => k !== 'given' && k !== 'depends')]))
}
/** Per row of A: the goals of A not in B and of B not in A (by core). */
function differing(aFile, bFile) {
  const b = new Map(jsonl(bFile).map(r => [rowKey(r), r])), out = []
  const key = named.links === 'ignore' ? ownCore : core
  for (const ra of jsonl(aFile)) {
    const rb = b.get(rowKey(ra))
    if (!rb) continue
    const ca = new Map(ra.goals.map(s => [key(s) ?? s, s])), cb = new Map(rb.goals.map(s => [key(s) ?? s, s]))
    const onlyA = [...ca].filter(([c]) => !cb.has(c)).map(([, s]) => s), onlyB = [...cb].filter(([c]) => !ca.has(c)).map(([, s]) => s)
    if (onlyA.length || onlyB.length) out.push({context: ra.context ?? '', input: ra.input, onlyA, onlyB})
  }
  return out
}

if (mode === 'prepare') {
  const [, aFile, bFile, dir] = files
  const per = Number(named.per ?? 10), maxChars = Number(named.chars ?? 24000)
  const stored = new Set(readJudged({kind: 'goal'}).map(goalKey))
  const items = []
  for (const d of differing(aFile, bFile)) for (const goal of new Set([...d.onlyA, ...d.onlyB])) {
    if (stored.has(goalKey({context: d.context, input: d.input, sop: goal, rules: RULES_NAME}))) continue
    let wires
    try { wires = parseGoalCircuit(goal) } catch { wires = [] }
    const ids = ownIds(wires)
    if (ids.length) items.push({context: d.context, input: d.input, goal, ids})
  }
  // Calls: whole rows in order, at most `per` goals and about `chars` characters of items each (judge-batch.mjs).
  const calls = buildCalls(items, {per, chars: maxChars})
  mkdirSync(dir, {recursive: true})
  writeFileSync(join(dir, 'items.jsonl'), itemLines(calls).join('\n') + '\n')
  writeFileSync(join(dir, 'requests.jsonl'), requestLines(calls, RULES_OF).join('\n') + '\n')
  console.log(JSON.stringify({goals: items.length, calls: calls.length, rules: RULES_NAME}))
}

if (mode === 'store') {
  const [, dir, run] = files
  const calls = new Map(jsonl(join(dir, 'items.jsonl')).map(c => [c.id, c]))
  const stored = new Set(readJudged({kind: 'goal'}).map(goalKey))
  const date = new Date().toISOString().slice(0, 10)
  let n = 0, failed = 0, records = 0
  for (const a of jsonl(join(dir, 'answers.jsonl'))) {
    const c = calls.get(a.id)
    if (!c) continue
    if (!a.ok) { failed++; continue }
    const batch = c.groups.flatMap(g => g.goals.map(b => ({...b, context: g.context, input: g.input})))
    const split = new Set((a.split_items ?? []).map(Number))
    const judge = engineLabel(LOCAL_JUDGE, mergeEngines(a.upstream ?? null))
    const recs = readWires(a.content, batch).map((v, k) => {
      const rec = goalRecord({context: batch[k].context, input: batch[k].input, goal: batch[k].goal, ...v}, {rules: RULES_NAME, date, run, source: 'judge-differing', judge})
      return split.has(k + 1) ? {...rec, verdict: 'rejected', grade: rec.verdict === 'rejected' ? rec.grade : 'split', note: `split between engines${rec.note ? ': ' + rec.note : ''}`, split: true} : rec
    })
    records += appendJudged(run, recs, stored); n++
  }
  console.log(JSON.stringify({calls: n, failed, records}))
}

if (mode === 'compare') {
  const [, aFile, bFile] = files
  const finals = finalGoals(RULES_NAME)
  // --level flexible|normal (2026-12-09, goal types): a goal counts as accepted when the judge's per-wire verdicts put it
  // at that level or above (levels.mjs), rejected otherwise; default: the judge's whole verdict (perfect)
  const ORDER = {perfect: 3, normal: 2, flexible: 1, below: 0}
  const verdict = (d, sop) => {
    const e = finals.get(JSON.stringify([d.context, d.input, core(sop)]))
    if (!e) return 'unjudged'
    if (!named.level || named.level === 'perfect' || !['accepted', 'rejected'].includes(e.final.verdict)) return e.final.verdict
    return ORDER[levelOf(e.final).level] >= ORDER[named.level] ? 'accepted' : 'rejected'
  }
  // rejectedA/B and betterNet/worseNet/pNet (2026-12-09, goal segmentation): a row's score is its accepted minus its
  // rejected differing goals, so a version that drops wrong goals (a pasted text read as statements) is not counted
  // only by what it adds
  const t = {rows: 0, goalsA: 0, goalsB: 0, acceptedA: 0, acceptedB: 0, rejectedA: 0, rejectedB: 0, open: 0, better: 0, worse: 0, betterNet: 0, worseNet: 0}
  const examples = []
  for (const d of differing(aFile, bFile)) {
    t.rows++
    const va = d.onlyA.map(s => verdict(d, s)), vb = d.onlyB.map(s => verdict(d, s))
    t.goalsA += va.length; t.goalsB += vb.length
    t.open += [...va, ...vb].filter(v => v !== 'accepted' && v !== 'rejected').length
    const a = va.filter(v => v === 'accepted').length, b = vb.filter(v => v === 'accepted').length
    t.acceptedA += a; t.acceptedB += b
    if (b > a) t.better++; if (a > b) t.worse++
    const ra = va.filter(v => v === 'rejected').length, rb = vb.filter(v => v === 'rejected').length
    t.rejectedA += ra; t.rejectedB += rb
    if (b - rb > a - ra) t.betterNet++; if (a - ra > b - rb) t.worseNet++
    examples.push({input: d.input.slice(0, 200), A: d.onlyA.map((s, i) => `[${va[i]}] ${s}`), B: d.onlyB.map((s, i) => `[${vb[i]}] ${s}`), net: b - a})
  }
  // two-sided exact sign test over the rows that changed
  const sign = (up, down) => {
    const n = up + down, k = Math.min(up, down)
    let p = 0
    for (let i = 0; i <= k; i++) { let c = 1; for (let j = 0; j < i; j++) c = c * (n - j) / (j + 1); p += c / 2 ** n }
    return n ? Math.min(1, 2 * p) : 1
  }
  t.p = sign(t.better, t.worse)
  t.pNet = sign(t.betterNet, t.worseNet)
  console.log(JSON.stringify(t))
  const show = Number(named.show ?? 0)
  for (const e of examples.filter(e => e.net || named.all === 'yes').slice(0, show)) console.log('\n' + JSON.stringify(e, null, 1))
}
