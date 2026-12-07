// Prepare the Colab annotation run: 1,000 held-out real user turns and the writer prompt, written into
// webmeet-dataset/semantic-goal/colab/ (rows.csv, prompt.txt, schema.json, build.json). The owner runs the notebook there
// on Colab with the same local Qwen model; import-colab.mjs beside this file checks the CSV that comes back.
//   node tests/benchmark/semantic-goal/colab-prepare.mjs [--seed colab-sg-2026-12-07] [--rows 1000] [--out <dir>]
// The pool (evaluation only, never used for training), by (context, input), the first home kept:
//   1. the rows of webmeet-dataset/semantic-goal/eval/<source>/*.csv with origin real-pending-eval (held-out real
//      sessions; oasst2 with context);
//   2. the 1,600 eval-only real turns of the syntax official benchmark v4 (webmeet-dataset/syntax/eval/real-turns/
//      sample.jsonl, the pool of tests/benchmark/syntax/official/run-v4.mjs): wildchat, mtbench, ifeval,
//      ifeval-transfer, oasst2, gsm8k (arc left out for its share-alike licence, fixtures left out); an MT-Bench second
//      turn gets its first turn as context.
// This is the pool of run-official.mjs without the rows of origin benchmark-1 (those 100 rows already have written labels).
// Left out: a text with a credential or contact details (sample.mjs `unsafe`); an input that is also an input of the
// training side or the examples (semantic-goal/train/, semantic-goal/examples/), compared by text; and
// a row too long for one request (context + 2 x input over MAX_CHARS characters: the answer copies pasted text).
// Kinds: context (non-empty context), long (100 words or more), medium (20 to 99 words), short (under 20 words).
// Draw: every row ranked by the SHA-256 of seed + "\0" + context + "\0" + input; quotas per kind (QUOTA), a kind short of
// its quota gives the rest to the others in the order medium, short, long, context. Rows that are also in
// the eval pool with origin benchmark-1 (written and judged labels) are counted in build.json (inBenchmark1).
// The prompt is the head of write-goals.mjs (judge-rules.md, the settled cases of docs/semantic-goal/form.md, the
// schema keys, 12 seed rows, writer-examples.jsonl) with one row per request and an optional "notes" field.
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {csvCell, readCsv} from '../syntax/lib.mjs'
import {rowKey, unsafe, wordCount} from './sample.mjs'
import {head} from './write-goals.mjs'
import {goalSchema, isLinkingWord} from '../../../lib/semantic-goal.mjs'
import {REAL_TURNS, SG_COLAB, SG_EVAL, SG_EXAMPLES, SG_ROOT, SG_TRAIN} from '../../../lib/dataset-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url)), packageRoot = resolve(here, '../../..')
const sgRoot = SG_ROOT
const REAL_POOL = REAL_TURNS
const SOURCES = ['wildchat', 'mtbench', 'ifeval', 'ifeval-transfer', 'oasst2', 'gsm8k']
const MAX_CHARS = 24000
const QUOTA = {context: 200, long: 200, medium: 300, short: 300}

const args = process.argv.slice(2), named = {}
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]
const seed = named.seed ?? 'colab-sg-2026-12-07', total = Number(named.rows ?? 1000)
const out = resolve(named.out ?? SG_COLAB)

const sha = t => createHash('sha256').update(t, 'utf8').digest('hex')
const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
const table = f => { const [header, ...rows] = readCsv(readFileSync(f, 'utf8')); return {header, rows: rows.filter(r => r.length > 1)} }

