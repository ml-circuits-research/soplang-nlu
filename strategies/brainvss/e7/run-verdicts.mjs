// brainVSS E7: the verdicts of a benchmark run's judging (packet-*.jsonl + verdicts-*.jsonl: L8 accepted, else rejected),
// keyed by message and core, for compare.py --judged; mid from the set's inputs file (by text).
//   node strategies/brainvss/e7/run-verdicts.mjs <run judging dir> <inputs.jsonl> <out.jsonl>
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const [dir, inFile, outFile] = process.argv.slice(2)
const jl = f => readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l))
const mid = new Map(jl(inFile).map(o => [o.text, o.mid]))
const out = new Map(); const count = {}
for (const name of readdirSync(dir).filter(f => /^packet-\d+\.jsonl$/u.test(f))) {
  const v = new Map(jl(join(dir, name.replace('packet', 'verdicts'))).map(o => [o.n, o]))
  for (const p of jl(join(dir, name))) {
    const g = v.get(p.n); if (!g || !mid.has(p.text)) continue
    const core = normalForm(p.text, p.sop)?.core; if (!core) continue
    const verdict = g.grade === 'L8' ? 'accepted' : 'rejected'
    out.set(mid.get(p.text) + '\0' + core, {mid: mid.get(p.text), core, verdict}); count[verdict] = (count[verdict] ?? 0) + 1
  }
}
writeFileSync(outFile, [...out.values()].map(o => JSON.stringify(o)).join('\n') + '\n')
console.log(JSON.stringify({...count, distinct: out.size}))
