#!/usr/bin/env node
// Bulk labelling: after a threshold of rule.json was raised, takes back the auto-labels that no longer pass it.
//   node --max-old-space-size=24000 tests/benchmark/syntax/bulk/tighten.mjs [--dry]
// For every line of the provenance parts (verified/2026-11-29-bulk-general-NN.jsonl) whose score is now under its
// corpus's threshold: when the message's label is still that circuit with accepted_by agreement, the label is emptied
// (sop, accepted_by empty; source back to the corpus name, as the import wrote it) and the line leaves the provenance.
// Afterwards the chunks are routed again (route.mjs route after emptying routed/), so those messages go to Codex.
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {packageRoot, readArguments, readLabels, writeLabels, labelLine, normalForm, defaultSyntacticDir} from '../lib.mjs'
import {LOCAL_DATA, RUNS} from '../../../../lib/local-paths.mjs'

const {named} = readArguments(process.argv.slice(2))
const rule = JSON.parse(readFileSync(RUNS + '/2026-11-29-bulk-general/rule.json', 'utf8'))
const verified = packageRoot + '/../webmeet-dataset/legacy/annotations-syntax-v1/verified'
const corpus = new Map(readFileSync(LOCAL_DATA + '/bulk-general/population.jsonl', 'utf8').split('\n').filter(Boolean).map(l => { const m = JSON.parse(l); return [m.text, m.corpus] }))
const labels = readLabels(defaultSyntacticDir), changes = new Map(), stat = {lines: 0, kept: 0, takenBack: 0, labelChangedSince: 0}
const parts = readdirSync(verified).filter(f => /^2026-11-29-bulk-general-\d+\.jsonl$/u.test(f)).sort(), keep = new Map()
for (const f of parts) {
  keep.set(f, [])
  for (const line of readFileSync(`${verified}/${f}`, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(line), c = corpus.get(r.text), t = rule.thresholds[c]
    stat.lines++
    if (t !== undefined && r.score >= t) { keep.get(f).push(line); stat.kept++; continue }
    const now = labels.get(r.text)
    if (!now || now.accepted_by !== 'agreement' || now.core !== normalForm(r.text, r.sop)?.core) { stat.labelChangedSince++; keep.get(f).push(line); continue }
    changes.set(r.text, labelLine({text: r.text, label: '', source: c, accepted_by: ''})); stat.takenBack++
  }
}
console.log(JSON.stringify(stat))
if (!named.dry) {
  const w = writeLabels(labels, changes)
  for (const [f, lines] of keep) writeFileSync(`${verified}/${f}`, lines.length ? lines.join('\n') + '\n' : '')
  console.log(JSON.stringify({rows: w.rows, files: w.files.length, missing: w.missing.length}))
}
