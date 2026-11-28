#!/usr/bin/env node
// Reads jsonl lines {text, sop, ...} on stdin and writes each line back with `input` (what the verifier reads: the
// circuit in its normal form, see represent.mjs) and `valid`. score.py runs it before scoring.
import {createInterface} from 'node:readline'
import {modelInput} from './represent.mjs'

for await (const line of createInterface({input: process.stdin, crlfDelay: Infinity})) {
  if (!line.trim()) continue
  const row = JSON.parse(line)
  const model = typeof row.text === 'string' ? modelInput(row.text, row.sop) : null
  process.stdout.write(JSON.stringify({...row, input: model?.input ?? null, valid: Boolean(model)}) + '\n')
}
