// The spaCy writer (this checkout) over recorded parses of a set; exact match of each circuit's core with a label
// variant (as tests/benchmark/syntax/lib.mjs compares cores). No parser is run.
//   node measure.mjs <set.jsonl {text, labels}> <run.jsonl {text, parse}> <out.jsonl> [--before <earlier out.jsonl>] [--code <tree>]
// --code: a copy of another commit's code (git archive <commit> lib strategies tests | tar -x -C <tree>) to write with.
// With --before: the messages that became a label (fixed), stopped being one (broken), and changed otherwise.
import {readFileSync, writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const codeAt = process.argv.indexOf('--code')
const root = codeAt > 0 ? resolve(process.argv[codeAt + 1]) : resolve(new URL('../..', import.meta.url).pathname)
const {normalForm} = await import(pathToFileURL(resolve(root, 'tests/benchmark/syntax/lib.mjs')).href)
const {unpackParse} = await import(pathToFileURL(resolve(root, 'strategies/rvss/data/run-spacy.mjs')).href)
const {beamCircuit} = await import(pathToFileURL(resolve(root, 'strategies/spacy-beam/index.mjs')).href)
const {validateSyntax} = await import(pathToFileURL(resolve(root, 'lib/syntax.mjs')).href)
const [setFile, runFile, outFile] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !['--before', '--code'].includes(all[i - 1]))
const beforeAt = process.argv.indexOf('--before'), beforeFile = beforeAt > 0 ? process.argv[beforeAt + 1] : null
const jsonl = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
const parses = new Map(jsonl(runFile).filter(r => r.parse).map(r => [r.text, r.parse]))
const core = (text, sop) => sop ? normalForm(text, sop)?.core ?? null : null
const rows = []
for (const m of jsonl(setFile)) {
  const labels = m.labels ?? []
  const p = parses.get(m.text)
  let sop = null
  if (p) try { const r = beamCircuit(m.text, ...Object.values(unpackParse(p))); if (validateSyntax(m.text, r.sop).valid) sop = r.sop } catch {}
  const c = core(m.text, sop)
  rows.push({text: m.text, corpus: m.corpus ?? null, sop, core: c, match: Boolean(c) && labels.some(l => core(m.text, l) === c)})
}
writeFileSync(outFile, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
const n = rows.length, exact = rows.filter(r => r.match).length
const per = {}
for (const r of rows) { const k = r.corpus ?? '-'; per[k] ??= [0, 0]; per[k][0]++; if (r.match) per[k][1]++ }
console.log(JSON.stringify({messages: n, exact, share: +(exact / n).toFixed(4), noCircuit: rows.filter(r => !r.core).length, perCorpus: per}))
if (beforeFile) {
  const before = new Map(jsonl(beforeFile).map(r => [r.text, r]))
  const fixed = [], broken = [], changed = []
  for (const r of rows) {
    const b = before.get(r.text)
    if (!b || b.core === r.core) continue
    if (r.match && !b.match) fixed.push(r.text); else if (!r.match && b.match) broken.push(r.text); else changed.push(r.text)
  }
  console.log(JSON.stringify({fixed: fixed.length, broken: broken.length, changedOtherwise: changed.length}))
  for (const [name, list] of [['FIXED', fixed], ['BROKEN', broken], ['CHANGED', changed]]) for (const t of list) console.log(name + '\t' + t)
}
