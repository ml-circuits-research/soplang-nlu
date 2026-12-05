// Two judges must agree: a row is rejected for a question only when both models flag it; then the union over questions.
//   node scripts/both-judges.mjs <set> <suffix of judge 2, e.g. -agy-gemini-4-hydrogen-low> <question> [...]   (hand-held questions)
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {here, loadJsonl, score} from './lib.mjs'
const [set, suffix, ...qs] = process.argv.slice(2)
const rows = loadJsonl(join(here, `calib-${set}.jsonl`))
const load = m => JSON.parse(readFileSync(join(here, 'results', m + '.json'), 'utf8'))
const rej = new Set()
for (const q of qs) {
  const a = load(`hh-${q}-${set}`), b = load(`hh-${q}-${set}${suffix}`)
  const both = rows.filter(r => a[r.n]?.flags.length && b[r.n]?.flags.length).map(r => r.n)
  const s = score(rows, new Set(both)); console.log(`${q.padEnd(10)} both flag: catches ${s.caught}/${s.codexBad} false ${s.falseRej}/${s.codexOk}`)
  both.forEach(n => rej.add(n))
}
const s = score(rows, rej); console.log(`union of agreed flags: catches ${s.caught}/${s.codexBad} false ${s.falseRej}/${s.codexOk} agreement ${s.agree}/${s.of}`)
