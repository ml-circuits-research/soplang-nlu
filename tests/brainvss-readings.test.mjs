import assert from 'node:assert/strict'
import {chmodSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {createReader} from '../lib/index.mjs'
import {brainvss} from '../strategies/brainvss/index.mjs'

test('brainVSS returns one valid first choice and honors the requested prefix', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'brainvss-readings-'))
  const python = join(dir, 'worker.cjs')
  writeFileSync(python, `#!/usr/bin/env node
const lines = require('node:readline').createInterface({input: process.stdin})
console.log(JSON.stringify({ready:true}))
lines.on('line', line => {
  const {id, beam, words, stars} = JSON.parse(line)
  if (stars) {
    const cosines = stars.map(c => Number(c.tree.wires[0].t === 'clause.interrogative'))
    console.log(JSON.stringify({id, cosines}))
    return
  }
  const path = (form, logp) => ({logp, moves:[
    {op:'open', t:'clause', h:0, at:'top'},
    {op:'place', key:form === 'fragment' ? 'modifier' : 'verb'},
    {op:'close', atoms:[['form',form]]}
  ]})
  const g = path('imperative', -2)
  const greedy = words[0] === 'Wait' ? {error:'invalid greedy'} : g
  const nbest = beam > 1 ? [path('declarative', -1), path('fragment', -1.2), g, g, path('interrogative', -3)] : []
  console.log(JSON.stringify({id, greedy, nbest}))
})
`)
  chmodSync(python, 0o700)
  try {
    for (const readings of [undefined, 1, 2, 3]) {
      const reader = await createReader({strategy: brainvss, python, modelPath: dir, readings})
      try {
        const result = await reader.propose('Go!')
        assert.deepEqual(result.candidates.map(c => /form=(\w+)/u.exec(c.sop)[1]),
          ['imperative', 'declarative', 'fragment'].slice(0, readings ?? 1))
        assert.match((await reader.propose('Wait!')).candidates[0].sop, /form=declarative/u)
      } finally { await reader.close() }
    }
    // Select a valid path outside the one-nat list through the same worker protocol as c7.
    writeFileSync(join(dir, 'first-reading.json'), JSON.stringify({margin: 1, greedy: 0, wires: 0, clauses: 0, cosine: 10}))
    for (const readings of [undefined, 2, 3]) {
      const reader = await createReader({strategy: brainvss, python, modelPath: dir, readings})
      try {
        const result = await reader.propose('Go!')
        assert.deepEqual(result.candidates.map(c => /form=(\w+)/u.exec(c.sop)[1]),
          ['interrogative', 'imperative', 'declarative'].slice(0, readings ?? 1))
      } finally { await reader.close() }
    }
    await assert.rejects(createReader({strategy: brainvss, readings: 4}), /readings must be/)
  } finally { rmSync(dir, {recursive:true, force:true}) }
})
