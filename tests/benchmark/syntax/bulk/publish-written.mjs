#!/usr/bin/env node
// Bulk labelling: publishes the circuits Codex wrote (write-batch.mjs) for one write step: every valid circuit
// (validateSyntax) becomes the label of its message when the message has no label yet; source codex, accepted_by codex.
// No judge pass (owner 2026-11-29: one Codex pass). Messages are found by text.
//   node --max-old-space-size=24000 tests/benchmark/syntax/bulk/publish-written.mjs <write step folder> [--dry]
import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readArguments, readLabels, writeLabels, labelLine, defaultSyntacticDir} from '../lib.mjs'
import {validateSyntax} from '../../../../lib/syntax.mjs'

const {words, named} = readArguments(process.argv.slice(2))
const dir = resolve(words[0])
const labels = readLabels(defaultSyntacticDir), changes = new Map(), stat = {packets: 0, circuits: 0, labelled: 0, alreadyLabelled: 0, invalid: 0, gone: 0}
for (const name of readdirSync(dir).filter(n => /^packet-\d+\.circuits\.jsonl$/u.test(n)).sort()) {
  stat.packets++
  for (const line of readFileSync(join(dir, name), 'utf8').split('\n').filter(Boolean)) {
    const {text, sop} = JSON.parse(line); stat.circuits++
    if (!labels.files.has(text)) { stat.gone++; continue }
    if (labels.get(text) || changes.has(text)) { stat.alreadyLabelled++; continue }
    if (!validateSyntax(text, sop).valid) { stat.invalid++; continue }
    changes.set(text, labelLine({text, label: sop, source: 'codex', accepted_by: 'codex'})); stat.labelled++
  }
}
console.log(JSON.stringify(stat))
if (!named.dry) { const r = writeLabels(labels, changes); console.log(JSON.stringify({rows: r.rows, files: r.files.length, missing: r.missing.length})) }
