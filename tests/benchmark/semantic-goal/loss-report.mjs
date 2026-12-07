// Where the rules baseline loses: totals of the local wire-by-wire judge (local-wire-judge.mjs) per syntax reader, split by
// kind of row, length, wire type and cause, on all rows and on the rows whose every piece has a judged syntax label;
// and the reference probes split by where the reference points.
//   node tests/benchmark/semantic-goal/loss-report.mjs <out-dir> <sample.jsonl> [readers spacy,brainvss,gold] [--rules <file>]
// (brainvss is the default syntax reader since 2026-12-07; pass the readers of the out-dir, e.g. spacy,combvss,gold for
// the benchmark-1 steps measured on combVSS syntax)
// Reads <out-dir>/baseline.<reader>.jsonl and syntax.gold.0.jsonl; the verdicts of the goals and reference decisions of
// each baseline come from the store of judged circuits (judged-store.mjs), the goals under the judge's rules given by
// --rules (default: judge-rules.md, the twenty types).
// Writes <out-dir>/report.json and prints it.
import {existsSync, readdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {goalCore, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {readCsv} from '../syntax/lib.mjs'
import {overlap} from './overlap.mjs'
import {asRefVerdict, asWireVerdict, goalKey, readJudged, refKey} from './judged-store.mjs'
import {judgeRules, REF_RULES} from './judge-rules.mjs'
import {SG_EVAL} from '../../../lib/dataset-paths.mjs'

const argv = process.argv.slice(2), ri = argv.indexOf('--rules'), rulesFile = ri >= 0 ? argv.splice(ri, 2)[1] : undefined
const [outArg, sampleFile, readersArg = 'spacy,brainvss,gold'] = argv
const RULES = judgeRules(rulesFile).name
const storeGoals = new Map(readJudged({kind: 'goal'}).filter(r => r.rules === RULES).map(r => [goalKey(r), asWireVerdict(r)]))
const storeRefs = new Map(readJudged({kind: 'reference'}).map(r => [refKey(r), asRefVerdict(r)]))
const REF_KINDS = new Set(['reference', 'definite', 'one-anaphora', 'fragment'])
const out = resolve(outArg), readers = readersArg.split(',')
const jsonl = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const sample = new Map(jsonl(resolve(sampleFile)).map(r => [(r.context ?? '') + '\0' + r.input, r]))
const gold = new Map(jsonl(join(out, 'syntax.gold.0.jsonl')).map(r => [r.text, !!r.sop]))
// rows whose every piece (context and input) has a judged syntax label: from the gold baseline's lack of read errors
const goldRows = new Set(jsonl(join(out, 'baseline.gold.jsonl')).filter(r => !r.error).map(r => r.context + '\0' + r.input))
// the written (and judged) circuits of the eval rows with origin benchmark-1, by row
const written = new Map()
{
  for (const f of readdirSync(SG_EVAL, {recursive: true}).filter(f => f.endsWith('.csv')).map(f => join(SG_EVAL, f))) {
  const [h, ...body] = readCsv(readFileSync(f, 'utf8'))
  for (const r of body.filter(r => r.length > 1 && r[h.indexOf('origin')] === 'benchmark-1')) written.set(r[h.indexOf('context')] + '\0' + r[h.indexOf('input')], r.filter((c, k) => h[k].startsWith('goal') && c.trim()))
  }
}
const lengthBand = w => w < 20 ? '1-19' : w < 100 ? '20-99' : w < 300 ? '100-299' : '300+'
const pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null
const add = (o, k, ok) => { o[k] ??= {wires: 0, ok: 0}; o[k].wires++; if (ok) o[k].ok++ }

function tally(reader, keep) {

  const t = {rows: 0, goals: 0, goalsJudged: 0, goalAllWiresOk: 0, goalWholeOk: 0, wires: 0, wiresJudged: 0, wiresOk: 0,
    causes: {}, goalCauses: {}, byKind: {}, byLength: {}, byWireType: {}, byGoalType: {}, exact: 0, matched: 0, testTriples: 0, goldTriples: 0}
  for (const b of jsonl(join(out, `baseline.${reader}.jsonl`))) {
    const key = b.context + '\0' + b.input
    if (!keep(key)) continue
    const s = sample.get(key)
    t.rows++
    const w = written.get(key) ?? []
    const cores = new Set(w.map(g => { try { return goalCore(g) } catch { return null } }))
    t.exact += b.goals.filter(g => { try { return cores.has(goalCore(g)) } catch { return false } }).length
    const o = overlap(b.goals, w); t.matched += o.matched; t.testTriples += o.testTriples; t.goldTriples += o.goldTriples
    for (const goal of b.goals) {
      t.goals++
      const v = storeGoals.get(goalKey({context: b.context, input: b.input, sop: goal, rules: RULES}))
      if (!v) continue
      t.goalsJudged++
      let types = new Map()
      try { types = new Map(parseGoalCircuit(goal).map(w => [w.id, w.type.replace('semantic-goal.', '')])) } catch {}
      const judged = v.wires.filter(w => w.ok !== null)
      if (judged.length === v.wires.length && judged.every(w => w.ok)) t.goalAllWiresOk++
      if (v.goalOk) t.goalWholeOk++; else if (v.goalCause) t.goalCauses[v.goalCause] = (t.goalCauses[v.goalCause] ?? 0) + 1
      for (const w of v.wires) {
        t.wires++
        if (w.ok === null) continue
        t.wiresJudged++
        if (w.ok) t.wiresOk++; else t.causes[w.cause] = (t.causes[w.cause] ?? 0) + 1
        add(t.byKind, s?.kind ?? '?', w.ok); add(t.byLength, lengthBand(s?.words ?? 0), w.ok)
        add(t.byWireType, types.get(w.id) ?? '?', w.ok); add(t.byGoalType, types.get('g1') ?? '?', w.ok)
      }
    }
  }
  for (const o of [t.byKind, t.byLength, t.byWireType, t.byGoalType]) for (const k in o) o[k].okPct = pct(o[k].ok, o[k].wires)
  const p = t.testTriples ? t.matched / t.testTriples : 0, r = t.goldTriples ? t.matched / t.goldTriples : 0
  t.overlapF1 = +(p + r ? 2 * p * r / (p + r) : 0).toFixed(3)
  return {...t, wireOkPct: pct(t.wiresOk, t.wiresJudged), goalAllWiresOkPct: pct(t.goalAllWiresOk, t.goalsJudged), goalWholeOkPct: pct(t.goalWholeOk, t.goalsJudged)}
}

function refs(reader, keep) {
  const r = {decisions: 0, judged: 0, right: 0, byRules: {}, byWhere: {}, byKind: {}, byDecision: {}, confusion: {}}
  const probes = jsonl(join(out, `baseline.${reader}.jsonl`)).flatMap(b => (b.decisions ?? [])
    .filter(d => REF_KINDS.has(d.kind) && !(d.kind === 'fragment' && !d.count) && d.piece && b.pieces?.includes(d.piece))
    .map(d => storeRefs.get(refKey({context: b.context, input: b.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_RULES})) ?? {...d, context: b.context, input: b.input, right: null}))
  for (const d of probes) {
    if (!keep(d.context + '\0' + d.input)) continue
    r.decisions++
    if (d.right === null) continue
    r.judged++; if (d.right) r.right++
    const rules = d.chosen === null ? 'left undecided' : d.at?.samePiece ? 'same sentence' : d.at?.sameTurn ? 'other sentence, same turn' : 'earlier turn'
    const where = {same: 'same sentence', sentence: 'other sentence, same turn', message: 'earlier turn', outside: 'outside the text', none: 'no reference'}[d.where] ?? 'unclear'
    for (const [o, k] of [[r.byRules, rules], [r.byWhere, where], [r.byKind, sample.get(d.context + '\0' + d.input)?.kind ?? '?'], [r.byDecision, d.kind]]) { o[k] ??= {n: 0, right: 0}; o[k].n++; if (d.right) o[k].right++ }
    const c = `${where} -> ${rules}`; r.confusion[c] = (r.confusion[c] ?? 0) + 1
  }
  for (const o of [r.byRules, r.byWhere, r.byKind, r.byDecision]) for (const k in o) o[k].rightPct = pct(o[k].right, o[k].n)
  return {...r, rightPct: pct(r.right, r.judged)}
}

const report = {all: {}, goldRows: {}, refs: {}, refsGoldRows: {}, goldPieces: [...gold.values()].filter(Boolean).length, pieces: gold.size, goldRowCount: goldRows.size}
for (const reader of readers) {
  if (!existsSync(join(out, `baseline.${reader}.jsonl`))) continue
  if (reader !== 'gold') report.all[reader] = tally(reader, () => true)
  report.goldRows[reader] = tally(reader, k => goldRows.has(k))
  if (reader !== 'gold') report.refs[reader] = refs(reader, () => true)
  report.refsGoldRows[reader] = refs(reader, k => goldRows.has(k))
}
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1) + '\n')
console.log(JSON.stringify(report, null, 1))
