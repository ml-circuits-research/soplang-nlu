// Writes syntactic circuits with the Codex CLI in ONE call per batch (no agent steps), modelled on judge-batch.mjs: the
// schema, the judges' rules and a few accepted example circuits go inline in the prompt (identical in every call, so
// cacheable), then the rows; the model answers with JSONL {"n", "sop"} in its final message. A circuit is kept only
// when validateSyntax(text, sop).valid; the rows without a valid circuit are sent again, at most once more.
//   node tests/benchmark/syntax/codex/write-batch.mjs <part.csv> [--engine codex|claude] [--model gpt-6.2-sol|opus] [--effort medium] [--rows 150] [--out <circuits.jsonl>]
// A part has the columns n, text and, optionally, context (other columns are ignored). `context` is the text just before
// the row's text in the same document (a long text cut into parts by long-label.mjs): shown to the model read-only, it
// gets no wires. The circuits file is <part>.circuits.jsonl beside it
// unless --out is given: {n, text, sop}; it is appended to and read back, so a run that stops can be started again.
// The judge pass that follows is judge-batch.mjs --mode full over a part with the columns n, text, sop.
// Cost is written to <circuits>.log (prompt and answer sizes, seconds, exit status, the end of stderr).
// The examples are judged circuits of the registry (accepted by a judge, from the general head-to-head run): for each
// of ten constructions the first message of 8 to 16 words that shows it, so the prompt is the same in every call.
import {readFileSync, appendFileSync, existsSync, mkdtempSync, rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join, dirname, resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {readCsv, defaultRegistryDir} from '../lib.mjs'
import {validateSyntax} from '../../../../lib/syntax.mjs'
import {readCache, fullRun} from '../../../../lib/verdict-cache.mjs'

const here = dirname(fileURLToPath(import.meta.url)), packageRoot = join(here, '../../../..')
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(resolve(args[i])) }
const [part] = files
if (!part) { console.error('Usage: node write-batch.mjs <part.csv> [--model gpt-6.2-sol] [--effort medium] [--rows 150] [--out file]'); process.exit(2) }
const engine = named.engine ?? 'codex'
const model = named.model ?? (engine === 'claude' ? 'opus' : 'gpt-6.2-sol'), effort = named.effort ?? 'medium', batchRows = Number(named.rows ?? 150)
const out = resolve(named.out ?? part.replace(/\.csv$/u, '.circuits.jsonl')), log = out.replace(/\.jsonl$/u, '.log')

// ---- the fixed text of the prompt
const page = path => readFileSync(join(packageRoot, path), 'utf8')
  .split('\n').filter(line => !/^\[Home\]|^Next: |^---$/u.test(line)).join('\n').trim()
const schemaPages = ['docs/schema/overview.md', 'docs/schema/clause-and-nominal.md', 'docs/schema/relation-and-coordination.md', 'docs/schema/rules.md', 'docs/schema/correctness.md'].map(page)
const rules = readFileSync(join(here, '../rules.md'), 'utf8')
const declaration = readFileSync(join(packageRoot, 'schemas/syntax/schema.sop'), 'utf8')

function examples() {
  const constructions = [['a relation with a marker', /marker=/u], ['a nonfinite clause', /form=nonfinite/u], ['a question', /form=interrogative/u],
['a declarative clause', /form=declarative/u], ['a coordination', /syntax\.coordination/u],
    ['a fragment', /form=fragment/u], ['a discourse word', /discourse=/u], ['a negation', /negation=/u], ['a shared verb', /ellipsis=/u]]
  const picked = new Map(), texts = new Set(), runs = ['2026-11-28-h2h-general', '2026-11-28-fresh-f', '2026-11-28-fresh-e']
  const byRun = new Map(runs.map(run => [run, []]))
  readCache(named.registry ? resolve(named.registry) : defaultRegistryDir, {visit: line => { for (const j of line.judgments) byRun.get(fullRun(j))?.push({text: line.text, ...j}) }})
  for (const run of runs) {
    for (const v of byRun.get(run)) {
      const n = v.text.split(/\s+/u).length
      if (v.verdict !== 'accepted' || !v.judge || n < 8 || n > 16 || texts.has(v.text) || !validateSyntax(v.text, v.sop).valid) continue
      for (const [label, rx] of constructions) if (!picked.has(label) && rx.test(v.sop)) { picked.set(label, {label, text: v.text, sop: v.sop}); texts.add(v.text); break }
    }
  }
  return constructions.map(([label]) => picked.get(label)).filter(Boolean)
}
const shots = examples()

