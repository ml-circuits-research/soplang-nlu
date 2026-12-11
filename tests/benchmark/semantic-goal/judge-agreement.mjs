// Agreement of another goal judge with a reference judge (Devin SWE-2) on goals the reference already judged: same prompt,
// same judge rules, same batching (local-wire-judge.mjs wires: one call per row, the row's goals in it).
//   node tests/benchmark/semantic-goal/judge-agreement.mjs sample <ref store> <draw.jsonl> <rules name> <out dir> [--n 400] [--seed 1] [--judge devin-swe2]
//        -> <out>/sample.jsonl (one goal per line: context, input, sop, kind, the reference record, its level and class)
//           <out>/input.jsonl (rows {context, input, goals} for local-wire-judge.mjs wires: every goal of a sampled row
//           the reference judged, so a call holds what the reference judged together), <out>/all.jsonl (those goals)
//        The sample is stratified by the reference's class of the goal (accepted; the reason below flexible; the reason
//        below normal; the first wrong cause of a normal goal) and by kind of row (short, long, context): each class gets
//        at least --min 20 goals (all when it has fewer), the rest in proportion; inside a class the kinds take turns.
//   node tests/benchmark/semantic-goal/judge-agreement.mjs compare <out dir> <judge store> <judge cache dir> <name> [--prices in,cached,out] [--set all]
//        [--requests <pworker data/requests-<day>.jsonl> --upstream <engine> [--purpose sop:judge-agreement]]
//        -> <out>/compare.<name>.json: agreement per level (flexible/normal/perfect: same side of the level), the
//           four-way level, Cohen's kappa, confusion of classes, by kind; parse failures; calls, tokens, cost, time
//           <out>/disagree.<name>.jsonl: the goals whose level differs, with both judges' wire lines
//   node tests/benchmark/semantic-goal/judge-agreement.mjs matrix <out dir> <name=store> … [--set all|sample] [--tag t]
//        [--ids ids.json] [--rules "judge-rules <hash>"] [--ref no] [--save dir]
//        -> <out>/matrix[.t].json (or <save>/): pairwise agreement per level and kappa among the reference ("ref") and the judges,
//           and agreement on the class (the cause, as compare); --ids keeps only the goals listed (JSON array of
//           [context, input, sop] keys), --rules takes the stores' records judged under other rules (2026-12-11: rules v3),
//           --ref no leaves the reference (the sample's first judge) out; a spec name=store#<hash> reads that store under
//           "judge-rules <hash>"; --levels 1 counts the levels with levels.mjs version 1 (before 2026-12-11 afternoon)
// Verdicts of the judge under test go to its own store (SEMANTIC_GOAL_JUDGED of local-wire-judge.mjs), never into the
// reference store.
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {levelOf} from './levels.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode] = files
// --levels <version>: the version of levels.mjs to count with (default: the current LEVELS_VERSION)
const LEVELS = named.levels ? {version: Number(named.levels)} : {}
const rd = p => readFileSync(p, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const textKey = (c, i) => JSON.stringify([c ?? '', i])
const goalId = r => JSON.stringify([r.context ?? '', r.input, r.sop])

/** The records of a store (judged-store.mjs reads SEMANTIC_GOAL_JUDGED when imported: one module instance per store). */
async function storeRecords(store) {
  process.env.SEMANTIC_GOAL_JUDGED = resolve(store)
  const m = await import(pathToFileURL(resolve('tests/benchmark/semantic-goal/judged-store.mjs')).href + '?s=' + encodeURIComponent(store))
  return m.readJudged({kind: 'goal'})
}
/** The class of a judged goal: accepted, or the reason of its level (levels.mjs), or for a normal goal the first wrong cause. */
function classOf(r) {
  const {level, reason} = levelOf(r, LEVELS)
  if (level === 'perfect') return {level, cls: 'accepted'}
  if (level === 'normal') return {level, cls: 'normal: ' + (r.grade?.startsWith('goal-') ? r.grade : (r.wires ?? []).find(w => w.ok === false)?.cause ?? r.grade ?? 'other')}
  return {level, cls: `${level}: ${reason}`}
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 } }

