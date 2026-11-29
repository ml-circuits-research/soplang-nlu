import {readFileSync, writeFileSync} from 'node:fs'
import {derive} from '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/hierarchy-checks/v2/oracle2.mjs'
const [inp, gold, outD, outO] = process.argv.slice(2)
const area = {}
for (const l of readFileSync(gold, 'utf8').split('\n')) if (l) { const o = JSON.parse(l); area[o.text] = o.area }
const D = [], O = []; let ok = 0, fail = 0
for (const l of readFileSync(inp, 'utf8').split('\n')) {
  if (!l) continue; const o = JSON.parse(l); if (!(o.text in area)) continue
  let moves = null
  try { moves = derive(o.text, o.sop, {late: true}).moves; ok++ } catch (e) { fail++ }
  D.push(JSON.stringify({text: o.text, moves})); O.push(JSON.stringify({text: o.text, area: area[o.text]}))
}
writeFileSync(outD, D.join('\n') + '\n'); writeFileSync(outO, O.join('\n') + '\n')
console.log({ok, fail})
