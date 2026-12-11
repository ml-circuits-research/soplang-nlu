// Good readings of the semantic-goal layer (2026-12-11, owner's evaluation process): each run reads a fresh small share
// of the data; a goal equal to a good reading already seen needs no judge, and the LLM judges ONLY the goals that
// differ from a good reading or were never seen. As the reader stabilises, the judging shrinks.
//
// The store of good readings is keyed by (context, input) and the exact form of the goal (requestCore(goalCore(sop)),
// the exact match of the gold scorer, gold-metrics.mjs), NOT by the judge's rules. It is built in seconds, no LLM, from
//   - the verdict cache (webmeet-dataset/semantic-goal/verdicts, judged-store.mjs), and any other cache given with
//     --with <dir> (the stores of experiments in local-data): a goal whose counting verdict puts it at the normal level
//     or above (levels.mjs). The counting verdict of a goal: the one under the newest rules (fewest carry-over steps),
//     then the newest (date, then order). A verdict under older rules counts only through carry-over.mjs: it stays
//     good unless the goal falls in a class a later change of the rules touched (then it goes back to a judge); a class
//     that made only the perfect level stricter carries it as normal.
//   - the gold set (eval/gold/rows.form-2026-12-11.csv): every goal and variant, perfect.
// Nothing is written to a file of its own: accepted verdicts flow into the verdict cache, and so into the good readings
// of the next run.
//
//   node tests/benchmark/semantic-goal/good-readings.mjs count [--with <cache dir>]... [--json <out.json>]
//        carry-over of the verdicts of the cache to the current rules: carried, touched by class, not good, no path
//   node tests/benchmark/semantic-goal/good-readings.mjs check --run <run dir> [--out <dir>] [--with <cache dir>]... [--per 10] [--chars 24000]
//        a run's goals (<run>/baseline.jsonl) against the good readings, by program: same as a good reading; judged under
//        the current rules and not good (known, no judge); differs from a good reading; never seen. Writes <out>/
//        check.json, goals.jsonl (each distinct goal of each row, its class and level), and items.jsonl + requests.jsonl
//        for ONLY the differing and unseen goals: one `pworker job batch` (default out: <run>/good-readings). Judges
//        nothing.
//   pworker job batch --model judge --kind goal-judge --in <out>/requests.jsonl --out <out>/answers.jsonl --purpose semantic-goal-judge
//   node tests/benchmark/semantic-goal/good-readings.mjs store <out> <run name>
//        the answers -> the verdict cache under the current rules (as judge-differing.mjs store)
//   node tests/benchmark/semantic-goal/good-readings.mjs score <out> [--with <cache dir>]...
//        the run's levels: good readings at their level, the other goals by their verdict under the current rules
// The current rules are judge-rules.mjs's default (or --rules <file>); with no carry-over path to them (carry-over.mjs
// PATHS), only verdicts under them count, and the tool says so.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {goalCore, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {SHARDS, readCache, judgeName, fullRun, newestIndex} from '../../../lib/verdict-cache.mjs'
import {LOCAL_JUDGE, appendJudged, goalRecord, storeDir} from './judged-store.mjs'
import {judgeRules} from './judge-rules.mjs'
import {ORDER, levelOf} from './levels.mjs'
import {loadGold, requestCore} from './gold-metrics.mjs'
import {CURRENT_GOLD} from './gold-set.mjs'
import {CARRY_TARGET, PATHS, carryOver} from './carry-over.mjs'
import {buildCalls, itemLines, ownIds, readWires, requestLines, rowKey} from './judge-batch.mjs'
import {engineLabel, mergeEngines} from '../llm-engine.mjs'

/** The exact form of a goal, as the gold scorer matches it (query and task alike on every wire). */
export const exactForm = sop => { try { return requestCore(goalCore(sop)) } catch { return null } }
const pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null

