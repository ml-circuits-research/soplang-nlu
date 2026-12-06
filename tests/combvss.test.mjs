// combvss = brainVSS + rVSS with the ensemble chooser; brainVSS alone no longer turns the chooser on by itself.
import assert from 'node:assert/strict'
import {chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {homedir, tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {createReader, validateSyntax} from '../lib/index.mjs'
import {brainvss, installedModel} from '../strategies/brainvss/index.mjs'
import {combvss} from '../strategies/combvss/index.mjs'

// a fake worker: one fixed valid path, so the strategy opens without a model
function fakeModel() {
  const dir = mkdtempSync(join(tmpdir(), 'combvss-'))
  const python = join(dir, 'worker.cjs')
  writeFileSync(python, `#!/usr/bin/env node
const lines = require('node:readline').createInterface({input: process.stdin})
console.log(JSON.stringify({ready:true}))
lines.on('line', line => {
  const {id} = JSON.parse(line)
  const g = {logp: -1, moves: [{op:'open', t:'clause', h:0, at:'top'}, {op:'place', key:'verb'}, {op:'close', atoms:[['form','imperative']]}]}
  console.log(JSON.stringify({id, greedy: g, nbest: [g]}))
})
`)
  chmodSync(python, 0o700)
  // an ensemble file that loadEnsemble rejects: opening fails exactly when the chooser is turned on
  writeFileSync(join(dir, 'first-reading-ens.json'), '{}')
  return {dir, python}
}

test('brainvss reads alone by default; combvss always turns the chooser on', async () => {
  const {dir, python} = fakeModel()
  const saved = process.env.SOP_NLU_BRAINVSS_ENSEMBLE
  delete process.env.SOP_NLU_BRAINVSS_ENSEMBLE
  try {
    const reader = await createReader({strategy: brainvss, python, modelPath: dir})
    try { assert.match((await reader.propose('Go!')).candidates[0].sop, /form=imperative/u) } finally { await reader.close() }
    await assert.rejects(createReader({strategy: combvss, python, modelPath: dir}), /invalid ensemble weights/u)
    process.env.SOP_NLU_BRAINVSS_ENSEMBLE = '0'   // the brainVSS switch does not turn combvss off
    await assert.rejects(createReader({strategy: combvss, python, modelPath: dir}), /invalid ensemble weights/u)
    await assert.rejects(createReader({strategy: combvss, python, modelPath: dir, beam: 1}), /beam > 1/u)
    assert.equal(combvss.name, 'combvss')
    assert.equal(combvss.schema, 'syntax')
  } finally {
    if (saved === undefined) delete process.env.SOP_NLU_BRAINVSS_ENSEMBLE; else process.env.SOP_NLU_BRAINVSS_ENSEMBLE = saved
    rmSync(dir, {recursive: true, force: true})
  }
})

// smoke test with the installed models (skipped where they are missing)
const venv = join(homedir(), 'nlp-venv/bin/python')
const installed = existsSync(join(installedModel, 'first-reading-ens.json')) && existsSync(venv)
test('combvss reads with the installed brainVSS and rVSS models', {skip: !installed && 'installed models missing', timeout: 600000}, async () => {
  const text = 'Show me my meetings for tomorrow.'
  const reader = await createReader({strategy: combvss, python: venv, rvssPython: venv})
  try {
    const {candidates, error} = await reader.propose(text)
    assert.equal(error ?? null, null)
    assert.ok(validateSyntax(text, candidates[0].sop).valid)
  } finally { await reader.close() }
})
