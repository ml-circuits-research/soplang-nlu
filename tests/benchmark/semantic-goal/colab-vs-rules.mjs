// Compare the semantic-goal circuits written on Colab (Qwen4-35B-A3B, import-colab.mjs -> checked.jsonl) with the
// rules' output (goal-rules over brainVSS syntax) on the same turns, judged blind by the same judge.
//   node tests/benchmark/semantic-goal/colab-vs-rules.mjs inputs <dir>
//   node tests/benchmark/semantic-goal/colab-vs-rules.mjs score  <dir> [--rules-name <judge rules name>]
// <dir> holds draw.jsonl ({id, kind, source, context, input, colabGoals}) and syntax/baseline.brainvss.jsonl (the
// rules' goals: run-baseline.mjs read + goals on draw.jsonl).
// inputs: writes <dir>/judge-in.jsonl, one line {context, input, goals} per (row, side), the two sides of the 100 rows
//         in one shuffled order (seeded), so that the judge sees one side's goals per call and never which side wrote
//         them, and a cost cap stops both sides alike. Judge it with
//         SEMANTIC_GOAL_JUDGED=<dir>/verdicts node local-wire-judge.mjs wires <dir>/judge-in.jsonl <run> --engine deepseek
//           --completeness on --max-usd 3 --cost <dir>/cost.json
// score:  reads the verdicts of <dir>/verdicts (a store of its own) and writes <dir>/results.json and
//         <dir>/head-to-head.jsonl: per side goals plausible, rows with every goal plausible, form check, by kind;
//         per row which side has the larger share of plausible goals.
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'

const [step, dirArg] = process.argv.slice(2)
const dir = resolve(dirArg ?? '.')
const jsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const key = (context, input) => JSON.stringify([context ?? '', input])
const draw = jsonl(join(dir, 'draw.jsonl'))
const rulesBy = new Map(jsonl(join(dir, 'syntax', 'baseline.brainvss.jsonl')).map(r => [key(r.context, r.input), r]))
const sides = row => ({colab: [...new Set(row.colabGoals ?? [])], rules: [...new Set(rulesBy.get(key(row.context, row.input))?.goals ?? [])]})

if (step === 'inputs') {
  const h = s => createHash('sha256').update('colab-vs-rules-100 judge order\0' + s).digest('hex')
  const lines = draw.flatMap(row => Object.entries(sides(row)).filter(([, g]) => g.length).map(([side, goals]) => ({order: h(row.id + side), context: row.context, input: row.input, goals})))
  lines.sort((a, b) => a.order < b.order ? -1 : 1)
  writeFileSync(join(dir, 'judge-in.jsonl'), lines.map(({order, ...l}) => JSON.stringify(l)).join('\n') + '\n')
  console.log(`${lines.length} lines (row x side) -> judge-in.jsonl`)
} else if (step === 'score') {
  process.env.SEMANTIC_GOAL_JUDGED = join(dir, 'verdicts')
  const {readJudged} = await import('./judged-store.mjs')
  const {checkForm} = await import('../../../lib/semantic-goal.mjs')
  // the verdict of a circuit: the same (context, input, sop) whatever side wrote it
  const verdict = new Map(readJudged({kind: 'goal'}).map(r => [JSON.stringify([r.context ?? '', r.input, r.sop]), r]))
  const formOk = sop => { try { return !checkForm(sop).length } catch { return false } }
  const pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null
  const blank = () => ({rows: 0, rowsWithGoals: 0, goals: 0, judged: 0, plausible: 0, rowsAllPlausible: 0, rowsAllForm: 0, formGoals: 0, unjudgedRows: 0})
  const tally = {colab: {all: blank()}, rules: {all: blank()}}
  const h2h = {all: {colab: 0, rules: 0, same: 0, open: 0}}
  const out = []
  for (const row of draw) {
    const per = {}
    for (const [side, goals] of Object.entries(sides(row))) {
      const v = goals.map(sop => verdict.get(JSON.stringify([row.context ?? '', row.input, sop])) ?? null)
      const judged = v.filter(x => x && x.verdict !== 'incomplete'), ok = judged.filter(x => x.verdict === 'accepted').length
      const complete = judged.length === goals.length
      per[side] = {goals, verdicts: v.map(x => x ? {verdict: x.verdict, note: x.note} : null), plausible: ok, judged: judged.length, complete,
        share: goals.length ? ok / goals.length : 0, all: goals.length > 0 && complete && ok === goals.length, form: goals.length > 0 && goals.every(formOk)}
      for (const k of ['all', row.kind]) {
        const t = tally[side][k] ??= blank()
        t.rows++; if (goals.length) t.rowsWithGoals++
        t.goals += goals.length; t.judged += judged.length; t.plausible += ok; t.formGoals += goals.filter(formOk).length
        if (per[side].all) t.rowsAllPlausible++
        if (per[side].form) t.rowsAllForm++
        if (!complete) t.unjudgedRows++
      }
    }
    // head-to-head: the larger share of plausible goals among the row's goals (a row with no goals scores 0)
    const c = per.colab, r = per.rules
    const winner = !(c.complete && r.complete) ? 'open' : c.share > r.share ? 'colab' : r.share > c.share ? 'rules' : 'same'
    for (const k of ['all', row.kind]) { const t = h2h[k] ??= {colab: 0, rules: 0, same: 0, open: 0}; t[winner]++ }
    out.push({id: row.id, kind: row.kind, source: row.source, context: row.context, input: row.input, winner, colab: c, rules: r})
  }
  const view = t => ({...t, goalsPlausiblePct: pct(t.plausible, t.judged), rowsAllPlausiblePct: pct(t.rowsAllPlausible, t.rows), goalsFormPct: pct(t.formGoals, t.goals), rowsFormPct: pct(t.rowsAllForm, t.rows)})
  const results = {rows: draw.length, sides: Object.fromEntries(Object.entries(tally).map(([s, ks]) => [s, Object.fromEntries(Object.entries(ks).map(([k, t]) => [k, view(t)]))])), headToHead: h2h}
  writeFileSync(join(dir, 'results.json'), JSON.stringify(results, null, 1) + '\n')
  writeFileSync(join(dir, 'head-to-head.jsonl'), out.map(o => JSON.stringify(o)).join('\n') + '\n')
  console.log(JSON.stringify(results, null, 1))
} else {
  console.error('Usage: node colab-vs-rules.mjs inputs|score <dir>'); process.exit(2)
}
