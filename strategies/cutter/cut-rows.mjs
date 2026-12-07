// Cuts the long rows of a label set into clause pieces before they are formalised (owner, 2026-12-05: every engine
// works step by step; a segment over 20 words is never formalised whole). Same cut as e2e.mjs with tiny-circ:
// the tiny cutter trained on circuit cuts (model.py predict, CPU), every attach answer used (--attach-all), pieces
// merged back along their attachments up to --max words (cut-then-read mergePieces).
//   node strategies/cutter/cut-rows.mjs <rows.jsonl> <out dir> [--ckpt=$SOP_NLU_LOCAL_DATA/cutter/from-circuits/ckpt] [--over=20] [--max=20]
//        [--segmenter=<dir>]   the cut head of syntacticSegmenter (strategies/syntactic-segmenter/cut.mjs) in place of the tiny cutter
// rows: {id, text, ...}. Writes
//   <out>/cuts.jsonl   one line per row: {id, words, cut: null (read whole) | {how, pieces: [{id, kind, joint, words, text}], attach}}
//   <out>/units.jsonl  the texts to formalise, each once: {id: 'u<k>', text, rows: [row ids], kind: 'whole' | 'piece'}
import {writeFileSync, mkdirSync} from 'node:fs'
import {join as joinPath} from 'node:path'
import {homedir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {readCut, checkCut, wholeCut, attachItems, pieceText, mergePieces} from '../cut-then-read/core.mjs'
import {readJsonl} from '../qa-formaliser/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {segmenterCut} from '../syntactic-segmenter/cut.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
const [rowsFile, out] = args.filter(a => !a.startsWith('--'))
const nlu = joinPath(import.meta.dirname, '../..'), py = joinPath(homedir(), 'nlp-venv/bin/python')
const over = +opt('over', 20), max = +opt('max', 20), ckpt = opt('ckpt', joinPath(LOCAL_DATA, 'cutter/from-circuits/ckpt'))
mkdirSync(out, {recursive: true})
const rows = readJsonl(rowsFile).map(r => ({...r, n: wordsOf(r.text).length}))
const long = rows.filter(r => r.n > over)
writeFileSync(joinPath(out, 'cut-input.jsonl'), long.map(r => JSON.stringify({id: r.id, text: r.text, spans: wordsOf(r.text).map(w => [w.start, w.end])})).join('\n') + '\n')
const run = opt('segmenter') ? (() => { const r = segmenterCut(long, out, {ckpt: opt('segmenter')}); writeFileSync(joinPath(out, 'tiny.jsonl'), r.answers.map(o => JSON.stringify(o)).join('\n') + '\n'); return {status: 0, stdout: 'syntacticSegmenter cut head: ' + r.log} })()
  : spawnSync(py, [joinPath(import.meta.dirname, 'model.py'), 'predict', '--ckpt', ckpt, '--input', joinPath(out, 'cut-input.jsonl'), '--output', joinPath(out, 'tiny.jsonl'), '--device', 'cpu'],
  {encoding: 'utf8', env: {...process.env, CUDA_VISIBLE_DEVICES: ''}, maxBuffer: 1 << 28})
if (run.status) { console.error(run.stderr); process.exit(1) }
console.error(run.stdout.trim())
const pred = new Map(readJsonl(joinPath(out, 'tiny.jsonl')).map(o => [o.id, o]))

/** A predicted cut made valid (as e2e.mjs): as given; else with joints turned into words; else one piece. */
function usable(text, lines) {
  let p = readCut(lines); if (p.length && !checkCut(text, p).length) return {pieces: p, how: 'as given'}
  p = p.map(x => ({...x, words: [...x.joint, ...x.words].sort((a, b) => a - b), joint: []})); if (p.length && !checkCut(text, p).length) return {pieces: p, how: 'joints dropped'}
  return {pieces: wholeCut(text), how: 'whole'}
}
const units = new Map(), unit = (text, id, kind) => { const u = units.get(text) ?? units.set(text, {id: 'u' + (units.size + 1), text, rows: [], kind}).get(text); u.rows.push(id) }
const how = {}, cuts = []
for (const r of rows) {
  if (r.n <= over) { unit(r.text, r.id, 'whole'); cuts.push({id: r.id, words: r.n, cut: null}); continue }
  const o = pred.get(r.id), {pieces, how: h} = usable(r.text, o?.cut ?? [])
  const attach = new Map()
  for (const p of pieces) { const a = h === 'as given' ? o.attach?.[p.id] : undefined; if (a === 'none' || (typeof a === 'number' && !p.words.includes(a) && !p.joint.includes(a))) attach.set(p.id, a) }
  const merged = max ? mergePieces(r.text, pieces, attach, max).pieces : pieces
  how[h] = (how[h] ?? 0) + 1
  const ps = merged.map(p => ({id: p.id, kind: p.kind, joint: p.joint, words: p.words, text: p.kind === 'literal' ? null : pieceText(r.text, p).text}))
  for (const p of ps) if (p.text) unit(p.text, r.id, 'piece')
  cuts.push({id: r.id, words: r.n, cut: {how: h, pieces: ps, attach: Object.fromEntries(attach)}})
}
writeFileSync(joinPath(out, 'cuts.jsonl'), cuts.map(c => JSON.stringify(c)).join('\n') + '\n')
writeFileSync(joinPath(out, 'units.jsonl'), [...units.values()].map(u => JSON.stringify({...u, words: wordsOf(u.text).length})).join('\n') + '\n')
const pw = [...units.values()].filter(u => u.kind === 'piece').map(u => wordsOf(u.text).length)
console.log(JSON.stringify({rows: rows.length, cut: long.length, how, units: units.size, pieceUnits: pw.length, pieceWordsMax: Math.max(0, ...pw), pieceOver20: pw.filter(n => n > 20).length}))
