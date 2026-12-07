// cut-then-read, the driver: cut each text into clause pieces (cut question), ask what each piece attaches to (attach
// question), read every piece with short-text readers, join the circuits of the pieces (core.mjs join).
//   node strategies/cut-then-read/run.mjs <rows.jsonl> <out folder> [--buckets=21-40,41+] [--engines=agy:gemini-4-hydrogen-low,vibe:deepseek-v4-1-flash-1017]
//        [--readers=brainvss,qa] [--budget=5] [--limit=N]
// The first engine's cut is used when it passes checkCut; else the second engine's; else the first engine asked
// again for that text alone; else the whole text is one piece. Attach answers: the first engine's are used, the
// second engine's are compared (disputed items are marked, not dropped).
// Readers: brainvss (the installed brainVSS model, $SOP_NLU_LOCAL_DATA/brainvss/model/current or SOP_NLU_BRAINVSS_MODEL, CPU,
// one reading) and qa (qa-formaliser with the first engine). Model answers are cached in <out>/cache (ledger.jsonl).
// --max=0,20: the variants, by the most words a piece may have after merging pieces back (0 = the clause-level cut).
// Writes <out>/cuts.jsonl and <out>/readings-<reader>-max<max>.jsonl ({id, text, bucket, sop, valid, problems, disputed, pieces}).
import {writeFileSync, mkdirSync} from 'node:fs'
import {join as joinPath} from 'node:path'
import {homedir} from 'node:os'
import {cutPrompt, attachPrompt, blocks, readCut, checkCut, wholeCut, cutLines, attachItems, readAttach, pieceText, join, mergePieces} from './core.mjs'
import {ask, pool, readJsonl, chunk, ledgerTotals} from '../qa-formaliser/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const args = process.argv.slice(2), opt = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const [rowsFile, out] = args.filter(a => !a.startsWith('--'))
if (!rowsFile || !out) { console.error('usage: run.mjs <rows.jsonl> <out folder> [--buckets=..] [--engines=..] [--readers=..] [--budget=..] [--limit=..]'); process.exit(2) }
const buckets = (opt('buckets') ?? '21-40,41+').split(','), engines = (opt('engines') ?? 'agy:gemini-4-hydrogen-low,vibe:deepseek-v4-1-flash-1017').split(',')
const readers = (opt('readers') ?? 'brainvss,qa').split(','), budget = +(opt('budget') ?? 5)
const maxes = (opt('max') ?? '0,20').split(',').map(Number)
let rows = readJsonl(rowsFile).filter(r => buckets.includes(r.bucket))
if (opt('limit')) rows = rows.slice(0, +opt('limit'))
const cacheDir = joinPath(out, 'cache'); mkdirSync(cacheDir, {recursive: true})
const log = line => console.error(line)
const askOf = (stage, model) => prompt => ask(prompt, {stage, cacheDir, model, effort: 'low', budget})

// batches of texts: up to 6 texts or 300 words per call
function batches(items, wordsOf_) {
  const out = []; let cur = [], count = 0
  for (const it of items) { const n = wordsOf_(it); if (cur.length && (cur.length >= 6 || count + n > 300)) { out.push(cur); cur = []; count = 0 } cur.push(it); count += n }
  if (cur.length) out.push(cur)
  return out
}

// ---------- 1. the cut ----------
const cutsBy = engines.map(() => new Map())
await Promise.all(engines.map(async (model, e) => {
  const groups = batches(rows, r => wordsOf(r.text).length)
  await pool(groups.map(g => async () => {
    const got = blocks(await askOf('cut', model)(cutPrompt(g.map(r => r.text))))
    g.forEach((r, i) => cutsBy[e].set(r.id, got.has(i + 1) ? readCut(got.get(i + 1)) : []))
  }), 4)
  log(`cut ${model}: ${groups.length} calls`)
}))
const cuts = new Map()
for (const r of rows) {
  const tried = engines.map((m, e) => ({engine: m, pieces: cutsBy[e].get(r.id) ?? [], problems: checkCut(r.text, cutsBy[e].get(r.id) ?? [])}))
  let chosen = tried.find(t => !t.problems.length)
  if (!chosen) {
    const again = readCut(blocks(await askOf('cut-alone', engines[0])(cutPrompt([r.text]))).get(1) ?? [])
    if (!checkCut(r.text, again).length) chosen = {engine: engines[0] + ' (alone)', pieces: again, problems: []}
  }
  if (!chosen) chosen = {engine: 'whole', pieces: wholeCut(r.text), problems: []}
  const same = tried.length > 1 && tried.every(t => !t.problems.length && cutLines(t.pieces).join('|') === cutLines(tried[0].pieces).join('|'))
  cuts.set(r.id, {engine: chosen.engine, pieces: chosen.pieces, agree: same, tried: tried.map(t => ({engine: t.engine, cut: cutLines(t.pieces), problems: t.problems.slice(0, 5)}))})
}

