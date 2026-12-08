// The pronoun decisions that differ between two reads of the same fresh-pool draw (run-official.mjs read: baseline.jsonl
// of an "off" and an "on" variant), judged by DeepSeek only (2026-12-08, docs/results/2026-12-08-nounkind-in-rules).
//   node experiments/nounkind-rules/ref-judge.mjs <off/baseline.jsonl> <on/baseline.jsonl> <out.json> [--max-usd 2] [--jobs 3] [--run name]
// A decision is the same when (context, input, piece, word, n-th use of that word in the piece) are; it differs when the
// chosen thing or where it was said differs. Each side gets the RIGHT probe of local-wire-judge.mjs refs (the same
// prompt text, shown with that side's choice; the judge does not see the other side): one DeepSeek call each, through
// Vibe (deepseek-v4-1-flash-1017, thinking low, one turn, no tools, stdin closed), answers cached in
// $SOP_NLU_LOCAL_DATA/semantic-goal/local-judge (key "deepseek v1"), no call once the measured cost reaches --max-usd.
// The verdicts go to the store of judged circuits named by SEMANTIC_GOAL_JUDGED (set it to a folder of its own: this is
// a comparison, not the dataset's store), rules "reference-probe v1", judge DeepSeek. Output: per side right / wrong /
// no answer, paired counts and a sign test, every differing decision with both verdicts.
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
import {messagesOf} from '../../lib/goal-session.mjs'
import {appendJudged, refRecord, storeDir} from '../../tests/benchmark/semantic-goal/judged-store.mjs'
import {SG_VERDICTS} from '../../lib/dataset-paths.mjs'
import {REF_RULES} from '../../tests/benchmark/semantic-goal/judge-rules.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [offFile, onFile, outFile] = files
if (!outFile) { console.error('usage: ref-judge.mjs <off baseline.jsonl> <on baseline.jsonl> <out.json> [--max-usd 2] [--jobs 3] [--run name]'); process.exit(1) }
if (storeDir === SG_VERDICTS) { console.error('set SEMANTIC_GOAL_JUDGED to a store of its own'); process.exit(1) }
const maxUsd = Number(named['max-usd'] ?? 2), jobs = Number(named.jobs ?? 3), run = named.run ?? '2026-12-08-nounkind-refs'
const MODEL = 'deepseek-v4-1-flash-1017', JUDGE = `${MODEL} low (vibe)`
const PRICE = {input: 0.30, cached: 0.03, output: 1.20}
const spent = {calls: 0, input: 0, cached: 0, output: 0, usd: 0, stoppedByCap: 0, failed: 0}
const cacheDir = join(LOCAL_DATA, 'semantic-goal/local-judge'); mkdirSync(cacheDir, {recursive: true})

