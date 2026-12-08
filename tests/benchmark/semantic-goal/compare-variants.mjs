// Paired comparison of two runs of the official semantic-goal benchmark on the same draw (e.g. rules alone against
// rules with segmenter hints): only the goals whose circuit differs between the two runs (same row, same goal index)
// can change the score, since an identical circuit gets one verdict from the store. For those goals: how many are
// accepted in A only, in B only, in both or neither, and the same for the pronoun decisions that differ (by the
// reference probe of the local judge, not by goal verdicts). A sign test (two-sided, exact binomial) on the goals
// that changed verdict says whether the difference stands out from chance. Verdicts from the store, no label route.
//   node tests/benchmark/semantic-goal/compare-variants.mjs <run dir A> <run dir B>
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {goalCore} from '../../../lib/semantic-goal.mjs'
import {finalGoals, readJudged, refKey} from './judged-store.mjs'
import {judgeRules, REF_RULES} from './judge-rules.mjs'

const [A, B] = process.argv.slice(2)
if (!A || !B) { console.error('usage: compare-variants.mjs <run A> <run B>'); process.exit(2) }
const rows = d => new Map(readFileSync(join(d, 'baseline.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => [JSON.stringify([r.context ?? '', r.input]), r]))
const a = rows(A), b = rows(B)
const finals = finalGoals(judgeRules(undefined, {complete: true}).name)
const core = s => { try { return goalCore(s) } catch { return null } }
const verdict = (r, sop) => { const c = core(sop); const e = c && finals.get(JSON.stringify([r.context ?? '', r.input, c])); return e ? e.final.verdict === 'accepted' : null }
const g = {differ: 0, onlyA: 0, onlyB: 0, both: 0, neither: 0, open: 0, examples: []}
for (const [k, ra] of a) {
  const rb = b.get(k); if (!rb) continue
  ra.goals.forEach((sa, i) => {
    const sb = rb.goals[i]
    if (sb === undefined || sa === sb) return
    g.differ++
    const va = verdict(ra, sa), vb = verdict(rb, sb)
    if (va === null || vb === null) { g.open++; return }
    const cls = va && vb ? 'both' : va ? 'onlyA' : vb ? 'onlyB' : 'neither'
    g[cls]++
    if ((cls === 'onlyA' || cls === 'onlyB') && g.examples.length < 40) g.examples.push({cls, input: ra.input.slice(0, 100), a: sa.split('\n')[0].slice(0, 120), b: sb.split('\n')[0].slice(0, 120)})
  })
}
// pronoun decisions: those of A and B on the same piece and word whose choice differs
const refs = new Map(readJudged({kind: 'reference'}).filter(r => r.rules === REF_RULES).map(r => [refKey(r), r]))
const probe = (r, d) => refs.get(refKey({context: r.context, input: r.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules: REF_RULES}))
const p = {differ: 0, onlyA: 0, onlyB: 0, both: 0, neither: 0, open: 0}
const pronounsOf = r => {
  const m = new Map(), n = new Map()
  for (const d of r.decisions ?? []) if (d.kind === 'reference' && d.piece && r.pieces?.includes(d.piece)) {
    const k = d.piece + '\0' + d.word; const c = (n.get(k) ?? 0) + 1; n.set(k, c); m.set(k + '\0' + c, d)
  }
  return m
}
for (const [k, ra] of a) {
  const rb = b.get(k); if (!rb) continue
  const da = pronounsOf(ra), db = pronounsOf(rb)
  for (const [key, x] of da) {
    const y = db.get(key); if (!y || (x.chosen ?? null) === (y.chosen ?? null)) continue
    p.differ++
    const va = probe(ra, x), vb = probe(rb, y)
    if (!va || !vb || va.verdict === 'incomplete' || vb.verdict === 'incomplete') { p.open++; continue }
    const oa = va.verdict === 'accepted', ob = vb.verdict === 'accepted'
    p[oa && ob ? 'both' : oa ? 'onlyA' : ob ? 'onlyB' : 'neither']++
  }
}
// exact two-sided sign test on the changed verdicts
function signP(x, y) {
  const n = x + y, k = Math.min(x, y)
  if (!n) return 1
  let s = 0, c = 1
  for (let i = 0; i <= k; i++) { s += c; c = c * (n - i) / (i + 1) }
  return Math.min(1, 2 * s / 2 ** n)
}
g.signP = +signP(g.onlyA, g.onlyB).toFixed(3); p.signP = +signP(p.onlyA, p.onlyB).toFixed(3)
console.log(JSON.stringify({A, B, goals: g, pronouns: p}, null, 1))
