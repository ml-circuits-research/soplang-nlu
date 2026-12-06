// Asks the link question (strategies/cut-then-read/links.mjs) for the cut rows of a join-rows.mjs output and appends
// the answers to a links file, which join-rows.mjs applies (--links=). Idempotent: a row whose key (text, cut and
// piece readings) already has an answer is skipped, and the model answers are cached by prompt.
//   node strategies/cutter/link-rows.mjs <final.jsonl> <cut dir> <links.jsonl> [--model=vibe:deepseek-v4-1-flash-1017]
//        [--cache=<folder>] [--budget=10] [--size=6] [--words=260] [--width=4] [--sample=<n> --seed=<s>] [--only=<ids file>]
// links.jsonl lines: {id, text, key, model, answer: [lines]} (answer [] when the engine gave no block for the text).
import {appendFileSync, existsSync, readFileSync} from 'node:fs'
import {join as joinPath} from 'node:path'
import {ask, pool, readJsonl, ledgerTotals, DEFAULT_MODEL} from '../qa-formaliser/lib.mjs'
import {blocks} from '../cut-then-read/core.mjs'
import {linkPrompt, linkKey} from '../cut-then-read/links.mjs'

const args = process.argv.slice(2), opt = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const [finalFile, dir, out] = args.filter(a => !a.startsWith('--'))
if (!finalFile || !dir || !out) { console.error('usage: link-rows.mjs <final.jsonl> <cut dir> <links.jsonl>'); process.exit(2) }
const model = opt('model') ?? DEFAULT_MODEL, cacheDir = opt('cache') ?? out.replace(/\.jsonl$/u, '') + '-cache'
const budget = +(opt('budget') ?? 10), size = +(opt('size') ?? 6), maxWords = +(opt('words') ?? 260), width = +(opt('width') ?? 4)
const cuts = new Map(readJsonl(joinPath(dir, 'cuts.jsonl')).map(c => [c.id, c]))
const done = new Set(existsSync(out) ? readJsonl(out).map(l => l.key) : [])
const only = opt('only') ? new Set(readFileSync(opt('only'), 'utf8').split('\n').filter(Boolean)) : null
let cases = []
for (const r of readJsonl(finalFile)) {
  const c = cuts.get(r.id)
  if (!r.pieces || !c?.cut || (only && !only.has(r.id))) continue
  if (r.pieces.some(p => p.text && !p.sop)) continue   // a piece without a reading: nothing to link yet
  const pieces = c.cut.pieces.map(({id, kind, joint, words}) => ({id, kind, joint, words}))
  const readings = new Map(pieces.map((p, i) => [p.id, r.pieces[i]?.sop ?? null]))
  const key = linkKey(r.text, pieces, readings)
  if (!done.has(key)) cases.push({id: r.id, text: r.text, pieces, readings, key})
}
if (opt('sample')) {   // a seeded sample (the pilot)
  let seed = +(opt('seed') ?? 1); const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  for (let i = cases.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cases[i], cases[j]] = [cases[j], cases[i]] }
  cases = cases.slice(0, +opt('sample'))
}
// batches of at most `size` texts and `maxWords` words
const batches = []
for (const c of cases) {
  const last = batches.at(-1), n = c.text.split(/\s+/u).length
  if (last && last.length < size && last.words + n <= maxWords) { last.push(c); last.words += n } else { const b = [c]; b.words = n; batches.push(b) }
}
console.error(`${model}: ${cases.length} cut rows to link, ${batches.length} calls (${done.size} answered before)`)
let finished = 0, stopped = null
await pool(batches.map(b => async () => {
  if (stopped) return
  let answer
  try { answer = await ask(linkPrompt(b), {stage: 'links', cacheDir, model, budget}) } catch (e) { stopped = e.message; return }
  const got = blocks(answer)
  appendFileSync(out, b.map((c, k) => JSON.stringify({id: c.id, text: c.text, key: c.key, model, answer: got.get(k + 1) ?? []})).join('\n') + '\n')
  if (++finished % 20 === 0) console.error(`[${new Date().toISOString()}] ${finished}/${batches.length} calls, $${ledgerTotals(joinPath(cacheDir, 'ledger.jsonl')).dollars.toFixed(2)}`)
}), width)
console.error(`done: ${finished}/${batches.length} calls, $${ledgerTotals(joinPath(cacheDir, 'ledger.jsonl')).dollars.toFixed(2)}${stopped ? `; stopped: ${stopped}` : ''}`)
