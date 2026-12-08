// Read texts with brainVSS (live, CPU) and print the goals of the rules: a quick look at what a rule change does.
//   node tests/benchmark/semantic-goal/probe-rules.mjs "text one" "text two" ...
// The environment switches of strategies/goal-rules apply (SOP_GOAL_*).
import {createReader} from '../../../lib/index.mjs'
import {createGoalSession} from '../../../lib/goal-session.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'
import {brainvss} from '../../../strategies/brainvss/index.mjs'

const reader = await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 300000})
for (const text of process.argv.slice(2)) {
  const session = await createGoalSession({strategy: goalRules, reader})
  const {goals, error} = await session.send({role: 'request', text})
  console.log('## ' + text + (error ? '  [' + error + ']' : ''))
  for (const g of goals) console.log(g.sop + '\n')
  await session.close()
}
await reader.close()
process.exit(0)
