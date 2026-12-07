// Piece rows for brainVSS training, computed by code from the gold circuits (no model): each judged real-segment row
// is cut by cut-from-circuit.mjs (one piece = one clause), the pieces are merged back along their attachments while
// a merged piece has at most --max words (cut-then-read mergePieces; default 20), and each piece's circuit is cut out
// of the row's circuit by derivePiece (kept only when it passes validateSyntax). Rows cut into one piece give nothing.
//   node strategies/cutter/circuit-pieces.mjs <real-segments folder> <out.jsonl> [--max=20]
// The checks by text (evaluation texts, existing real-segment rows, repeats) are write-pieces.mjs's, run after this.
// Called by the brainVSS records build ($SOP_NLU_LOCAL_DATA/brainvss/e1/v17/make-labels.sh); the rows are not stored in
// webmeet-dataset.
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs'
import {join, relative} from 'node:path'
import {wordsOf} from '../../lib/syntax.mjs'
import {mergePieces} from '../cut-then-read/core.mjs'
import {cutFromCircuit, wiresOf, derivePiece, stripFlag} from './cut-from-circuit.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'

const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
const [seg, out] = args.filter(a => !a.startsWith('--'))
const max = +opt('max', 20)
const walk = dir => readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const bucket = n => n <= 5 ? '1-5' : n <= 10 ? '6-10' : n <= 20 ? '11-20' : n <= 40 ? '21-40' : '41+'
const inc = (o, k) => { o[k] = (o[k] ?? 0) + 1 }

const stats = {rows: 0, max, goldInvalid: 0, onePiece: 0, multiPiece: 0, pieces: 0, derived: 0, toImperative: 0, fragmentAdded: 0, unclean: {}, rowsAllDerived: 0, byKind: {}, words: {}}
const derived = []
for (const path of walk(seg).filter(f => f.endsWith('.csv'))) {
  const [header, ...cells] = readCsv(readFileSync(path, 'utf8')), col = n => header.indexOf(n)
  for (const c of cells) {
    const text = c[col('text')], sop = c[col('sop')] && stripFlag(c[col('sop')]), accepted_by = c[col('accepted_by')]
    if (!text || !sop || !accepted_by) continue
    stats.rows++
    const cut = cutFromCircuit(text, sop), whole = cut && wiresOf(text, sop)
    if (!cut || !whole) { stats.goldInvalid++; continue }
    const pieces = mergePieces(text, cut.pieces, cut.attach, max).pieces
    if (pieces.length < 2) { stats.onePiece++; continue }
    stats.multiPiece++
    let all = true
    for (const p of pieces) {
      stats.pieces++
      const d = derivePiece(text, whole, p)
      if (!d.sop) { all = false; inc(stats.unclean, d.why); continue }
      stats.derived++; if (d.toImperative) stats.toImperative++; if (d.fragmentAdded) stats.fragmentAdded++
      inc(stats.byKind, p.kind); inc(stats.words, bucket(wordsOf(d.text).length))
      derived.push({text: d.text, sop: d.sop, kind: p.kind, source_text: text, source: c[col('source')] ?? '', accepted_by, file: relative(seg, path)})
    }
    if (all) stats.rowsAllDerived++
  }
}
stats.unclean = Object.fromEntries(Object.entries(stats.unclean).sort((a, b) => b[1] - a[1]))
writeFileSync(out, derived.map(d => JSON.stringify(d)).join('\n') + '\n')
console.log(JSON.stringify(stats, null, 1))
