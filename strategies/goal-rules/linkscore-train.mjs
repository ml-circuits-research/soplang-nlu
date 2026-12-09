// Train the linking-role scorer (linkscore.mjs) on the rows of linkscore-data.mjs and measure it on held-out rows.
// A row counts when its decision had 2 or more candidate roles and the answer's role is one of them (the scorer can only
// choose among the candidates). Held out: the texts whose hash falls in the last tenth (a text's rows stay together);
// and, as a second check, the source real-text-qa held out whole (trained on the other sources).
// Model: softmax over the candidates of the sum of the weights of the row's features (conditional logistic regression),
// AdaGrad, L2, features seen at least MIN_COUNT times in the training part. The final model is trained on all rows.
//   node strategies/goal-rules/linkscore-train.mjs <data.jsonl> <out dir> [--epochs 6] [--lr 0.2] [--l2 1e-6]
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {scoreRoles} from './linkscore.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [dataFile, outDir] = files
const EPOCHS = Number(named.epochs ?? 6), LR = Number(named.lr ?? 0.2), L2 = Number(named.l2 ?? 1e-6), MIN_COUNT = Number(named.min ?? 2)
const rows = readFileSync(dataFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const usable = rows.filter(r => r.roles.length >= 2 && r.roles.includes(r.label))
const bucket = t => createHash('sha256').update(t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).digest()[0] % 10

function train(data) {
  const counts = new Map()
  for (const r of data) for (const f of r.features) counts.set(f, (counts.get(f) ?? 0) + 1)
  const W = {}, G = {}
  let seed = 7
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const order = data.map((_, i) => i)
  for (let ep = 0; ep < EPOCHS; ep++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
    for (const i of order) {
      const r = data[i], feats = r.features.filter(f => counts.get(f) >= MIN_COUNT)
      const p = scoreRoles(feats, r.roles, W)
      for (const {role, p: q} of p) {
        const g = q - (role === r.label ? 1 : 0)
        for (const f of feats) {
          const w = W[f] ??= {}, gg = G[f] ??= {}
          const grad = g + L2 * (w[role] ?? 0)
          gg[role] = (gg[role] ?? 0) + grad * grad
          w[role] = (w[role] ?? 0) - LR * grad / Math.sqrt(gg[role] + 1e-8)
        }
      }
    }
  }
  // prune near-zero weights
  for (const f of Object.keys(W)) { for (const r of Object.keys(W[f])) if (Math.abs(W[f][r]) < 1e-3) delete W[f][r]; else W[f][r] = Math.round(W[f][r] * 1e4) / 1e4; if (!Object.keys(W[f]).length) delete W[f] }
  return W
}

// testAll: every held-out labelled decision (any number of candidates, the label among them or not). The percentages are over the
// usable ones (label among the candidates); `all` is the scorer's share right over every such row (a label outside the
// candidates counts as wrong), comparable across tables with different candidate lists.
function measure(W, trainRows, testAll) {
  const testRows = testAll.filter(r => r.roles.includes(r.label))
  const major = new Map()
  for (const r of trainRows) { const k = r.w + '|' + r.roles.join(','); const m = major.get(k) ?? major.set(k, {}).get(k); m[r.label] = (m[r.label] ?? 0) + 1 }
  const res = {rows: testRows.length, first: 0, majority: 0, scorer: 0, byWord: {}}
  for (const r of testRows) {
    const s = scoreRoles(r.features, r.roles, W), best = s.reduce((a, b) => b.p > a.p ? b : a).role
    const m = major.get(r.w + '|' + r.roles.join(',')), maj = m ? Object.entries(m).sort((a, b) => b[1] - a[1])[0][0] : r.roles[0]
    const b = res.byWord[r.w] ??= {rows: 0, first: 0, majority: 0, scorer: 0}
    for (const [name, choice] of [['first', r.roles[0]], ['majority', maj], ['scorer', best]]) if (choice === r.label) { res[name]++; b[name]++ }
    b.rows++
  }
  const pct = x => Math.round(1000 * x / Math.max(1, testRows.length)) / 10
  const all = x => Math.round(1000 * x / Math.max(1, testAll.length)) / 10
  return {rows: res.rows, first: pct(res.first), majority: pct(res.majority), scorer: pct(res.scorer), rowsAll: testAll.length, firstAll: all(res.first), scorerAll: all(res.scorer),
    byWord: Object.fromEntries(Object.entries(res.byWord).sort((a, b) => b[1].rows - a[1].rows).map(([w, b]) => [w, {rows: b.rows, first: Math.round(1000 * b.first / b.rows) / 10, majority: Math.round(1000 * b.majority / b.rows) / 10, scorer: Math.round(1000 * b.scorer / b.rows) / 10}]))}
}

mkdirSync(outDir, {recursive: true})
const report = {rows: rows.length, two_or_more_roles: rows.filter(r => r.roles.length >= 2).length, usable: usable.length,
  label_outside_roles: rows.filter(r => r.roles.length >= 2 && !r.roles.includes(r.label)).length, settings: {EPOCHS, LR, L2, MIN_COUNT}}
const many = rows   // every labelled decision (one candidate: that candidate is the choice)
const tr = usable.filter(r => bucket(r.text) !== 9), te = many.filter(r => bucket(r.text) === 9)
report.heldout_text = measure(train(tr), tr, te)
console.log('held out by text', JSON.stringify({...report.heldout_text, byWord: undefined}))
const trS = usable.filter(r => !r.src.includes('real-text-qa')), teS = many.filter(r => r.src.includes('real-text-qa'))
if (teS.length) { report.heldout_source = measure(train(trS), trS, teS); console.log('held out real-text-qa', JSON.stringify({...report.heldout_source, byWord: undefined})) }
const W = train(usable)
const model = {made: new Date().toISOString(), data: dataFile, rows: usable.length, settings: report.settings, weights: W}
writeFileSync(join(outDir, 'model.json'), JSON.stringify(model))
report.features = Object.keys(W).length
writeFileSync(join(outDir, 'train-report.json'), JSON.stringify(report, null, 1) + '\n')
console.log(JSON.stringify({usable: usable.length, features: report.features}))
