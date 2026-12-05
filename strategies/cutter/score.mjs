// Scores cuts against reference rows of the rephrasing dataset.
//   node strategies/cutter/score.mjs <reference rows.jsonl> <name>=<answers.jsonl> ...
// answers: {id, cut: [lines] | null, attach}. A missing or invalid cut counts as one whole-text piece (the fallback).
// Measures (all against the reference):
//   valid      the cut passes checkCut as given
//   exact      the same pieces (kind, joint, words) and nothing else
//   boundary   F1 over the places where the unit changes between two neighbouring words (unit = a piece's words or
//              its joint); a piece with a gap counts as one unit
//   pieceF1    F1 over pieces (kind, joint, words)
//   attach     reference attach items (attachItems, and any other piece the reference gives an attachment) whose piece is found with the same joint and words and the same target word,
//              over all reference items (attach|found: over the items whose piece is found)
import {readCut, checkCut, wholeCut, attachItems} from '../cut-then-read/core.mjs'
import {readJsonl} from '../qa-formaliser/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'

const key = p => `${p.kind}|${[...p.joint].sort((a, b) => a - b)}|${[...p.words].sort((a, b) => a - b)}`
const span = p => `${[...p.joint].sort((a, b) => a - b)}|${[...p.words].sort((a, b) => a - b)}`
function units(n, pieces) { const u = new Array(n + 1).fill(''); for (const p of pieces) { for (const i of p.joint) u[i] = p.id + 'j'; for (const i of p.words) u[i] = p.id + 'w' } return u }
const bounds = (n, pieces) => { const u = units(n, pieces), s = new Set(); for (let i = 2; i <= n; i++) if (u[i] !== u[i - 1]) s.add(i); return s }
const f1 = (tp, np, ng) => (np + ng ? 2 * tp / (np + ng) : 1)

export function score(refRows, answers) {
  let n = 0, valid = 0, exact = 0, btp = 0, bnp = 0, bng = 0, ptp = 0, pnp = 0, png = 0, items = 0, found = 0, right = 0
  const byBucket = {}
  for (const r of refRows) {
    const a = answers.get(r.id), words = wordsOf(r.text).length
    const gold = r.pieces.map(p => ({id: p.id, kind: p.kind, joint: p.joint, words: p.words}))
    let pred = a?.cut ? readCut(a.cut) : []
    const ok = pred.length && !checkCut(r.text, pred).length
    if (!ok) pred = wholeCut(r.text)
    n++; valid += ok ? 1 : 0
    const gk = new Set(gold.map(key)), pk = new Set(pred.map(key))
    const ex = gk.size === pk.size && [...gk].every(k => pk.has(k)); exact += ex ? 1 : 0
    const gb = bounds(words, gold), pb = bounds(words, pred)
    btp += [...pb].filter(x => gb.has(x)).length; bnp += pb.size; bng += gb.size
    ptp += [...pk].filter(k => gk.has(k)).length; pnp += pk.size; png += gk.size
    const pBySpan = new Map(pred.map(p => [span(p), p]))
    for (const g of gold.filter(x => attachItems(gold).includes(x) || r.attachments[x.id] !== undefined)) {
      const t = r.attachments[g.id]; if (t === undefined) continue
      items++
      const p = pBySpan.get(span(g)); if (!p) continue
      found++
      if (a?.attach?.[p.id] === t) right++
    }
    const b = byBucket[r.bucket] ??= {n: 0, exact: 0}; b.n++; b.exact += ex ? 1 : 0
  }
  return {n, valid: valid / n, exact: exact / n, boundaryF1: f1(btp, bnp, bng), pieceF1: f1(ptp, pnp, png), attach: right / items, attachFound: right / Math.max(1, found), items, byBucket}
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [refFile, ...specs] = process.argv.slice(2)
  const ref = readJsonl(refFile)
  const pct = x => (100 * x).toFixed(1)
  console.log(`reference ${refFile}: ${ref.length} texts`)
  console.log('| Cutter | valid as given | exact cut | boundary F1 | piece F1 | attach (all items) | attach (found pieces) | exact 11-20 / 21-40 / 41+ |')
  console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |')
  for (const spec of specs) {
    const [name, file] = spec.split('=')
    const s = score(ref, new Map(readJsonl(file).map(o => [o.id, o])))
    const bb = ['11-20', '21-40', '41+'].map(k => s.byBucket[k] ? `${pct(s.byBucket[k].exact / s.byBucket[k].n)}% (${s.byBucket[k].n})` : '-').join(' / ')
    console.log(`| ${name} | ${pct(s.valid)}% | ${pct(s.exact)}% | ${pct(s.boundaryF1)}% | ${pct(s.pieceF1)}% | ${pct(s.attach)}% | ${pct(s.attachFound)}% | ${bb} |`)
  }
}
