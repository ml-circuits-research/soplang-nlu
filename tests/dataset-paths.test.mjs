// The one train/eval rule of lib/dataset-paths.mjs: a folder named `eval` or `legacy` never reaches training.
import test from 'node:test'
import assert from 'node:assert/strict'
import {CA_EVAL, CA_TRAIN, LEGACY, LEGACY_SEMANTIC, NLU_EVAL, SG_EVAL, SG_TRAIN, SYNTAX_TRAIN, isEvalPath, isLegacyPath, notForTraining, trainingOnly} from '../lib/dataset-paths.mjs'

test('evaluation and legacy paths never reach training', () => {
  for (const path of [NLU_EVAL, SG_EVAL, CA_EVAL, CA_EVAL + '/sgd/0001.csv', 'syntax/eval/real-turns/sample.jsonl']) assert.ok(isEvalPath(path) && notForTraining(path), path)
  for (const path of [LEGACY, LEGACY_SEMANTIC + '/drawing/style-01.csv', 'legacy/rephrasing/train.jsonl']) {
    assert.ok(isLegacyPath(path) && notForTraining(path), path)
    assert.throws(() => trainingOnly(SYNTAX_TRAIN, path), /legacy data may not be read for training/u)
  }
  assert.throws(() => trainingOnly(NLU_EVAL), /evaluation data may not be read for training/u)
  for (const path of [SYNTAX_TRAIN, SG_TRAIN, CA_TRAIN, 'tests/benchmark/legacy-schemas/x.sop', 'syntax/train/general/evaluation/0001.csv']) assert.ok(!notForTraining(path), path)
  assert.equal(trainingOnly(SYNTAX_TRAIN), SYNTAX_TRAIN)
})

test('the eval folder of corpus-annotations is one of the held-out places', async () => {
  const {datasetEvalDirs} = await import('../lib/dataset-paths.mjs')
  const {existsSync} = await import('node:fs')
  if (!existsSync(CA_EVAL)) return   // a checkout without the dataset
  assert.ok(datasetEvalDirs().includes(CA_EVAL))
})

test('released texts (the old eval rows moved to training) never include a text still held out in the dataset', async () => {
  const {releasedTexts, datasetEvalDirs, textsOfFile} = await import('../lib/dataset-paths.mjs')
  const {readdirSync, statSync} = await import('node:fs')
  const {join} = await import('node:path')
  const released = releasedTexts()
  if (!released.size) return   // a checkout without the dataset
  const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
  for (const dir of datasetEvalDirs()) for (const f of walk(dir)) for (const t of textsOfFile(f)) assert.ok(!released.has(t), `${f}: ${t.slice(0, 60)}`)
})
