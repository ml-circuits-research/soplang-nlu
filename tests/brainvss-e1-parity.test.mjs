// brainVSS E1: the parity test between the training records and the reader (strategies/brainvss/e1/rootcause/parity_check.py).
// Writes records v6 for the first 200 dev messages with the current prep.py, then replays them through the reader's own
// code (decode.Reader.ctx/run and the forced loop step_word) and fails on any difference above floating-point tolerance:
// context fields, decision scores, legal options, kinds/ranks of the loop's decisions. Run after every change to
// prep.py, decode.py, model.py, train.py or context.py. Skipped when the local data or the model is missing.
import assert from 'node:assert/strict'
import test from 'node:test'
import {existsSync, mkdirSync, readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {LOCAL_DATA} from '../lib/local-paths.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const py = '/home/salboaie/nlp-venv/bin/python'
const E = LOCAL_DATA + '/brainvss/e1'
const R = LOCAL_DATA + '/rvss/model'
const run = process.env.E1_PARITY_RUN ?? E + '/runs/e1rp-k3'
const have = [py, E + '/dev.jsonl', run + '/model.pt', R + '/stations.jsonl'].every(f => existsSync(f))

test('E1 training records and reading agree on 200 dev messages (records v6)', {skip: !have && 'local data or model missing', timeout: 1800000}, () => {
  const out = E + '/parity/test'
  mkdirSync(out, {recursive: true})
  const env = {...process.env, CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1'}
  const S = root + 'strategies/brainvss/e1'
  execFileSync(py, [S + '/prep.py', 'eval', E + '/dev.jsonl', R + '/stations.jsonl,' + R + '/stations-fresh-f.jsonl', out + '/dev200',
    '--workers', '1', '--live', '--rp', '--mwire', '--parity2', '--limit', '200'], {env, stdio: 'pipe', maxBuffer: 1 << 26})
  let failed = null
  try {
    execFileSync(py, [S + '/rootcause/parity_check.py', run, out + '/dev200', E + '/dev.jsonl', out + '/dev200-parity.json',
      '--rp', '--mwire', '--parity2', '--forced', '--tol', '0.005', '--fail'], {env, stdio: 'pipe', maxBuffer: 1 << 26})
  } catch (e) { failed = e }
  const res = JSON.parse(readFileSync(out + '/dev200-parity.json', 'utf8'))
  assert.equal(failed, null, 'parity differences: ' + JSON.stringify(res.total) + ' ' + JSON.stringify(res.fields_differ).slice(0, 2000))
  assert.deepEqual([res.total.fields, res.total.scores, res.total.legality, res.total.loop], [0, 0, 0, 0])
  assert.equal(res.forced['records whose loop decision has another kind or rank'] ?? 0, 0)
})

// --ctx-role (docs/results/2026-12-05-c19-ctx-role): the contextual word-role channel. The records' channel is made by the
// tagger saved in the model (tagger.py annotate --model), as the reader runs it; then the same replay. E1_PARITY_CTX_RUN:
// a model with the channel (default the c19 run); the record flags of v16 (--valid-rules 1 --held-conjuncts).
const ctxRun = process.env.E1_PARITY_CTX_RUN ?? E + '/runs/v16ns-ka-c19'
const haveCtx = [py, E + '/dev.jsonl', ctxRun + '/model.pt', R + '/stations.jsonl'].every(f => existsSync(f))

test('E1 --ctx-role: training records and reading agree on 200 dev messages (records v6, v16 flags)', {skip: !haveCtx && 'local data or ctx-role model missing', timeout: 3600000}, () => {
  const out = E + '/parity/test-ctx'
  mkdirSync(out, {recursive: true})
  const env = {...process.env, CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1'}
  const S = root + 'strategies/brainvss/e1'
  const st = [R + '/stations.jsonl', R + '/stations-fresh-f.jsonl'].join(',')
  const flags = ['--rp', '--mwire', '--parity2', '--valid-rules', '1', '--held-conjuncts']
  execFileSync(py, [S + '/prep.py', 'eval', E + '/dev.jsonl', st, out + '/dev200', '--workers', '1', '--live', ...flags, '--limit', '200'], {env, stdio: 'pipe', maxBuffer: 1 << 26})
  execFileSync(py, [root + 'strategies/brainvss/ctxrole/tagger.py', 'annotate', '--records', out + '/dev200', '--model', ctxRun, '--device', 'cpu', '--threads', '2'], {env, stdio: 'pipe', maxBuffer: 1 << 26})
  let failed = null
  try {
    execFileSync(py, [S + '/rootcause/parity_check.py', ctxRun, out + '/dev200', E + '/dev.jsonl', out + '/dev200-parity.json',
      ...flags, '--stations', st, '--forced', '--tol', '0.005', '--fail'], {env, stdio: 'pipe', maxBuffer: 1 << 26})
  } catch (e) { failed = e }
  const res = JSON.parse(readFileSync(out + '/dev200-parity.json', 'utf8'))
  assert.equal(failed, null, 'parity differences: ' + JSON.stringify(res.total) + ' ' + JSON.stringify(res.fields_differ).slice(0, 2000))
  assert.deepEqual([res.total.fields, res.total.scores, res.total.legality, res.total.loop], [0, 0, 0, 0])
  assert.equal(res.forced['records whose loop decision has another kind or rank'] ?? 0, 0)
})
