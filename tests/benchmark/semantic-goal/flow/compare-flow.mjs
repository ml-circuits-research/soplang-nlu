// Quality check of the packed flow (train-flow.mjs) against the current pipeline (train-by-judging.mjs) on the same
// training rows: the rows of batch folders already judged by the current pipeline are run through the workflows with
// nothing written (dryRun), and the answers are compared with the current pipeline's verdicts in the store (its run).
//   node tests/benchmark/semantic-goal/flow/compare-flow.mjs <out.json> --rows b0005:30,b0006:30 [--size 20] [--priority normal]
//     [--affinity on] (pworker slot affinity) [--cache off|use] (pworker's answer cache; off by default, so runs do not feed each other)
//     [--batched small,tiny] (the tiers whose phases are batched: small = judge, tiny = reference questions)
// Compared: goal verdicts (accepted / rejected, and the wrong wires), reference probes (WHERE place, RIGHT yes/no),
// reference fixes (confirmed choice), rewrites (an accepted rewrite of the same original, and its core).
// Writes <out.json> with the counts, the pack statistics and every disagreement (by text).
import {existsSync, readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {goalCore} from '../../../../lib/semantic-goal.mjs'
import {finalGoals, readJudged, refKey} from '../judged-store.mjs'
import {REF_RULES} from '../judge-rules.mjs'
import {REF_FIX_RULES, syntaxMap} from '../fix-rejected.mjs'
import {JUDGE_RULES_NAME} from './packs.mjs'
import {FIX_FILE, FIX_FILE_LEGACY, Flow} from './engine.mjs'
import {work} from '../train-by-judging.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const out = resolve(files[0] ?? 'compare-flow.json')
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const coreOf = s => { try { return goalCore(s) } catch { return null } }

const parts = (named.rows ?? 'b0005:30,b0006:30').split(',').map(p => p.split(':'))
const rows = [], syntax = new Map(), runOf = new Map()
for (const [b, n] of parts) {
  const dir = join(work, b), meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))
  for (const [k, v] of syntaxMap(dir)) syntax.set(k, v)
  const base = jsonl(join(dir, 'baseline.jsonl')).slice(0, Number(n))
  for (const r of base) { rows.push(r); runOf.set(JSON.stringify([r.context ?? '', r.input]), meta.run) }
}
const t0 = Date.now()
const flow = new Flow({run: '2026-12-07-train-flow-compare', source: 'compare', dryRun: true, size: named.size ? Number(named.size) : null, priority: named.priority ?? 'normal', affinity: named.affinity === 'on', cache: named.cache ?? 'off', batched: named.batched ? named.batched.split(',').filter(Boolean) : undefined})
await flow.runRows(rows, syntax)
const seconds = (Date.now() - t0) / 1000
await flow.close()

// the current pipeline's verdicts
// --against <file>: the current pipeline's goal verdicts from a file ({verdicts: {[JSON [context, input, core]]: record}}, a run of
// today's judge prompts made for this comparison) instead of the store (when the rules changed since the store's verdicts)
const goalsNow = named.against ? new Map(Object.entries(JSON.parse(readFileSync(named.against, 'utf8')).verdicts).map(([k, r]) => [k, {first: r, final: r}])) : finalGoals(JUDGE_RULES_NAME)
const refsAll = readJudged({kind: 'reference'})
const refNow = new Map(refsAll.filter(r => r.rules === REF_RULES).map(r => [refKey(r), r]))
const fixNow = new Map(refsAll.filter(r => r.rules === REF_FIX_RULES).map(r => [refKey(r), r]))
const rewritesNow = new Map()
for (const [b] of parts) for (const r of [FIX_FILE_LEGACY, FIX_FILE].flatMap(f => jsonl(join(work, b, f)))) for (const x of r.fixes ?? []) rewritesNow.set(JSON.stringify([r.context ?? '', r.input, coreOf(x.original)]), x)

const c = {rows: rows.length, seconds, goals: {both: 0, agree: 0, wiresAgree: 0, nowOnly: 0, flowOnly: 0, nowAccepted: 0, flowAccepted: 0, table: {}},
  where: {both: 0, agree: 0}, right: {both: 0, agree: 0, nowAccepted: 0, flowAccepted: 0},
  refFix: {both: 0, agreeConfirmed: 0, sameChoice: 0, nowConfirmed: 0, flowConfirmed: 0},
  rewrites: {nowAccepted: 0, flowAccepted: 0, bothAccepted: 0, sameCore: 0, flowChecked: 0}}