// Added before ROWS: the form mistakes the local model made on test rows (2026-12-07), each one a rule of the form
// already stated above, said again as a checklist, and the rule on references outside the text.
const CHECKLIST = `FORM CHECKLIST (check your answer against it before you write it):
1. "goals" is a list with ONE string per goal. Each string holds exactly one circuit and exactly one line starting with "@g1 " (its first line). Never put two goals in one string.
2. Every line of a circuit starts with "@" and an id ("@t1 semantic-goal.task …"). "$" is used only inside values ("theme=$t1"), never at the start of a line.
3. Inside one circuit every id is written once ("@i1" twice is an error): give each thing its own id (i1, i2, i3 …). The same thing in another goal's string may keep its id there.
4. The keys of every wire follow the order of KEYS above (for example concept, tense, …, agent, theme, …, given, depends: look up each key's place). Repeated keys (theme=… theme=…) stand together.
5. A value is one word, with no space: a thing named by several words is a concept with property values, a name of several words is several name= values, a phrasal verb or fixed idiom is one concept joined by hyphens (settled case 3). Only "text" of an attachment holds many words.
6. Inside a quoted value a line break is written as the escape \\n, so each wire stays on one line; in the JSON answer that is \\\\n.
7. Every wire of a circuit is reached from @g1 through its values; a wire nothing refers to is an error. Every $id used has its own line in the same circuit.
8. A goal that names other goals in given or depends holds, in its own string after its things, a copy of each goal it names, with that goal's things: given=$g2 needs a line "@g2 …" in the same string. A thing of the copy that is already in the string is referred to by its id, not written again; any other thing of the copy gets an id not yet used in that string (i3, i4 … when i1, i2 are taken). A copy has no given or depends of its own.
9. Types are written in full: semantic-goal.info, semantic-goal.query, semantic-goal.task, … (the 20 types of the RULES).
10. References: a pronoun or "the X" is bound to a thing said in the context or the same text; a reference that nothing in the session fits is an unresolved thing: a query wire with the criteria the text gives (the noun if said; else quantity=1 or several, animacy=human or nonhuman, gender), never the pronoun word, never a guess.
`

/** The answer-format line of the writer head, for one row per request with an optional short note. */
export function colabPrompt() {
  const h = head()
  const from = '{"n": <number>, "goals": ["<circuit 1: one wire per line, lines joined by \\n>", "<circuit 2>", …]}'
  if (!h.includes(from)) throw Error('The answer format of write-goals.mjs changed: update colab-prepare.mjs')
  return h.replace(from, '{"n": <number>, "goals": ["<circuit 1: one wire per line, lines joined by \\n>", "<circuit 2>", …], "notes": "<optional, at most 25 words: a doubt you had, e.g. a reference outside the text>"}')
    .replace('\nROWS:\n', '\n' + CHECKLIST + '\nROWS:\n')
}

