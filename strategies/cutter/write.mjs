// The cutter data: one model writes the cut and the attach answers of every text of a pool, with the prompts of
// cut-then-read (core.mjs cutPrompt / attachPrompt). Two writers run in parallel on different texts: the local Qwen4
// (thinking off; one call at a time) and DeepSeek Flash through Vibe (thinking low; --width calls at once). Code
// checks each cut (checkCut); a text whose cut fails is asked again alone, once. Answers are cached in <dir>/cache.
//   node strategies/cutter/write.mjs <pool.jsonl> <dir> [--model=local:qwen4-35b-a3b|vibe:deepseek-v4-1-flash-1017]
//        [--name=qwen] [--limit=N] [--per=8] [--words=400] [--width=1] [--budget=30]
// Writes <dir>/<name>.jsonl: {id, cut: [lines] | null, problems, alone, attach: {P<n>: word | 'none'}}.
import {writeFileSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {cutPrompt, attachPrompt, blocks, readCut, checkCut, cutLines, attachItems, readAttach} from '../cut-then-read/core.mjs'
import {ask, pool, readJsonl} from '../qa-formaliser/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'

const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=')[1] ?? d
const [poolFile, dir] = args.filter(a => !a.startsWith('--'))
const model = opt('model', 'local:qwen4-35b-a3b'), name = opt('name', 'qwen'), width = +opt('width', 1), budget = +opt('budget', 30), per = +opt('per', 8), maxWords = +opt('words', 400)
let rows = readJsonl(poolFile); if (opt('limit')) rows = rows.slice(0, +opt('limit'))
const cacheDir = join(dir, 'cache'); mkdirSync(cacheDir, {recursive: true})
const q = (stage, prompt) => ask(prompt, {stage, cacheDir, model, effort: model.startsWith('vibe:') ? 'low' : 'none', budget})
function batches(items) { const out = []; let cur = [], n = 0; for (const it of items) { const k = wordsOf(it.text).length; if (cur.length && (cur.length >= per || n + k > maxWords)) { out.push(cur); cur = []; n = 0 } cur.push(it); n += k } if (cur.length) out.push(cur); return out }

const t0 = Date.now(), res = new Map(rows.map(r => [r.id, {id: r.id, cut: null, problems: [], alone: false, attach: {}}]))
let done = 0; const groups = batches(rows)
await pool(groups.map(g => async () => {
  const got = blocks(await q('cut', cutPrompt(g.map(r => r.text))))
  g.forEach((r, i) => { const p = readCut(got.get(i + 1) ?? []), probs = checkCut(r.text, p); Object.assign(res.get(r.id), {pieces: p, problems: probs}) })
  if (++done % 20 === 0) console.error(`cut ${done}/${groups.length} batches, ${((Date.now() - t0) / 60000).toFixed(1)} min`)
}), width)
const firstValid = rows.filter(r => !res.get(r.id).problems.length).length
await pool(rows.filter(r => res.get(r.id).problems.length).map(r => async () => {
  const p = readCut(blocks(await q('cut-alone', cutPrompt([r.text]))).get(1) ?? []), probs = checkCut(r.text, p)
  if (!probs.length) Object.assign(res.get(r.id), {pieces: p, problems: [], alone: true})
  else res.get(r.id).problems = [...res.get(r.id).problems.slice(0, 3), 'alone: ' + probs.slice(0, 3).join('; ')]
}), width)
const good = rows.filter(r => !res.get(r.id).problems.length)
console.error(`cut done: first try valid ${firstValid}/${rows.length}, after alone ${good.length}/${rows.length}, ${((Date.now() - t0) / 60000).toFixed(1)} min`)
const need = good.filter(r => attachItems(res.get(r.id).pieces).length)
done = 0; const ag = batches(need)
await pool(ag.map(g => async () => {
  const got = blocks(await q('attach', attachPrompt(g.map(r => ({text: r.text, pieces: res.get(r.id).pieces})))))
  g.forEach((r, i) => { res.get(r.id).attach = Object.fromEntries(readAttach(got.get(i + 1) ?? [], res.get(r.id).pieces)) })
  if (++done % 20 === 0) console.error(`attach ${done}/${ag.length} batches, ${((Date.now() - t0) / 60000).toFixed(1)} min`)
}), width)
const items = need.reduce((s, r) => s + attachItems(res.get(r.id).pieces).length, 0), answered = need.reduce((s, r) => s + Object.keys(res.get(r.id).attach).length, 0)
writeFileSync(join(dir, `${name}.jsonl`), rows.map(r => { const x = res.get(r.id); return JSON.stringify({id: x.id, cut: x.problems.length ? null : cutLines(x.pieces), problems: x.problems, alone: x.alone, attach: x.attach}) }).join('\n') + '\n')
console.log(`${name}: ${rows.length} texts; valid cut first try ${firstValid} (${(100 * firstValid / rows.length).toFixed(1)}%), after asking alone ${good.length} (${(100 * good.length / rows.length).toFixed(1)}%); attach items ${items}, answered ${answered}; ${((Date.now() - t0) / 60000).toFixed(1)} min`)
