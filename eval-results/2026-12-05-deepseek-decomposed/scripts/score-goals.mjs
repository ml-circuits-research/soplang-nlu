// Row (and goal) agreement with Codex on the 60-row semantic-goal set, per method and for their union.
// A row is complete for a method when no item of the row is flagged. --with-checklist adds the seven-check judge at
// high effort (judges-60/p60-chk-high.jsonl) to the union.
//   node scripts/score-goals.mjs <method> [<method> ...] [--with-checklist] [--show]
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {here, loadJsonl} from './lib.mjs'
import {goalRows} from './goal-handheld.mjs'
const args = process.argv.slice(2), methods = args.filter(a => !a.startsWith('--'))
const src = join(here, '../2026-12-04-semantic-goal-rules-and-deepseek/judges-60')
const codex = loadJsonl(join(src, 'p60-codex-new.jsonl'))
const codexRow = new Map(codex.filter(x => x.kind === 'row').map(x => [x.input, x.verdict === 'complete']))
const codexGoal = new Map(codex.filter(x => x.kind === 'goal').map(x => [x.input + '\0' + x.goal, x.verdict === 'accept']))
const chk = loadJsonl(join(src, 'p60-chk-high.jsonl'))
const chkRow = new Map(chk.filter(x => x.kind === 'row').map(x => [x.input, x.verdict === 'complete']))
const chkGoal = new Map(chk.filter(x => x.kind === 'goal').map(x => [x.input + '\0' + x.goal, x.verdict === 'accept']))
const res = Object.fromEntries(methods.map(m => [m, JSON.parse(readFileSync(join(here, 'results', m + '.json'), 'utf8'))]))
function report(name, rowOk, goalOk) {
  let agree = 0, called = 0, calledAgree = 0, codexInc = 0, caught = 0, falseRej = 0, ga = 0, gn = 0, gCaught = 0, gBad = 0, gFalse = 0
  for (const r of goalRows) {
    const c = codexRow.get(r.input), m = rowOk(r)
    if (c === undefined || m === undefined) continue
    if (c === m) agree++
    if (m) { called++; if (c) calledAgree++ }
    if (!c) { codexInc++; if (!m) caught++ } else if (!m) falseRej++
    if (goalOk) r.goals.forEach((g, k) => { const cg = codexGoal.get(r.input + '\0' + g); if (cg === undefined) return; const mg = goalOk(r, k); gn++; if (cg === mg) ga++; if (!cg) { gBad++; if (!mg) gCaught++ } else if (!mg) gFalse++ })
  }
  console.log(`${name.padEnd(44)} rows agree ${agree}/60 | catches ${caught}/${codexInc} incomplete rows, false rejects ${falseRej}/${60 - codexInc} | called complete ${called} (Codex agrees ${calledAgree})${goalOk ? ` | goals agree ${ga}/${gn}, catches ${gCaught}/${gBad}, false ${gFalse}` : ''}`)
}
const goalLevel = m => !m.startsWith('goal-lost')
for (const m of methods) report(m, r => res[m][r.n].asked && res[m][r.n].missing === res[m][r.n].asked ? undefined : !res[m][r.n].flags.length, goalLevel(m) ? (r, k) => !res[m][r.n].goalFlags[k] : null)
if (methods.length > 1) report('union', r => methods.every(m => !res[m][r.n].flags.length))
report('checklist high (2026-12-04)', r => chkRow.get(r.input), (r, k) => chkGoal.get(r.input + '\0' + r.goals[k]))
if (args.includes('--with-checklist')) report('union + checklist high', r => methods.every(m => !res[m][r.n].flags.length) && chkRow.get(r.input))
if (args.includes('--show')) for (const r of goalRows) {
  const f = methods.flatMap(m => res[m][r.n].flags.map(x => `${m}: ${x.line} -> ${x.why}`))
  const bad = codex.filter(x => x.kind === 'goal' && x.input === r.input && x.verdict === 'reject').map(x => `${x.cause}: ${x.why}`)
  if (f.length || bad.length) console.log(`\n#${r.n} codex ${codexRow.get(r.input) ? 'complete' : 'incomplete'} | ${r.input.slice(0, 90)}\n  codex: ${[...new Set(bad)].join(' || ')}\n  ${f.join('\n  ')}`)
}