// ---------- 2. attachments ----------
const attachBy = engines.map(() => new Map())
const needing = rows.filter(r => attachItems(cuts.get(r.id).pieces).length)
await Promise.all(engines.map(async (model, e) => {
  const groups = batches(needing, r => wordsOf(r.text).length)
  await pool(groups.map(g => async () => {
    const got = blocks(await askOf('attach', model)(attachPrompt(g.map(r => ({text: r.text, pieces: cuts.get(r.id).pieces})))))
    g.forEach((r, i) => attachBy[e].set(r.id, readAttach(got.get(i + 1) ?? [], cuts.get(r.id).pieces)))
  }), 4)
  log(`attach ${model}: ${groups.length} calls`)
}))

// ---------- 3. merge short pieces back (max words per piece; 0 = the clause-level cut), read the pieces ----------
const variants = new Map(maxes.map(max => [max, new Map(rows.map(r => [r.id, mergePieces(r.text, cuts.get(r.id).pieces, attachBy[0].get(r.id) ?? new Map(), max)]))]))
const jobMap = new Map()
for (const v of variants.values()) for (const r of rows) for (const p of v.get(r.id).pieces) if (p.kind !== 'literal') { const text = pieceText(r.text, p).text; jobMap.set(text, {text}) }
const jobs = [...jobMap.values()]
const readingsBy = {}
if (readers.includes('brainvss')) {
  const nlu = joinPath(import.meta.dirname, '../..')
  Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '2', SOP_NLU_BRAINVSS_READINGS: '1',
    SOP_NLU_BRAINVSS_MODEL: process.env.SOP_NLU_BRAINVSS_MODEL ?? joinPath(LOCAL_DATA, 'brainvss/model/current'),
    SOP_NLU_BRAINVSS_PYTHON: process.env.SOP_NLU_BRAINVSS_PYTHON ?? joinPath(homedir(), 'nlp-venv/bin/python')})
  const {createReader} = await import('../../lib/index.mjs')
  const {brainvss} = await import('../brainvss/index.mjs')
  let reader = null
  const m = new Map(), started = Date.now()
  for (const j of jobs) {
    reader ??= await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 120000})
    const {candidates, error} = await reader.propose(j.text)
    if (error && /timed out|worker exited/iu.test(error)) { await reader.close(); reader = null }
    m.set(j.text, candidates?.[0]?.sop ?? null)
  }
  await reader?.close()
  readingsBy.brainvss = m
  log(`brainvss: ${jobs.length} pieces, ${((Date.now() - started) / 1000).toFixed(0)} s`)
}
if (readers.includes('qa')) {
  const {formalise} = await import('../qa-formaliser/formalise.mjs')
  const texts = jobs.map(j => j.text)
  const res = await formalise(texts, {cacheDir, model: engines[0], budget, log})
  readingsBy.qa = new Map(texts.map((t, i) => [t, res[i].sop]))
}

// ---------- 4. join ----------
writeFileSync(joinPath(out, 'cuts.jsonl'), rows.map(r => {
  const c = cuts.get(r.id)
  return JSON.stringify({id: r.id, bucket: r.bucket, words: wordsOf(r.text).length, engine: c.engine, agree: c.agree, cut: cutLines(c.pieces),
    pieces: c.pieces.map(p => ({id: p.id, kind: p.kind, text: p.kind === 'literal' ? '(literal)' : pieceText(r.text, p).text})),
    attach: engines.map((m, e) => Object.fromEntries(attachBy[e].get(r.id) ?? [])), tried: c.tried})
}).join('\n') + '\n')
for (const [name, m] of Object.entries(readingsBy)) for (const [max, v] of variants) {
  const lines = rows.map(r => {
    const {pieces, merged} = v.get(r.id)
    const readings = new Map(pieces.map(p => [p.id, p.kind === 'literal' ? null : m.get(pieceText(r.text, p).text) ?? null]))
    const res = join(r.text, pieces, readings, attachBy[0].get(r.id) ?? new Map(), attachBy[1]?.get(r.id) ?? null)
    return {id: r.id, text: r.text, bucket: r.bucket, sop: res.sop, valid: res.valid, findings: res.findings, problems: res.problems, disputed: res.disputed, merged,
      pieces: pieces.map(p => ({id: p.id, kind: p.kind, text: p.kind === 'literal' ? null : pieceText(r.text, p).text, sop: readings.get(p.id)}))}
  })
  writeFileSync(joinPath(out, `readings-${name}-max${max}.jsonl`), lines.map(l => JSON.stringify(l)).join('\n') + '\n')
  const valid = lines.filter(l => l.valid).length, n = lines.reduce((s, l) => s + l.pieces.length, 0)
  console.log(`${name} max ${max}: ${valid}/${lines.length} valid; ${n} pieces; with a problem ${lines.filter(l => l.problems.length).length}; with a disputed attachment ${lines.filter(l => l.disputed.length).length}`)
}
const cutStats = [...cuts.values()]
console.log(`cuts: ${cutStats.filter(c => c.engine === engines[0]).length} by ${engines[0]}, ${cutStats.filter(c => c.engine !== engines[0]).map(c => c.engine).join(', ')}; both engines gave the same cut on ${cutStats.filter(c => c.agree).length}/${cutStats.length}`)
const t = ledgerTotals(joinPath(cacheDir, 'ledger.jsonl'))
console.log(`ledger: ${t.calls} calls, ${t.input} in, ${t.output} out, est. $${t.dollars.toFixed(3)}`)
