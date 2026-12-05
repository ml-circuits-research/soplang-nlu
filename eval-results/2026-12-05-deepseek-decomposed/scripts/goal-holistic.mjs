// The plain holistic semantic-goal judge (prompt of tests/benchmark/semantic-goal/judge.mjs) on the 60-row set, with
// the rules pinned at commit 0e8c08d (the rules Codex judged p60-codex-new.jsonl under), for any vibe:/agy:/kiro: model.
//   node scripts/goal-holistic.mjs <model> [rows per call = 8] [effort = low]
import {writeFileSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {here, ask} from './lib.mjs'
import {prompt} from '../../../tests/benchmark/semantic-goal/judge.mjs'
import {goalRows} from './goal-handheld.mjs'
const [model = 'agy:gemini-4-hydrogen-low', per = '8', effort = 'low'] = process.argv.slice(2)
const method = `goal-holistic-${model.replace(/:/gu, '-')}${effort === 'low' ? '' : '-' + effort}`
const show = f => spawnSync('git', ['show', `0e8c08d:${f}`], {cwd: join(here, '../..'), encoding: 'utf8'}).stdout
const form = show('docs/semantic-goal/form.md')
const settled = form.includes('## Settled cases') ? '\n' + form.slice(form.indexOf('## Settled cases'), form.indexOf('## Questions')).trim() + '\n' : ''
const rules = show('tests/benchmark/semantic-goal/judge-rules.md') + settled
const results = {}
for (const r of goalRows) results[r.n] = {flags: [], goalFlags: r.goals.map(() => 0), missing: 1, asked: 1}
const batches = []
for (const r of goalRows) {
  const chars = r.context.length + r.input.length + r.goals.join('\n').length, last = batches.at(-1)
  if (last && last.rows.length < Number(per) && last.chars + chars < 40000) { last.rows.push(r); last.chars += chars } else batches.push({rows: [r], chars})
}
for (const [k, {rows}] of batches.entries()) {
  const batch = rows.map((r, i) => ({...r, n: i + 1}))
  const answer = await ask(method, `batch-${k + 1}`, prompt(rules, batch), {effort, model})
  const seen = new Map()
  for (const line of answer.split('\n')) {
    const [n, g, verdict, a, b] = line.trim().split('\t'); const r = rows[Number(n) - 1]; if (!r) continue
    const e = seen.get(r) ?? {row: null, goals: new Map()}; seen.set(r, e)
    if (g === 'ROW') e.row = verdict; else if (verdict === 'A' || verdict === 'R') e.goals.set(Number(g) - 1, {verdict, why: `${a ?? ''} ${b ?? ''}`.trim()})
  }
  for (const [r, e] of seen) {
    if (!e.row || e.goals.size !== r.goals.length) continue
    results[r.n].missing = 0
    for (const [i, v] of e.goals) if (v.verdict === 'R') { results[r.n].goalFlags[i]++; results[r.n].flags.push({item: 'goal ' + (i + 1), why: v.why}) }
    if (e.row === 'R') results[r.n].flags.push({item: 'ROW', why: 'row incomplete'})
  }
}
mkdirSync(join(here, 'results'), {recursive: true})
writeFileSync(join(here, 'results', method + '.json'), JSON.stringify(results, null, 1))
console.log(method, 'rows unanswered', Object.values(results).filter(x => x.missing).length, 'rows incomplete', Object.values(results).filter(x => x.flags.length).length)
