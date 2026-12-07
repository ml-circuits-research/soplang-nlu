// The short table of a measuring step (measure-step.sh): per tag, wires plausible, references right and references
// right by where they point (the judge's blind answer), from <out-dir>/report.json of loss-report.mjs.
//   node tests/benchmark/semantic-goal/step-summary.mjs <out-dir> <tags comma-separated>
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const [out, tags] = process.argv.slice(2)
const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'))
const where = ['same sentence', 'other sentence, same turn', 'earlier turn', 'outside the text']
console.log(['tag', 'goals', 'wires ok', 'refs right', ...where, 'long', 'medium', 'context'].join('\t'))
for (const tag of tags.split(',')) {
  const a = report.all[tag], r = report.refs[tag]
  if (!a) continue
  const k = a.byKind
  console.log([tag, a.goals, `${a.wiresOk}/${a.wiresJudged} ${a.wireOkPct}%`, `${r.right}/${r.judged} ${r.rightPct}%`,
    ...where.map(w => r.byWhere[w] ? `${r.byWhere[w].right}/${r.byWhere[w].n}` : '-'),
    ...['long', 'medium', 'context'].map(x => k[x] ? `${k[x].okPct}%` : '-')].join('\t'))
}
