// Judges a part of syntactic circuits with the Codex CLI in ONE call per batch (no agent steps): the rules and the
// rows go inline in the prompt, the model answers with JSONL verdicts in its final message, the script checks every
// line and sends back only the rows that failed, at most once more.
//   node tests/benchmark/syntax/codex/judge-batch.mjs <part.csv> [--engine codex|claude|vibe] [--model gpt-6.2-sol|opus] [--effort medium|low] [--rows 100] [--out <verdicts.jsonl>]
// Default --mode verdict --rows 400: one call per 400 rows, the rules first and identical in every call (cacheable),
// a few words per row in the answer. A part has the columns n, text, sop[, alt, label_state] (the -simple/-advanced parts and the Opus packets). The
// verdicts file is <part>.verdicts.jsonl beside it unless --out is given: {n, grade, note[, sop]}; a rejection carries
// "sop", a corrected circuit, which must pass validateSyntax for the text (checked: an invalid one counts as no verdict and is asked again). The rules are the judges' rules.md.
// Cost is written to <verdicts>.log (prompt and answer sizes, seconds) so the first batch can be measured.
// --rules <file>: judge with a pinned copy of the rules instead of the current ../rules.md (to compare with an earlier run).
// --rules-extra <file>: a further rule for the rows of this part only, given after the rules (the official benchmark's
// linked spans of joined texts: official/linked-span-rule.md).
import {readFileSync, writeFileSync, appendFileSync, existsSync, mkdtempSync, rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join, dirname, resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {readCsv} from '../lib.mjs'
import {validateSyntax} from '../../../../lib/syntax.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(resolve(args[i])) }
const [part] = files
if (!part) { console.error('Usage: node judge-batch.mjs <part.csv> [--engine codex|claude|vibe] [--model gpt-6.2-sol|opus] [--effort medium|low] [--rows 100] [--out file]'); process.exit(2) }
const engine = named.engine ?? 'codex'
const model = named.model ?? (engine === 'claude' ? 'opus' : 'gpt-6.2-sol'), effort = named.effort ?? (engine === 'claude' ? 'low' : 'medium'), batchRows = Number(named.rows ?? 400)
// --mode verdict (default): accept/reject only, a few words per row, no corrected circuits (cheap first pass;
// rejections go to a stronger judge who writes the corrections). --mode full: verdicts with corrected circuits.
const mode = named.mode ?? 'verdict'
const out = resolve(named.out ?? part.replace(/\.csv$/u, '.verdicts.jsonl')), log = out.replace(/\.jsonl$/u, '.log')
const rules = readFileSync(named.rules ? resolve(named.rules) : join(here, '../rules.md'), 'utf8') + (named['rules-extra'] ? '\n\nFOR THE ROWS OF THIS CALL:\n' + readFileSync(resolve(named['rules-extra']), 'utf8').trim() + '\n' : '')

const [header, ...body] = readCsv(readFileSync(part, 'utf8'))
const col = name => header.indexOf(name)
const rows = body.filter(r => r.length > 1).map(r => ({n: Number(r[col('n')]), text: r[col('text')], sop: r[col('sop')], alt: col('alt') >= 0 ? r[col('alt')] : undefined}))
const done = new Map(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(v => [v.n, v]) : [])

const promptVerdict = batch => `You are a judge of syntactic circuits. Below are the judges' RULES (fixed text, identical in every call), then ROWS as JSON lines {n, text, sop}: a message and one circuit written for it by a formalizer that saw only the words of the message.
For every row decide by the RULES whether sop is acceptable. Answer with one line per row and nothing else, tab-separated:
<n>\tA            when acceptable (a plausible or incomplete reading the next layer can continue from)
<n>\tR\t<grade L1..L6>\t<at most 12 words: the quoted words and what is wrong>   when it states something wrong or loses explicit information
Do not run commands; just answer.

RULES:
${rules}

ROWS:
${batch.map(r => JSON.stringify({n: r.n, text: r.text, sop: r.sop})).join('\n')}
`
const prompt = batch => `You are a judge of syntactic circuits. Below are the judges' RULES, then ROWS as JSON lines {n, text, sop${batch[0].alt !== undefined ? ', alt' : ''}}: a message and one circuit (sop) written for it by a formalizer that saw only the words of the message${batch[0].alt !== undefined ? '; alt is another formalizer\'s circuit' : ''}.
Judge every row's sop by the RULES. Answer with JSON lines only, one per row, nothing else (no prose, no code fences):
{"n": <number>, "grade": "L8" or "L1".."L6", "note": "<one sentence>"}
A rejection quotes the message's words in single quotes and names the wrong statement or the lost information, and also carries "sop": a corrected circuit for the text, in the same SOP syntax as the input circuits (every word of the message on exactly one key; take alt when it is right). Judge fairly: a plausible or incomplete reading the next layer can continue from is acceptable (L8). Do not run commands; just answer.

RULES:
${rules}

ROWS:
${batch.map(r => JSON.stringify(r)).join('\n')}
`

function call(batch) {
  const dir = mkdtempSync(join(tmpdir(), 'codex-judge-')), last = join(dir, 'last.txt'), text = (mode === 'verdict' ? promptVerdict : prompt)(batch), started = Date.now()
  // --engine claude: one Claude Code print-mode call, no tools, no session kept, run in an empty directory
  // --engine vibe: one Mistral Vibe headless call (model alias, e.g. deepseek-v4-1-flash-1017), one turn, no tools, in an empty directory
  if (engine === 'vibe') writeFileSync(join(dir, 'prompt.txt'), text)
  const run = engine === 'vibe'
    ? spawnSync('vibe', ['-p', '--prompt-file', join(dir, 'prompt.txt'), '--model', model, '--thinking', effort, '--max-turns', '1', '--enabled-tools', 'none', '--output', 'text', '--output-dir', join(dir, 'out'), '--workdir', dir, '--trust'],
      {input: '', encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1800 * 1000})
    : engine === 'claude'
    ? spawnSync('claude', ['-p', '--model', model, '--effort', effort, '--tools', '', '--no-session-persistence', '--output-format', 'text'],
      {input: text, cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1800 * 1000})
    : spawnSync('codex', ['exec', '-m', model, '-c', `model_reasoning_effort=${effort}`, '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '-C', dir, '-o', last, '-'],
      {input: text, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1800 * 1000})
  const answer = engine === 'claude' || engine === 'vibe' ? (run.status === 0 ? run.stdout ?? '' : '') : existsSync(last) ? readFileSync(last, 'utf8') : ''
  let cost = null
  if (engine === 'vibe') try { const e = JSON.parse(readFileSync(join(dir, 'out', 'export.json'), 'utf8')); cost = {usage: e.usage ?? e.token_usage ?? null, cost: e.cost ?? null} } catch {}
  const stderrTail = ((run.stderr ?? '') + (engine !== 'codex' && run.status !== 0 ? run.stdout ?? '' : '')).slice(-300)
  if (engine !== 'codex' && /budget exhausted|hit your .*limit|usage limit|rate limit/iu.test(stderrTail)) { console.error('claude reported a usage limit: stopped.'); process.exit(3) }
  appendFileSync(log, JSON.stringify({engine, rows: batch.length, promptChars: text.length, answerChars: answer.length, seconds: Math.round((Date.now() - started) / 1000), status: run.status, stderrTail, ...(cost ? {cost} : {})}) + '\n')
  rmSync(dir, {recursive: true, force: true})
  return answer
}

function accept(batch, answer) {
  const byN = new Map(batch.map(r => [r.n, r])), good = new Map()
  if (mode === 'verdict') {
    for (const line of answer.split('\n')) {
      const [n, verdict, grade, reason] = line.trim().split('\t')
      const row = byN.get(Number(n))
      if (!row) continue
      if (verdict === 'A') good.set(row.n, {n: row.n, grade: 'L8', note: 'accepted (first pass, ' + model + ')'})
      else if (verdict === 'R' && /^L[1-6]$/u.test(grade ?? '')) good.set(row.n, {n: row.n, grade, note: (reason ?? '').trim() || 'rejected (first pass)', pass: 'first'})
    }
    return good
  }
  for (const line of answer.split('\n')) {
    const s = line.trim().replace(/^```\w*$/u, '')
    if (!s.startsWith('{')) continue
    let v; try { v = JSON.parse(s) } catch { continue }
    const row = byN.get(Number(v.n))
    if (!row || !/^L[1-68]$/u.test(v.grade ?? '') || typeof v.note !== 'string') continue
    if (v.grade !== 'L8') { if (typeof v.sop !== 'string' || !validateSyntax(row.text, v.sop).valid) continue }
    good.set(row.n, {n: row.n, grade: v.grade, note: v.note, ...(v.grade !== 'L8' ? {sop: v.sop} : {})})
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
console.log(`${part}: ${done.size}/${rows.length} judged (${[...done.values()].filter(v => v.grade === 'L8').length} accepted) -> ${out}`)
