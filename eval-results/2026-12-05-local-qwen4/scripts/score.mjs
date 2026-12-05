// Copied unchanged from eval-results/2026-12-05-deepseek-decomposed/scripts (2026-12-05).
// Agreement with Codex of each result file, and of unions of them.
//   node scripts/score.mjs <set> <method> [<method> ...]       (each method alone, then their union)
//   node scripts/score.mjs <set> <method> --show                (print the flags next to the Codex notes)
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {here, loadJsonl, score, ok} from './lib.mjs'
const [set, ...rest] = process.argv.slice(2), show = rest.includes('--show'), methods = rest.filter(m => m !== '--show')
const rows = loadJsonl(join(here, `calib-${set}.jsonl`))
const res = Object.fromEntries(methods.map(m => [m, JSON.parse(readFileSync(join(here, 'results', m + '.json'), 'utf8'))]))
const rejected = m => new Set(rows.filter(r => res[m][r.n]?.flags.length).map(r => r.n))
const line = (name, set) => { const s = score(rows, set); console.log(`${name.padEnd(48)} catches ${s.caught}/${s.codexBad}  false rejects ${s.falseRej}/${s.codexOk}  agreement ${s.agree}/${s.of}`) }
for (const m of methods) line(m, rejected(m))
if (methods.length > 1) line('union', new Set(methods.flatMap(m => [...rejected(m)])))
if (show) for (const r of rows) {
  const f = methods.flatMap(m => res[m][r.n]?.flags ?? [])
  if (!f.length && ok(r.codex_grade)) continue
  console.log(`\n#${r.n} codex ${r.codex_grade} ${ok(r.codex_grade) ? '' : '| ' + r.codex_note}`)
  for (const x of f) console.log(`   flag ${x.item}: ${x.why}`)
}
