// Check the CSV that the Colab notebook webmeet-dataset/colab/semantic-goal-annotate/annotate.ipynb returns: every goal
// circuit with the semantic-goal checker (lib/semantic-goal.mjs), and report the parse rate. Judging comes later.
//   node tests/benchmark/semantic-goal/import-colab.mjs <semantic-goal-colab.csv> [--rows <rows.csv>] [--out <checked.jsonl>] [--show 5]
// <semantic-goal-colab.csv>: columns id, text, sop, goals_json, notes, n_goals, status, attempts, form_findings,
// normalized, raw_goals_json, model_file, llama_cpp_commit, gpu, seconds, prompt_tokens, completion_tokens,
// prompt_sha256, finished_at, raw_answer (described in the README of the notebook's folder).
// The goals of a row are read from goals_json (a JSON list of circuits); when it is missing, from sop (circuits
// separated by an empty line; an attachment text with an empty line inside is then cut wrongly, so goals_json wins).
// --rows: the input rows (default rows.csv beside the notebook), for the context of each row; rows are matched by id
// and the text is compared, so a changed rows.csv is noticed.
// Measures: rows answered; rows whose every goal passes the form check (checkForm: a circuit our parser reads, known
// types, keys, values, references); goals that pass it; rows the full checker accepts (validateGoals: form, content
// words kept, grammar words accounted, nothing invented, no vague word); the most frequent findings; by kind of row.
// --out: one JSON line per row {id, kind, source, context, input, goals, notes, form, checks, valid} for the judge.
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readCsv} from '../syntax/lib.mjs'
import {checkForm, validateGoals} from '../../../lib/semantic-goal.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(resolve(args[i])) }
if (!files[0]) { console.error('Usage: node import-colab.mjs <semantic-goal-colab.csv> [--rows rows.csv] [--out checked.jsonl] [--show 5]'); process.exit(2) }
const rowsFile = resolve(named.rows ?? join(here, '../../../../webmeet-dataset/colab/semantic-goal-annotate/rows.csv'))

const records = file => { const [header, ...rows] = readCsv(readFileSync(file, 'utf8')); return rows.filter(r => r.length > 1).map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? '']))) }
const input = existsSync(rowsFile) ? new Map(records(rowsFile).map(r => [r.id, r])) : new Map()
if (!input.size) console.warn(`no input rows at ${rowsFile}: rows are checked without their context`)
const got = records(files[0])

function goalsOf(r) {
  if (r.goals_json?.trim()) { try { const g = JSON.parse(r.goals_json); if (Array.isArray(g)) return g.map(String) } catch { /* fall back to sop */ } }
  return (r.sop ?? '').split(/\n\s*\n(?=\s*@)/u).map(s => s.trim()).filter(Boolean)
}

const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '-'
const tally = new Map(), byKind = new Map(), out = [], mismatched = []
const add = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n)
let answered = 0, formRows = 0, validRows = 0, goals = 0, formGoals = 0
for (const r of got) {
  const src = input.get(r.id), kind = src?.kind ?? '?'
  if (src && src.text !== r.text) mismatched.push(r.id)
  const k = byKind.get(kind) ?? {rows: 0, answered: 0, form: 0, valid: 0}; byKind.set(kind, k); k.rows++
  const list = r.status === 'ok' ? goalsOf(r) : []
  if (!list.length) { out.push({id: r.id, kind, source: src?.source, input: r.text, goals: [], status: r.status || 'no-answer'}); continue }
  answered++; k.answered++
  const form = list.map(sop => checkForm(sop))
  goals += list.length; formGoals += form.filter(f => !f.length).length
  for (const f of form.flat()) add(tally, 'form:' + f.code)
  const formOk = form.every(f => !f.length)
  if (formOk) { formRows++; k.form++ }
  let checks = [], valid = false
  try {
    const v = validateGoals({context: src?.context ?? '', input: r.text, goals: list})
    valid = v.valid
    checks = v.findings.filter(f => f.check !== 'form').map(f => `${f.check}:${f.code}${f.word ? ':' + f.word : f.value ? ':' + f.value : ''}`)
    for (const f of v.findings.filter(f => f.check !== 'form')) add(tally, `${f.check}:${f.code}`)
  } catch (e) { checks = ['checker-error:' + e.message]; add(tally, 'checker-error') }
  if (valid) { validRows++; k.valid++ }
  out.push({id: r.id, kind, source: src?.source, context: src?.context ?? '', input: r.text, goals: list, notes: r.notes, form: form.flatMap((f, goal) => f.map(x => ({goal, ...x}))), checks, valid,
    seconds: Number(r.seconds) || null, completion_tokens: Number(r.completion_tokens) || null})
}

const L = []
const meta = got[0] ? `model ${got[0].model_file}; llama.cpp ${got[0].llama_cpp_commit}; GPU ${got[0].gpu}` : ''
L.push(`${files[0]}: ${got.length} rows (${meta})`)
if (input.size) L.push(`input rows: ${input.size}; missing from the CSV: ${[...input.keys()].filter(id => !got.some(r => r.id === id)).length}; text differs from rows.csv: ${mismatched.length}`)
L.push('', '| Measure | Count | Share |', '| --- | ---: | ---: |',
  `| Rows answered (a readable JSON answer with goals) | ${answered} | ${pct(answered, got.length)} |`,
  `| Rows whose every goal passes the form check (parse rate) | ${formRows} | ${pct(formRows, got.length)} |`,
  `| Goals that pass the form check | ${formGoals} of ${goals} | ${pct(formGoals, goals)} |`,
  `| Rows the full checker accepts (form, content, grammar, invented, vague) | ${validRows} | ${pct(validRows, got.length)} |`)
L.push('', '| Kind | Rows | Answered | Form ok | Checker accepts |', '| --- | ---: | ---: | ---: | ---: |',
  ...[...byKind].sort().map(([kind, k]) => `| ${kind} | ${k.rows} | ${k.answered} | ${pct(k.form, k.rows)} | ${pct(k.valid, k.rows)} |`))
L.push('', 'Findings (most frequent first):', ...[...tally].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([code, n]) => `  ${String(n).padStart(5)}  ${code}`))
const secs = got.map(r => Number(r.seconds)).filter(Boolean).sort((a, b) => a - b), toks = got.map(r => Number(r.completion_tokens)).filter(Boolean)
if (secs.length) L.push('', `seconds per row: median ${secs[secs.length >> 1]}, max ${secs.at(-1)}; completion tokens: total ${toks.reduce((a, b) => a + b, 0)}, mean ${Math.round(toks.reduce((a, b) => a + b, 0) / (toks.length || 1))}`)
const show = Number(named.show ?? 0)
for (const o of out.filter(o => o.goals.length).slice(0, show)) L.push('', `--- ${o.id} (${o.kind}, ${o.source}) ${o.input.slice(0, 160).replace(/\s+/gu, ' ')}`, ...o.goals, `form: ${JSON.stringify(o.form)}`, `checks: ${o.checks.join(', ')}`)
console.log(L.join('\n'))
if (named.out) { writeFileSync(resolve(named.out), out.map(o => JSON.stringify(o)).join('\n') + '\n'); console.log(`\n${out.length} rows -> ${named.out}`) }