const diffs = {goals: [], refs: [], fixes: [], rewrites: []}
for (const it0 of flow.items.values()) for (const it of it0.kind === 'row' ? it0.goals.map(g => ({...g, kind: 'goal', row: it0.row})) : [it0]) {
  const row = it.row, k = JSON.stringify([row.context ?? '', row.input]), run = runOf.get(k)
  if (it.kind === 'goal') {
    const now = goalsNow.get(JSON.stringify([row.context ?? '', row.input, it.core]))
    const nowV = now?.first ?? null, fv = it.verdict
    const a = nowV?.verdict ?? 'none', b = fv?.verdict ?? 'none'
    c.goals.table[`${a}/${b}`] = (c.goals.table[`${a}/${b}`] ?? 0) + 1
    if (a === 'accepted') c.goals.nowAccepted++
    if (b === 'accepted') c.goals.flowAccepted++
    if (['accepted', 'rejected'].includes(a) && ['accepted', 'rejected'].includes(b)) {
      c.goals.both++
      if (a === b) c.goals.agree++
      const wn = (nowV.wires ?? []).filter(w => w.ok === false).map(w => w.id).sort().join(' '), wf = (fv.wires ?? []).filter(w => w.ok === false).map(w => w.id).sort().join(' ')
      if (a === b && wn === wf) c.goals.wiresAgree++
      if (a !== b) diffs.goals.push({input: row.input.slice(0, 300), goal: it.sop, now: a, nowNote: nowV.note, flow: b, flowNote: fv.note})
    } else if (['accepted', 'rejected'].includes(a)) c.goals.nowOnly++
    else if (['accepted', 'rejected'].includes(b)) c.goals.flowOnly++
    // rewrites
    const ck = JSON.stringify([row.context ?? '', row.input, it.core])
    const rn = rewritesNow.get(ck), rnAcc = rn ? goalsNow.get(JSON.stringify([row.context ?? '', row.input, coreOf(rn.rewrite)]))?.final?.verdict === 'accepted' : false
    const rfAcc = it.rewriteVerdict?.verdict === 'accepted'
    if (it.fix) c.rewrites.flowChecked++
    if (rnAcc) c.rewrites.nowAccepted++
    if (rfAcc) c.rewrites.flowAccepted++
    if (rnAcc && rfAcc) { c.rewrites.bothAccepted++; if (coreOf(rn.rewrite) === coreOf(it.rewriteText)) c.rewrites.sameCore++ }
    if (rnAcc !== rfAcc) diffs.rewrites.push({input: row.input.slice(0, 300), original: it.sop, now: rn ? rn.rewrite : null, nowAccepted: rnAcc, flow: it.rewriteText ?? null, flowAccepted: rfAcc})
  } else {
    const d = it.d, key = refKey({context: row.context, input: row.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_RULES})
    const now = refNow.get(key), fv = it.verdict
    if (now && now.where && fv?.where) { c.where.both++; if (now.where === fv.where) c.where.agree++ }
    if (now && fv && now.verdict !== 'incomplete' && fv.verdict !== 'incomplete') {
      c.right.both++
      if (now.verdict === fv.verdict) c.right.agree++
      else diffs.refs.push({input: row.input.slice(0, 300), piece: d.piece, word: d.word, chosen: d.chosen, now: now.verdict, nowWhere: now.where, flow: fv.verdict, flowWhere: fv.where})
      if (now.verdict === 'accepted') c.right.nowAccepted++
      if (fv.verdict === 'accepted') c.right.flowAccepted++
    }
    const fk = refKey({context: row.context, input: row.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_FIX_RULES})
    const fn = fixNow.get(fk), ff = it.fixRecord
    if (fn?.verdict === 'accepted') c.refFix.nowConfirmed++
    if (ff?.verdict === 'accepted') c.refFix.flowConfirmed++
    if (fn && ff) {
      c.refFix.both++
      if (fn.verdict === ff.verdict) c.refFix.agreeConfirmed++
      if (fn.verdict === 'accepted' && ff.verdict === 'accepted' && fn.fix?.means === ff.fix?.means && fn.fix?.refers === ff.fix?.refers) c.refFix.sameChoice++
      if (fn.verdict !== ff.verdict || fn.fix?.means !== ff.fix?.means) diffs.fixes.push({input: row.input.slice(0, 300), piece: d.piece, word: d.word, now: [fn.verdict, fn.fix?.qwen], flow: [ff.verdict, ff.fix?.qwen]})
    }
  }
}
const pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null
const summary = {goalVerdictAgreement: pct(c.goals.agree, c.goals.both), goalWireAgreement: pct(c.goals.wiresAgree, c.goals.both),
  whereAgreement: pct(c.where.agree, c.where.both), rightAgreement: pct(c.right.agree, c.right.both), refFixAgreement: pct(c.refFix.agreeConfirmed, c.refFix.both)}
const res = {when: new Date().toISOString(), rowsPerMinute: +(rows.length / seconds * 60).toFixed(2), affinity: named.affinity === 'on', batched: named.batched ?? 'small,tiny', size: named.size ? Number(named.size) : null, summary, counts: c, flowCounts: flow.counts, pworker: flow.stats(), diffs}
mkdirSync(dirname(out), {recursive: true})
writeFileSync(out, JSON.stringify(res, null, 1) + '\n')
console.log(JSON.stringify({summary, counts: c, flowCounts: flow.counts, pworker: flow.stats()}, null, 1))
process.exit(0)
