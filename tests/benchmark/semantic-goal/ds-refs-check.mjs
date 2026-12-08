// Check the reference labels of semantic-goal training rows (column `refs`: what a pronoun, "the X" or "one" of a piece
// points to: `same` = a thing named in the same piece, `outside` = not in this piece (another sentence, an earlier
// turn, or not in the shown text), `none` = no reference) with DeepSeek, blind: the model is not shown the label.
//   node tests/benchmark/semantic-goal/ds-refs-check.mjs <rows.jsonl> <run> [--out answers.jsonl] [--jobs 6] [--max-usd 3] [--cost f]
// <rows.jsonl>: one row a line, {context, input, refs: [{piece, kind, word, n, refers, antecedent, …}]}.
// One call per row asks about every entry of the row. Each answer is one of
//   SAME «words»     a thing named in the same piece (before or after the word)
//   BEFORE «words»   a thing named in another sentence of the input or in an earlier message
//   NOTSHOWN «what»  a thing the shown text does not name (an earlier reply not shown, the situation, the world)
//   NONE             no reference ("it" in "it rains", a generic "you", a new thing)
// and maps to the label classes: SAME -> same, BEFORE and NOTSHOWN -> outside, NONE -> none. A label agrees when the
// class is the same and, for `same`, the antecedent words overlap.
// Calls go to DeepSeek deepseek-v4-1-flash-1017 through Vibe (thinking low, one turn, no tools, stdin closed); answers
// are cached by the SHA-256 of the prompt in $SOP_NLU_LOCAL_DATA/semantic-goal/local-judge (key prefix "deepseek refs v1").
// No call starts once the measured cost reaches --max-usd. Each checked entry is a `reference` judgment of the verdict
// store (judged-store.mjs; rules "refs-label-check v1", judge ds-wire): `chosen` the stored antecedent (null for
// outside/none), `where` the class DeepSeek gave, `means` its words, verdict accepted when it agrees with the label.
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {messagesOf} from '../../../lib/goal-session.mjs'
import {appendJudged, readJudged, refKey, refRecord} from './judged-store.mjs'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [inFile, run] = files
if (!inFile || !run) throw new Error('usage: ds-refs-check.mjs <rows.jsonl> <run> [--out f] [--jobs 6] [--max-usd 3] [--cost f]')
const RULES = 'refs-label-check v1', MODEL = 'deepseek-v4-1-flash-1017', JUDGE = `${MODEL} low (vibe)`
const PRICE = {input: 0.30, cached: 0.03, output: 1.20}
const jobs = Number(named.jobs ?? 6), maxUsd = Number(named['max-usd'] ?? 3)
const spent = {calls: 0, input: 0, cached: 0, output: 0, usd: 0, stoppedByCap: 0, failed: 0}
const cacheDir = join(LOCAL_DATA, 'semantic-goal/local-judge'); mkdirSync(cacheDir, {recursive: true})
const date = new Date().toISOString().slice(0, 10)

