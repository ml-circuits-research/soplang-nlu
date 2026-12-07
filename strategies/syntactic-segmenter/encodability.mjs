// How much of a circuit the per-word labels encode: for a sample of syntactic/ messages, the circuit is rebuilt by code
// from the gold per-word labels alone (labels.mjs rebuild: each piece of the circuit cut from its words' roles, starts,
// noun phrases, slots and ties; the pieces joined along the cut's attachments by cut-then-read's join) and compared with
// the gold circuit (lib/syntax.mjs coreOf: the same words on the same keys of the same wires, the same ties).
// Also given: the round trip with the gold piece circuits (cutter/cut-from-circuit.mjs roundTrip: what the join alone
// keeps), and per piece, whether the piece circuit built from the labels equals the one taken from the gold circuit.
//   node strategies/syntactic-segmenter/encodability.mjs [--every=40] [--out=<json>] [--examples=<jsonl>]
import {readFileSync, writeFileSync} from 'node:fs'
import {join, relative} from 'node:path'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {wordLabels, rebuild, coreOf, stripFlag, files} from './labels.mjs'
import {derivePiece, wiresOf, roundTrip} from '../cutter/cut-from-circuit.mjs'

const nlu = join(import.meta.dirname, '../..'), syn = join(nlu, '../webmeet-dataset/syntax/train')
const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
const every = +opt('every', 40)
const res = {}, examples = []
let k = 0
for (const f of files(syn).filter(f => f.endsWith('.csv') && !/\/(long-texts|real-turns-pending)\//u.test(f)).sort()) {
  const rel = relative(syn, f), group = rel.startsWith('general/real-segments/') ? 'real segments' : rel.startsWith('general/real-segments-pieces/') ? 'real-segment pieces' : 'syntactic pool'
  const csv = readCsv(readFileSync(f, 'utf8')), si = (csv[0] ?? []).indexOf('sop')
  if (si < 0) continue
  for (const r of csv.slice(1)) {
    if (!r[0] || !r[si] || k++ % every) continue
    const text = r[0], sop = stripFlag(r[si])
    let L; try { L = wordLabels(text, sop) } catch { L = null }
    if (!L || !L.cut) continue
    const n = L.words.length, bucket = n <= 10 ? '1-10' : n <= 20 ? '11-20' : '21+'
    const rb = rebuild(text, L), gold = coreOf(text, sop)
    const same = !!rb?.sop && coreOf(text, rb.sop) === gold
    const cut = {pieces: rb.pieces, attach: new Map(L.cut.flatMap((p, i) => p.a !== undefined ? [['P' + (i + 1), p.a]] : []))}
    const rt = roundTrip(text, sop, cut)
    const whole = wiresOf(text, sop)
    let pn = 0, ps = 0
    for (const p of rb.pieces) { pn++; const d = derivePiece(text, whole, p), got = rb.readings.get(p.id); if (d.sop && got && coreOf(d.text, d.sop) === coreOf(d.text, got)) ps++ }
    for (const g of [group, `${group}, ${bucket} words`, 'all']) {
      const x = res[g] ??= {messages: 0, rebuilt_identical: 0, rebuilt_valid: 0, round_trip_with_gold_pieces: 0, pieces: 0, pieces_identical: 0}
      x.messages++; x.rebuilt_identical += same; x.rebuilt_valid += !!rb?.sop; x.round_trip_with_gold_pieces += rt.exact; x.pieces += pn; x.pieces_identical += ps
    }
    if (!same && rt.exact && examples.length < 300) examples.push({text, gold: sop, rebuilt: rb?.sop ?? null})
  }
}
for (const x of Object.values(res)) for (const key of ['rebuilt_identical', 'rebuilt_valid', 'round_trip_with_gold_pieces']) x[key + ' %'] = +(100 * x[key] / x.messages).toFixed(1)
for (const x of Object.values(res)) x['pieces_identical %'] = +(100 * x.pieces_identical / x.pieces).toFixed(1)
console.log(JSON.stringify(res, null, 1))
if (opt('out')) writeFileSync(opt('out'), JSON.stringify(res, null, 1) + '\n')
if (opt('examples')) writeFileSync(opt('examples'), examples.map(e => JSON.stringify(e)).join('\n') + '\n')