if (mode === 'sample') {
  const [, store, drawFile, rules, out] = files
  const n = Number(named.n ?? 400), min = Number(named.min ?? 20), judge = named.judge ?? 'devin-swe2', rand = rng(Number(named.seed ?? 1))
  const kind = new Map(rd(drawFile).map(r => [textKey(r.context, r.input), r.kind]))
  const seen = new Set(), pool = []
  for (const r of await storeRecords(store)) {
    if (r.rules !== rules || r.appeal || r.split || r.verdict === 'incomplete' || !String(r.judge).startsWith(judge + ' (')) continue
    const id = goalId(r)
    if (seen.has(id)) continue
    seen.add(id)
    pool.push({context: r.context, input: r.input, sop: r.sop, kind: kind.get(textKey(r.context, r.input)) ?? '?', ref: r, ...classOf(r)})
  }
  const byClass = new Map()
  for (const g of pool) (byClass.get(g.cls) ?? byClass.set(g.cls, []).get(g.cls)).push(g)
  // quotas: every class at least min (or all), the rest in proportion to the class sizes
  const quota = new Map([...byClass].map(([c, gs]) => [c, Math.min(gs.length, min)]))
  let left = n - [...quota.values()].reduce((a, b) => a + b, 0)
  const rest = [...byClass].map(([c, gs]) => [c, gs.length - quota.get(c)]), restSum = rest.reduce((a, [, k]) => a + k, 0)
  for (const [c, k] of rest) quota.set(c, quota.get(c) + Math.min(k, Math.floor(left * k / restSum)))
  const picked = []
  for (const [c, gs] of byClass) {
    const kinds = new Map()
    for (const g of gs.map(g => [rand(), g]).sort((a, b) => a[0] - b[0]).map(x => x[1])) (kinds.get(g.kind) ?? kinds.set(g.kind, []).get(g.kind)).push(g)
    const lists = [...kinds.values()]
    for (let k = 0, got = 0; got < quota.get(c) && lists.some(l => l.length); k++) { const l = lists[k % lists.length]; if (l.length) { picked.push(l.shift()); got++ } }
  }
  mkdirSync(out, {recursive: true})
  writeFileSync(join(out, 'sample.jsonl'), picked.map(g => JSON.stringify(g)).join('\n') + '\n')
  // rows for the judge, in the order of the pool (the reference's order). A row holds every goal of it the reference
  // judged, not only the picked ones, so that a call holds the goals the reference saw together (its batching);
  // all.jsonl lists them (the picked ones flagged), for a second, unstratified agreement figure.
  const rows = new Map(), keepRows = new Set(picked.map(g => textKey(g.context, g.input))), pickedIds = new Set(picked.map(goalId))
  const all = pool.filter(g => keepRows.has(textKey(g.context, g.input))).map(g => ({...g, picked: pickedIds.has(goalId(g))}))
  writeFileSync(join(out, 'all.jsonl'), all.map(g => JSON.stringify(g)).join('\n') + '\n')
  for (const g of all) { const k = textKey(g.context, g.input); (rows.get(k) ?? rows.set(k, {context: g.context, input: g.input, goals: []}).get(k)).goals.push(g.sop) }
  writeFileSync(join(out, 'input.jsonl'), [...rows.values()].map(r => JSON.stringify(r)).join('\n') + '\n')
  const count = (xs, f) => xs.reduce((o, x) => (o[f(x)] = (o[f(x)] ?? 0) + 1, o), {})
  console.log(JSON.stringify({pool: pool.length, picked: picked.length, rows: rows.size, goalsOfRows: all.length, byClass: count(picked, g => g.cls), byKind: count(picked, g => g.kind), poolByClass: count(pool, g => g.cls)}, null, 1))
}

const ORDER = ['below', 'flexible', 'normal', 'perfect']
/** Cohen's kappa of two label lists. */
function kappa(a, b) {
  const n = a.length, labels = [...new Set([...a, ...b])]
  if (!n) return null
  const po = a.filter((x, k) => x === b[k]).length / n
  const pe = labels.reduce((s, l) => s + (a.filter(x => x === l).length / n) * (b.filter(x => x === l).length / n), 0)
  return pe === 1 ? 1 : +((po - pe) / (1 - pe)).toFixed(3)
}

