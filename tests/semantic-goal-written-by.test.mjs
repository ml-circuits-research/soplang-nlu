// The written_by and generator columns of rows stored by storeBatch (train-by-judging.mjs) for write-rare.mjs.
// Batch b0007 of write-rare.mjs ran with a storeBatch that took only a string, so a per-row writer function was stored
// as its source text and the generator column was lost; storedWriterColumns now calls it and refuses such values.
import test from 'node:test'
import assert from 'node:assert/strict'
import {checkWrittenBy, storedWriterColumns} from './benchmark/semantic-goal/train-by-judging.mjs'

const writtenBy = row => row.synthetic ? 'qwen-gen+qwen-write' : 'qwen-write'
const extra = row => row.synthetic ? {generator: JSON.stringify(row.generator)} : {}

test('a per-row writer function gives the writer names, and the generator column for generated rows', () => {
  const gen = {type: 'opinion', way: 'dialogue', seed: 7}
  assert.deepEqual(storedWriterColumns({synthetic: true, generator: gen}, {writtenBy, extra}), {written_by: 'qwen-gen+qwen-write', generator: JSON.stringify(gen)})
  assert.deepEqual(storedWriterColumns({source: 'oasst2'}, {writtenBy, extra}), {written_by: 'qwen-write'})
})

test('a string writer, the default and the extra writers', () => {
  assert.deepEqual(storedWriterColumns({}, {writtenBy: 'qwen-write'}), {written_by: 'qwen-write'})
  assert.deepEqual(storedWriterColumns({}, {rulesCommit: '3e0531f', writers: new Set(['qwen-ref-fix', 'qwen-fix'])}), {written_by: 'goal-rules-3e0531f+qwen-fix+qwen-ref-fix'})
})

test('the source text of a function (the b0007 defect) or a non-string extra column is refused', () => {
  assert.throws(() => checkWrittenBy(String(writtenBy)), /not a list of writer names/u)
  assert.throws(() => storedWriterColumns({}, {writtenBy: () => 'a b'}), /not a list of writer names/u)
  assert.throws(() => storedWriterColumns({}, {writtenBy: 'qwen-write', extra: () => ({generator: {type: 'x'}})}), /not a string/u)
})
