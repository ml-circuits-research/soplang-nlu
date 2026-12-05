// Measures each question alone against the accepted labels: every question gets the correct answers of the questions
// before it (read back from the label with fromCircuit), and its answer is compared with the label item by item.
// This says how often a model answers one pointed question right, apart from errors carried from earlier questions.
//   node strategies/qa-formaliser/probe.mjs <rows.jsonl> <out folder> [--stages=clauses,nps,coords,ties] [--model=..]
//        [--effort=low] [--size=8] [--words=220] [--width=4] [--budget=..] [--limit=N] [--errors]
// Writes <out>/probe-<model>-<effort>.json (per stage: items, right, by kind; and every wrong item) and prints a table.
import {writeFileSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {fromCircuit, prompt, blocks, READ, tieItems, setClauses, setNps, setCoords} from './core.mjs'
import {ask, pool, readJsonl, ledgerTotals, DEFAULT_MODEL} from './lib.mjs'
import {defaultEffort} from './formalise.mjs'

const args = process.argv.slice(2), opt = name => args.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const [rowsFile, out] = args.filter(a => !a.startsWith('--'))
const model = opt('model') ?? DEFAULT_MODEL, effort = opt('effort') ?? defaultEffort(model), width = +(opt('width') ?? 4), budget = +(opt('budget') ?? 100)
const stages = (opt('stages') ?? 'clauses,nps,coords,ties').split(',')
let rows = readJsonl(rowsFile)
if (opt('limit')) rows = rows.slice(0, +opt('limit'))
const cacheDir = join(out, 'cache'); mkdirSync(cacheDir, {recursive: true})
const gold = rows.map(r => ({row: r, a: fromCircuit(r.text, r.sop)})).filter(g => g.a)

// the input of a stage: the label's analysis cut before that stage
function inputOf(a, stage) {
  const b = {text: a.text, words: a.words, glued: a.glued}
  if (stage === 'clauses') return b
  setClauses(b, a.clauses.map(c => ({...c})), a.discourse)
  b.clauses = a.clauses.map(c => ({...c})); b.discourse = [...a.discourse]
  if (stage === 'nps') return b
  b.nps = a.nps.map(x => ({...x})); if (stage === 'coords') return b
  b.coords = a.coords.map(k => ({...k})); return b
}
const clauseKey = c => c.verb ? `verb=${c.verb} aux=${c.aux.join(',')} neg=${c.neg.join(',')} form=${c.form}` : 'F'
const norm = s => (s ?? '').toLowerCase().replace(/\s+/gu, ' ').trim()
const kindOf = (label, answer) => label[0] === 'w' ? 'word ' + (norm(answer).split(' ')[0] || '?') : label[0] === 'N' || label[0] === 'K' ? 'phrase ' + (norm(answer).split(' ')[0] || '?') : 'clause ' + (norm(answer).split(' ')[0] || '?')

/** Items of a stage, as {key: value} for the label and for the answer. */
function items(stage, a) {
  const m = {}
  if (stage === 'clauses') {
    for (const c of a.clauses) if (c.verb) m['verb ' + c.verb] = clauseKey(c)
    m['fragments'] = String(a.clauses.filter(c => !c.verb).length)
    m['listener words'] = [...a.discourse].sort((x, y) => x - y).join(',')
  }
  if (stage === 'nps') for (const x of a.nps) m['np ' + x.words.join(',')] = 'head=' + x.head.join('-')
  if (stage === 'coords') for (const k of a.coords) m['group ' + k.joins.join(',')] = 'word=' + k.word.join(',')
  if (stage === 'ties') for (const it of tieItems(a)) m[it.label] = norm(a.ties[it.label])
  return m
}

const report = {model, effort, rows: rows.length, expressible: gold.length, stages: {}}
const before = ledgerTotals(join(cacheDir, 'ledger.jsonl'))
for (const stage of stages) {
  const started = Date.now()
  const inputs = gold.map(g => inputOf(g.a, stage))
  const batches = []
  let cur = [], words = 0
  inputs.forEach((a, i) => { const n = a.words.length - 1; if (cur.length && (cur.length >= +(opt('size') ?? 8) || words + n > +(opt('words') ?? 220))) { batches.push(cur); cur = []; words = 0 } cur.push(i); words += n })
  if (cur.length) batches.push(cur)
  const answered = new Array(inputs.length).fill(false)
  const runBatch = async idx => {
    const ans = blocks(await ask(prompt(stage, idx.map(i => inputs[i])), {stage: 'probe-' + stage, cacheDir, model, effort, budget}), idx.length)
    idx.forEach((i, j) => { if (ans.has(j + 1)) { READ[stage](inputs[i], ans.get(j + 1)); answered[i] = true } })
  }
  await pool(batches.map(b => () => runBatch(b)), width)
  const again = inputs.map((_, i) => i).filter(i => !answered[i])
  if (again.length) await pool(again.map(i => () => runBatch([i])), width)
  let total = 0, right = 0, textsRight = 0, missing = 0
  const byKind = {}, wrong = [], answers = []
  gold.forEach((g, i) => {
    if (!answered[i]) { missing++; return }
    const want = items(stage, g.a), got = items(stage, inputs[i])
    let all = true
    for (const [k, v] of Object.entries(want)) {
      const kind = stage === 'ties' ? kindOf(k, v) : stage === 'clauses' ? k.split(' ')[0] : stage
      const b = byKind[kind] ??= {items: 0, right: 0}
      total++; b.items++
      answers.push({id: g.row.id, item: k, kind, want: v, got: got[k] ?? '(none)'})
      if (got[k] === v) { right++; b.right++ } else { all = false; wrong.push({id: g.row.id, text: g.row.text, item: k, want: v, got: got[k] ?? '(none)'}) }
    }
    const extra = Object.keys(got).filter(k => !(k in want))
    for (const k of extra) { all = false; wrong.push({id: g.row.id, text: g.row.text, item: k, want: '(none)', got: got[k]}); answers.push({id: g.row.id, item: k, kind: 'extra', want: '(none)', got: got[k]}) }
    ;(byKind['extra'] ??= {items: 0, right: 0}).items += extra.length
    if (all) textsRight++
  })
  report.stages[stage] = {texts: gold.length, missing, textsRight, items: total, right, byKind, seconds: (Date.now() - started) / 1000, wrong, answers}
  console.log(`${stage}: items ${right}/${total} (${(100 * right / total).toFixed(1)}%), texts all right ${textsRight}/${gold.length - missing}, extra items ${byKind.extra?.items ?? 0}, missing texts ${missing}`)
  for (const [k, b] of Object.entries(byKind).sort((x, y) => y[1].items - x[1].items)) if (k !== 'extra') console.log(`    ${k.padEnd(22)} ${b.right}/${b.items}`)
  if (args.includes('--errors')) for (const w of wrong.slice(0, 60)) console.log(`      ${w.id} ${w.item}: want ${w.want} | got ${w.got}   « ${w.text.slice(0, 110).replace(/\n/gu, ' ')} »`)
}
const after = ledgerTotals(join(cacheDir, 'ledger.jsonl'))
report.spent = Object.fromEntries(Object.keys(after).map(k => [k, after[k] - before[k]]))
writeFileSync(join(out, `probe-${model.replace(/[:/]/gu, '-')}-${effort}${opt('name') ? '-' + opt('name') : ''}.json`), JSON.stringify(report, null, 1))
console.log(`spent: ${JSON.stringify(report.spent)}`)
