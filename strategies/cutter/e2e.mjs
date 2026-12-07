// End-to-end check of the tiny cutter: cut the long rows with the tiny model (model.py predict, CPU), read the pieces
// with brainVSS (mechanical pieces, and standalone forms written by the local Qwen4 at read time) and optionally with
// qa-formaliser, join with cut-then-read's join, and check validity.
//   node strategies/cutter/e2e.mjs <rows.jsonl> <out dir> (--ckpt=<cutter ckpt dir> [--style=deepseek-flash] | --cuts=<answers.jsonl of write.mjs>) [--readers=brainvss,brainvss-standalone,qa] [--max=20]
//        [--qa-engine=agy:gemini-4-hydrogen-low] [--qa-cache=<dir>]
// --attach-all=1: use the attach answer of every piece (models trained on cut-from-circuit data).
// --segmenter=<dir>: cut with the cut head of syntacticSegmenter (strategies/syntactic-segmenter/cut.mjs; a fold folder
// such as $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0) in place of the tiny cutter; use it with --attach-all=1.
// --max: merge pieces back along their attachments up to that many words (cut-then-read mergePieces); default 0.
// Writes <out>/cuts.jsonl and <out>/readings-<reader>.jsonl ({id, text, bucket, sop, valid, problems, pieces}).
import {writeFileSync, mkdirSync} from 'node:fs'
import {join as joinPath} from 'node:path'
import {homedir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {readCut, checkCut, wholeCut, cutLines, attachItems, pieceText, join, mergePieces} from '../cut-then-read/core.mjs'
import {readJsonl} from '../qa-formaliser/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {writeForms, formText, backToPiece, formItems} from './standalone.mjs'
import {segmenterCut} from '../syntactic-segmenter/cut.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
const [rowsFile, out] = args.filter(a => !a.startsWith('--'))
const nlu = joinPath(import.meta.dirname, '../..'), py = joinPath(homedir(), 'nlp-venv/bin/python')
const readers = opt('readers', 'brainvss,brainvss-standalone').split(',')
const rows = readJsonl(rowsFile).filter(r => r.bucket === '21-40' || r.bucket === '41+')
mkdirSync(out, {recursive: true}); const cacheDir = joinPath(out, 'cache'); mkdirSync(cacheDir, {recursive: true})
const log = s => console.error(s)

// ---- 1. the tiny cutter ----
writeFileSync(joinPath(out, 'input.jsonl'), rows.map(r => JSON.stringify({id: r.id, text: r.text, spans: wordsOf(r.text).map(w => [w.start, w.end])})).join('\n') + '\n')
const t0 = Date.now()
const run = opt('cuts') ? {status: 0, stdout: `cuts from ${opt('cuts')}`} : opt('segmenter') ? (() => { const r = segmenterCut(rows, out, {ckpt: opt('segmenter')}); writeFileSync(joinPath(out, 'tiny.jsonl'), r.answers.map(o => JSON.stringify(o)).join('\n') + '\n'); return {status: 0, stdout: 'syntacticSegmenter cut head: ' + r.log} })() : spawnSync(py, [joinPath(import.meta.dirname, 'model.py'), 'predict', '--ckpt', opt('ckpt'), '--input', joinPath(out, 'input.jsonl'), '--output', joinPath(out, 'tiny.jsonl'), '--device', 'cpu', ...(opt('style') ? ['--style', opt('style')] : [])], {encoding: 'utf8', env: {...process.env, CUDA_VISIBLE_DEVICES: ''}})
if (run.status) { console.error(run.stderr); process.exit(1) }
log(run.stdout.trim() + ` (with Python start: ${((Date.now() - t0) / 1000).toFixed(1)} s)`)
const pred = new Map(readJsonl(opt('cuts') ?? joinPath(out, 'tiny.jsonl')).map(o => [o.id, o]))

/** A predicted cut made valid: as given; else with joints turned into words; else one piece. */
function usable(text, lines) {
  let p = readCut(lines); if (p.length && !checkCut(text, p).length) return {pieces: p, how: 'as given'}
  p = p.map(x => ({...x, words: [...x.joint, ...x.words].sort((a, b) => a - b), joint: []})); if (p.length && !checkCut(text, p).length) return {pieces: p, how: 'joints dropped'}
  return {pieces: wholeCut(text), how: 'whole'}
}
const cuts = new Map()
for (const r of rows) {
  const o = pred.get(r.id), {pieces, how} = usable(r.text, o?.cut ?? [])
  const attach = new Map()
  // --attach-all: every piece's attach answer is used, also a main piece without a joint (a coordination with no
  // conjunction; models trained on circuit-derived cuts answer "none" for an untied piece)
  for (const p of opt('attach-all') ? pieces : attachItems(pieces)) { const a = how === 'as given' ? o.attach[p.id] : undefined; if (a === 'none' || (typeof a === 'number' && !p.words.includes(a) && !p.joint.includes(a))) attach.set(p.id, a) }
  const merged = +opt('max', 0) ? mergePieces(r.text, pieces, attach, +opt('max', 0)).pieces : pieces
  cuts.set(r.id, {pieces: merged, attach, how})
}
log(`cuts: as given ${[...cuts.values()].filter(c => c.how === 'as given').length}, joints dropped ${[...cuts.values()].filter(c => c.how === 'joints dropped').length}, whole ${[...cuts.values()].filter(c => c.how === 'whole').length}`)

// ---- 2. standalone forms (Qwen4 at read time) ----
let forms = new Map()
if (readers.includes('brainvss-standalone')) {
  const res = await writeForms(rows.map(r => ({key: r.id, text: r.text, pieces: cuts.get(r.id).pieces, attach: Object.fromEntries(cuts.get(r.id).attach)})), {cacheDir})
  forms = res.forms; log(`standalone forms: ${JSON.stringify(res.stats)}`)
}

// ---- 3. read the pieces ----
const pieceJobs = new Map()   // reader text -> null
for (const r of rows) for (const p of cuts.get(r.id).pieces) if (p.kind !== 'literal') {
  pieceJobs.set(pieceText(r.text, p).text, null)
  const f = forms.get(r.id)?.[p.id]; if (f) pieceJobs.set(formText(f).text, null)
}
const readingsBy = {}
if (readers.some(x => x.startsWith('brainvss'))) {
  Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '2', SOP_NLU_BRAINVSS_READINGS: '1',
    SOP_NLU_BRAINVSS_MODEL: process.env.SOP_NLU_BRAINVSS_MODEL ?? joinPath(LOCAL_DATA, 'brainvss/model/current'),
    SOP_NLU_BRAINVSS_PYTHON: process.env.SOP_NLU_BRAINVSS_PYTHON ?? py})
  const {createReader} = await import('../../lib/index.mjs')
  const {brainvss} = await import('../brainvss/index.mjs')
  let reader = null; const m = new Map(), started = Date.now()
  for (const text of pieceJobs.keys()) {
    reader ??= await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 120000})
    const {candidates, error} = await reader.propose(text)
    if (error && /timed out|worker exited/iu.test(error)) { await reader.close(); reader = null }
    m.set(text, candidates?.[0]?.sop ?? null)
  }
  await reader?.close()
  readingsBy.brainvss = m; log(`brainvss: ${pieceJobs.size} piece texts, ${((Date.now() - started) / 1000).toFixed(0)} s`)
}
if (readers.includes('qa')) {
  const {formalise} = await import('../qa-formaliser/formalise.mjs')
  const texts = rows.flatMap(r => cuts.get(r.id).pieces.filter(p => p.kind !== 'literal').map(p => pieceText(r.text, p).text))
  const uniq = [...new Set(texts)]
  const res = await formalise(uniq, {cacheDir: opt('qa-cache', cacheDir), model: opt('qa-engine', 'agy:gemini-4-hydrogen-low'), budget: 5, log})
  readingsBy.qa = new Map(uniq.map((t, i) => [t, res[i].sop]))
}

