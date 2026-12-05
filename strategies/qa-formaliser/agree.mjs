// Agreement between engines on each question, from probe.mjs reports of the same rows (every question with the label's
// earlier answers as input, so all engines answer the same item): where all engines give the same answer, how often
// does it equal the label; how many items get such agreement; and how a majority vote scores.
//   node strategies/qa-formaliser/agree.mjs <probe-a.json> <probe-b.json> [<probe-c.json>...]
import {readFileSync} from 'node:fs'
const reports = process.argv.slice(2).map(f => JSON.parse(readFileSync(f, 'utf8')))
const names = reports.map(r => r.model.replace(/^(vibe|agy|kiro|local):/u, ''))
console.log(`engines: ${names.join(', ')}\n`)
console.log('| question | items | all agree | right when all agree | right when they differ (first engine) | majority vote right | ' + names.map(n => n + ' right').join(' | ') + ' |')
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ' + names.map(() => '---:').join(' | ') + ' |')
for (const stage of ['clauses', 'nps', 'coords', 'ties']) {
  if (!reports.every(r => r.stages[stage]?.answers)) continue
  // the label's items (kind !== extra) answered by every engine
  const maps = reports.map(r => new Map(r.stages[stage].answers.filter(a => a.kind !== 'extra').map(a => [a.id + '\0' + a.item, a])))
  const keys = [...maps[0].keys()].filter(k => maps.every(m => m.has(k)))
  let agree = 0, agreeRight = 0, differ = 0, differRight = 0, voteRight = 0
  const each = names.map(() => 0)
  for (const k of keys) {
    const got = maps.map(m => m.get(k).got), want = maps[0].get(k).want
    got.forEach((g, i) => { if (g === want) each[i]++ })
    const counts = new Map(); for (const g of got) counts.set(g, (counts.get(g) ?? 0) + 1)
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1] || got.indexOf(a[0]) - got.indexOf(b[0]))[0][0]
    if (best === want) voteRight++
    if (counts.size === 1) { agree++; if (got[0] === want) agreeRight++ } else { differ++; if (got[0] === want) differRight++ }
  }
  const pct = (a, b) => b ? `${a}/${b} (${(100 * a / b).toFixed(1)}%)` : '-'
  console.log(`| ${stage} | ${keys.length} | ${pct(agree, keys.length)} | ${pct(agreeRight, agree)} | ${pct(differRight, differ)} | ${pct(voteRight, keys.length)} | ${each.map(e => pct(e, keys.length)).join(' | ')} |`)
}
