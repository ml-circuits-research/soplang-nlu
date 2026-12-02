// Judges a part of syntactic circuits with the Mistral `vibe` CLI in ONE headless call per batch, no tools, no agent
// steps: the same prompt as codex/judge-batch.mjs --mode verdict (the judges' rules.md inline, identical in every call,
// then the rows), the model answers with one tab-separated line per row, the script checks every line and sends back
// only the rows that failed, at most once more. No corrected circuits: a cheap accept/reject pass.
//   node tests/benchmark/syntax/vibe/judge-batch.mjs <part.csv> [--model zai-glm-5-3] [--thinking high] [--rows 120]
//        [--max-tokens 400000] [--out <verdicts.jsonl>] [--rules-extra <file>] [--strict]
// --strict adds a check-list asking the judge to verify every word's key and every attachment before accepting.
// A part has the columns n, text, sop. Verdicts go to <part>.<model>.verdicts.jsonl unless --out is given:
// {n, grade: "L8" | "L1".."L6", note, model}. Cost (tokens, seconds, outcome; vibe's price is 0 on the subscription)
// is appended to <verdicts>.log, one line per call. --max-tokens caps one call (vibe --max-tokens). The call runs in
// a fresh folder under the script's --work dir (default: beside the verdicts), which keeps vibe's export.json.
// Exits 3 when vibe reports the budget exhausted (no further calls are made).
import {readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync, rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join, dirname, resolve, basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readCsv} from '../lib.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i] === '--strict') named.strict = true; else if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(resolve(args[i])) }
const [part] = files
if (!part) { console.error('Usage: node judge-batch.mjs <part.csv> [--model zai-glm-5-3] [--thinking high] [--rows 120] [--max-tokens n] [--out file]'); process.exit(2) }
const model = named.model ?? 'zai-glm-5-3', thinking = named.thinking ?? 'high', batchRows = Number(named.rows ?? 120), maxTokens = named['max-tokens'] ?? '400000'
const out = resolve(named.out ?? part.replace(/\.csv$/u, `.${model}.verdicts.jsonl`)), log = out.replace(/\.jsonl$/u, '.log')
const work = resolve(named.work ?? out.replace(/\.jsonl$/u, '.calls'))
const rules = readFileSync(join(here, '../rules.md'), 'utf8') + (named['rules-extra'] ? '\n\nFOR THE ROWS OF THIS CALL:\n' + readFileSync(resolve(named['rules-extra']), 'utf8').trim() + '\n' : '')

const [header, ...body] = readCsv(readFileSync(part, 'utf8'))
const col = name => header.indexOf(name)
const rows = body.filter(r => r.length > 1).map(r => ({n: Number(r[col('n')]), text: r[col('text')], sop: r[col('sop')]}))
const done = new Map(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(v => [v.n, v]) : [])

const STRICT = `Before you write A, check the row word by word: (1) each word sits on the key the RULES give it (verb, auxiliary, head, dependent, marker, modifier, conjunction); (2) every relation, complement, subject and conjunct links the units the words of the message actually link (the most natural reading, not a merely possible one); (3) no clause or nominal is split, merged or left unconnected when the words connect it; (4) the form of every clause matches its words. If any check fails, write R. A is only for a circuit that passes all four.
`
const system = 'You are a judge of syntactic circuits. You answer in plain text only, exactly in the format asked; you never use tools.\n'
const prompt = batch => `You are a judge of syntactic circuits. Below are the judges' RULES (fixed text, identical in every call), then ROWS as JSON lines {n, text, sop}: a message and one circuit written for it by a formalizer that saw only the words of the message.
For every row decide by the RULES whether sop is acceptable. Answer with one line per row and nothing else, tab-separated:
<n>\tA            when acceptable (a plausible or incomplete reading the next layer can continue from)
<n>\tR\t<grade L1..L6>\t<at most 12 words: the quoted words and what is wrong>   when it states something wrong or loses explicit information
${named.strict ? STRICT : ''}Do not run commands; do not use tools; just answer.

RULES:
${rules}

ROWS:
${batch.map(r => JSON.stringify({n: r.n, text: r.text, sop: r.sop})).join('\n')}
`

let calls = 0
function call(batch) {
  const dir = join(work, `call-${Date.now()}-${++calls}`)
  mkdirSync(dir, {recursive: true})
  writeFileSync(join(dir, 'prompt.txt'), prompt(batch)); writeFileSync(join(dir, 'system.txt'), system)
  const started = Date.now()
  const run = spawnSync('vibe', ['--prompt-file', join(dir, 'prompt.txt'), '--system-prompt-file', join(dir, 'system.txt'), '--model', model, '--thinking', thinking,
    '--output', 'json', '--max-turns', '2', '--max-tokens', String(maxTokens), '--enabled-tools', 'none', '--trust', '--workdir', dir, '--output-dir', join(dir, 'export')],
  {encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1800 * 1000})
  let answer = ''
  try { const entries = JSON.parse(run.stdout); answer = entries.filter(e => e.type === 'message' && e.role === 'assistant').flatMap(e => e.content ?? []).filter(c => c.type === 'text').map(c => c.text).join('\n') } catch {}
  writeFileSync(join(dir, 'answer.txt'), answer); writeFileSync(join(dir, 'stderr.txt'), run.stderr ?? '')
  let usage = null, outcome = null, cost = null
  try { const e = JSON.parse(readFileSync(join(dir, 'export/export.json'), 'utf8')); usage = e.usage; outcome = e.outcome; cost = e.cost_usd } catch {}
  const budget = /budget/iu.test((run.stderr ?? '') + (run.stdout ?? '').slice(-4000)) && !answer.trim()
  appendFileSync(log, JSON.stringify({rows: batch.length, model, thinking, promptChars: prompt(batch).length, answerChars: answer.length, seconds: Math.round((Date.now() - started) / 1000), status: run.status, outcome, usage, cost, budget, dir: basename(dir), stderrTail: (run.stderr ?? '').slice(-300)}) + '\n')
  if (budget) { console.error(`vibe reports the budget exhausted (see ${dir}/stderr.txt)`); process.exit(3) }
  return answer
}

function accept(batch, answer) {
  const byN = new Map(batch.map(r => [r.n, r])), good = new Map()
  for (const line of answer.split('\n')) {
    const [n, verdict, grade, reason] = line.trim().replace(/^`+|`+$/gu, '').split('\t').map(s => s.trim())
    const row = byN.get(Number(n))
    if (!row || good.has(row.n)) continue
    if (verdict === 'A') good.set(row.n, {n: row.n, grade: 'L8', note: '', model})
    else if (verdict === 'R' && /^L[1-6]$/u.test(grade ?? '')) good.set(row.n, {n: row.n, grade, note: reason ?? '', model})
  }
  return good
}

const todo = rows.filter(r => !done.has(r.n))
for (let i = 0; i < todo.length; i += batchRows) {
  let batch = todo.slice(i, i + batchRows)
  for (let attempt = 0; attempt < 2 && batch.length; attempt++) {
    const good = accept(batch, call(batch))
    for (const v of good.values()) { done.set(v.n, v); appendFileSync(out, JSON.stringify(v) + '\n') }
    batch = batch.filter(r => !good.has(r.n))
  }
  if (batch.length) console.error(`${batch.length} rows still without a valid verdict after a retry: ${batch.map(r => r.n).join(' ')}`)
}
console.log(`${part}: ${done.size}/${rows.length} judged (${[...done.values()].filter(v => v.grade === 'L8').length} accepted) by ${model} -> ${out}`)
