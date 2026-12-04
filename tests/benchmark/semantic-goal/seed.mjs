// Measure the goal-rules strategy on the seed rows of webmeet-dataset/semantic-goal, twice: with the seed's own
// syntax (gold syntax, a stub reader) and with the spaCy syntax reader (CPU). Prints, per row, whether the checker
// accepts the goals and whether the kinds, the anaphora, the givens and the whole circuits equal the seed's.
//   node tests/benchmark/semantic-goal/seed.mjs [gold|spacy|both]
// Kinds, anaphora and givens are compared by their words, so a different syntax reading of the same words still
// counts as right there; "whole" compares goalCore and needs the same syntax too.
import {join} from 'node:path'
import {homedir} from 'node:os'
import {closure, goalCore, parseGoalCircuit, partsOfGoal, refsOf, validateGoals, valuesOf} from '../../../lib/semantic-goal.mjs'
import {goalsOf} from '../../../lib/goal-session.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'
import {seedRows, stubReader} from '../../fixtures/semantic-goal/seed.mjs'

async function spacyReader() {
  const trf = join(homedir(), 'models/sop-nlu-trf')
  Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', SOP_STATIONS: 'webmeet-2026-11-27',
    SOP_NLU_SYNTAX_PYTHON: join(trf, 'python-trf-one'),
    SOP_NLU_SYNTAX_MODEL: join(trf, 'venv/lib/python3.12/site-packages/en_core_web_trf/en_core_web_trf-3.8.0')})
  const {createReader} = await import('../../../lib/index.mjs')
  const {spacy} = await import('../../../strategies/spacy/index.mjs')
  return createReader({strategy: spacy, device: 'cpu', timeoutMs: 600000})
}

// The words of a wire (its own values), and of everything hanging on it.
const wordsOfWire = (wires, id) => valuesOf(wires.find(w => w.id === id) ?? {slots: []}).map(([, v]) => v).join(' ')
const wordsUnder = (wires, id) => wires.filter(w => closure(wires, [id]).has(w.id)).flatMap(w => valuesOf(w).map(([, v]) => v)).sort().join(' ')
function aspects(sop) {
  const wires = parseGoalCircuit(sop), {goal} = partsOfGoal(wires)
  return {
    kind: goal.type.split('.').at(-1),
    anaphora: wires.filter(w => w.type === 'semantic-goal.anaphora').map(w => wordsOfWire(wires, refsOf(w, 'anaphor')[0]) + ' -> ' +
      refsOf(w, 'antecedent').map(id => wordsOfWire(wires, id)).sort().join(' + ')).sort().join(' | ') +
      ' / unresolved: ' + refsOf(goal, 'unresolved').map(id => wordsOfWire(wires, id)).sort().join(', '),
    givens: refsOf(goal, 'given').map(id => wordsUnder(wires, id)).sort().join(' | '),
    whole: goalCore(sop)
  }
}

async function measure(name, reader) {
  const rows = [], totals = {goals: 0, valid: 0, kind: 0, anaphora: 0, givens: 0, whole: 0}
  for (const {row, context, input, goals: gold} of seedRows()) {
    const {goals, error} = await goalsOf({context, input, strategy: goalRules, reader})
    const valid = validateGoals({context, input, goals: goals.map(g => g.sop)})
    const want = gold.map(aspects), got = goals.map(g => aspects(g.sop))
    const right = key => want.map((w, i) => got[i]?.[key] === w[key])
    const result = {row, valid: valid.valid, count: `${goals.length}/${gold.length}`, error,
      findings: valid.findings.filter(f => f.severity !== 'warning').map(f => f.code)}
    for (const key of ['kind', 'anaphora', 'givens', 'whole']) {
      const each = right(key)
      result[key] = goals.length === gold.length && each.every(Boolean)
      totals[key] += each.filter(Boolean).length
      result['diff_' + key] = want.map((w, i) => got[i]?.[key] === w[key] ? null : {want: w[key], got: got[i]?.[key]}).filter(Boolean)
    }
    totals.goals += gold.length
    totals.valid += valid.valid ? 1 : 0
    rows.push(result)
  }
  const mark = ok => ok ? 'yes' : 'NO'
  console.log(`\n## ${name}\n\n| Row | Goals (got/seed) | Checker valid | Kind | Anaphora | Givens | Whole circuit |\n| --- | --- | --- | --- | --- | --- | --- |`)
  for (const r of rows) console.log(`| ${r.row} | ${r.count} | ${mark(r.valid)} | ${mark(r.kind)} | ${mark(r.anaphora)} | ${mark(r.givens)} | ${mark(r.whole)} |`)
  const count = key => rows.filter(r => r[key]).length
  console.log(`| **all** | | ${totals.valid}/14 rows | ${count('kind')}/14 rows, ${totals.kind}/${totals.goals} goals | ` +
    `${count('anaphora')}/14 rows, ${totals.anaphora}/${totals.goals} goals | ${count('givens')}/14 rows, ${totals.givens}/${totals.goals} goals | ` +
    `${count('whole')}/14 rows, ${totals.whole}/${totals.goals} goals |`)
  for (const r of rows) {
    const notes = [r.error && 'reader: ' + r.error, r.findings.length && 'checker: ' + r.findings.join(', '),
      ...['kind', 'anaphora', 'givens'].flatMap(key => r['diff_' + key].map(d => `${key}: want "${d.want}", got "${d.got}"`))].filter(Boolean)
    if (notes.length) console.log(`\nRow ${r.row}:\n` + notes.map(n => '- ' + n).join('\n'))
  }
}

const which = process.argv[2] ?? 'both'
if (which === 'gold' || which === 'both') await measure('Gold syntax (stub reader with the seed syntax)', stubReader())
if (which === 'spacy' || which === 'both') {
  const reader = await spacyReader()
  try { await measure('spaCy syntax (strategies/spacy, CPU)', reader) } finally { await reader.close() }
}
