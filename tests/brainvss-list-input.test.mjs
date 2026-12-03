import assert from 'node:assert/strict'
import {chmodSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {createReader} from '../lib/index.mjs'
import {brainvss} from '../strategies/brainvss/index.mjs'

test('brainVSS retries a failed list with the original gaps and preserves an ordinary failure', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'reader-list-test-'))
  const worker = join(dir, 'fake-worker.cjs')
  writeFileSync(worker, `#!/usr/bin/env node
const lines = require('node:readline').createInterface({input: process.stdin})
console.log(JSON.stringify({ready:true}))
lines.on('line', line => {
  const {id, words, gaps} = JSON.parse(line)
  const moves = [{op:'open', t:'clause', h:0, at:'top'},
    ...words.map(() => ({op:'place', key:'modifier'})), {op:'close', atoms:[['form','fragment']]}]
  const greedy = gaps[words.indexOf('A') + 1] === '.' ? {moves} : {error:'No candidate on call ' + id}
  console.log(JSON.stringify({id, greedy}))
})
`)
  chmodSync(worker, 0o700)
  try {
    const reader = await createReader({strategy:brainvss, python:worker, readings:1, beam:1})
    try {
      const recovered = await reader.propose('Options:\nA. red\nB. blue')
      assert.equal(recovered.candidates.length, 1)
      assert.equal(recovered.candidates[0].check.valid, true)
      // One failed segment call precedes the two whole-list fallback calls.
      assert.equal((await reader.propose('No list\non this line')).error, 'No candidate on call 4')
      assert.equal((await reader.propose('Still no list')).error, 'No candidate on call 5')
    } finally { await reader.close() }
  } finally { rmSync(dir, {recursive:true, force:true}) }
})
