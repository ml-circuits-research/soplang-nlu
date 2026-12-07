// Reads texts ({n, text}) live through lib/segmented-reader.mjs as lib/reader.mjs does (long-piece cut on), with the
// brainVSS model of SOP_NLU_BRAINVSS_MODEL; ENSEMBLE=1 turns the ensemble chooser on (rVSS SOP_NLU_RVSS_MODEL reads too),
// SOP_NLU_SHORT_CUTS chooses the short cuts. Output lines {n, text, sop, error, longCut, ms} (a reader file of
// ../2026-12-04-official-3/readers). The environment of ../2026-12-06-ensemble-chooser/read-ens.mjs.
//   ENSEMBLE=0|1 node read-full.mjs <texts.jsonl> <i/count> <out.jsonl>
import {appendFileSync, existsSync, readFileSync} from 'node:fs'
import {homedir} from 'node:os'
const [inFile, shard = '0/1', out] = process.argv.slice(2)
const [index, count] = shard.split('/').map(Number)
const python = homedir() + '/nlp-venv/bin/python'
Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
  SOP_STATIONS: 'webmeet-2026-11-27', SOP_NLU_BRAINVSS_READINGS: '1', SOP_NLU_BRAINVSS_PYTHON: python, SOP_NLU_RVSS_PYTHON: python})
const ens = process.env.ENSEMBLE === '1' ? '1' : '0'
const {brainvss} = await import('../../strategies/brainvss/index.mjs')
const {analyseSegments} = await import('../../lib/segmented-reader.mjs')
const {validateSyntax} = await import('../../lib/syntax.mjs')
const rows = readFileSync(inFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter((r, k) => k % count === index)
const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).n) : [])
let engine = null
for (const {n, text} of rows) {
  if (done.has(n)) continue
  if (!engine) engine = await brainvss.open({device: 'cpu', timeoutMs: 120000, ensemble: ens})
  const t0 = Date.now(); let line
  try {
    const result = await analyseSegments(engine, text, 1)
    const sop = (result.analyses ?? []).find(a => validateSyntax(text, a.sop).valid)?.sop ?? null
    line = {n, text, sop, error: sop ? null : result.error ?? 'no valid circuit', ...(result.longCut ? {longCut: true} : {})}
  } catch (error) { line = {n, text, sop: null, error: String(error?.message ?? error)} }
  line.ms = Date.now() - t0
  if (line.error && /timed out|exited|another request/u.test(line.error)) { await engine.close?.(); engine = null }
  appendFileSync(out, JSON.stringify(line) + '\n')
}
await engine?.close?.()
