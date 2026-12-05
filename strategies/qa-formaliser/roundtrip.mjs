// Checks that the analysis read back from an accepted circuit (fromCircuit) assembles to the same core: what the
// questions can express. node strategies/qa-formaliser/roundtrip.mjs <rows.jsonl>... [--show]
import {fromCircuit, assemble} from './core.mjs'
import {readJsonl, matches} from './lib.mjs'
import {normalForm} from '../../tests/benchmark/syntax/lib.mjs'
let n = 0, none = 0, same = 0
for (const file of process.argv.slice(2).filter(a => !a.startsWith('--'))) for (const r of readJsonl(file)) {
  n++
  const a = fromCircuit(r.text, r.sop)
  if (!a) { none++; continue }
  const res = assemble(a)
  if (matches({text: r.text, sop: r.sop}, res.sop)) { same++; continue }
  if (process.argv.includes('--show')) {
    const lab = normalForm(r.text, r.sop.replace(/ attachment=ambiguous/gu, ''))?.sop.split('\n') ?? [], mine = res.sop ? normalForm(r.text, res.sop).sop.split('\n') : []
    console.log('=== ' + r.text); for (const l of lab) if (!mine.includes(l)) console.log('- ' + l); for (const l of mine) if (!lab.includes(l)) console.log('+ ' + l)
    if (res.problems.length) console.log('  ' + JSON.stringify(res.problems))
  }
}
console.log({rows: n, notExpressible: none, sameCore: same})
