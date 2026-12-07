// brainVSS B3r: the reranker's training groups, from the registry of judged circuits
// (webmeet-dataset/syntax/verdicts/, the line that counts per message and circuit).
// Only the texts of B2's set A (sha1 split of strategies/brainvss/b2/export.mjs: A and A-dev), so that neither B2's
// route book (rb-noA) nor the ModernBERT model trained for B3r (mb-noA, set B only) has seen them; fresh-f texts are
// left out (by text, and equal up to case and spaces). A group is one message: its accepted circuits (label 1), its
// rejected circuits (0), and up to --variants one-edit variants (b3r/variants.mjs) of each accepted circuit, picked at
// random, whose core no judge has seen for the message (0: near misses). Groups need one accepted circuit.
//   node strategies/brainvss/b3r/regpool.mjs <out pool.jsonl> <out circuits.jsonl> [--variants 8] [--seed 11]
import {createHash} from 'node:crypto'
import {writeFileSync, createWriteStream} from 'node:fs'
import {RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readRegistry, readSample, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {variantsOf} = await import(root + 'strategies/brainvss/b3r/variants.mjs')
const args = process.argv.slice(2)
const option = (name, fallback) => { const at = args.indexOf('--' + name); return at >= 0 ? args[at + 1] : fallback }
const [poolFile, circFile] = args
const perAccepted = Number(option('variants', '8'))
let seed = Number(option('seed', '11'))
const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
const squash = t => t.toLowerCase().replace(/\s+/gu, ' ').trim()
const held = readSample(RUNS + '/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz').map(r => r.text)
const heldExact = new Set(held), heldSquash = new Set(held.map(squash))
const setOf = text => { const h = createHash('sha1').update(text).digest(); return h[0] % 2 === 0 ? (h[1] % 10 === 0 ? 'A-dev' : 'A') : 'B' }
const registry = readRegistry()
const pool = [], circ = createWriteStream(circFile)
const stats = {groups: 0, skippedNoAccepted: 0, heldOut: 0, accepted: 0, rejected: 0, variant: 0, groupsWithRejected: 0, bySet: {}}
let n = 0
for (const [text, circuits] of registry.byText) {
  const set = setOf(text)
  if (set === 'B') continue
  if (heldExact.has(text) || heldSquash.has(squash(text))) { stats.heldOut++; continue }
  const cands = [], seen = new Set()
  for (const [, line] of circuits) {
    const nf = normalForm(text, line.sop)
    if (!nf?.core || seen.has(nf.core)) continue
    seen.add(nf.core)
    cands.push({core: nf.core, sop: nf.sop, kind: line.verdict, label: line.verdict === 'accepted' ? 1 : 0})
  }
  const accepted = cands.filter(c => c.label === 1)
  if (!accepted.length) { stats.skippedNoAccepted++; continue }
  for (const a of accepted) {
    const vs = variantsOf(text, a.sop).filter(v => !circuits.has(v.core) && !seen.has(v.core))
    for (let i = vs.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [vs[i], vs[j]] = [vs[j], vs[i]] }
    for (const v of vs.slice(0, perAccepted)) { seen.add(v.core); cands.push({core: v.core, sop: v.sop, kind: 'variant', label: 0, edit: v.edit}) }
  }
  if (cands.length < 2) continue
  cands.forEach((c, i) => { c.c = i; stats[c.kind]++ })
  if (cands.some(c => c.kind === 'rejected')) stats.groupsWithRejected++
  stats.groups++; stats.bySet[set] = (stats.bySet[set] ?? 0) + 1
  for (const c of cands) circ.write(JSON.stringify({n, cid: n + ':' + c.c, text, sop: c.sop}) + '\n')
  pool.push({n, text, set, cands: cands.map(({sop, core, ...rest}) => rest)})
  n++
}
circ.end()
writeFileSync(poolFile, pool.map(p => JSON.stringify(p)).join('\n') + '\n')
console.log(JSON.stringify(stats))
