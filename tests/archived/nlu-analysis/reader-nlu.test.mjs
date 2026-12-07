// The old `nlu` schema checks of the reader (archived 2026-12-07): they need the sop-knowledge-worlds checkout beside
// soplang-nlu (or SOP_KNOWLEDGE_DIR). Moved from tests/reader.test.mjs.
import assert from 'node:assert/strict'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {createReader} from '../../../lib/reader.mjs'

test('retains a rejected native circuit with its actual source failure', {skip: !process.env.SOP_KNOWLEDGE_DIR}, async () => {
  const knowledgeDir = process.env.SOP_KNOWLEDGE_DIR
  const sop = '@c nlu.clause form=imperative predicate="invented"'
  const strategy = {name:'fixture',open:async () => ({
    analyse:async () => ({analyses:[{sop}]}),close:async () => {}
  })}
  const reader = await createReader({strategy,knowledgeDir})
  try {
    const result = await reader.propose('Move')
    assert.deepEqual(result.candidates, [])
    assert.equal(result.rejected[0].sop,sop)
    assert.equal(result.rejected[0].check.sourceValid,false)
  } finally { await reader.close() }
})

test('native reading budget follows rejection and keeps engine order', async () => {
  const knowledgeDir = process.env.SOP_KNOWLEDGE_DIR ??
    fileURLToPath(new URL('../../../../sop-knowledge-worlds',import.meta.url))
  const bad = '@c nlu.clause form=imperative predicate="Invent"'
  const secondBad = '@c nlu.clause form=bogus predicate="Draw"'
  const first = '@c nlu.clause form=fragment unresolved="Draw"'
  const second = '@c nlu.clause form=imperative predicate="Draw"'
  const third = '@c nlu.clause form=nonfinite predicate="Draw"'
  const strategy = {name:'ranked',open:async configuration => ({
    analyse:async () => {
      assert.equal(configuration.maxReadings,undefined)
      return {analyses:[bad,first,secondBad,second,third].map(sop=>({sop})),
        analysisDiagnostics:{status:'partial'}}
    },close() {}
  })}
  for (const maxReadings of [undefined,1,2]) {
    const reader = await createReader({strategy,knowledgeDir,maxReadings})
    try {
      const result = await reader.propose('Draw')
      assert.deepEqual(result.candidates.map(({sop})=>sop),maxReadings===2?[first,second]:[first])
      assert.deepEqual(result.rejected.map(({sop})=>sop),[bad,secondBad])
      assert.equal(result.analysisDiagnostics.status,'partial')
      assert.equal(result.error,null)
      assert.equal(result.candidateCount,maxReadings??1)
      assert.equal(result.multipleInterpretations,maxReadings===2)
    } finally {await reader.close()}
  }
  await assert.rejects(createReader({strategy,maxReadings:3}),/maxReadings must be 1 or 2/)
})
