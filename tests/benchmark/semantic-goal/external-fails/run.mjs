// The external-fails regression suite (cases.jsonl, built by build-cases.mjs from the nlu-demo failure reports and by
// add-goal-to-tool-cases.mjs from the reader failures recorded in goal-to-tool):
// every case is read by the current goal rules and checked by program (checks.mjs; no LLM).
//   node tests/benchmark/semantic-goal/external-fails/run.mjs [--live] [--verbose] [--json <out>] [--only <id-substring>]
// By default each text is read from the syntax captured in nlu-demo (the reader that made it: brainVSS or rVSS), so
// only the semantic-goal step is tested; --live reads every text again with brainVSS (CPU). The SOP_GOAL_* switches
// apply. A case passes when all its checks pass; "open" cases (a limit and no proposed circuit) are counted apart and
// never dropped; "controls" are reported cases nlu-demo read right, which must stay right. Evaluation cases: never train on them.
import {writeFileSync} from 'node:fs'
import {capturedReader, loadCases, readCase} from './read-case.mjs'
import {evaluate} from './checks.mjs'
import {evaluateSyntax} from './syntax-checks.mjs'
import {checkForm} from '../../../../lib/semantic-goal.mjs'

const flag = name => process.argv.includes(name)
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null }
const cases = loadCases().filter(c => !arg('--only') || c.id.includes(arg('--only')))

let live = null, liveSyntax = null
if (flag('--live')) {
  const {createReader} = await import('../../../../lib/index.mjs')
  const {brainvss} = await import('../../../../strategies/brainvss/index.mjs')
  live = await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 300000})
  // the syntax checks read the input again too
  liveSyntax = async text => (await live.propose(text)).candidates?.[0]?.sop ?? null
}

const results = []
for (const c of cases) {
  const {goals: sops, error} = await readCase(c, live ?? capturedReader(c))
  const checks = evaluate(c.checks, sops)
  // status (fail-proposal/semantic-goal.md): no goal at all; a malformed circuit (the checker rejects it); a well-formed
  // circuit that misses a key fact of the reviewed meaning; or pass
  const malformed = sops.some(sop => checkForm(sop).length)
  const status = !sops.length ? 'no-goal' : malformed ? 'malformed' : checks.every(x => x.ok) ? 'pass' : 'wrong'
  const syntaxChecks = c.syntaxChecks?.length ? evaluateSyntax(c.syntaxChecks, liveSyntax ? await liveSyntax(c.input) : c.syntax) : []
  results.push({id: c.id, repo: c.source?.repo ?? 'nlu-demo', classes: c.classes, contrast: !!c.contrast, control: !!c.control, open: c.open, status, pass: status === 'pass', checks, syntaxChecks, goals: sops, error})
}
await live?.close()

const classes = [...new Set(results.flatMap(r => r.classes))]
const tally = rs => ['pass', 'wrong', 'malformed', 'no-goal'].map(s => rs.filter(r => r.status === s).length)
console.log(`external-fails (${live ? 'live brainVSS' : 'captured syntax'}): ${results.length} cases`)
console.log('group                      cases   pass  wrong  malformed  no-goal')
const rep = repo => results.filter(r => !r.contrast && r.repo === repo)
for (const [name, rs] of ['nlu-demo', 'goal-to-tool'].flatMap(repo => [[`reported (${repo})`, rep(repo)], ['  of which open', rep(repo).filter(r => r.open)], ['  of which controls', rep(repo).filter(r => r.control)]]).concat([['contrast sets (authored)', results.filter(r => r.contrast)]]))
  console.log(`${name.padEnd(26)} ${String(rs.length).padStart(5)} ${tally(rs).map((n, i) => String(n).padStart([6, 7, 11, 9][i])).join('')}`)
console.log('\nclass       reported pass/cases   contrast pass/cases')
for (const k of classes) {
  const rep = results.filter(r => r.classes.includes(k) && !r.contrast), con = results.filter(r => r.classes.includes(k) && r.contrast)
  console.log(`${k.padEnd(11)} ${String(rep.filter(r => r.pass).length).padStart(8)} / ${String(rep.length).padEnd(10)} ${String(con.filter(r => r.pass).length).padStart(8)} / ${con.length}`)
}
const syn = results.filter(r => r.syntaxChecks.length)
console.log(`\nsyntax checks: ${syn.flatMap(r => r.syntaxChecks).filter(x => x.ok).length} / ${syn.flatMap(r => r.syntaxChecks).length} pass on ${syn.length} cases`)
for (const r of syn) for (const x of r.syntaxChecks) if (!x.ok) console.log(`  syntax FAIL ${r.id}: ${x.check} (${x.why})`)
for (const r of results) {
  if (r.pass && !flag('--verbose')) continue
  console.log(`\n${r.pass ? 'PASS' : 'FAIL'} [${r.status}] ${r.id} [${r.classes.join(',')}]${r.open ? ' (open)' : ''}${r.error ? ' error: ' + r.error : ''}`)
  for (const x of r.checks) if (!x.ok || flag('--verbose')) console.log(`  ${x.ok ? 'ok  ' : 'FAIL'} ${x.check}  (${x.why})`)
  if (flag('--verbose') || !r.pass) console.log('  ' + (r.goals.join('\n\n') || '(no goal)').replace(/\n/gu, '\n  '))
}
if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify(results, null, 1))
process.exit(0)
