// Draw the rows of a semantic-goal benchmark from held-out real text, with a fixed seed, so that later batches can be
// drawn the same way without overlap.
//   node tests/benchmark/semantic-goal/sample.mjs [--batch 1] [--long 40] [--very-long 15] [--medium 30] [--context 30] [--out <file>]
// Sources, both held out (never used for training):
//   - the 1,600 real turns of eval-results/2026-12-04-official-2/real/sample.jsonl (inputs without context), from the
//     sources wildchat, mtbench, ifeval, ifeval-transfer, oasst2 and gsm8k. Left out: arc (its licence is share-alike;
//     it waits for a decision) and fixtures;
//   - the rows of webmeet-dataset/semantic-goal/real-pending-eval/oasst2 that have a context (earlier user turns).
// Kinds: long (100 words or more; --very-long of them with 300 or more), medium (20 to 99 words), context.
// Order: every candidate is ranked by the SHA-256 of a fixed salt and its text; within a kind, the sources take turns
// (round-robin), each giving its next ranked row. Context rows: at most one per conversation (rows with the same first
// context message) in one batch.
// Left out: a text that holds a credential or contact details (the patterns of webmeet-dataset/tools/real-turns/select.py),
// any text that is also an input of webmeet-dataset/semantic-goal/real-pending (the training side; compared by text),
// and every input already in a benchmark-*/ folder of webmeet-dataset/semantic-goal (so batch 2 never repeats batch 1).
// Output: JSON lines {key, kind, source, source_id, words, context, input}; key = the first 16 hex digits of the
// SHA-256 of context + "\0" + input (rows are found by their text, never by file and row number).
import {createHash} from 'node:crypto'
import {existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readCsv} from '../syntax/lib.mjs'

const here = dirname(fileURLToPath(import.meta.url))
export const packageRoot = join(here, '../../..')
export const datasetRoot = join(packageRoot, '../webmeet-dataset/semantic-goal')
const SALT = 'semantic-goal-benchmark-v1'
const SOURCES = ['wildchat', 'mtbench', 'ifeval', 'ifeval-transfer', 'oasst2', 'gsm8k']

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex')
export const rowKey = (context, input) => sha((context ?? '') + '\0' + input).slice(0, 16)
export const wordCount = text => text.split(/\s+/u).filter(Boolean).length

