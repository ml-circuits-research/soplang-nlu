// Reference cases of the nlu-demo failure reports (read only: /home/salboaie/work/sopworlds/nlu-demo/fails), checked by
// program on the current goal rules, every text read again with brainVSS (CPU). EVALUATION cases: never train on them.
// Each case states what its reviewed meaning asks of the pronoun or pointing word ("that" is the collapse, "he" is
// Max, "they" is John Hurt, not the tentative source title). The SOP_GOAL_* switches apply.
//   node tests/benchmark/semantic-goal/ref-cases.mjs [--demo <nlu-demo dir>] [--json <out>] [--verbose]
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createGoalSession} from '../../../lib/goal-session.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'

const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null }
const DEMO = arg('--demo') ?? '/home/salboaie/work/sopworlds/nlu-demo'
const json = f => JSON.parse(readFileSync(join(DEMO, 'fails', f), 'utf8'))
const has = re => sops => re.test(sops.join('\n'))
const not = re => sops => !re.test(sops.join('\n'))
const all = (...fs) => sops => fs.every(f => f(sops))

const cases = []
const disc = json('discourse-reference-and-scope.json')
const discChecks = {
  event: ['"that" is the collapse said before, not an assistant reply', all(has(/concept="collapse"/u), not(/concept="reply"/u))],
  'answer-ref': ['"he" is the borrower Max', has(/concept="return"[^\n]*agent="Max"/u)],
  'latter-item': ['"he" is the borrower Theo', has(/concept="return"[^\n]*agent="Theo"/u)],
  'former-item': ['"he" is the borrower Theo', has(/concept="return"[^\n]*agent="Theo"/u)],
  ambiguous: ['"she" is a person of the text (Mira or Lena)', has(/concept="go"[^\n]*agent="(?:Mira|Lena)"/u)],
}
for (const c of disc.cases) if (discChecks[c.id]) cases.push({id: 'discourse-' + c.id, context: c.context, input: c.input, check: discChecks[c.id]})
const inh = json('inherited-scope-and-tentative-source.json')
const inhChecks = {
  164390: ['"they" is John Hurt the user asked about, not the source title; no "school" taken over', all(has(/name="John" name="Hurt"/u), not(/Mississippi/u), not(/location="school"/u))],
  239672: ['"they" is Lucius Cornelius Sulla, not the source title; no "school" taken over', all(has(/name="Lucius"/u), not(/location="school"/u))],
}
for (const c of inh.cases) if (inhChecks[c.id]) cases.push({id: 'tentative-' + c.id, context: c.context, input: c.input, check: inhChecks[c.id]})
const conv = json('convquestions-role-loss.json')
const convChecks = {
  7707: ['"It" is FIFA', has(/concept="operate"[^\n]*agent="FIFA"/u)],
  7930: ['"he" is a person (the maker, outside the text), not the series', all(not(/agent="(?:The )?Simpsons"/u), not(/concept="show"/u))],
}
for (const c of conv.cases) if (convChecks[c.dialogueId]) cases.push({id: 'convq-' + c.dialogueId,
  context: c.precedingDialogue.flatMap(p => [{role: 'request', text: p.question}, {role: 'response', text: p.answer}]), input: c.question, check: convChecks[c.dialogueId]})
const zen = json('contextual-relation-loss.json')
cases.push({id: 'coqa-zen', context: zen.history, input: zen.text, check: ['"it" is Zen, and the school relation stays', has(/concept="school"[^\n]*"Zen"|"Zen"[^\n]*concept="school"/u)]})

const {createReader} = await import('../../../lib/index.mjs')
const {brainvss} = await import('../../../strategies/brainvss/index.mjs')
const reader = await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 300000})
const results = []
for (const c of cases) {
  const session = await createGoalSession({strategy: goalRules, reader})
  let sops = [], error = null
  try {
    for (const m of c.context) await session.send({role: m.role, text: m.text})
    const r = await session.send({role: 'request', text: c.input}); sops = r.goals.map(g => g.sop); error = r.error ?? null
  } catch (e) { error = 'crash: ' + e.message }
  const refs = session.memory.decisions.filter(d => d.kind === 'reference' && session.memory.parts[d.part]?.turn === Math.max(...session.memory.parts.map(p => p.turn ?? 0)))
    .map(d => d.word + ' -> ' + (d.chosen ?? (d.outside ? 'outside' : 'none')))
  results.push({id: c.id, want: c.check[0], pass: c.check[1](sops), refs, goals: sops, error})
}
await reader.close?.()
console.log(`ref-cases: ${results.filter(r => r.pass).length} / ${results.length} pass (live brainVSS)`)
for (const r of results) {
  console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id}: ${r.want}; bound ${r.refs.join(', ') || '-'}${r.error ? ' error: ' + r.error : ''}`)
  if (process.argv.includes('--verbose')) console.log('  ' + r.goals.join('\n\n').replace(/\n/gu, '\n  '))
}
if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify(results, null, 1))
process.exit(0)