function pool() {
  const training = new Set([SG_TRAIN, SG_EXAMPLES].flatMap(f => csvFiles(f)).flatMap(f => {
    const t = table(f), ii = t.header.indexOf('input'); return ii < 0 ? [] : t.rows.map(r => (r[ii] ?? '').trim())
  }))
  const rows = [], seen = new Set(), left = {unsafe: 0, training: 0, duplicate: 0, source: 0, tooLong: 0}
  const add = r => {
    if (unsafe(r.input) || (r.context && unsafe(r.context))) { left.unsafe++; return }
    if (training.has(r.input.trim())) { left.training++; return }
    const k = JSON.stringify([r.context, r.input])
    if (seen.has(k)) { left.duplicate++; return }
    seen.add(k)
    if (r.context.length + 2 * r.input.length > MAX_CHARS) { left.tooLong++; return }
    const words = wordCount(r.input)
    rows.push({id: rowKey(r.context, r.input), text: r.input, context: r.context, source: r.source, source_id: String(r.source_id ?? ''), part: r.part,
      kind: r.context.trim() ? 'context' : words >= 100 ? 'long' : words >= 20 ? 'medium' : 'short', words})
  }
  for (const f of csvFiles(SG_EVAL)) { const t = table(f), at = n => t.header.indexOf(n)
    for (const r of t.rows) if (r[at('origin')] === 'real-pending-eval') add({context: r[at('context')] ?? '', input: r[at('input')], source: basename(dirname(f)), source_id: r[at('source_id')], part: 'real-pending-eval'}) }
  const turns = readFileSync(REAL_POOL, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  const first = new Map(turns.filter(t => t.turn === 1).map(t => [t.source + '\0' + t.source_id, t.text]))
  for (const t of turns) {
    if (!SOURCES.includes(t.source)) { left.source++; continue }
    const context = t.source === 'mtbench' && t.turn === 2 ? first.get(t.source + '\0' + t.source_id) ?? '' : ''
    add({context, input: t.text, source: t.source, source_id: t.source_id, part: 'official-2 real turns'})
  }
  return {rows, left}
}

const count = (xs, f) => xs.reduce((m, x) => (m[f(x)] = (m[f(x)] ?? 0) + 1, m), {})

if (import.meta.url === `file://${process.argv[1]}`) {
  const {rows, left} = pool()
  const ranked = rows.map(r => ({...r, rank: sha(seed + '\0' + r.context + '\0' + r.text)})).sort((a, b) => a.rank < b.rank ? -1 : 1)
  const byKind = Object.fromEntries(Object.keys(QUOTA).map(k => [k, ranked.filter(r => r.kind === k)]))
  const take = Object.fromEntries(Object.entries(QUOTA).map(([k, q]) => [k, Math.min(q, byKind[k].length)]))
  let spare = total - Object.values(take).reduce((a, b) => a + b, 0)
  for (const k of ['medium', 'short', 'long', 'context']) { const more = Math.min(spare, byKind[k].length - take[k]); take[k] += more; spare -= more }
  const drawn = Object.entries(take).flatMap(([k, n]) => byKind[k].slice(0, n)).sort((a, b) => a.rank < b.rank ? -1 : 1)
  if (drawn.length !== total) throw Error(`only ${drawn.length} rows in the pool`)
  mkdirSync(out, {recursive: true})
  const cols = ['id', 'text', 'context', 'source', 'source_id', 'kind']
  writeFileSync(join(out, 'rows.csv'), [cols, ...drawn.map(r => cols.map(c => r[c]))].map(cells => cells.map(csvCell).join(',')).join('\n') + '\n')
  const prompt = colabPrompt()
  writeFileSync(join(out, 'prompt.txt'), prompt)
  // schema.json: what the notebook's form check (a port of checkForm of lib/semantic-goal.mjs) needs: the types, the
  // keys in order with their slots, the atoms, the link keys, and the linking words that are not keys.
  const words = new Set(rows.flatMap(r => (r.context + ' ' + r.text).toLowerCase().match(/[a-z_]+/gu) ?? []))
  writeFileSync(join(out, 'schema.json'), JSON.stringify({types: goalSchema.types, order: goalSchema.order, slots: goalSchema.slots,
    atoms: {role: ['user', 'assistant', 'asked'], quantity: ['all', 'some', 'none', 'several', 'more', 'less', 'asked'], speaker: ['assistant', 'system', 'user']},
    linkKeys: ['given', 'depends'], linkingWords: [...words].filter(w => !goalSchema.slots[w] && isLinkingWord(w)).sort()}, null, 1) + '\n')
  const b1 = new Set(csvFiles(SG_EVAL).flatMap(f => { const t = table(f), ci = t.header.indexOf('context'), ii = t.header.indexOf('input'), oi = t.header.indexOf('origin'); return t.rows.filter(r => r[oi] === 'benchmark-1').map(r => JSON.stringify([r[ci] ?? '', r[ii]])) }))
  const build = {seed, rows: drawn.length, maxChars: MAX_CHARS, quota: QUOTA, pool: rows.length, poolByKind: count(rows, r => r.kind), poolByPart: count(rows, r => r.part),
    leftOut: left, drawnByKind: count(drawn, r => r.kind), drawnBySource: count(drawn, r => r.source), drawnByPart: count(drawn, r => r.part),
    inBenchmark1: drawn.filter(r => b1.has(JSON.stringify([r.context, r.text]))).length,
    promptChars: prompt.length, schemaSha256: sha(readFileSync(join(out, 'schema.json'), 'utf8')), promptSha256: sha(prompt), rowsSha256: sha(readFileSync(join(out, 'rows.csv'), 'utf8'))}
  writeFileSync(join(out, 'build.json'), JSON.stringify(build, null, 1) + '\n')
  console.log(JSON.stringify(build, null, 1))
}