async function askDeepSeek(prompt) {
  const file = join(cacheDir, createHash('sha256').update('deepseek refs v1\n' + prompt).digest('hex').slice(0, 24) + '.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).content
  if (spent.usd >= maxUsd) { spent.stoppedByCap++; return null }
  const dir = join(cacheDir, '.vibe-refs-' + process.pid + '-' + createHash('sha256').update(prompt).digest('hex').slice(0, 12))
  mkdirSync(dir, {recursive: true})
  writeFileSync(join(dir, 'prompt.txt'), prompt)
  const {code, stdout} = await new Promise(done => {
    const child = spawn('vibe', ['-p', '--prompt-file', join(dir, 'prompt.txt'), '--model', MODEL, '--thinking', 'low', '--max-turns', '1',
      '--max-price', '1', '--enabled-tools', 'none', '--output', 'text', '--output-dir', join(dir, 'out'), '--workdir', dir, '--trust'], {stdio: ['ignore', 'pipe', 'pipe']})
    let out = '', err = ''
    child.stdout.on('data', d => { out += d }); child.stderr.on('data', d => { err += d })
    const timer = setTimeout(() => child.kill('SIGTERM'), 900 * 1000)
    child.on('exit', c => { clearTimeout(timer); if (c !== 0) process.stderr.write(`vibe ended with ${c}: ${(err + out).slice(-200)}\n`); done({code: c, stdout: out}) })
  })
  let usage = null
  try { const e = JSON.parse(readFileSync(join(dir, 'out', 'export.json'), 'utf8')); usage = e.usage ?? e.token_usage ?? null } catch {}
  rmSync(dir, {recursive: true, force: true})
  if (usage) {
    const i = usage.input_tokens ?? 0, c = usage.cached_input_tokens ?? 0, o = usage.output_tokens ?? 0
    spent.calls++; spent.input += i; spent.cached += c; spent.output += o
    spent.usd = +(spent.usd + ((i - c) * PRICE.input + c * PRICE.cached + o * PRICE.output) / 1e6).toFixed(4)
  }
  if (code !== 0 || !stdout.trim()) { spent.failed++; return null }
  writeFileSync(file, JSON.stringify({content: stdout, usage, model: MODEL}))
  return stdout
}

const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t
const contextBlock = context => {
  const ms = messagesOf(context)
  return ms.length ? ms.map((m, k) => `[message ${k + 1}, ${m.role === 'request' ? 'user' : m.role}] ${clip(m.text, 2500)}`).join('\n') : '(none: the input is the first message)'
}
const ordinal = n => ['', 'first', 'second', 'third', 'fourth', 'fifth'][n] ?? `${n}th`
const what = e => e.kind === 'definite' ? `the phrase «the/this/that ${e.word}» (the ${ordinal(e.n ?? 1)} one in the piece)`
  : e.kind === 'one-anaphora' ? `the word «${e.word ?? 'one'}» ("the last one", "that one"; the ${ordinal(e.n ?? 1)} in the piece)`
  : `the word «${e.word}» (its ${ordinal(e.n ?? 1)} occurrence in the piece)`

function prompt(row) {
  return `You read a user's message in a chat session and say, for some words, what they refer to.

SESSION. Earlier messages (context; an assistant reply that is not shown here is not in the text):
${contextBlock(row.context)}

INPUT (the user's new message):
${clip(row.input, 5000)}

QUESTIONS. Each names a piece of the input (one sentence or clause, copied) and a word in it.
${row.refs.map((e, k) => `${k + 1}. In the piece «${clip(e.piece, 500)}»: ${what(e)}.`).join('\n')}

For each question, what does the word refer to? Answer with one line per question, in order, nothing else:
<number> SAME «the words of the thing»     the thing is named by a noun or a name in the same piece (before or after the word)
<number> BEFORE «the words of the thing»   the thing is named in another sentence of the input, or in an earlier message
<number> NOTSHOWN «a short description»    the thing is not named in the shown text (an earlier reply that is not shown, the situation, the world)
<number> NONE                              it is no reference: "it" in "it rains" or "it is easy to", a generic "you" or "they", a new thing
When the word takes up an earlier pronoun ("she … her"), follow the chain to the noun or name it ends at and answer where that noun or name is; when the chain ends at no noun or name, answer NOTSHOWN.
`
}

const CLASS = {SAME: 'same', BEFORE: 'outside', NOTSHOWN: 'outside', NONE: 'none'}
function readAnswer(text, n) {
  const out = Array.from({length: n}, () => null)
  for (const raw of (text ?? '').split('\n')) {
    const m = /^\s*(?:[-*]\s*)?(\d+)[.:)]?\s+\**(SAME|BEFORE|NOTSHOWN|NONE)\**\b\s*(?:«([^»]*)»|"([^"]*)"|:?\s*(.*))?/iu.exec(raw)
    if (!m) continue
    const k = Number(m[1]) - 1
    if (k >= 0 && k < n && !out[k]) out[k] = {place: m[2].toUpperCase(), words: (m[3] ?? m[4] ?? m[5] ?? '').trim() || null}
  }
  return out
}
const words = t => new Set((t ?? '').toLowerCase().match(/\p{L}[\p{L}\p{N}'-]*/gu) ?? [])
function agrees(e, a) {
  if (!a) return null
  const cls = CLASS[a.place]
  if (cls !== e.refers) return false
  if (cls !== 'same' || !e.antecedent) return true
  const x = words(e.antecedent), y = words(a.words)
  return [...x].some(w => y.has(w) || y.has(w.replace(/s$/u, '')) || [...y].some(v => v.replace(/s$/u, '') === w.replace(/s$/u, '')))
}

const rows = readFileSync(resolve(inFile), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => r.refs?.length)
const results = []
let next = 0
await Promise.all(Array.from({length: jobs}, async () => {
  while (next < rows.length) {
    const row = rows[next++]
    const answer = await askDeepSeek(prompt(row))
    const got = answer === null ? row.refs.map(() => null) : readAnswer(answer, row.refs.length)
    row.refs.forEach((e, k) => results.push({context: row.context, input: row.input, route: row.route ?? null, entry: e, answer: got[k], agrees: agrees(e, got[k])}))
  }
}))
const stored = new Set(readJudged({kind: 'reference'}).map(refKey))
const records = results.filter(r => r.agrees !== null).map(r => refRecord({context: r.context, input: r.input, kind: r.entry.kind, word: r.entry.n > 1 ? `${r.entry.word}#${r.entry.n}` : r.entry.word,
  piece: r.entry.piece, chosen: r.entry.refers === 'same' ? r.entry.antecedent : null, at: {label: r.entry.refers, by: r.entry.by ?? null},
  where: CLASS[r.answer.place], means: r.answer.words, right: r.agrees, why: `${r.answer.place}${r.answer.words ? ` «${r.answer.words}»` : ''}; label ${r.entry.refers}`},
  {rules: RULES, date, run, source: 'train refs labels', judge: JUDGE}))
const written = appendJudged(run, records, stored)
if (named.out) writeFileSync(resolve(named.out), results.map(r => JSON.stringify(r)).join('\n') + '\n')
const n = results.length, a = results.filter(r => r.agrees === true).length, u = results.filter(r => r.agrees === null).length
console.log(`refs: ${n} entries in ${rows.length} rows; agree ${a}, disagree ${n - a - u}, unanswered ${u}; ${written} judgments stored; DeepSeek ${JSON.stringify(spent)}`)
if (named.cost) writeFileSync(resolve(named.cost), JSON.stringify({model: JUDGE, maxUsd, ...spent}, null, 1) + '\n')
