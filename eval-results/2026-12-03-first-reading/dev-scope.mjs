// Text-only exclusion against benchmark rows, long documents, cuts and their sentences.
import {readdirSync} from 'node:fs'
import {join} from 'node:path'
import {messagesOf} from '../../strategies/rvss/data/run-spacy.mjs'
import {squash} from '../../strategies/rvss/eval/common.mjs'
import {readJsonl, readSample} from '../../tests/benchmark/syntax/lib.mjs'

const root = '.local-data/rvss/at-d24/dataset/nlu'
const held = new Set(messagesOf(root).map(r => squash(r.text)))
function addDocument(value) {
  if (!value || typeof value !== 'object') return
  for (const [key, field] of Object.entries(value)) {
    if (key === 'text' && typeof field === 'string') {
      held.add(squash(field))
      for (const sentence of field.split(/(?<=[.!?])\s+|\n+/u)) held.add(squash(sentence))
    } else addDocument(field)
  }
}
for (const path of readdirSync(root, {recursive: true}).filter(f => f.endsWith('.jsonl'))) {
  for (const row of readJsonl(join(root, path))) addDocument(row)
}
for (const row of readSample('eval-results/2026-11-30-official-1/sample.json.gz')) held.add(squash(row.text))
for (const {id, text} of readJsonl('.local-data/brainvss/e1/v11/dev.inputs.jsonl')) {
  if (!held.has(squash(text))) console.log(JSON.stringify(id))
}
