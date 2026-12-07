// Coverage of the links answers per folder of webmeet-dataset syntactic/: rows with linking words, rows answered
// (a complete answer for the row's text and circuit), and the role distribution per engine.
//   node strategies/links-column/coverage.mjs [<folder under syntactic/>...]   (default: the real-text folders)
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs'
import {join} from 'node:path'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {rowKey, ANSWERS_FILE} from './core.mjs'
const base = join(import.meta.dirname, '../../../webmeet-dataset/syntax/train')
const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['general/real-segments', 'general/real-text-qa', 'general/real-segments-pieces', 'general/long-texts', 'general/real-word-variants', 'general/real-turns-pending']
const answers = new Map()
for (const l of readFileSync(ANSWERS_FILE, 'utf8').split('\n')) if (l) { const a = JSON.parse(l); answers.set(a.key, a) }
const files = d => { const p = join(base, d); if (!existsSync(p)) return []; return statSync(p).isDirectory() ? readdirSync(p).sort().flatMap(f => files(join(d, f))) : p.endsWith('.csv') ? [p] : [] }
console.log('| Folder | Rows with linking words | Answered | DeepSeek | Qwen |\n| --- | ---: | ---: | ---: | ---: |')
const roles = {}
for (const d of dirs) {
  let n = 0, done = 0; const by = {}
  for (const f of files(d)) { const [h, ...b] = readCsv(readFileSync(f, 'utf8')); const ti = h.indexOf('text'), si = h.indexOf('sop')
    for (const r of b) { if (!/ (marker|conjunction)=/u.test(r[si] ?? '')) continue; n++
      const a = answers.get(rowKey(r[ti], r[si])); if (!a) continue; done++; const e = a.model.startsWith('vibe') ? 'DeepSeek' : 'Qwen'; by[e] = (by[e] ?? 0) + 1
      for (const v of Object.values(a.links)) { const role = v.split(/[:+]/u)[0]; (roles[e] ??= {})[role] = (roles[e][role] ?? 0) + 1 } } }
  console.log(`| ${d} | ${n.toLocaleString('en')} | ${done.toLocaleString('en')} | ${(by.DeepSeek ?? 0).toLocaleString('en')} | ${(by.Qwen ?? 0).toLocaleString('en')} |`)
}
for (const [e, o] of Object.entries(roles)) { const t = Object.values(o).reduce((s, x) => s + x, 0)
  console.log(`\n${e} (${t.toLocaleString('en')} linking words): ` + Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / t).toFixed(1)}%`).join(', ')) }
