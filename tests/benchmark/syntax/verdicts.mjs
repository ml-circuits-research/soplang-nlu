// The command line of the verdict store (verdict-store.mjs: webmeet-dataset/annotations/syntax/v1/judged/). Every
// judging tool reads its earlier verdicts and writes its new ones through it; no verdict is kept in a side file.
//   node verdicts.mjs todo <pairs.jsonl[,more]> <todo.jsonl>
//       the owner's scheme, first step: a pair ({text, sop[, core, form]}) whose circuit equals the label or a variant
//       of its row (nlu/ or syntactic/), or that has a verdict in the store for the same (text, core), needs no judge;
//       the others are written to <todo.jsonl> (the input of hybrid-judge.sh). Prints the counts.
//   node verdicts.mjs lookup <pairs.jsonl[,more]> [--labels]
//       prints the store's verdict of every pair that has one, as JSONL {text, core, form, sop, grade, note, judge}
//       (core: the pair's own, else the normal-form core; form: the normal-form core); --labels adds a pair equal to a
//       label or variant as grade L9 (judge "label"). For the fitting and scoring scripts: give them
//       `<(node verdicts.mjs lookup ...)` as their verdict file.
//   node verdicts.mjs add <verdicts.jsonl> --run <YYYY-MM-DD-name> [--no-variants] [--dry-run | --store]
//       writes the judge's new verdicts ({text, sop, grade, note, judge[, route, readers]}) into the store as one new
//       file <run>.jsonl, and publishes the accepted ones as variants (L10; not those of the local Qwen judge alone,
//       not evaluation-only texts). Prints the counts. --dry-run counts what would be written and writes nothing
//       (a test of a workflow); --store is the default, written out for callers that always pass a mode.
import {readFileSync, writeFileSync, existsSync} from 'node:fs'
import {readArguments} from './lib.mjs'
import {splitPairs, storeLine, writeVerdicts, publishVariants} from './verdict-store.mjs'

const {words, named} = readArguments(process.argv.slice(2))
const [command, first, second] = words
const jl = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []
const jsonl = rows => rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')
const usage = () => { console.error('Usage: node verdicts.mjs todo <pairs.jsonl[,more]> <todo.jsonl> | lookup <pairs.jsonl[,more]> [--labels] | add <verdicts.jsonl> --run <name> [--no-variants] [--dry-run]'); process.exit(2) }

if (command === 'todo') {
  if (!first || !second) usage()
  const {todo, counts} = splitPairs(first.split(','))
  writeFileSync(second, jsonl(todo)); console.log(JSON.stringify(counts))
} else if (command === 'lookup') {
  if (!first) usage()
  const {known, counts} = splitPairs(first.split(','), {labels: Boolean(named.labels)})
  process.stdout.write(jsonl(known)); console.error(JSON.stringify(counts))
} else if (command === 'add') {
  if (!first || typeof named.run !== 'string') usage()
  const lines = jl(first).map(v => storeLine(v, {run: named.run})).filter(Boolean)
  const dryRun = Boolean(named['dry-run'])
  const r = writeVerdicts(lines, {run: named.run, dryRun})
  const conflicted = new Set(r.conflicts.map(c => c.text + '\0' + c.core))
  const variants = named['no-variants'] ? null : publishVariants(lines.filter(l => !conflicted.has(l.text + '\0' + l.core)), {dryRun})
  console.log(JSON.stringify({verdicts: lines.length, written: r.written, duplicates: r.duplicates, conflicts: r.conflicts.length, file: r.file, variants, ...(dryRun ? {dryRun: true} : {})}))
} else usage()
