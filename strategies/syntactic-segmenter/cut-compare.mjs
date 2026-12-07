// The cut head against the tiny cutter on the same reference rows (strategies/cutter/score.mjs measures: exact cut,
// boundary F1, piece F1, attach), by subset. Reference rows: the tiny cutter's own test split
// ($SOP_NLU_LOCAL_DATA/cutter/from-circuits/data/test.jsonl), or the held-out rows written by segmenter.py measure --cut-out.
// --cutter=<ckpt>: also runs the tiny cutter (model.py predict, CPU) on the reference texts. --unseen=1: adds the subsets
// of texts that are not in the tiny cutter's training rows ($SOP_NLU_LOCAL_DATA/cutter/from-circuits/data/train.jsonl).
//   node strategies/syntactic-segmenter/cut-compare.mjs <ref.jsonl> <name>=<answers.jsonl> ... [--cutter=<ckpt>] [--work=<dir>] [--unseen=1] [--json=<out.json>]
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {wordsOf} from '../../lib/syntax.mjs'
import {score} from '../cutter/score.mjs'
import {norm} from '../cutter/eval-texts.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const nlu = join(import.meta.dirname, '../..')
const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
const [refFile, ...specs] = args.filter(a => !a.startsWith('--'))
const readJsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const ref = readJsonl(refFile)
const answers = specs.map(s => { const [name, file] = s.split('='); return [name, new Map(readJsonl(file).map(o => [o.id, o]))] })
if (opt('cutter')) {
  const work = opt('work', join(LOCAL_DATA, 'syntactic-segmenter/compare')); mkdirSync(work, {recursive: true})
  writeFileSync(join(work, 'cutter-input.jsonl'), ref.map(r => JSON.stringify({id: r.id, text: r.text, spans: wordsOf(r.text).map(w => [w.start, w.end])})).join('\n') + '\n')
  const run = spawnSync(join(homedir(), 'nlp-venv/bin/python'), [join(nlu, 'strategies/cutter/model.py'), 'predict', '--ckpt', opt('cutter'), '--input', join(work, 'cutter-input.jsonl'), '--output', join(work, 'cutter-pred.jsonl'), '--device', 'cpu'],
    {encoding: 'utf8', env: {...process.env, CUDA_VISIBLE_DEVICES: ''}, maxBuffer: 1 << 28})
  if (run.status) { console.error(run.stderr); process.exit(1) }
  console.error(run.stdout.trim())
  answers.push(['tiny cutter it3', new Map(readJsonl(join(work, 'cutter-pred.jsonl')).map(o => [o.id, o]))])
}
const seenByCutter = opt('unseen') ? new Set(readJsonl(join(LOCAL_DATA, 'cutter/from-circuits/data/train.jsonl')).map(r => norm(r.text))) : null
const n = r => wordsOf(r.text).length
const isReal = r => r.group ? r.group === 'real-segments' : /^general\/real-segments\//u.test(r.segment_row ?? '')
const subsets = r => {
  const out = ['all']
  if (r.group) out.push(r.group, r.group + (n(r) > 20 ? ', 21+ words' : ', 1-20 words'))
  else if (isReal(r)) out.push('real segments', ...(n(r) > 20 ? ['real segments, 21+ words'] : []))
  else out.push(n(r) <= 10 ? 'messages, 1-10 words' : 'messages, 11+ words')
  if (seenByCutter && !seenByCutter.has(norm(r.text))) return [...out, ...out.map(s => s + ' (not in the cutter\'s training rows)')]
  return out
}
const by = new Map()
for (const r of ref) for (const s of subsets(r)) { if (!by.has(s)) by.set(s, []); by.get(s).push(r) }
const pct = x => (100 * x).toFixed(1)
const res = {}
console.log('| Subset | texts | Model | exact cut | boundary F1 | piece F1 | attach (all) | attach (found) |')
console.log('| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |')
for (const [s, rows] of [...by].sort((a, b) => a[0].localeCompare(b[0]))) for (const [name, ans] of answers) {
  const x = score(rows, ans); res[s] ??= {}; res[s][name] = x
  console.log(`| ${s} | ${rows.length} | ${name} | ${pct(x.exact)}% | ${pct(x.boundaryF1)}% | ${pct(x.pieceF1)}% | ${pct(x.attach)}% | ${pct(x.attachFound)}% |`)
}
if (opt('json')) writeFileSync(opt('json'), JSON.stringify(res, null, 1) + '\n')