if (mode === 'compare') {
  const [, out, store, cacheDir, name] = files
  // --set all: every reference-judged goal of the sampled rows (unstratified), else the stratified sample
  const sample = rd(join(out, named.set === 'all' ? 'all.jsonl' : 'sample.jsonl')), tag = name + (named.set === 'all' ? '.all' : '')
  const mine = new Map()
  for (const r of await storeRecords(store)) if (r.rules === sample[0].ref.rules && !mine.has(goalId(r))) mine.set(goalId(r), r)
  const pairs = [], missing = [], incomplete = []
  for (const g of sample) {
    const r = mine.get(goalId(g))
    if (!r) { missing.push(g); continue }
    if (r.verdict === 'incomplete') { incomplete.push(g); continue }
    pairs.push({g, r, ref: classOf(g.ref), new: classOf(r)})
  }
  const stats = ps => {
    const res = {goals: ps.length}
    for (const lv of ['flexible', 'normal', 'perfect']) {
      const at = x => ORDER.indexOf(x) >= ORDER.indexOf(lv)
      const a = ps.map(p => at(p.ref.level)), b = ps.map(p => at(p.new.level))
      res[lv] = {agree: +(100 * a.filter((x, k) => x === b[k]).length / ps.length).toFixed(1), kappa: kappa(a, b),
        refPct: +(100 * a.filter(Boolean).length / ps.length).toFixed(1), newPct: +(100 * b.filter(Boolean).length / ps.length).toFixed(1),
        refOnly: a.filter((x, k) => x && !b[k]).length, newOnly: a.filter((x, k) => !x && b[k]).length}
    }
    const a = ps.map(p => p.ref.level), b = ps.map(p => p.new.level)
    res.level = {agree: +(100 * a.filter((x, k) => x === b[k]).length / ps.length).toFixed(1), kappa: kappa(a, b)}
    const ca = ps.map(p => p.ref.cls), cb = ps.map(p => p.new.cls)
    res.class = {agree: +(100 * ca.filter((x, k) => x === cb[k]).length / ps.length).toFixed(1), kappa: kappa(ca, cb)}
    return res
  }
  const confusion = (f, ps = pairs) => { const m = {}; for (const p of ps) { const a = f(p.ref), b = f(p.new); m[a] ??= {}; m[a][b] = (m[a][b] ?? 0) + 1 } return m }
  // calls, tokens and time from the judge's answer cache (local-wire-judge.mjs keeps usage and seconds with each answer)
  const calls = existsSync(cacheDir) ? readdirSync(cacheDir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(cacheDir, f), 'utf8'))) : []
  const sum = f => calls.reduce((s, c) => s + (f(c) ?? 0), 0)
  const usage = {calls: calls.length, prompt: sum(c => c.usage?.prompt_tokens), cached: sum(c => c.usage?.prompt_tokens_details?.cached_tokens),
    completion: sum(c => c.usage?.completion_tokens), reasoning: sum(c => c.usage?.completion_tokens_details?.reasoning_tokens),
    usdReported: +sum(c => c.usage?.cost).toFixed(4), secondsMean: calls.length ? +(sum(c => c.seconds) / calls.length).toFixed(1) : null,
    secondsMax: calls.length ? Math.max(...calls.map(c => c.seconds ?? 0)) : null, engines: calls.reduce((o, c) => (o[c.engine] = (o[c.engine] ?? 0) + 1, o), {})}
  if (named.prices) { const [i, c, o] = named.prices.split(',').map(Number); usage.usdAtPrices = +(((usage.prompt - usage.cached) * i + usage.cached * c + usage.completion * o) / 1e6).toFixed(4) }
  usage.goalsPerCall = calls.length ? +(pairs.length / calls.length).toFixed(2) : null
  // --requests <pworker requests-<day>.jsonl[,…]> --upstream <name> [--purpose p]: every call pworker sent, failed ones
  // included (a call cut at max_tokens is paid too): count, status, tokens in/out, USD
  if (named.requests) {
    const want = named.purpose ?? 'sop:judge-agreement', log = {calls: 0, byStatus: {}, inTokens: 0, cachedTokens: 0, outTokens: 0, usd: 0}
    for (const f of named.requests.split(',')) for (const l of readFileSync(f, 'utf8').split('\n')) {
      let d; try { d = JSON.parse(l) } catch { continue }
      if (d.purpose !== want || d.upstream !== named.upstream) continue
      log.calls++; log.byStatus[d.status] = (log.byStatus[d.status] ?? 0) + 1
      log.inTokens += d.in_tokens ?? 0; log.cachedTokens += d.cached_tokens ?? 0; log.outTokens += d.out_tokens ?? 0; log.usd += d.usd ?? 0
    }
    log.usd = +log.usd.toFixed(4)
    usage.requestLog = log
  }
  const kinds = ['short', 'long', 'context']
  const result = {name: tag, judge: [...mine.values()][0]?.judge ?? null, sample: sample.length, judged: pairs.length, notInStore: missing.length, incomplete: incomplete.length,
    all: stats(pairs), byKind: Object.fromEntries(kinds.map(k => [k, stats(pairs.filter(p => p.g.kind === k))])),
    levelConfusion: confusion(x => x.level), classConfusion: confusion(x => x.cls), usage}
  writeFileSync(join(out, `compare.${tag}.json`), JSON.stringify(result, null, 1) + '\n')
  const lines = r => (r.wires ?? []).filter(w => w.ok === false).map(w => `${w.id} ${w.cause} «${w.words ?? ''}» ${w.why ?? ''}`).concat(r.goal_ok === false ? [`GOAL ${r.goal_cause}`] : [])
  writeFileSync(join(out, `disagree.${tag}.jsonl`), pairs.filter(p => p.ref.level !== p.new.level).map(p => JSON.stringify({kind: p.g.kind, ref: p.ref.cls, new: p.new.cls,
    context: p.g.context.slice(0, 600), input: p.g.input.length > 1500 ? p.g.input.slice(0, 1000) + ' […] ' + p.g.input.slice(-400) : p.g.input, sop: p.g.sop,
    refLines: lines(p.g.ref), newLines: lines(p.r)})).join('\n') + '\n')
  console.log(JSON.stringify({...result, classConfusion: undefined}, null, 1))
}

