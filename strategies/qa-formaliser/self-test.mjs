// Assembles every worked example (examples.mjs) into a circuit and checks it with validateSyntax: the examples shown
// to the model must themselves give valid circuits with no problem left.  node strategies/qa-formaliser/self-test.mjs [--show]
import {EXAMPLES} from './examples.mjs'
import {exampleAnalysis, assemble, prompt} from './core.mjs'
let bad = 0
for (const e of EXAMPLES) {
  const r = assemble(exampleAnalysis(e))
  if (!r.valid || r.problems.length) { bad++; console.log('FAIL', e.text, JSON.stringify(r.findings), JSON.stringify(r.problems)) }
  if (process.argv.includes('--show') || !r.valid) console.log(`# ${e.text}\n${r.sop}\n`)
}
if (process.argv.includes('--prompts')) for (const s of ['clauses', 'nps', 'coords', 'ties']) console.log(`===== ${s} (${prompt(s, []).length} chars)\n` + prompt(s, []))
console.log(bad ? `${bad} examples fail` : `all ${EXAMPLES.length} examples assemble to valid circuits`)
process.exit(bad ? 1 : 0)