const prompt = batch => `You are a formalizer of syntactic circuits. You see one message and nothing else (no context beyond the read-only text a row may give, no knowledge of the world), and you write its circuit in the \`syntax\` schema, version 3, of SOP Lang. Below are the SCHEMA (its pages and its declaration), the judges' RULES by which every circuit you write will be judged, EXAMPLES of accepted circuits, then ROWS as JSON lines {n, text} (some with a read-only context).
For every row write one circuit for its text. Answer with JSON lines only, one per row, nothing else (no prose, no code fences):
{"n": <number>, "sop": "<the circuit: one wire per line, lines joined by \\n>"}
A text may hold several sentences (a paragraph): write the wires of every sentence, in order; ties between sentences follow the RULES (L6: recommended where the words make them clear, never required). A row may carry "context": the text that comes just before it in the same document, given only so you can read the row's text; write no wire for the context and put none of its words in the circuit.
For document layout follow "Whole turns, lists and quoted material" in the RULES. For the training label use the worked form for item labels and visible layout prefixes. Keep independent blocks in order. Prefer a single nominal for code mentioned as one literal, and a fragment with that nominal as complement for a standalone fenced literal.
Every word of the message stands in exactly one quoted value, written exactly as in the message (typos and case included). Punctuation excluded from alignment needs no value. Cover literal symbols that the tokenizer counts as words. Every circuit has at least one clause. Use only the four wire types and their keys. Write the wires in the order of the message. Grade L8 of the RULES is what you aim for: a circuit the next layer can continue from without undoing anything. Do not run commands; just answer.

SCHEMA:
${schemaPages.join('\n\n')}

Declaration (schemas/syntax/schema.sop):
${declaration}

RULES:
${rules}

EXAMPLES (accepted by a judge):
${shots.map(x => JSON.stringify({text: x.text, sop: x.sop})).join('\n')}

ROWS:
${batch.map(r => JSON.stringify(r.context ? {n: r.n, context: r.context, text: r.text} : {n: r.n, text: r.text})).join('\n')}
`

// ---- rows
const [header, ...body] = readCsv(readFileSync(part, 'utf8'))
const col = name => header.indexOf(name)
const rows = body.filter(r => r.length > 1 || (r[0] ?? '') !== '').map((r, k) => ({n: col('n') >= 0 ? Number(r[col('n')]) : k + 1, text: r[col('text')], context: col('context') >= 0 ? r[col('context')] ?? '' : ''})).filter(r => r.text)
const done = new Map(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(v => [v.n, v]) : [])
let usageLimit = false

function call(batch) {
  const dir = mkdtempSync(join(tmpdir(), 'codex-write-')), last = join(dir, 'last.txt'), text = prompt(batch), started = Date.now()
  // --engine claude: one Claude Code print-mode call, no tools, no session kept, run in an empty directory
  const run = engine === 'claude'
    ? spawnSync('claude', ['-p', '--model', model, ...(named.effort ? ['--effort', named.effort] : []), '--tools', '', '--no-session-persistence', '--output-format', 'text'],
      {input: text, cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1800 * 1000})
    : spawnSync('codex', ['exec', '-m', model, '-c', `model_reasoning_effort=${effort}`, '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '-C', dir, '-o', last, '-'],
      {input: text, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1800 * 1000})
  const answer = engine === 'claude' ? (run.status === 0 ? run.stdout ?? '' : '') : existsSync(last) ? readFileSync(last, 'utf8') : ''
  const stderrTail = ((run.stderr ?? '') + (engine === 'claude' && run.status !== 0 ? run.stdout ?? '' : '')).slice(-300)
  if (/usage limit|rate limit|quota|429|hit your .*limit/iu.test(stderrTail) && !answer) usageLimit = true
  appendFileSync(log, JSON.stringify({rows: batch.length, promptChars: text.length, answerChars: answer.length, seconds: Math.round((Date.now() - started) / 1000), status: run.status, stderrTail}) + '\n')
  rmSync(dir, {recursive: true, force: true})
  return answer
}

function accept(batch, answer) {
  const byN = new Map(batch.map(r => [r.n, r])), good = new Map()
  let invalid = 0
  for (const line of answer.split('\n')) {
    const s = line.trim()
    if (!s.startsWith('{')) continue
    let v; try { v = JSON.parse(s) } catch { continue }
    const row = byN.get(Number(v.n))
    if (!row || typeof v.sop !== 'string') continue
    const sop = v.sop.replace(/\r/gu, '').trim()
    if (!validateSyntax(row.text, sop).valid) { invalid++; continue }
    good.set(row.n, {n: row.n, text: row.text, sop})
  }
  return {good, invalid}
}

const todo = rows.filter(r => !done.has(r.n))
let invalidTotal = 0
for (let i = 0; i < todo.length && !usageLimit; i += batchRows) {
  let batch = todo.slice(i, i + batchRows)
  for (let attempt = 0; attempt < 2 && batch.length && !usageLimit; attempt++) {
    const {good, invalid} = accept(batch, call(batch))
    invalidTotal += invalid
    for (const v of good.values()) { done.set(v.n, v); appendFileSync(out, JSON.stringify(v) + '\n') }
    batch = batch.filter(r => !good.has(r.n))
  }
  if (batch.length) console.error(`${batch.length} rows still without a valid circuit after a retry: ${batch.map(r => r.n).join(' ')}`)
}
if (usageLimit) { console.error(`${engine} reported a usage or rate limit: stopped.`); process.exitCode = 3 }
console.log(`${part}: ${done.size}/${rows.length} with a valid circuit (${invalidTotal} invalid answers seen) -> ${out}`)
