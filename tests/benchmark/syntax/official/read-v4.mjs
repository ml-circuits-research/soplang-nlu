// Official v4 reader process: reads every count-th text of <run>/read.csv with one of the four supported strategies
// through the library API (createReader + propose, as a consumer would: long and short piece cuts included), CPU only.
// Output <run>/readers/<strategy>.<i>-of-<count>.jsonl, one line per text {n, text, sop, error, ms}; resumable (texts
// already in the file are skipped). The environment is the one of the v3 reads (webmeet-dataset
// tools/real-turns/read-segments.mjs): station model webmeet-2026-11-27, one thread, the installed models.
//   node tests/benchmark/syntax/official/read-v4.mjs <run> <spacy|rvss|brainvss|combvss> [i/count]
import {appendFileSync, existsSync, mkdirSync, readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join, resolve} from 'node:path'
const [runArg, name, shard = '0/1'] = process.argv.slice(2)
const STRATEGIES = ['spacy', 'rvss', 'brainvss', 'combvss']
if (!runArg || !STRATEGIES.includes(name)) { console.error('Usage: node read-v4.mjs <run> <' + STRATEGIES.join('|') + '> [i/count]'); process.exit(2) }
const run = resolve(runArg), [index, count] = shard.split('/').map(Number)
const trf = join(homedir(), 'models/sop-nlu-trf'), python = join(homedir(), 'nlp-venv/bin/python')
Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
  SOP_STATIONS: 'webmeet-2026-11-27', SOP_NLU_BRAINVSS_READINGS: '1',
  SOP_NLU_BRAINVSS_PYTHON: process.env.SOP_NLU_BRAINVSS_PYTHON ?? python, SOP_NLU_RVSS_PYTHON: process.env.SOP_NLU_RVSS_PYTHON ?? python,
  SOP_NLU_SYNTAX_PYTHON: process.env.SOP_NLU_SYNTAX_PYTHON ?? join(trf, 'python-trf-one'),
  SOP_NLU_SYNTAX_MODEL: process.env.SOP_NLU_SYNTAX_MODEL ?? join(trf, 'venv/lib/python3.12/site-packages/en_core_web_trf/en_core_web_trf-3.8.0')})
// the installed readers exactly: no switch of an earlier experiment may leak in
for (const k of ['SOP_NLU_BRAINVSS_ENSEMBLE', 'SOP_NLU_LONG_CUTS', 'SOP_NLU_SHORT_CUTS', 'SOP_NLU_READER_UNITS', 'SOP_NLU_BRAINVSS_MODEL', 'SOP_NLU_RVSS_MODEL', 'SOP_NLU_BRAINVSS_BEAM']) delete process.env[k]
const {createReader} = await import('../../../../lib/index.mjs')
const {readCsv} = await import('../lib.mjs')
const strategy = (await import(`../../../../strategies/${name}/index.mjs`))[name]
const [header, ...body] = readCsv(readFileSync(join(run, 'read.csv'), 'utf8'))
const rows = body.filter(r => r.length >= 2).map(r => ({n: Number(r[header.indexOf('n')]), text: r[header.indexOf('text')]})).filter((_, k) => k % count === index)
const out = join(run, 'readers', `${name}.${index}-of-${count}.jsonl`)
mkdirSync(join(run, 'readers'), {recursive: true})
const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).n) : [])
let reader = null
for (const {n, text} of rows) {
  if (done.has(n)) continue
  reader ??= await createReader({strategy, device: 'cpu', timeoutMs: 120000})
  const t0 = Date.now()
  let line
  try {
    const {candidates, error} = await reader.propose(text)
    line = {n, text, sop: candidates[0]?.sop ?? null, error: error ?? null}
  } catch (error) { line = {n, text, sop: null, error: String(error?.message ?? error)} }
  if (line.error && /timed out|worker exited|another request/iu.test(line.error)) { await reader.close().catch(() => {}); reader = null }
  appendFileSync(out, JSON.stringify({...line, ms: Date.now() - t0}) + '\n')
}
await reader?.close()
