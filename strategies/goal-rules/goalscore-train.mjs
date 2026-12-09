// Train the goal scorers (goalscore.mjs) on the rows of goalscore-data.mjs and measure them on held-out rows (the rows
// whose id falls in the last tenth by hash; a row's decisions stay together). The final model is trained on all rows.
//   segmentation: logistic regression, p(cut) = sigmoid(sum of the weights of the features)
//   type:         softmax over the allowed types of the sum of the weights of the features (conditional logistic regression)
// AdaGrad, L2, features seen at least MIN_COUNT times.
//   node strategies/goal-rules/goalscore-train.mjs <out-dir> <data.jsonl> [more data.jsonl …] [--epochs 8] [--lr 0.1] [--l2 1e-4] [--min 2]
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {scoreTypes, segProb} from './goalscore.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [outDir, ...dataFiles] = files
const EPOCHS = Number(named.epochs ?? 8), LR = Number(named.lr ?? 0.1), L2 = Number(named.l2 ?? 1e-4), MIN_COUNT = Number(named.min ?? 2)
const rows = dataFiles.flatMap(f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)))
const held = r => parseInt(r.id.slice(0, 2), 16) % 10 === 9
let seed = 7
const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const countsOf = data => { const c = new Map(); for (const r of data) for (const f of r.features) c.set(f, (c.get(f) ?? 0) + 1); return c }
const round = W => { for (const f of Object.keys(W)) { if (typeof W[f] === 'number') { if (Math.abs(W[f]) < 1e-3) delete W[f]; else W[f] = Math.round(W[f] * 1e4) / 1e4; continue }
  for (const t of Object.keys(W[f])) if (Math.abs(W[f][t]) < 1e-3) delete W[f][t]; else W[f][t] = Math.round(W[f][t] * 1e4) / 1e4
  if (!Object.keys(W[f]).length) delete W[f] } return W }

function trainSeg(data) {
  const counts = countsOf(data), W = {}, G = {}
  // the two choices weigh by how much they change the row (|delta|, at most 3)
  for (let ep = 0; ep < EPOCHS; ep++) for (const r of shuffle([...data])) {
    const feats = r.features.filter(f => counts.get(f) >= MIN_COUNT), p = segProb(feats, W), g = (p - (r.label ? 1 : 0)) * Math.min(Math.abs(r.delta), 3)
    for (const f of feats) { const grad = g + L2 * (W[f] ?? 0); G[f] = (G[f] ?? 0) + grad * grad; W[f] = (W[f] ?? 0) - LR * grad / Math.sqrt(G[f] + 1e-8) }
  }
  return round(W)
}
function trainType(data) {
  const counts = countsOf(data), W = {}, G = {}
  for (let ep = 0; ep < EPOCHS; ep++) for (const r of shuffle([...data])) {
    const feats = r.features.filter(f => counts.get(f) >= MIN_COUNT)
    for (const {type, p} of scoreTypes(feats, r.types, W)) {
      const g = p - (type === r.label ? 1 : 0)
      for (const f of feats) { const w = W[f] ??= {}, gg = G[f] ??= {}; const grad = g + L2 * (w[type] ?? 0); gg[type] = (gg[type] ?? 0) + grad * grad; w[type] = (w[type] ?? 0) - LR * grad / Math.sqrt(gg[type] + 1e-8) }
    }
  }
  return round(W)
}
const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : null
function measureSeg(W, test, min = 0.5) {
  const by = {}, all = {n: 0, rule: 0, model: 0, gain: 0, changed: 0}
  for (const r of test) {
    const p = segProb(r.features, W), cut = r.rule ? !(1 - p >= min) : p >= min
    const b = by[r.point] ??= {n: 0, rule: 0, model: 0, changed: 0}
    for (const x of [b, all]) { x.n++; if (r.rule === r.label) x.rule++; if (cut === r.label) x.model++; if (cut !== r.rule) x.changed++ }
    if (cut !== r.rule) all.gain += r.label === cut ? Math.abs(r.delta) : -Math.abs(r.delta)
  }
  return {decisions: all.n, rule: pct(all.rule, all.n), model: pct(all.model, all.n), changed: all.changed, scoreGain: all.gain,
    byPoint: Object.fromEntries(Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([k, x]) => [k, {n: x.n, rule: pct(x.rule, x.n), model: pct(x.model, x.n), changed: x.changed}]))}
}
function measureType(W, test, margin = 0) {
  const by = {}, all = {n: 0, rule: 0, model: 0, changed: 0}
  for (const r of test) {
    const s = scoreTypes(r.features, r.types, W), top = s.reduce((a, b) => b.p > a.p ? b : a), pr = s.find(x => x.type === r.rule)?.p ?? 0
    const best = top.p - pr >= margin ? top.type : r.rule
    const b = by[r.rule] ??= {n: 0, rule: 0, model: 0, changed: 0}
    for (const x of [b, all]) { x.n++; if (r.rule === r.label) x.rule++; if (best === r.label) x.model++; if (best !== r.rule) x.changed++ }
  }
  return {decisions: all.n, rule: pct(all.rule, all.n), model: pct(all.model, all.n), changed: all.changed,
    byRule: Object.fromEntries(Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([k, x]) => [k, {n: x.n, rule: pct(x.rule, x.n), model: pct(x.model, x.n), changed: x.changed}]))}
}