// matrix <out dir> <name=store> [<name=store> …] [--set all|sample]: pairwise agreement per level and kappa among the
// reference (name "ref": the reference record of the sample) and the judges given, on the goals every one of them judged
// completely -> <out>/matrix.json
if (mode === 'matrix') {
  const [, out, ...specs] = files
  const ids = named.ids ? new Set(JSON.parse(readFileSync(named.ids, 'utf8'))) : null
  const goals = rd(join(out, named.set === 'sample' ? 'sample.jsonl' : 'all.jsonl')).filter(g => !ids || ids.has(goalId(g)))
  const rules = named.rules ?? goals[0].ref.rules
  const judges = named.ref === 'no' ? [] : [['ref', new Map(goals.map(g => [goalId(g), g.ref]))]]
  // name=store#hash: that store's records judged under "judge-rules <hash>" (to set judges of two rule texts side by side)
  for (const s of specs) {
    const [name, spec] = s.split('='), [store, hash] = spec.split('#'), want = hash ? 'judge-rules ' + hash : rules, m = new Map()
    for (const r of await storeRecords(store)) if (r.rules === want && !m.has(goalId(r))) m.set(goalId(r), r)
    judges.push([name, m])
  }
  const common = goals.filter(g => judges.every(([, m]) => m.get(goalId(g)) && m.get(goalId(g)).verdict !== 'incomplete'))
  const lv = (m, g) => levelOf(m.get(goalId(g)), LEVELS).level
  const res = {goals: common.length, set: named.set ?? 'all', pairs: {}, pct: {}}
  for (const [n, m] of judges) res.pct[n] = Object.fromEntries(['flexible', 'normal', 'perfect'].map(l => [l, +(100 * common.filter(g => ORDER.indexOf(lv(m, g)) >= ORDER.indexOf(l)).length / common.length).toFixed(1)]))
  for (let i = 0; i < judges.length; i++) for (let j = i + 1; j < judges.length; j++) {
    const [na, ma] = judges[i], [nb, mb] = judges[j], row = {}
    for (const l of ['flexible', 'normal', 'perfect']) {
      const a = common.map(g => ORDER.indexOf(lv(ma, g)) >= ORDER.indexOf(l)), b = common.map(g => ORDER.indexOf(lv(mb, g)) >= ORDER.indexOf(l))
      row[l] = {agree: +(100 * a.filter((x, k) => x === b[k]).length / common.length).toFixed(1), kappa: kappa(a, b)}
    }
    const a = common.map(g => lv(ma, g)), b = common.map(g => lv(mb, g))
    row.level = {agree: +(100 * a.filter((x, k) => x === b[k]).length / common.length).toFixed(1), kappa: kappa(a, b)}
    const ca = common.map(g => classOf(ma.get(goalId(g))).cls), cb = common.map(g => classOf(mb.get(goalId(g))).cls)
    row.class = {agree: +(100 * ca.filter((x, k) => x === cb[k]).length / common.length).toFixed(1), kappa: kappa(ca, cb)}
    res.pairs[`${na} ~ ${nb}`] = row
  }
  writeFileSync(join(named.save ?? out, `matrix${named.tag ? '.' + named.tag : ''}.json`), JSON.stringify(res, null, 1) + '\n')
  console.log(Object.entries(res.pct).map(([n, p]) => `${n}: flexible ${p.flexible} normal ${p.normal} perfect ${p.perfect}`).join('\n'))
  for (const [k, r] of Object.entries(res.pairs)) console.log(k.padEnd(28), ['flexible', 'normal', 'perfect', 'level', 'class'].map(l => `${l} ${r[l].agree}% k${r[l].kappa}`).join(' | '))
  console.log('goals', res.goals)
}