// Credentials (API keys, access tokens, private keys) and contact details: the patterns of select.py, plus "password".
const SECRET = /\bsk-[A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{20,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[A-Za-z0-9-]{10,}|\bAIza[0-9A-Za-z_-]{30,}|\bhf_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b[Bb]earer\s+[A-Za-z0-9._~+/-]{20,}|\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}|(?<![A-Za-z0-9])(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{40,}(?![A-Za-z0-9])/u
const CONTACT = /[\w.+-]+\s*(?:@|\[at\]|\(at\))\s*[\w-]+\.[\w.-]+|(?<!\w)\+?\d[\d\s().-]{7,}\d|\b(?:api[_ -]?key|password|passwd|access[_ -]?token|secret[_ -]?key)\b|\b(?:my (?:full name|address|number|email|phone)|contact me at|i live at)\b/iu
export const unsafe = text => SECRET.test(text) || CONTACT.test(text)

/** Inputs of every CSV under a folder (recursively). */
function inputsUnder(folder) {
  const found = new Set()
  if (!existsSync(folder)) return found
  for (const entry of readdirSync(folder, {withFileTypes: true})) {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) { for (const t of inputsUnder(path)) found.add(t); continue }
    if (!entry.name.endsWith('.csv')) continue
    const [header, ...rows] = readCsv(readFileSync(path, 'utf8'))
    for (const r of rows) if (r.length > 1) found.add(r[header.indexOf('input')].trim())
  }
  return found
}
/** The rows of a folder of CSV files with the columns context, input, source_id. */
function rowsUnder(folder) {
  return readdirSync(folder).filter(f => f.endsWith('.csv')).sort().flatMap(f => {
    const [header, ...rows] = readCsv(readFileSync(join(folder, f), 'utf8'))
    return rows.filter(r => r.length > 1).map(r => Object.fromEntries(header.map((h, i) => [h, r[i]])))
  })
}
// Benchmark inputs already drawn: every folder named benchmark-N.
export function drawnInputs() {
  const all = new Set()
  for (const name of existsSync(datasetRoot) ? readdirSync(datasetRoot) : []) if (/^benchmark-\d+$/u.test(name)) for (const t of inputsUnder(join(datasetRoot, name))) all.add(t)
  return all
}

const rank = (kind, text) => sha(SALT + '\0' + kind + '\0' + text)
// Texts made from one template (the same first 80 characters, spaces normalised): a copy ranks after every text whose
// template has been taken fewer times, so the batch holds as many different texts as the pool allows.
const template = text => text.split(/\s+/u).filter(Boolean).join(' ').slice(0, 80)
/** Round-robin over sources, each in rank order (copies of a template last), until n rows are taken. */
function roundRobin(candidates, n, kind, templates) {
  const bySource = new Map()
  for (const c of [...candidates].sort((a, b) => rank(kind, a.input) < rank(kind, b.input) ? -1 : 1)) {
    if (!bySource.has(c.source)) bySource.set(c.source, [])
    bySource.get(c.source).push(c)
  }
  const order = SOURCES.filter(s => bySource.has(s)), taken = []
  const next = s => {
    const list = bySource.get(s)
    let best = 0
    for (let i = 1; i < list.length; i++) if ((templates.get(template(list[i].input)) ?? 0) < (templates.get(template(list[best].input)) ?? 0)) best = i
    const [row] = list.splice(best, 1)
    templates.set(template(row.input), (templates.get(template(row.input)) ?? 0) + 1)
    return row
  }
  while (taken.length < n && order.some(s => bySource.get(s).length)) {
    for (const s of order) if (taken.length < n && bySource.get(s).length) taken.push(next(s))
  }
  return taken
}

export function drawSample({long = 40, veryLong = 15, medium = 30, context = 30} = {}) {
  const training = new Set([...inputsUnder(join(datasetRoot, 'real-pending'))])
  const drawn = drawnInputs()
  const allowed = text => !unsafe(text) && !training.has(text.trim()) && !drawn.has(text.trim())
  const seen = new Set()
  const official = readFileSync(join(packageRoot, 'eval-results/2026-12-04-official-2/real/sample.jsonl'), 'utf8').split('\n').filter(Boolean)
    .map(line => JSON.parse(line)).filter(r => SOURCES.includes(r.source))
    .filter(r => { const t = r.text.trim(); if (seen.has(t)) return false; seen.add(t); return true })
    .map(r => ({source: r.source, source_id: String(r.source_id), context: '', input: r.text, words: wordCount(r.text)}))
    .filter(r => allowed(r.input))
  const taken = [], templates = new Map()
  const take = (rows, kind) => { for (const r of rows) taken.push({key: rowKey(r.context, r.input), kind, ...r}) }
  take(roundRobin(official.filter(r => r.words >= 300), veryLong, 'long', templates), 'long')
  const used = () => new Set(taken.map(r => r.input))
  take(roundRobin(official.filter(r => r.words >= 100 && !used().has(r.input)), long - veryLong, 'long', templates), 'long')
  take(roundRobin(official.filter(r => r.words >= 20 && r.words < 100), medium, 'medium', templates), 'medium')
  // Context rows: held-out oasst2 sessions; one row per conversation.
  const held = rowsUnder(join(datasetRoot, 'real-pending-eval/oasst2')).filter(r => r.context.trim() && allowed(r.input) && !unsafe(r.context) && !seen.has(r.input.trim()))
    .sort((a, b) => rank('context', a.context + '\0' + a.input) < rank('context', b.context + '\0' + b.input) ? -1 : 1)
  const threads = new Set()
  for (const r of held) {
    if (taken.filter(t => t.kind === 'context').length >= context) break
    const thread = r.context.split(/\n[ \t]*\n/u)[0].trim()
    if (threads.has(thread)) continue
    threads.add(thread)
    take([{source: 'oasst2', source_id: r.source_id, context: r.context, input: r.input, words: wordCount(r.input)}], 'context')
  }
  return taken
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), named = {}
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]
  const batch = Number(named.batch ?? 1)
  const rows = drawSample({long: Number(named.long ?? 40), veryLong: Number(named['very-long'] ?? 15), medium: Number(named.medium ?? 30), context: Number(named.context ?? 30)})
  const out = named.out ?? join(packageRoot, `eval-results/2026-12-04-semantic-goal-${batch}/sample.jsonl`)
  mkdirSync(dirname(out), {recursive: true})
  writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
  const count = {}
  for (const r of rows) count[r.kind + ' ' + r.source] = (count[r.kind + ' ' + r.source] ?? 0) + 1
  console.log(`${rows.length} rows -> ${out}`, count, 'very long:', rows.filter(r => r.words >= 300).length)
}