const seg = rows.filter(r => r.task === 'seg'), type = rows.filter(r => (r.task === 'type' || r.task === 'inner') && r.types.includes(r.label))
const goalOnly = type.filter(r => r.task === 'type'), innerOnly = type.filter(r => r.task === 'inner')
const report = {data: dataFiles, settings: {EPOCHS, LR, L2, MIN_COUNT}, seg: {rows: seg.length, ruleRight: seg.filter(r => r.rule === r.label).length},
  type: {rows: type.length, ruleRight: type.filter(r => r.rule === r.label).length}}
const Ws = trainSeg(seg.filter(r => !held(r)))
report.seg.heldout = measureSeg(Ws, seg.filter(held))
report.seg.byMin = Object.fromEntries([0.5, 0.6, 0.7, 0.8, 0.9].map(m => [m, (({decisions, rule, model, changed, scoreGain}) => ({decisions, rule, model, changed, scoreGain}))(measureSeg(Ws, seg.filter(held), m))]))
console.log('seg by min', JSON.stringify(report.seg.byMin))
const Wt = trainType(type.filter(r => !held(r)))
report.type.heldout = measureType(Wt, goalOnly.filter(held))
report.type.heldoutInner = measureType(Wt, innerOnly.filter(held))
console.log('inner type held out', JSON.stringify(report.type.heldoutInner))
const brief = ({decisions, rule, model, changed}) => ({decisions, rule, model, changed})
report.type.byMargin = Object.fromEntries([0, 0.2, 0.4, 0.6].map(m => [m, {goal: brief(measureType(Wt, goalOnly.filter(held), m)), inner: brief(measureType(Wt, innerOnly.filter(held), m))}]))
console.log('type by margin', JSON.stringify(report.type.byMargin))
console.log('seg held out', JSON.stringify(report.seg.heldout))
console.log('type held out', JSON.stringify(report.type.heldout))
const model = {made: new Date().toISOString(), data: dataFiles, settings: report.settings, seg: trainSeg(seg), type: trainType(type)}
report.features = {seg: Object.keys(model.seg).length, type: Object.keys(model.type).length}
mkdirSync(outDir, {recursive: true})
writeFileSync(join(outDir, 'model.json'), JSON.stringify(model))
writeFileSync(join(outDir, 'train-report.json'), JSON.stringify(report, null, 1) + '\n')
console.log(JSON.stringify({seg: seg.length, type: type.length, features: report.features}))