async function askDeepSeek(prompt) {
  const file = join(cacheDir, createHash('sha256').update('deepseek v1\n' + prompt).digest('hex').slice(0, 24) + '.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).content
  if (spent.usd >= maxUsd) { spent.stoppedByCap++; return null }
  const dir = join(cacheDir, '.vibe-' + process.pid + '-' + createHash('sha256').update(prompt).digest('hex').slice(0, 12))
  mkdirSync(dir, {recursive: true}); writeFileSync(join(dir, 'prompt.txt'), prompt)
  const started = Date.now()
  const {code, stdout} = await new Promise(done => {
    const child = spawn('vibe', ['-p', '--prompt-file', join(dir, 'prompt.txt'), '--model', MODEL, '--thinking', 'low', '--max-turns', '1',
      '--max-price', '1', '--enabled-tools', 'none', '--output', 'text', '--output-dir', join(dir, 'out'), '--workdir', dir, '--trust'], {stdio: ['ignore', 'pipe', 'pipe']})
    let out = '', err = ''
    child.stdout.on('data', d => { out += d }); child.stderr.on('data', d => { err += d })
    const timer = setTimeout(() => child.kill('SIGTERM'), 600 * 1000)
    child.on('exit', c => { clearTimeout(timer); if (c !== 0) process.stderr.write(`vibe ended with ${c}: ${(err + out).slice(-300)}\n`); done({code: c, stdout: out}) })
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
  writeFileSync(file, JSON.stringify({content: stdout, usage, seconds: (Date.now() - started) / 1000, model: MODEL}))
  return stdout
}

// the RIGHT probe of local-wire-judge.mjs refs, word for word
const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t
const contextBlock = context => {
  const ms = messagesOf(context)
  return ms.length ? ms.map((m, k) => `[message ${k + 1}, ${m.role === 'request' ? 'user' : m.role}] ${clip(m.text, 3000)}`).join('\n') : '(none: the input is the first message)'
}
const piecesBlock = row => row.pieces.map((p, k) => `[sentence ${k + 1}] ${clip(p, 600)}`).join('\n')
const phrase = d => `the word «${d.word}»`
function rightPrompt(row, d) {
  const k = row.pieces.indexOf(d.piece) + 1
  const loc = !d.chosen ? 'nothing: it is left unresolved (a query wire with the criteria the text gives, to be found later; the thing is outside the text)'
    : d.chosen === 'the unseen reply' ? "the assistant's earlier reply, or something said in it, which is not shown (outside the text)"
    : `«${d.chosen}», ${d.at?.samePiece ? `named in the same sentence ${k}` : d.at?.sameTurn ? `named in sentence ${row.pieces.indexOf(d.at.piece) + 1} of the input` : `named in an earlier message («${clip(d.at?.piece ?? '', 160)}»)`}`
  return `You read a user's message in a chat session and check what a program decided one word refers to.

SESSION. Earlier messages of the user (context; the assistant's replies are NOT shown):
${contextBlock(row.context)}

INPUT (the user's new message), cut in sentences:
${piecesBlock(row)}

In sentence ${k}, ${phrase(d)}. The program decided that it means: ${loc}.
A thing that is not in the shown text (an earlier reply not shown, the situation) should be left undecided, never bound to another thing by guess. A word that is no reference ("it" in "it rains", a generic "you") is right when left undecided.
Is the program's decision right? Answer with exactly one line:
RIGHT yes
RIGHT no | <at most 12 words: what it really means>
`
}

const load = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const rowKey = r => JSON.stringify([r.context ?? '', r.input])
/** the reference decisions of a row, keyed by piece, word and n-th use */
function refs(row) {
  const n = new Map(), out = new Map()
  for (const d of row.decisions ?? []) {
    if (d.kind !== 'reference' || !d.piece || !row.pieces?.includes(d.piece)) continue
    const k = d.piece + '\0' + String(d.word).toLowerCase(); n.set(k, (n.get(k) ?? 0) + 1)
    out.set(k + '\0' + n.get(k), d)
  }
  return out
}
const off = new Map(load(offFile).map(r => [rowKey(r), r]))
const items = []
let rowsBoth = 0, decisionsBoth = 0
for (const b of load(onFile)) {
  const a = off.get(rowKey(b)); if (!a) continue
  rowsBoth++
  const ra = refs(a), rb = refs(b)
  for (const [k, db] of rb) {
    const da = ra.get(k); if (!da) continue
    decisionsBoth++
    if ((da.chosen ?? null) === (db.chosen ?? null) && (da.at?.piece ?? null) === (db.at?.piece ?? null)) continue
    items.push({a, b, da, db})
  }
}
console.log(`rows in both ${rowsBoth}; reference decisions in both ${decisionsBoth}; differing ${items.length}`)

const verdict = ans => { const m = /RIGHT\s+(yes|no)\b\s*\|?\s*(.*)/iu.exec(ans ?? ''); return m ? {right: m[1].toLowerCase() === 'yes', why: m[2]?.trim() || null} : {right: null, why: null} }
const results = []
let next = 0
await Promise.all(Array.from({length: jobs}, async () => {
  while (next < items.length) {
    const it = items[next++]
    const [va, vb] = [verdict(await askDeepSeek(rightPrompt(it.a, it.da))), verdict(await askDeepSeek(rightPrompt(it.b, it.db)))]
    const meta = {rules: REF_RULES, date: '2026-12-08', run, source: 'fresh-pool nounkind comparison', judge: JUDGE}
    const rec = (row, d, v) => refRecord({context: row.context, input: row.input, kind: d.kind, word: d.word, piece: d.piece, chosen: d.chosen, at: d.at, count: d.count, right: v.right, why: v.why}, meta)
    if (va.right !== null && vb.right !== null) appendJudged(run, [rec(it.a, it.da, va), rec(it.b, it.db, vb)])   // no record without an answer
    results.push({input: it.b.input.slice(0, 300), piece: it.db.piece, word: it.db.word, off: it.da.chosen ?? null, on: it.db.chosen ?? null, offRight: va.right, onRight: vb.right, offWhy: va.why, onWhy: vb.why})
  }
}))
const c = {offRight: 0, onRight: 0, onlyOff: 0, onlyOn: 0, both: 0, neither: 0, unanswered: 0}
for (const r of results) {
  if (r.offRight === null || r.onRight === null) { c.unanswered++; continue }
  c.offRight += r.offRight; c.onRight += r.onRight
  if (r.offRight && r.onRight) c.both++; else if (r.offRight) c.onlyOff++; else if (r.onRight) c.onlyOn++; else c.neither++
}
const n = c.onlyOff + c.onlyOn, k = Math.min(c.onlyOff, c.onlyOn)
let p = 0; const lc = (n, k) => { let s = 0; for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i); return s }
for (let i = 0; i <= k; i++) p += Math.exp(lc(n, i) - n * Math.log(2))
const summary = {rowsBoth, decisionsBoth, differing: items.length, ...c, signTestP: n ? +Math.min(1, 2 * p).toPrecision(2) : null, cost: spent, judge: JUDGE, store: storeDir}
writeFileSync(outFile, JSON.stringify({summary, results}, null, 1) + '\n')
console.log(JSON.stringify(summary))
