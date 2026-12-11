// Train the reference scorer (refscore.mjs) on the rows of refscore-data.mjs and measure it on held-out texts.
// A row trains when one of its options is right (gold not empty). Held out: the texts (documents, GAP snippets,
// semantic-goal rows) whose hash falls in the last tenth; every labelled held-out row is measured, a row whose right
// antecedent is none of the options counting as wrong for every chooser. Measured: the rules' choice, the scorer, and
// the scorer that changes the rules' choice only with a probability margin (SOP_GOAL_REFSCORE_MIN), and the scorer
// within the rules' level (`level`, allowedOptions of refscore.mjs), by source and by pronoun. Model: softmax over the options of the sum of their feature weights; several right options share the
// target (the likelihood of any right option); weak rows (a set of options that holds the right one) train only; AdaGrad, L2, features seen at least --min times. The final model is
// trained on every usable row.
//   node strategies/goal-rules/refscore-train.mjs <out-dir> <data.jsonl>... [--epochs 6] [--lr 0.1] [--l2 1e-6] [--min 3] [--sgweight 1]
import {createHash} from 'node:crypto'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {allowedOptions, expand, scoreOptions} from './refscore.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [outDir, ...dataFiles] = files
const EPOCHS = Number(named.epochs ?? 6), LR = Number(named.lr ?? 0.1), L2 = Number(named.l2 ?? 1e-6), MIN_COUNT = Number(named.min ?? 3), SGW = Number(named.sgweight ?? 1)
const rows = dataFiles.flatMap(f => readFileSync(resolve(f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)))
for (const r of rows) r.feats = r.options.map(expand)
const bucket = t => createHash('sha256').update(String(t)).digest()[0] % 10
const usable = rows.filter(r => r.gold.length)

function train(data) {
  const counts = new Map()
  for (const r of data) for (const fs of r.feats) for (const f of fs) counts.set(f, (counts.get(f) ?? 0) + 1)
  const W = {}, G = {}
  let seed = 7
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const order = data.map((_, i) => i)
  for (let ep = 0; ep < EPOCHS; ep++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
    for (const i of order) {
      const r = data[i], weight = r.src === 'sg' ? SGW : 1
      const feats = r.feats.map(fs => fs.filter(f => counts.get(f) >= MIN_COUNT))
      const p = scoreOptions(feats.map(features => ({features})), W)
      const pg = r.gold.reduce((s, k) => s + p[k], 0)
      const grad = new Map()
      p.forEach((q, k) => {
        const g = (q - (r.gold.includes(k) ? q / pg : 0)) * weight
        if (Math.abs(g) < 1e-6) return
        for (const f of feats[k]) grad.set(f, (grad.get(f) ?? 0) + g)
      })
      for (const [f, g0] of grad) {
        const g = g0 + L2 * (W[f] ?? 0)
        G[f] = (G[f] ?? 0) + g * g
        W[f] = (W[f] ?? 0) - LR * g / Math.sqrt(G[f] + 1e-8)
      }
    }
  }
  for (const f of Object.keys(W)) { if (Math.abs(W[f]) < 1e-3) delete W[f]; else W[f] = Math.round(W[f] * 1e4) / 1e4 }
  return W
}

const MARGINS = [0, 0.1, 0.2, 0.3, 0.5]
function measure(W, test) {
  const res = {}
  const add = (key, r, picks) => {
    const b = res[key] ??= {rows: 0, rules: 0, ...Object.fromEntries(MARGINS.map(m => ['m' + m, 0])), goldOut: 0, rulesOut: 0, scorerOut: 0, level: 0, level01: 0}
    b.rows++
    if (r.gold.includes(r.rules)) b.rules++
    MARGINS.forEach((m, i) => { if (r.gold.includes(picks[i])) b['m' + m]++ })
    if (r.gold.includes(picks[MARGINS.length])) b.level++
    if (r.gold.includes(picks[MARGINS.length + 1])) b.level01++
    const out = r.options.length - 1
    if (r.gold.includes(out)) b.goldOut++
    if (r.rules === out) b.rulesOut++
    if (picks[0] === out) b.scorerOut++
  }
  for (const r of test) {
    const p = scoreOptions(r.feats.map(features => ({features})), W)
    const best = p.indexOf(Math.max(...p))
    const picks = MARGINS.map(m => best !== r.rules && p[best] - p[r.rules] >= m ? best : r.rules)
    // the scorer within the rules' level (SOP_GOAL_REFSCORE_SCOPE=level, the default in refscore.mjs)
    const allowed = allowedOptions(r.options, r.rules, 'level')
    const lbest = allowed.reduce((b, i) => p[i] > p[b] ? i : b, allowed[0])
    picks.push(lbest, p[lbest] - p[r.rules] >= 0.1 ? lbest : r.rules)
    add('all', r, picks); add(r.src, r, picks)
    if (['it', 'they', 'them', 'their', 'its', 'he', 'she', 'him', 'her', 'his', 'this', 'that'].includes(r.word)) add('word:' + r.word, r, picks)
  }
  const pct = (x, n) => Math.round(1000 * x / Math.max(1, n)) / 10
  return Object.fromEntries(Object.entries(res).map(([k, b]) => [k, {rows: b.rows, rules: pct(b.rules, b.rows), ...Object.fromEntries(MARGINS.map(m => ['scorer' + (m ? '@' + m : ''), pct(b['m' + m], b.rows)])),
    level: pct(b.level, b.rows), 'level@0.1': pct(b.level01, b.rows), goldOut: pct(b.goldOut, b.rows), rulesOut: pct(b.rulesOut, b.rows), scorerOut: pct(b.scorerOut, b.rows)}]))
}

mkdirSync(resolve(outDir), {recursive: true})
const report = {rows: rows.length, usable: usable.length, bySource: {}, settings: {EPOCHS, LR, L2, MIN_COUNT, SGW}}
for (const r of rows) { const s = report.bySource[r.src] ??= {rows: 0, usable: 0, weak: 0}; s.rows++; if (r.gold.length) s.usable++; if (r.weak) s.weak++ }
const HELD = (named.heldout ?? "9").split(",").map(Number)
const tr = usable.filter(r => !HELD.includes(bucket(r.group))), te = rows.filter(r => HELD.includes(bucket(r.group)) && !r.weak)
report.heldout = measure(train(tr), te)
const show = m => Object.entries(m).filter(([k]) => !k.startsWith('word:')).map(([k, v]) => k + ' ' + JSON.stringify(v)).join('\n  ')
console.log('held out by text:\n  ' + show(report.heldout))
// the corpora alone, tested on held-out semantic-goal rows (does the corpus knowledge carry over?)
const trC = tr.filter(r => r.src !== 'sg'), teS = te.filter(r => r.src === 'sg')
if (teS.length && trC.length) { report.corpusOnly = measure(train(trC), teS); console.log('corpora only, held-out sg:\n  ' + show(report.corpusOnly)) }
const W = train(usable)
const model = {made: new Date().toISOString(), data: dataFiles, rows: usable.length, settings: report.settings, weights: W}
writeFileSync(join(resolve(outDir), 'model.json'), JSON.stringify(model) + '\n')
writeFileSync(join(resolve(outDir), 'train-report.json'), JSON.stringify(report, null, 1) + '\n')
console.log('model: ' + Object.keys(W).length + ' features, ' + usable.length + ' rows')
