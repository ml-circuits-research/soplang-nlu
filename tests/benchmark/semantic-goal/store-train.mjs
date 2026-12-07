// Turn written and judged goal circuits into the training rows of webmeet-dataset/semantic-goal/train/.
//   node tests/benchmark/semantic-goal/store-train.mjs <run folder>
// Reads every *written*.jsonl (write-goals.mjs) and *verdicts*.jsonl (judge.mjs) of the run folder. A row goes to
// train when every one of its goals passes the form check and the judge accepts every goal; the others are listed in
// train/left-out.jsonl with the reason. Rows are found by their text (context and input), never by file and row.
// Rows of the sentence stream (a written row with `syntax`, source from syntactic/general) go to
// train/sentences/<source>/NNNN.csv, the others to train/<source>/NNNN.csv; at most 100 rows per file; the folder
// is written anew each time from all runs. Columns: context, input, goal1 … goalN, written_by, accepted_by, rules, source_id. `rules` is the commit of the
// judge's rules under which the goals were accepted (verdicts given before judge.mjs stamped them: 2bd2b84).
// A row whose input is an input of a benchmark-*/ folder or of real-pending-eval/ stops the script (checked by text).
// The rows stored on 2026-12-04 were then converted in place to the form without linking-word keys (relations.mjs
// beside this file, column `converted`); this script does not convert: run relations.mjs again after it.
// To add rows without rewriting the stored ones, use append-train.mjs beside this file.
import {existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {readCsv} from '../syntax/lib.mjs'
import {datasetRoot} from './sample.mjs'
import {readVerdicts, goalKey} from './judge.mjs'

const run = resolve(process.argv[2] ?? '')
if (!process.argv[2]) { console.error('Usage: node store-train.mjs <run folder>'); process.exit(2) }
const WRITER = 'codex-gpt-6.2-sol', JUDGE = 'codex-gpt-6.2-sol'
const jsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const names = readdirSync(run).sort()
const written = new Map()
for (const f of names.filter(n => /written.*\.jsonl$/u.test(n))) for (const r of jsonl(join(run, f))) written.set(JSON.stringify([r.context ?? '', r.input]), {...r, file: f})
// Rows of the sentence stream: their keys are in the selection files of select-sentences.mjs (lines with `syntax`).
const sentenceKeys = new Set(names.filter(n => /^sentences-\d.*\.jsonl$/u.test(n) && !/written|verdicts/u.test(n)).flatMap(n => jsonl(join(run, n)).filter(r => r.syntax).map(r => r.key)))
const verdicts = readVerdicts(...names.filter(n => /verdicts.*\.jsonl$/u.test(n)).map(n => join(run, n)))

const csvInputs = folder => !existsSync(folder) ? [] : readdirSync(folder, {withFileTypes: true}).flatMap(e => e.isDirectory() ? csvInputs(join(folder, e.name))
  : e.name.endsWith('.csv') ? (([h, ...rows]) => rows.filter(r => r.length > 1).map(r => r[h.indexOf('input')].trim()))(readCsv(readFileSync(join(folder, e.name), 'utf8'))) : [])
const held = new Set(readdirSync(datasetRoot).filter(n => /^benchmark-|^real-pending-eval$|^official-eval$/u.test(n)).flatMap(n => csvInputs(join(datasetRoot, n))))
const sourceIds = new Map()
for (const r of csvInputsWithIds(join(datasetRoot, 'real-pending'))) sourceIds.set(JSON.stringify([r.context, r.input]), r.source_id)
function csvInputsWithIds(folder) {
  return readdirSync(folder, {withFileTypes: true}).flatMap(e => e.isDirectory() ? csvInputsWithIds(join(folder, e.name)) : !e.name.endsWith('.csv') ? []
    : (([h, ...rows]) => rows.filter(r => r.length > 1).map(r => Object.fromEntries(h.map((c, i) => [c, r[i] ?? '']))))(readCsv(readFileSync(join(folder, e.name), 'utf8'))))
}

const kept = [], left = []
for (const r of written.values()) {
  if (held.has(r.input.trim())) { console.error(`held-out input found in a written row: ${r.input.slice(0, 80)}`); process.exit(1) }
  const judged = r.goals.map(g => verdicts.goals.get(goalKey(r.context ?? '', r.input, g)))
  let reason = null
  if (r.form?.length) reason = 'form: ' + [...new Set(r.form.map(f => f.code))].join(' ')
  else if (judged.some(v => !v)) reason = 'not judged yet'
  else if (judged.some(v => v.verdict !== 'accept')) reason = 'rejected: ' + judged.map((v, k) => v.verdict === 'accept' ? null : `goal ${k + 1} ${v.cause}: ${v.why}`).filter(Boolean).join('; ')
  if (reason) left.push({context: r.context ?? '', input: r.input, source: r.source, reason})
  else kept.push({...r, rules: [...new Set(judged.map(v => v.rules ?? '2bd2b84'))].sort().join(' ')})
}
const out = join(datasetRoot, 'train')
for (const e of existsSync(out) ? readdirSync(out, {withFileTypes: true}) : []) if (e.isDirectory()) rmSync(join(out, e.name), {recursive: true})
mkdirSync(out, {recursive: true})
const groups = new Map()
for (const r of kept) {
  const folder = r.syntax || sentenceKeys.has(r.key) ? join('sentences', r.source) : r.source
  if (!groups.has(folder)) groups.set(folder, [])
  groups.get(folder).push(r)
}
const quote = v => /[",\n\r]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
const sha = t => createHash('sha256').update(t).digest('hex')
let goals = 0
for (const [folder, rows] of groups) {
  rows.sort((a, b) => sha((a.context ?? '') + '\0' + a.input) < sha((b.context ?? '') + '\0' + b.input) ? -1 : 1)
  mkdirSync(join(out, folder), {recursive: true})
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100), width = Math.max(...chunk.map(r => r.goals.length))
    const header = ['context', 'input', ...Array.from({length: width}, (_, k) => `goal${k + 1}`), 'written_by', 'accepted_by', 'rules', 'source_id']
    const lines = chunk.map(r => [r.context ?? '', r.input, ...Array.from({length: width}, (_, k) => r.goals[k] ?? ''), WRITER, JUDGE, r.rules,
      sourceIds.get(JSON.stringify([r.context ?? '', r.input])) ?? ''].map(quote).join(','))
    writeFileSync(join(out, folder, `${String(i / 100 + 1).padStart(4, '0')}.csv`), [header.join(','), ...lines].join('\n') + '\n')
    goals += chunk.reduce((s, r) => s + r.goals.length, 0)
  }
}
writeFileSync(join(out, 'left-out.jsonl'), left.map(l => JSON.stringify(l)).join('\n') + (left.length ? '\n' : ''))
const reasons = {}
for (const l of left) { const k = l.reason.split(':')[0]; reasons[k] = (reasons[k] ?? 0) + 1 }
console.log(`${kept.length} rows (${goals} goals) -> ${out}: ${[...groups].map(([f, r]) => `${f} ${r.length}`).join(', ')}; left out ${left.length}: ${JSON.stringify(reasons)}`)
