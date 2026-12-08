// Replay score of the pronoun decisions recorded by experiments/decision-ranker/extract.mjs (offline, 2026-12-08).
//   node score.mjs <before.jsonl> [<after.jsonl>] [--batches b0001,b0002,b0003,b0004] [--examples 5]
// Rules right: gold outside/none and the rules chose nothing (or a thing already outside the text); else the chosen
// candidate's head is the head of Qwen's agreed answer. Decisions are keyed by batch, text, piece, word, n-th use.
import {readFileSync} from 'node:fs'
const args = process.argv.slice(2)
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d }
const batches = opt('--batches', null)?.split(',')
const nEx = Number(opt('--examples', 5))
const load = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => !batches || batches.includes(r.batch))
const key = r => [r.batch, r.text, r.piece, r.word, r.n].join('\0')
const right = r => r.goldOut ? (r.chosenIndex < 0 || !!r.cands[r.chosenIndex]?.outsideLike) : (r.chosenIndex >= 0 && !!r.cands[r.chosenIndex]?.gold)
const PERSONAL = new Set(['he', 'him', 'his', 'she', 'her', 'hers'])
const POSS = new Set(['his', 'her', 'its', 'their', 'hers', 'theirs'])
/** why the gold antecedent is not among the candidates: the first fitting cause, from the wide list's features */
function cause(r) {
  const g = r.wide.filter(c => c.gold)
  if (!g.length) return 'no mention with that head'
  const c = g.at(-1), w = r.word.toLowerCase()
  if (c.timeLike) return 'time'
  if (c.sameClause || c.subjectOfOwn) return 'own clause'
  const pn = ['they', 'them', 'their', 'theirs', 'themselves'].includes(w) ? 'plural' : ['it', 'its', 'he', 'him', 'his', 'she', 'her', 'hers', 'itself', 'himself', 'herself'].includes(w) ? 'singular' : null
  if (pn && c.number && c.number !== pn) return 'number'
  if (PERSONAL.has(w)) return 'person sign'
  return 'other'
}
function summary(rows) {
  const s = {n: rows.length, right: 0, inList: 0, inListRight: 0, out: 0, outRight: 0, filtered: 0, causes: {}}
  for (const r of rows) {
    const ok = right(r); s.right += ok
    if (r.goldOut) { s.out++; s.outRight += ok }
    else if (r.reachable) { s.inList++; s.inListRight += ok }
    else { s.filtered++; const c = cause(r); s.causes[c] = (s.causes[c] ?? 0) + 1 }
  }
  const p = (a, b) => (100 * a / Math.max(1, b)).toFixed(1) + '%'
  return {decisions: s.n, rulesRight: s.right + ' (' + p(s.right, s.n) + ')', inList: s.inList + ' right ' + p(s.inListRight, s.inList),
    out: s.out + ' right ' + p(s.outRight, s.out), filtered: s.filtered, causes: s.causes}
}
const show = (r, b) => {
  const pick = x => x.chosenIndex < 0 ? 'OUT' : x.cands[x.chosenIndex].label
  return `  ${r.word} -> gold ${r.goldOut ? r.where : r.answer} | before ${b ? pick(b) : '-'} | after ${pick(r)} | ${r.piece.slice(0, 160)}`
}
const before = load(args[0])
console.log('BEFORE', JSON.stringify(summary(before), null, 1))
if (args[1]) {
  const after = load(args[1]), bm = new Map(before.map(r => [key(r), r]))
  console.log('AFTER', JSON.stringify(summary(after), null, 1))
  const pairs = after.map(a => [bm.get(key(a)), a]).filter(([b]) => b)
  const fixed = pairs.filter(([b, a]) => !right(b) && right(a)), broken = pairs.filter(([b, a]) => right(b) && !right(a))
  const recovered = pairs.filter(([b, a]) => !b.goldOut && !b.reachable && a.reachable)
  const recRight = recovered.filter(([, a]) => right(a))
  console.log(`paired ${pairs.length} (before ${before.length}, after ${after.length}); fixed ${fixed.length}, broken ${broken.length}`)
  console.log(`of the ${before.filter(r => !r.goldOut && !r.reachable).length} filtered: now in the list ${recovered.length}, chosen right ${recRight.length}`)
  const byCause = {}
  for (const [b, a] of recovered) { const c = cause(b); byCause[c] ??= [0, 0]; byCause[c][0]++; byCause[c][1] += right(a) }
  console.log('recovered by cause [in list, right]', JSON.stringify(byCause))
  const sample = (xs, k) => { const out = [], step = Math.max(1, Math.floor(xs.length / k)); for (let i = 0; i < xs.length && out.length < k; i += step) out.push(xs[i]); return out }
  console.log('FIXED examples'); for (const [b, a] of sample(fixed, nEx)) console.log(show(a, b))
  console.log('BROKEN examples'); for (const [b, a] of sample(broken, nEx)) console.log(show(a, b))
}
