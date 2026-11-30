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

const root = fileURLToPath(new URL('..', import.meta.url))
const py = '/home/salboaie/nlp-venv/bin/python'
const E = root + '.local-data/brainvss/e1'
const R = root + '.local-data/rvss/model'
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
