// Measure the goal-rules strategy (draft 1) on the seed rows of webmeet-dataset/semantic-goal/seed: how many of the
// hand-written circuits it writes exactly (by goalCore), and for the others which key=value lines differ.
//   node tests/benchmark/semantic-goal/seed.mjs
// Syntax: the spaCy reader's circuits of the seed parts, kept in tests/fixtures/semantic-goal/seed-syntax.sop (written by
// read-seed-syntax.mjs beside it, CPU). The rules were written while looking at these rows: a full score would show that
// general rules reach the examples, not quality on real sessions.
import {goalCore, parseGoalCircuit, validateGoals} from '../../../lib/semantic-goal.mjs'
import {createGoalSession, messagesOf} from '../../../lib/goal-session.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'
import {seedRows, stubReader} from '../../fixtures/semantic-goal/seed.mjs'

// The lines of a circuit with references written as the concept (or names) of the wire they point to.
function described(sop) {
  const wires = parseGoalCircuit(sop), byId = new Map(wires.map(w => [w.id, w]))
  const label = id => {
    const w = byId.get(id)
    if (!w) return '?'
    const words = w.slots.filter(([k]) => k === 'concept' || k === 'name').map(([, raw]) => JSON.parse(raw)).join(' ')
    return '[' + w.type.split('.').at(-1) + (words ? ' ' + words : '') + ']'
  }
  return wires.flatMap(w => w.slots.map(([k, raw]) => `${label(w.id)} ${k}=${raw.startsWith('$') ? label(raw.slice(1)) : raw}`).concat(w.slots.length ? [] : [label(w.id)]))
}
const multiset = list => list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())
function difference(want, got) {
  const a = multiset(described(want)), b = multiset(got ? described(got) : [])
  const missing = [], extra = []
  for (const [k, n] of a) for (let i = (b.get(k) ?? 0); i < n; i++) missing.push(k)
  for (const [k, n] of b) for (let i = (a.get(k) ?? 0); i < n; i++) extra.push(k)
  return {missing, extra}
}

export async function measureSeed({reader = stubReader(), log = console.log} = {}) {
  let exact = 0, total = 0, valid = 0
  const rows = []
  for (const r of seedRows()) {
    const session = await createGoalSession({strategy: goalRules, reader})
    for (const m of messagesOf(r.context)) await session.send(m)
    const {goals, error} = await session.send({role: 'request', text: r.input})
    const check = validateGoals({context: r.context, input: r.input, goals: goals.map(g => g.sop)})
    if (check.valid) valid++
    const each = r.goals.map((want, i) => {
      total++
      const ok = !!goals[i] && goalCore(goals[i].sop) === goalCore(want)
      if (ok) exact++
      return {ok, ...(!ok && difference(want, goals[i]?.sop))}
    })
    rows.push({row: r.row, input: r.input, count: `${goals.length}/${r.goals.length}`, each, error, findings: check.findings.map(f => f.code)})
  }
  log(`| Row | Goals (got/seed) | Exact circuits | Checker accepts the goals written |\n| --- | --- | --- | --- |`)
  for (const r of rows) log(`| ${r.row} | ${r.count} | ${r.each.filter(e => e.ok).length}/${r.each.length} | ${r.findings.length ? r.findings.join(', ') : 'yes'} |`)
  log(`\nExact: ${exact} of ${total} circuits; the checker accepts the goals of ${valid} of ${rows.length} rows.\n`)
  for (const r of rows) r.each.forEach((e, i) => {
    if (e.ok) return
    log(`Row ${r.row} goal ${i + 1} ("${r.input.slice(0, 60)}"):` + (e.missing.length ? `\n  seed only: ${e.missing.join('; ')}` : '') + (e.extra.length ? `\n  rules only: ${e.extra.join('; ')}` : ''))
  })
  return {exact, total, valid, rows}
}

if (import.meta.url === `file://${process.argv[1]}`) await measureSeed()
