// Live grammar regressions. Use the same spaCy pipeline for the greedy and beam readers.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createReader} from '../lib/reader.mjs'
import {spacyDirect} from '../strategies/spacy-direct/index.mjs'
import {spacy} from '../strategies/spacy/index.mjs'

const skip = !process.env.SOP_NLU_SYNTAX_MODEL && 'Set SOP_NLU_SYNTAX_MODEL to run spaCy'
for (const strategy of [spacyDirect, spacy]) {
  test(strategy.name + ' separates clock markers from first-person auxiliaries', {skip}, async () => {
    const reader = await createReader({strategy})
    async function read(text) {
      const response = await reader.propose(text)
      assert.ok(response.candidates.length, response.error ?? text)
      return response.candidates[0].sop
    }
    try {
      const correction = await read('No, make that 9:30 am on the 4th of March.')
      assert.doesNotMatch(correction, /(?:verb|auxiliary)="[^"]*\bam"/iu)
      assert.match(correction, /verb="make"/u)
      const mixed = await read('I am leaving at 6:05 am.')
      assert.equal(mixed.match(/auxiliary="am"/gu)?.length, 1)
      assert.match(mixed, /verb="leaving"/u)
      assert.match(await read('At 7, am I supposed to be there?'), /auxiliary="am"/u)
      assert.match(await read('I am late.'), /verb="am"/u)
    } finally {
      await reader.close()
    }
  })
}
