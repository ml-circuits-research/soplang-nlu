import assert from 'node:assert/strict'
import test from 'node:test'
import {createReader} from '../lib/reader.mjs'

test('retains third-party results within the public reading budget', async () => {
  const candidates = ['example','second','third'].map(sop=>({sop,confidence:0.8}))
  const strategy = {name:'fixture',open:async () => ({
    propose:async text => ({text,candidates,status:'partial'}),close:async () => {}
  })}
  const reader = await createReader({strategy})
  try {
    assert.ok((await reader.propose({context:[]})).error)
    const result = await reader.propose('Nothing!')
    assert.deepEqual(result,{text:'Nothing!',candidates:candidates.slice(0,1),status:'partial'})
  } finally {
    await reader.close()
  }
})

test('syntax readers cap advertised capacity at the requested number of readings', async () => {
  const strategy = {name: 'many', schema: 'syntax', open: async () => ({
    maxReadings: 3,
    analyse: async () => ({analyses: ['imperative', 'declarative', 'interrogative'].map(form =>
      ({sop: `@c syntax.clause form=${form} verb="Go"`}))})
  })}
  for (const readings of [undefined, 2, 3]) {
    const reader = await createReader({strategy, readings})
    try { assert.equal((await reader.propose('Go')).candidateCount, readings ?? 1) }
    finally { await reader.close() }
  }
})

test('dispatches to the native analysis path and never synthesizes a fallback reading', async () => {
  const source = 'Echo!'
  const sop = '@c nlu.clause form=fragment unresolved="Echo" terminator="!"'
  let called = false
  const strategy = {name: 'native', open: async () => ({
    analyse(text) {
      assert.equal(text, source)
      called = true
      return {analyses: [{sop}], analysisDiagnostics: {solver: 'fixture'}}
    },
    propose() { throw Error('Legacy generator invoked during native inference') },
    close() {}
  })}
  const reader = await createReader({strategy})
  try {
    const result = await reader.propose(source)
    assert.ok(called)
    assert.deepEqual(result.candidates.map(candidate => candidate.sop), [sop])
    assert.equal(result.legacy, undefined)
  } finally { await reader.close() }
})