/** Every goal judgment of a cache folder as a record (judged-store.mjs's shape, without the core). */
export function readStore(dir) {
  const out = []
  if (!existsSync(dir)) throw Error('no verdict cache at ' + dir)
  readCache(dir, {shards: SHARDS['semantic-goal'], visit: line => {
    for (const j of line.judgments) if (j.kind === 'goal') out.push({...j, context: line.context ?? '', input: line.input, judge: judgeName(j.judge), run: fullRun(j)})
  }})
  return out
}

/** The steps from a rules version to the current rules: [] when they are the current ones, null when none is known. */
export function pathTo(rules, current) {
  if (rules === current) return []
  return current === CARRY_TARGET ? PATHS[rules] ?? null : null
}

/**
 * The good readings: Map JSON[context, input] -> {good: Map form -> reading, known: Map form -> reading} where a reading
 * is {sop, form, level, source: 'gold' | 'verdict', rules, judge, date, run, carried: [steps], cap: [classes]}; `known`
 * holds goals whose counting verdict is under the current rules and below normal (judged, not good). Also returns the
 * counting verdicts with their status, for counts. stores: cache folders in order (the main cache first).
 */
export function goodReadings({rules, stores = [storeDir], gold = CURRENT_GOLD()} = {}) {
  const byGoal = new Map()
  for (const dir of stores) for (const r of readStore(dir)) {
    if (r.verdict !== 'accepted' && r.verdict !== 'rejected') continue   // incomplete: no evidence
    const path = pathTo(r.rules, rules)
    if (!path) continue
    const form = exactForm(r.sop)
    if (!form) continue
    const k = JSON.stringify([r.context, r.input, form])
    const e = byGoal.get(k) ?? []
    e.push({r, steps: path.length})
    byGoal.set(k, e)
  }
  const rows = new Map(), counting = []
  const row = (context, input) => { const k = JSON.stringify([context ?? '', input]); if (!rows.has(k)) rows.set(k, {good: new Map(), known: new Map()}); return rows.get(k) }
  for (const [k, list] of byGoal) {
    const fewest = Math.min(...list.map(x => x.steps)), newest = list.filter(x => x.steps === fewest).map(x => x.r)
    const r = newest[newestIndex(newest)], [, , form] = JSON.parse(k)
    const base = levelOf(r).level
    const c = r.rules === rules ? {path: [], touched: [], cap: []} : carryOver(r)
    let level = base, status
    if (c.touched.length) status = 'touched'
    else {
      if (c.cap.length && level === 'perfect') level = 'normal'
      status = ORDER[level] >= ORDER.normal ? 'good' : 'not good'
    }
    counting.push({r, form, base, level, status, carry: c})
    const reading = {sop: r.sop, form, level, source: 'verdict', rules: r.rules, judge: r.judge_pool ?? r.judge, date: r.date, run: r.run, carried: c.path, cap: c.cap.map(x => x.class)}
    if (status === 'good') row(r.context, r.input).good.set(form, reading)
    else if (status === 'not good' && r.rules === rules) row(r.context, r.input).known.set(form, reading)
  }
  let goldGoals = 0
  if (gold) for (const g of loadGold(gold)) for (const goal of g.goals) for (const sop of [goal.main, ...goal.variants]) {
    const form = exactForm(sop)
    if (!form) continue
    const e = row(g.context, g.input)
    e.known.delete(form)
    e.good.set(form, {sop, form, level: 'perfect', source: 'gold', gold: g.id, carried: [], cap: []})
    goldGoals++
  }
  return {rows, counting, goldGoals}
}

