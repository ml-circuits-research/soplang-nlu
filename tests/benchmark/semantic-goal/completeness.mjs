// How complete the goal circuits are (owner, 2026-12-07; docs/semantic-goal/form.md, "Complete wires"): every wire
// is checked by checkComplete (lib/semantic-goal.mjs) and the incomplete ones are counted by kind of gap: fragment
// (no content, only modifiers), no-verb (a statement or question whose verb was dropped), no-content (roles but no
// content word), missing-doer, missing-object, dangling-reference (a $id to no wire), undecided-reference (a pronoun or
// pointing word left as the content word).
//   node tests/benchmark/semantic-goal/completeness.mjs runs <run dir>...   the goals of official runs, with the
//        judge's final verdict of each goal (the verdict cache, under the run's judge rules)
//   node tests/benchmark/semantic-goal/completeness.mjs files <baseline.jsonl>...   goal outputs without verdicts
//   node tests/benchmark/semantic-goal/completeness.mjs dataset              the labels and accepted goals of
//        webmeet-dataset/semantic-goal/eval and train (train: judged rows only)
//   --examples N   N examples per gap (default 3);  --json FILE  write the counts as JSON
import {readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {checkComplete, goalCore, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {SG_EVAL, SG_TRAIN} from '../../../lib/dataset-paths.mjs'
import {readCsv} from '../syntax/lib.mjs'
import {finalGoals, readJudged} from './judged-store.mjs'

const args = process.argv.slice(2), named = {}, rest = []
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else rest.push(args[i])
const [mode, ...dirs] = rest
const EXAMPLES = Number(named.examples ?? 3)
const GAPS = ['fragment', 'no-verb', 'no-content', 'missing-doer', 'missing-object', 'dangling-reference', 'undecided-reference']

/** A tally of goals: wires, incomplete wires by gap, goals with an incomplete wire, examples. */
function tally() { return {goals: 0, wires: 0, incompleteWires: 0, incompleteGoals: 0, byGap: Object.fromEntries(GAPS.map(g => [g, 0])), examples: {}} }
function add(t, sop, input) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return null }
  const findings = checkComplete(sop)
  t.goals++; t.wires += wires.length
  const bad = new Set(findings.map(f => f.wire))
  t.incompleteWires += bad.size
  if (bad.size) t.incompleteGoals++
  const perWire = new Map()
  for (const f of findings) {
    const key = f.wire + ' ' + f.gap
    if (perWire.has(key)) continue
    perWire.set(key, f)
    t.byGap[f.gap] = (t.byGap[f.gap] ?? 0) + 1
    const list = t.examples[f.gap] ??= []
    if (list.length < EXAMPLES) list.push({input: input.slice(0, 160), gap: f.gap, wire: wires.find(w => w.id === f.wire) ? lineOf(sop, f.wire) : f.wire, ...(f.key ? {key: f.key} : {})})
  }
  return findings
}
const lineOf = (sop, id) => sop.split('\n').find(l => l.startsWith('@' + id + ' '))?.slice(0, 200)
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '-'
function print(name, t) {
  console.log(`\n## ${name}\n`)
  console.log(`goals ${t.goals}, wires ${t.wires}, incomplete wires ${t.incompleteWires} (${pct(t.incompleteWires, t.wires)}), goals with an incomplete wire ${t.incompleteGoals} (${pct(t.incompleteGoals, t.goals)})`)
  for (const g of GAPS) if (t.byGap[g]) console.log(`  ${g.padEnd(20)} ${String(t.byGap[g]).padStart(5)}  (${pct(t.byGap[g], t.wires)} of wires)`)
  if (t.accepted) console.log(`  judge-accepted goals ${t.accepted.goals}, of them with an incomplete wire ${t.accepted.incompleteGoals} (${pct(t.accepted.incompleteGoals, t.accepted.goals)}); incomplete wires in accepted goals ${t.accepted.incompleteWires}`)
  for (const g of GAPS) for (const e of t.examples[g] ?? []) console.log(`    [${g}] ${JSON.stringify(e.input)}\n        ${e.wire}${e.key && e.gap.startsWith('missing') ? '  (needs ' + e.key + ')' : ''}`)
}

const out = {}
if (mode === 'runs') {
  const records = readJudged({kind: 'goal'})
  for (const dir of dirs) {
    const results = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'))
    const finals = finalGoals(results.rules, records)
    const t = tally(), acc = tally()
    for (const line of readFileSync(join(dir, 'baseline.jsonl'), 'utf8').split('\n').filter(Boolean)) {
      const b = JSON.parse(line), done = new Set()
      for (const sop of b.goals) {
        let core
        try { core = goalCore(sop) } catch { continue }
        if (done.has(core)) continue
        done.add(core)
        add(t, sop, b.input)
        const e = finals.get(JSON.stringify([b.context ?? '', b.input, core]))
        if (e?.final.verdict === 'accepted') add(acc, sop, b.input)
      }
    }
    t.accepted = acc
    print(dir.split('/').at(-1), t)
    out[dir.split('/').at(-1)] = t
  }
} else if (mode === 'files') {
  // Goal outputs with no verdicts (run-baseline.mjs goals): baseline.<tag>.jsonl
  for (const file of dirs) {
    const t = tally()
    for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
      const b = JSON.parse(line)
      for (const sop of new Set(b.goals)) add(t, sop, b.input)
    }
    print(file.split('/').slice(-2).join('/'), t)
    out[file] = t
  }
} else if (mode === 'dataset') {
  const csvFiles = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
  for (const [name, root] of [['eval', SG_EVAL], ['train', SG_TRAIN]]) {
    const labels = tally(), accepted = tally()
    for (const file of csvFiles(root)) {
      const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
      const at = h => header.indexOf(h)
      for (const row of rows) {
        if (name === 'train' && at('accepted_by') >= 0 && !row[at('accepted_by')]?.trim()) continue
        const input = row[at('input')] ?? ''
        let typed = {}
        try { typed = at('typed') >= 0 && row[at('typed')] ? JSON.parse(row[at('typed')]) : {} } catch {}
        header.forEach((h, i) => { if (/^goal\d+$/u.test(h) && row[i]?.trim()) add(labels, typed[h] ?? row[i], input) })
        if (at('accepted_goals') >= 0 && row[at('accepted_goals')]) for (const sop of JSON.parse(row[at('accepted_goals')])) add(accepted, sop, input)
      }
    }
    print(`${name}: goal columns (labels)`, labels)
    if (accepted.goals) print(`${name}: accepted_goals (official runs)`, accepted)
    out[name] = {labels, accepted}
  }
} else {
  console.error('Usage: completeness.mjs runs <run dir>... | files <baseline.jsonl>... | dataset  [--examples N] [--json FILE]'); process.exit(2)
}
if (named.json) writeFileSync(named.json, JSON.stringify(out, null, 1) + '\n')
