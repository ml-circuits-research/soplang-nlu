// Piece labels derived from gold, no model call but the tiny cutter: cut every judged real-segment row with the tiny
// cutter (model.py predict, CPU) and derive each piece's circuit from the row's whole circuit.
//   node strategies/cutter/derive-pieces.mjs <work dir> [--ckpt=$SOP_NLU_LOCAL_DATA/cutter/ckpt-it2] [--style=deepseek-flash] [--max=0|20]
// --style: the writer style token of the cutter; without it no style token is given (the real-segments-pieces rows of
// webmeet-dataset 03279b3d6 were cut so; e2e.mjs and the tiny-cutter measures use --style=deepseek-flash).
// Writes <work>/input.jsonl, <work>/tiny.jsonl (the cuts; reused when present), <work>/pieces-max<max>.jsonl (every
// derived piece, before the text checks), <work>/stats-max<max>.json; with --write, the dataset CSV folder.
//
// Rules of the derivation (a piece = its words W, its joint J; positions over wordsOf of the row's text):
// - a wire whose placed words all lie in W is kept whole;
// - a wire with words in W and outside: its values in J (the joint) are dropped; a value in another piece, or one that
//   crosses the edge of W, makes the piece unclean (the cut splits a wire);
// - a wire with no word in W (all in other pieces or in J) is dropped;
// - a wire with no words at all (a relation without marker, a coordination without conjunction) is kept when all the
//   wires it ties are kept (a coordination: two or more of its conjuncts);
// - a kept wire that points to a dropped wire loses that pointer (a clause loses a subject that is outside the piece);
//   a kept relation that has a word in W but an end outside, or a kept coordination with a word in W and fewer than
//   two kept conjuncts, makes the piece unclean;
// - a nonfinite piece opened by the joint "to" whose clause has no subject and starts with its verb is read alone as
//   a command (form=imperative), as a short-text reader reads "repaint the fence"; the join sets nonfinite back;
// - a piece with no clause (a noun phrase alone) is held as a fragment clause with its top nominals as complements;
// - the piece's circuit is written over the piece's reader text (pieceText: its runs joined) and must pass
//   validateSyntax. Literal pieces and one-piece cuts give no row.
// Reverse check: for rows whose pieces are all derived, join (cut-then-read) the derived circuits with the cut's
// attachments (and with attachments taken from the gold circuit) and compare the core with the whole circuit.
import {readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, rmSync} from 'node:fs'
import {join as joinPath, relative} from 'node:path'
import {homedir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {gunzipSync} from 'node:zlib'
import {wordsOf, coreOf} from '../../lib/syntax.mjs'
import {readCut, checkCut, wholeCut, attachItems, join, mergePieces, cutLines} from '../cut-then-read/core.mjs'
import {wiresOf, derivePiece} from './cut-from-circuit.mjs'
import {readCsv, writeCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
const [work] = args.filter(a => !a.startsWith('--'))
const nlu = joinPath(import.meta.dirname, '../..'), data = joinPath(nlu, '../webmeet-dataset'), py = joinPath(homedir(), 'nlp-venv/bin/python')
const seg = joinPath(data, 'syntax/train/general/real-segments'), max = +opt('max', 0)
mkdirSync(work, {recursive: true})
const walk = dir => readdirSync(dir).sort().flatMap(f => { const p = joinPath(dir, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const stripFlag = sop => sop.replace(/"(?:[^"\\]|\\.)*"|[ \t]+attachment=ambiguous(?=\s|$)/gu, t => t.startsWith('"') ? t : '')

// ---- 1. the rows: every judged real-segment row with a valid circuit ----
const rows = []
for (const path of walk(seg).filter(f => f.endsWith('.csv'))) {
  const [header, ...cells] = readCsv(readFileSync(path, 'utf8')), col = n => header.indexOf(n)
  cells.forEach((c, i) => {
    const text = c[col('text')], sop = c[col('sop')], accepted_by = c[col('accepted_by')]
    if (!text || !sop || !accepted_by) return
    rows.push({id: `r${rows.length + 1}`, file: relative(seg, path), row: i + 1, text, sop: stripFlag(sop), source: c[col('source')] ?? '', accepted_by})
  })
}
const input = joinPath(work, 'input.jsonl'), tiny = joinPath(work, 'tiny.jsonl')
if (!existsSync(tiny)) {
  writeFileSync(input, rows.map(r => JSON.stringify({id: r.id, text: r.text, spans: wordsOf(r.text).map(w => [w.start, w.end])})).join('\n') + '\n')
  const run = spawnSync(py, [joinPath(import.meta.dirname, 'model.py'), 'predict', '--ckpt', opt('ckpt', joinPath(LOCAL_DATA, 'cutter/ckpt-it2')), '--input', input, '--output', tiny, '--device', 'cpu', ...(opt('style') ? ['--style', opt('style')] : [])],
    {encoding: 'utf8', env: {...process.env, CUDA_VISIBLE_DEVICES: ''}, maxBuffer: 1 << 26})
  if (run.status) { console.error(run.stderr); process.exit(1) }
  console.error(run.stdout.trim())
}
const pred = new Map(readFileSync(tiny, 'utf8').split('\n').filter(Boolean).map(l => { const o = JSON.parse(l); return [o.id, o] }))

/** A predicted cut made valid, as e2e.mjs does: as given; else joints turned into words; else one piece. */
function usable(text, lines) {
  let p = readCut(lines); if (p.length && !checkCut(text, p).length) return {pieces: p, how: 'as given'}
  p = p.map(x => ({...x, words: [...x.joint, ...x.words].sort((a, b) => a - b), joint: []})); if (p.length && !checkCut(text, p).length) return {pieces: p, how: 'joints dropped'}
  return {pieces: wholeCut(text), how: 'whole'}
}

// ---- 2. the whole circuit as wires with spans, and the circuit of one piece: cut-from-circuit.mjs ----
const refsOf = w => w.slots.filter(s => s.ref !== undefined)

/** Attachments read off the gold circuit: for each attach item, the first word of the wire outside the piece that a
 *  dropped relation or coordination ties to one of the piece's wires. */
function goldAttach(text, whole, pieces) {
  const ownerPiece = new Map(); for (const p of pieces) for (const n of [...p.words, ...p.joint]) ownerPiece.set(n - 1, p.id)
  const pieceOf = id => { const w = whole.byId.get(id); if (!w) return null; if (w.words.size) { const s = new Set([...w.words].map(k => ownerPiece.get(k))); return s.size === 1 ? [...s][0] : null } return null }
  const firstWord = id => { const w = whole.byId.get(id); if (w?.words.size) return Math.min(...w.words) + 1; for (const s of refsOf(w ?? {slots: []})) { const f = firstWord(s.ref); if (f) return f } return null }
  const deep = (id, d = 0) => { const p = pieceOf(id); if (p || d > 5) return p; const w = whole.byId.get(id); for (const s of refsOf(w ?? {slots: []})) { const q = deep(s.ref, d + 1); if (q) return q } return null }
  const out = new Map()
  for (const p of attachItems(pieces)) {
    for (const w of whole.wires) {
      if (w.type !== 'syntax.relation' && w.type !== 'syntax.coordination') continue
      const ends = refsOf(w).filter(s => ['from', 'to', 'conjunct'].includes(s.key)).map(s => s.ref)
      const mine = ends.filter(e => deep(e) === p.id), other = ends.filter(e => deep(e) && deep(e) !== p.id)
      if (mine.length && other.length) { const f = firstWord(other.at(-1)); if (f) { out.set(p.id, f); break } }
    }
    if (!out.has(p.id) && p.kind === 'main') out.set(p.id, 'none')
  }
  return out
}

// ---- 3. derive ----
const stats = {rows: rows.length, max, cuts: {}, multiPiece: 0, pieces: 0, literal: 0, derived: 0, toImperative: 0, fragmentAdded: 0, unclean: {}, rowsAllDerived: 0,
  reverse: {rows: 0, exactCutAttach: 0, exactGoldAttach: 0, validCutAttach: 0}, piecesPerRow: {}}
const derived = [], unclean = [], reverseMiss = []
for (const r of rows) {
  const whole = wiresOf(r.text, r.sop)
  if (!whole) { stats.cuts['gold invalid'] = (stats.cuts['gold invalid'] ?? 0) + 1; continue }
  const o = pred.get(r.id), u = usable(r.text, o?.cut ?? [])
  stats.cuts[u.how] = (stats.cuts[u.how] ?? 0) + 1
  const attach = new Map()
  for (const p of attachItems(u.pieces)) { const a = u.how === 'as given' ? o.attach[p.id] : undefined; if (a === 'none' || (typeof a === 'number' && !p.words.includes(a) && !p.joint.includes(a))) attach.set(p.id, a) }
  const pieces = max ? mergePieces(r.text, u.pieces, attach, max).pieces : u.pieces
  if (pieces.length < 2) continue
  stats.multiPiece++; stats.piecesPerRow[pieces.length] = (stats.piecesPerRow[pieces.length] ?? 0) + 1
  const readings = new Map(); let all = true
  for (const p of pieces) {
    stats.pieces++
    if (p.kind === 'literal') { stats.literal++; readings.set(p.id, null); continue }
    const d = derivePiece(r.text, whole, p)
    if (!d.sop) { all = false; stats.unclean[d.why] = (stats.unclean[d.why] ?? 0) + 1; unclean.push({why: d.why, piece: cutLines([p])[0], text: r.text, sop: r.sop}); continue }
    stats.derived++; if (d.toImperative) stats.toImperative++; if (d.fragmentAdded) stats.fragmentAdded++
    readings.set(p.id, d.sop)
    derived.push({text: d.text, sop: d.sop, kind: p.kind, source_text: r.text, source: r.source, accepted_by: r.accepted_by, file: r.file})
  }
  if (all) {
    stats.rowsAllDerived++; stats.reverse.rows++
    const want = coreOf(r.text, r.sop)
    const a = join(r.text, pieces, readings, attach), b = join(r.text, pieces, readings, goldAttach(r.text, whole, pieces))
    if (a.valid) stats.reverse.validCutAttach++
    if (a.valid && coreOf(r.text, a.sop) === want) stats.reverse.exactCutAttach++
    if (b.valid && coreOf(r.text, b.sop) === want) stats.reverse.exactGoldAttach++
    else if (process.env.DUMP_REVERSE) reverseMiss.push({text: r.text, gold: r.sop, joined: b.sop, cut: cutLines(pieces)})
  }
}
stats.unclean = Object.fromEntries(Object.entries(stats.unclean).sort((a, b) => b[1] - a[1]))
writeFileSync(joinPath(work, `pieces-max${max}.jsonl`), derived.map(d => JSON.stringify(d)).join('\n') + '\n')
writeFileSync(joinPath(work, `unclean-max${max}.jsonl`), unclean.map(d => JSON.stringify(d)).join('\n') + '\n')
if (process.env.DUMP_REVERSE) writeFileSync(joinPath(work, `reverse-miss-max${max}.jsonl`), reverseMiss.map(d => JSON.stringify(d)).join('\n') + '\n')
console.log(JSON.stringify(stats, null, 1))
writeFileSync(joinPath(work, `stats-max${max}.json`), JSON.stringify(stats, null, 1) + '\n')
