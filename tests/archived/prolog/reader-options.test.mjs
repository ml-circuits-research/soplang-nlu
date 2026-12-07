import assert from 'node:assert/strict'
import test from 'node:test'
import {createReader} from '../../../lib/reader.mjs'
import {prolog} from '../../../strategies/prolog/index.mjs'

test('symbolic Prolog refuses model options before opening the engine', async () => {
  for (const option of [{modelPath:'examples.json'}, {worldsOnly:false}, {model:{examples:[]}}]) {
    await assert.rejects(createReader({strategy:prolog,...option}), /Unsupported symbolic Prolog options/)
  }
})
