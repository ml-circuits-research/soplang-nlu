// One-off: hmm-rules (strategies/hmm-rules; a hidden Markov model learned from raw text plus hand-written rules, Node.js
// only) on the 1,600 messages of the seed-1 official sample, as a file for run-official.mjs --from hmm-rules.sample=<file>.
//   node hmm-rules-read.mjs [inputs.jsonl] [out.jsonl] [--model <model.json>]
// Lines: {id, text, sop, error, ms}; sop is null when the reader gave no circuit or its circuit failed validateSyntax
// (the reader of lib/index.mjs returns only valid circuits). The summary (counts, median ms) goes to <out>.summary.json.
import {readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'

const root = '/home/salboaie/work/sopworlds/soplang-nlu/', here = join(root, '.local-data/official/2026-11-30-official-1')
const {createReader} = await import(join(root, 'lib/index.mjs'))
const {hmmRules} = await import(join(root, 'strategies/hmm-rules/index.mjs'))

const argv = process.argv.slice(2)
const at = argv.indexOf('--model')
const model = at >= 0 ? resolve(argv.splice(at, 2)[1]) : undefined
const input = resolve(argv[0] ?? join(here, 'inputs.jsonl')), output = resolve(argv[1] ?? join(here, 'hmm-rules-outputs.jsonl'))

const messages = readFileSync(input, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
const opened = performance.now()
const reader = await createReader({strategy: hmmRules, ...model ? {model} : {}})
const loadMs = performance.now() - opened
const rows = []
for (const {id, text} of messages) {
  const start = performance.now()
  const {candidates, error} = await reader.propose(text)
  rows.push({id, text, sop: candidates[0]?.sop ?? null, error: candidates.length ? null : error ?? 'no circuit', ms: Number((performance.now() - start).toFixed(2))})
}
await reader.close()
writeFileSync(output, rows.map(row => JSON.stringify(row)).join('\n') + '\n')
const times = rows.map(row => row.ms).sort((a, b) => a - b)
const quantile = q => times[Math.min(times.length - 1, Math.floor(q * times.length))]
const errors = {}
for (const row of rows) if (!row.sop) errors[row.error] = (errors[row.error] ?? 0) + 1
const summary = {reader: 'hmm-rules', model: model ?? 'strategies/hmm-rules/model/model.json', messages: rows.length, withCircuit: rows.filter(row => row.sop).length,
  noCircuit: rows.filter(row => !row.sop).length, modelLoadMs: Number(loadMs.toFixed(1)), medianMs: quantile(0.5), p90Ms: quantile(0.9), p99Ms: quantile(0.99), maxMs: times.at(-1),
  totalMs: Number(times.reduce((a, b) => a + b, 0).toFixed(1)), errors}
writeFileSync(output.replace(/\.jsonl$/u, '') + '.summary.json', JSON.stringify(summary, null, 2) + '\n')
console.log(JSON.stringify(summary, null, 2))
