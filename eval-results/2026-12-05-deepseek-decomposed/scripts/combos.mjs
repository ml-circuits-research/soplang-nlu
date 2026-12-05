// Every union of a list of result files, and the Pareto front of (catches of Codex rejections, false rejections).
//   node scripts/combos.mjs <set> <method> [<method> ...]
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {here, loadJsonl, score} from './lib.mjs'
const [set, ...methods] = process.argv.slice(2)
const rows = loadJsonl(join(here, `calib-${set}.jsonl`))
const rej = methods.map(m => { const r = JSON.parse(readFileSync(join(here, 'results', m + '.json'), 'utf8')); return new Set(rows.filter(x => r[x.n]?.flags.length).map(x => x.n)) })
const all = []
for (let mask = 1; mask < 1 << methods.length; mask++) {
  const u = new Set(); methods.forEach((m, i) => { if (mask & (1 << i)) for (const n of rej[i]) u.add(n) })
  all.push({mask, ...score(rows, u)})
}
const front = all.filter(a => !all.some(b => b.caught >= a.caught && b.falseRej <= a.falseRej && (b.caught > a.caught || b.falseRej < a.falseRej)))
const seen = new Set()
for (const a of front.sort((x, y) => x.falseRej - y.falseRej || y.caught - x.caught)) {
  const key = a.caught + '/' + a.falseRej; if (seen.has(key)) continue; seen.add(key)
  console.log(`catches ${a.caught}/${a.codexBad} false ${a.falseRej}/${a.codexOk} agree ${a.agree}: ${methods.filter((m, i) => a.mask & (1 << i)).join(' + ')}`)
}
