// brainVSS n-best decode -> official reader output with 1-3 readings per message (the owner's "few readings" rule).
//   node nbest-readings.mjs <nbest-decoded.jsonl> <out.jsonl> [--delta 1] [--max 3] [--greedy <greedy-outputs.jsonl>]
// A message gets every distinct valid circuit of its n-best whose log-score is within delta of the best (as readings.mjs).
// With --greedy, the greedy reading comes first and the beam adds the others within delta (at most max in all).
import {writeFileSync, readFileSync} from 'node:fs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readJsonl, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {replay} = await import(root + 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs')
const {validateSyntax} = await import(root + 'lib/syntax.mjs')
const args = process.argv.slice(2), [inFile, outFile] = args
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d }
const delta = +opt('--delta', 1), maxR = +opt('--max', 3), greedyFile = opt('--greedy', null)
const greedy = greedyFile ? new Map(readJsonl(greedyFile).map(o => [o.text, o])) : null
const core = (text, sop) => { try { return normalForm(text, sop)?.core ?? null } catch { return null } }
const out = [], hist = [0, 0, 0, 0]
for (const o of readJsonl(inFile)) {
  const nb = (o.nbest ?? (o.moves ? [{moves: o.moves, logp: o.logp}] : [])).map(r => {
    try { const sop = replay(o.text, r.moves); return validateSyntax(o.text, sop).valid ? {sop, core: core(o.text, sop), logp: r.logp} : null } catch { return null }
  }).filter(r => r && r.core).sort((a, b) => b.logp - a.logp)
  const picked = [], cores = []
  const g = greedy?.get(o.text)
  if (g?.sop) { const c = core(o.text, g.sop); if (c) { picked.push(g.sop); cores.push(c) } }
  const best = nb.length ? nb[0].logp : 0
  for (const r of nb) if (r.logp >= best - delta && !cores.includes(r.core) && picked.length < maxR) { picked.push(r.sop); cores.push(r.core) }
  hist[picked.length]++
  out.push({id: o.id, text: o.text, sop: picked[0] ?? null, readings: picked, error: picked.length ? null : (o.error ?? 'no valid circuit'), ms: o.ms ?? null})
}
writeFileSync(outFile, out.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(JSON.stringify({messages: out.length, readingsPerMessage: {0: hist[0], 1: hist[1], 2: hist[2], 3: hist[3]}, delta, maxR, greedy: !!greedy}))