// ---- 4. join ----
writeFileSync(joinPath(out, 'cuts.jsonl'), rows.map(r => { const c = cuts.get(r.id); return JSON.stringify({id: r.id, bucket: r.bucket, how: c.how, cut: cutLines(c.pieces), attach: Object.fromEntries(c.attach), forms: forms.get(r.id) ?? {}, pieces: c.pieces.map(p => ({id: p.id, kind: p.kind, text: p.kind === 'literal' ? null : pieceText(r.text, p).text}))}) }).join('\n') + '\n')
const variants = []
if (readers.includes('brainvss')) variants.push(['brainvss', (r, p) => readingsBy.brainvss.get(pieceText(r.text, p).text)])
if (readers.includes('brainvss-standalone')) variants.push(['brainvss-standalone', (r, p) => {
  const pt = pieceText(r.text, p).text, f = forms.get(r.id)?.[p.id]
  if (!f) return readingsBy.brainvss.get(pt)
  return backToPiece(pt, f, readingsBy.brainvss.get(formText(f).text) ?? '') ?? readingsBy.brainvss.get(pt)
}])
if (readers.includes('qa')) variants.push(['qa', (r, p) => readingsBy.qa.get(pieceText(r.text, p).text)])
for (const [name, get] of variants) {
  let fellBack = 0
  const lines = rows.map(r => {
    const {pieces, attach} = cuts.get(r.id)
    const readings = new Map(pieces.map(p => [p.id, p.kind === 'literal' ? null : get(r, p) ?? null]))
    const res = join(r.text, pieces, readings, attach)
    return {id: r.id, text: r.text, bucket: r.bucket, sop: res.sop, valid: res.valid, problems: res.problems,
      pieces: pieces.map(p => ({id: p.id, kind: p.kind, text: p.kind === 'literal' ? null : pieceText(r.text, p).text, form: forms.get(r.id)?.[p.id] ?? null, sop: readings.get(p.id)}))}
  })
  writeFileSync(joinPath(out, `readings-${name}.jsonl`), lines.map(l => JSON.stringify(l)).join('\n') + '\n')
  console.log(`${name}: ${lines.filter(l => l.valid).length}/${lines.length} valid; ${lines.reduce((s, l) => s + l.pieces.length, 0)} pieces; with a problem ${lines.filter(l => l.problems.length).length}`)
}
