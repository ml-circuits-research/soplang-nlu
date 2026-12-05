// Writes training labels with the question-answer formaliser and ONE engine, keeping every circuit that passes
// validateSyntax (no judge, no agreement between engines). What a stricter pipeline would have doubted is recorded,
// not dropped: the assembler's problems (items code had to settle) and the code checks of pipeline.mjs (flagged()).
//   node strategies/qa-formaliser/label-rows.mjs <rows.jsonl> <out.jsonl> --model=local:qwen4-35b-a3b|vibe:deepseek-v4-1-flash-1017
//        [--cache=<folder>] [--chunk=800] [--width=4] [--size=8] [--words=220] [--budget=40] [--only=<ids file>]
//        [--order=asc|desc (by words) | reverse (file order reversed); default file order] [--others=<out.jsonl,...> (another engine's output, re-read
//        before each chunk: rows it has done are skipped, so two engines can work from the two ends of one list)]
// rows: {id, text, ...}. Appends one line per row to <out.jsonl>: the row's fields plus engine, sop (null when no valid
// circuit), valid, problems (assembler), flags ({clauses, nps, ties}: words or tie items a code check flags), seconds of
// the chunk. Rows whose id is already in <out.jsonl> are skipped, so a stopped run resumes (answers are also cached).
import {appendFileSync, existsSync, mkdirSync, readFileSync} from 'node:fs'
import {formalise} from './formalise.mjs'
import {flagged} from './pipeline.mjs'
import {readJsonl} from './lib.mjs'

const args = process.argv.slice(2), opt = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const [rowsFile, out] = args.filter(a => !a.startsWith('--'))
const model = opt('model'), cacheDir = opt('cache') ?? out.replace(/\.jsonl$/u, '') + '-cache'
if (!rowsFile || !out || !model) { console.error('usage: label-rows.mjs <rows.jsonl> <out.jsonl> --model=<engine>'); process.exit(2) }
mkdirSync(cacheDir, {recursive: true})
const done = new Set(existsSync(out) ? readJsonl(out).map(r => r.id) : [])
const only = opt('only') ? new Set(readFileSync(opt('only'), 'utf8').split('\n').filter(Boolean)) : null
let rows = readJsonl(rowsFile).filter(r => !done.has(r.id) && (!only || only.has(r.id)))
if (opt('order') === 'reverse') rows.reverse()
else if (opt('order')) { const n = r => r.words ?? r.text.split(/\s+/u).length; rows.sort((a, b) => opt('order') === 'desc' ? n(b) - n(a) : n(a) - n(b)) }
const others = (opt('others') ?? '').split(',').filter(Boolean).filter(f => f !== out)
const doneElsewhere = () => new Set(others.filter(existsSync).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l).id } catch { return null } })))
const chunk = +(opt('chunk') ?? 800)
console.error(`${model}: ${rows.length} rows to label (${done.size} done before)`)
for (let i = 0; i < rows.length; i += chunk) {
  const elsewhere = doneElsewhere(), part = rows.slice(i, i + chunk).filter(r => !elsewhere.has(r.id)), started = Date.now()
  if (!part.length) continue
  let results
  try {
    results = await formalise(part.map(r => r.text), {cacheDir, models: [model], budget: +(opt('budget') ?? 40), size: +(opt('size') ?? 8), words: +(opt('words') ?? 220), width: +(opt('width') ?? 4), log: line => console.error(line)})
  } catch (e) { console.error(`stopped: ${e.message}`); process.exit(3) }
  const seconds = (Date.now() - started) / 1000
  const lines = part.map((r, k) => {
    const x = results[k], a = x.analysis
    const flags = {}
    for (const stage of ['clauses', 'nps', 'ties']) { try { const f = [...flagged(stage, a)]; if (f.length) flags[stage] = f } catch { flags[stage] = ['check failed'] } }
    return JSON.stringify({...r, engine: model, sop: x.valid ? x.sop : null, valid: x.valid, problems: x.problems, flags, seconds})
  })
  appendFileSync(out, lines.join('\n') + '\n')
  console.error(`[${new Date().toISOString()}] ${model}: ${i + part.length}/${rows.length} rows, chunk ${seconds.toFixed(0)} s, ${part.filter((_, k) => results[k].valid).length} valid`)
}
