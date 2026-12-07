// Syntax files of the judged syntax labels for a semantic-goal run (run-baseline.mjs reads syntax.<reader>.*.jsonl).
//   node tests/benchmark/semantic-goal/gold-syntax.mjs <out-dir> [--fill brainvss]   (brainvss: the default syntax reader; any reader read in <out-dir>)
// For every piece already read by another reader in <out-dir> (syntax.*.jsonl), the label of the same text in
// webmeet-dataset/syntax/train/**.csv (the `sop` cell, any `accepted_by`; text compared with runs of white space made one
// space) is written to <out-dir>/syntax.gold.0.jsonl {text, sop, error, by}; a piece with no label gets sop null and
// error "no gold". With --fill <reader>, a second file syntax.gold<reader>.0.jsonl takes that reader's circuit for the
// pieces with no label (the gold-where-it-exists reading).
import {readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readCsv} from '../syntax/lib.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const out = resolve(files[0])
const root = resolve(new URL('../../../../webmeet-dataset/syntax/train', import.meta.url).pathname)
const norm = t => t.replace(/\s+/gu, ' ').trim()
const gold = new Map()
;(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f)
    if (statSync(p).isDirectory()) { walk(p); continue }
    if (!f.endsWith('.csv')) continue
    const [h, ...rows] = readCsv(readFileSync(p, 'utf8')), ti = h.indexOf('text'), si = h.indexOf('sop'), ai = h.indexOf('accepted_by')
    if (ti < 0 || si < 0) continue
    for (const r of rows) if (r[si]?.trim()) gold.set(norm(r[ti]), {sop: r[si], by: r[ai] ?? null, file: p.slice(root.length + 1)})
  }
})(root)
const read = reader => {
  const m = new Map()
  for (const f of readdirSync(out).filter(f => f.startsWith(`syntax.${reader}.`) && f.endsWith('.jsonl')))
    for (const l of readFileSync(join(out, f), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); m.set(r.text, r) }
  return m
}
const texts = new Set(readdirSync(out).filter(f => /^syntax\.[a-z]+\.\d+\.jsonl$/u.test(f) && !f.startsWith('syntax.gold')).flatMap(f =>
  readFileSync(join(out, f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).text)))
const lines = [...texts].map(text => { const g = gold.get(norm(text)); return g ? {text, sop: g.sop, error: null, by: g.by, file: g.file} : {text, sop: null, error: 'no gold'} })
writeFileSync(join(out, 'syntax.gold.0.jsonl'), lines.map(l => JSON.stringify(l)).join('\n') + '\n')
console.log(`${lines.length} pieces, ${lines.filter(l => l.sop).length} with a judged syntax label`)
if (named.fill) {
  const fill = read(named.fill)
  const filled = lines.map(l => l.sop ? l : {...(fill.get(l.text) ?? {text: l.text, sop: null, error: 'not read'}), by: named.fill})
  writeFileSync(join(out, `syntax.gold${named.fill}.0.jsonl`), filled.map(l => JSON.stringify(l)).join('\n') + '\n')
  console.log(`gold${named.fill}: ${filled.filter(l => l.sop).length} pieces with a circuit`)
}