// ---- command line
const args = process.argv.slice(2), named = {}, files = [], withStores = []
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--with') withStores.push(resolve(args[++i]))
  else if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]
  else files.push(args[i])
}
const isMain = import.meta.url === `file://${process.argv[1]}`
const [mode] = isMain ? files : []
const RULES_OF = isMain ? judgeRules(named.rules, {complete: true}) : null
const stores = [storeDir, ...withStores]
const jsonl = f => readFileSync(resolve(f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const tally = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n }
const warnNoPath = () => { if (RULES_OF.name !== CARRY_TARGET) console.error(`no carry-over steps lead to ${RULES_OF.name} (carry-over.mjs leads to ${CARRY_TARGET}): only verdicts under it count; add a step for this change`) }

if (mode === 'count') {
  warnNoPath()
  // every goal judgment of the caches, then the distinct goals by their counting verdict
  const all = stores.flatMap(readStore), cur = RULES_OF.name
  const records = {total: all.length, inputs: new Set(all.map(r => JSON.stringify([r.context, r.input]))).size, byRules: {}}
  for (const r of all) {
    const p = pathTo(r.rules, cur), e = records.byRules[r.rules] ??= {verdicts: 0, path: p ? p.join(' > ') || 'current' : 'none'}
    e.verdicts++
    if (!p) { tally(e, 'no path'); continue }
    if (r.verdict !== 'accepted' && r.verdict !== 'rejected') { tally(e, 'incomplete'); continue }
    const level = levelOf(r).level
    if (ORDER[level] < ORDER.normal) { tally(e, 'below normal'); continue }
    const c = r.rules === cur ? {touched: [], cap: []} : carryOver(r)
    if (c.touched.length) { tally(e, 'good, back to a judge'); for (const t of new Set(c.touched.map(t => t.class))) tally(e.touchedBy ??= {}, t) }
    else { tally(e, 'good, carried'); if (c.cap.length && level === 'perfect') tally(e, 'carried as normal (cap)') }
  }
  const sum = {verdicts: all.length, 'no path': 0, incomplete: 0, 'below normal': 0, 'good, carried': 0, 'good, back to a judge': 0, 'carried as normal (cap)': 0, touchedBy: {}}
  for (const e of Object.values(records.byRules)) {
    for (const k of ['no path', 'incomplete', 'below normal', 'good, carried', 'good, back to a judge', 'carried as normal (cap)']) sum[k] += e[k] ?? 0
    for (const [c, n] of Object.entries(e.touchedBy ?? {})) tally(sum.touchedBy, c, n)
  }
  const {rows, counting, goldGoals} = goodReadings({rules: cur, stores})
  const goals = {distinct: counting.length, good: 0, touched: 0, 'not good': 0, goodNow: 0, goodCarried: 0, touchedBy: {}}
  for (const c of counting) {
    tally(goals, c.status)
    if (c.status === 'good') tally(goals, c.carry.path.length ? 'goodCarried' : 'goodNow')
    if (c.status === 'touched') for (const t of new Set(c.carry.touched.map(t => t.class))) tally(goals.touchedBy, t)
  }
  const res = {rules: cur, stores, verdicts: {...sum, inputs: records.inputs}, byRules: records.byRules, goals,
    rowsWithGoodReading: [...rows.values()].filter(e => e.good.size).length, goldGoals}
  console.log(JSON.stringify(res, null, 1))
  if (named.json) writeFileSync(resolve(named.json), JSON.stringify(res, null, 1) + '\n')
}

if (mode === 'check') {
  warnNoPath()
  const run = resolve(named.run), out = resolve(named.out ?? join(run, 'good-readings'))
  const {rows} = goodReadings({rules: RULES_OF.name, stores})
  const t = {run, rules: RULES_OF.name, stores, rows: 0, goals: 0, same: 0, known: 0, differs: 0, unseen: 0, unparsed: 0,
    sameBySource: {}, sameByLevel: {}, sameCarried: 0, rowsAllSame: 0, rowsWithGood: 0}
  const goals = [], items = []
  for (const r of jsonl(join(run, 'baseline.jsonl'))) {
    t.rows++
    const e = rows.get(rowKey(r)), seen = new Set()
    if (e?.good.size) t.rowsWithGood++
    let all = true
    for (const sop of r.goals ?? []) {
      const form = exactForm(sop) ?? sop
      if (seen.has(form)) continue
      seen.add(form); t.goals++
      const good = e?.good.get(form), known = e?.known.get(form)
      let cls
      if (good) { cls = 'same'; tally(t.sameBySource, good.source); tally(t.sameByLevel, good.level); if (good.carried?.length) t.sameCarried++ }
      else if (known) cls = 'known'
      else cls = e?.good.size ? 'differs' : 'unseen'
      if (cls !== 'same') all = false
      t[cls]++
      const reading = good ?? known
      goals.push({context: r.context ?? '', input: r.input, sop, class: cls, level: reading?.level ?? null, from: reading ? {source: reading.source, rules: reading.rules ?? null, judge: reading.judge ?? null, run: reading.run ?? null, gold: reading.gold ?? null, carried: reading.carried, cap: reading.cap} : null})
      if (cls === 'differs' || cls === 'unseen') {
        let wires
        try { wires = parseGoalCircuit(sop) } catch { wires = [] }
        const ids = ownIds(wires)
        if (ids.length) items.push({context: r.context ?? '', input: r.input, goal: sop, ids}); else t.unparsed++
      }
    }
    if (all && seen.size) t.rowsAllSame++
  }
  const calls = buildCalls(items, {per: Number(named.per ?? 10), chars: Number(named.chars ?? 24000)})
  t.toJudge = items.length; t.calls = calls.length; t.toJudgePct = pct(items.length, t.goals)
  mkdirSync(out, {recursive: true})
  writeFileSync(join(out, 'goals.jsonl'), goals.map(g => JSON.stringify(g)).join('\n') + '\n')
  writeFileSync(join(out, 'items.jsonl'), itemLines(calls).join('\n') + (calls.length ? '\n' : ''))
  writeFileSync(join(out, 'requests.jsonl'), requestLines(calls, RULES_OF).join('\n') + (calls.length ? '\n' : ''))
  writeFileSync(join(out, 'check.json'), JSON.stringify(t, null, 1) + '\n')
  console.log(JSON.stringify(t, null, 1))
  if (calls.length) console.log(`\nOne judge job (the coordinator starts it):\n  pworker job batch --model judge --kind goal-judge --in ${join(out, 'requests.jsonl')} --out ${join(out, 'answers.jsonl')} --purpose semantic-goal-judge\nthen: node tests/benchmark/semantic-goal/good-readings.mjs store ${out} <run name>${named.rules ? ' --rules ' + named.rules : ''}`)
}

if (mode === 'store') {
  // as judge-differing.mjs store: each answer read wire by wire, a verdict per goal under the current rules
  const [, dir, run] = files
  const calls = new Map(jsonl(join(dir, 'items.jsonl')).map(c => [c.id, c]))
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
      const rec = goalRecord({context: batch[k].context, input: batch[k].input, goal: batch[k].goal, ...v}, {rules: RULES_OF.name, date, run, source: 'good-readings', judge})
      return split.has(k + 1) ? {...rec, verdict: 'rejected', grade: rec.verdict === 'rejected' ? rec.grade : 'split', note: `split between engines${rec.note ? ': ' + rec.note : ''}`, split: true} : rec
    })
    records += appendJudged(run, recs); n++
  }
  console.log(JSON.stringify({calls: n, failed, records, store: storeDir}))
}

if (mode === 'score') {
  // the run's level of every distinct goal: a good reading's level, else the counting verdict under the current rules
  const [, dir] = files
  const {rows} = goodReadings({rules: RULES_OF.name, stores})
  const levels = {perfect: 0, normal: 0, flexible: 0, below: 0, unknown: 0}, bySource = {}
  const goals = jsonl(join(dir, 'goals.jsonl'))
  for (const g of goals) {
    const form = exactForm(g.sop) ?? g.sop, e = rows.get(rowKey(g))
    const reading = e?.good.get(form) ?? e?.known.get(form)
    const level = reading?.level ?? 'unknown'
    tally(levels, level); tally(bySource, reading ? (reading.source === 'gold' ? 'gold' : reading.carried?.length ? 'carried verdict' : 'verdict, current rules') : 'not judged')
  }
  const n = goals.length, at = L => Object.entries(levels).filter(([l]) => ORDER[l] >= ORDER[L]).reduce((s, [, c]) => s + c, 0)
  console.log(JSON.stringify({rules: RULES_OF.name, goals: n, levels, perfectPct: pct(at('perfect'), n), normalPct: pct(at('normal'), n), flexiblePct: pct(at('flexible'), n), bySource}, null, 1))
}
