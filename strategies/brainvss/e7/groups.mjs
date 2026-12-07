// brainVSS E7: the training and dev groups. One group per message: its accepted readings (the label and its variants
// sop2/sop3 from webmeet-dataset/syntax/train, and every circuit the registry holds as accepted, newest line per text and
// core) and its near misses: the registry's rejected circuits (judged rejections; a judge's correction stands beside
// the rejected original it replaced, so originals of corrections are among them) and one-edit variants of the accepted
// readings (b3r/variants.mjs) whose core no judge has seen. Every circuit is turned into its holding tree (tree.mjs),
// from which e7/sstar.py compiles S* exactly as B0. A rejected circuit gets the edit type of the one-edit variant of an
// accepted reading it equals, else "other".
// Split by message text before anything is generated: fresh-f texts and nlu texts are never written (held out, also up
// to case and spaces); of the rest, E1's dev split (sha1 hex of the text, first 8 digits, = 0 mod 100: texts the E1
// reader never trained on) is the dev split (choices), the rest train.
//   node --max-old-space-size=24000 strategies/brainvss/e7/groups.mjs <out.jsonl> [--shard i/k] [--labels-only]
//        [--variants 6] [--seed 7] [--limit N] [--other-rate 0.1]
// Kept: every message with a judged rejection, every dev message, and a share --other-rate of the rest (by sha1).
// --labels-only: also messages the registry does not judge (label only; negatives are variants only).
// line: {text, set, words, acc: [{core, sop, tree}], neg: [{core, sop, tree, kind: rejected|variant, grade, edit}]}
import {createHash} from 'node:crypto'
import {openSync, writeSync, closeSync} from 'node:fs'
import {RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readRegistry, readSample, readLabels, normalForm, readArguments} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {variantsOf} = await import(root + 'strategies/brainvss/b3r/variants.mjs')
const {treeOf} = await import(root + 'strategies/brainvss/e7/tree.mjs')
const {wordsOf} = await import(root + 'lib/syntax.mjs')
const {words: [outFile], named} = readArguments(process.argv.slice(2))
const [si, sk] = (named.shard ?? '0/1').split('/').map(Number)
const perAccepted = Number(named.variants ?? 6), limit = Number(named.limit ?? Infinity), otherRate = Number(named['other-rate'] ?? 0.1)
let seed = Number(named.seed ?? 7)
const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
const squash = t => t.toLowerCase().replace(/\s+/gu, ' ').trim()
const held = new Set()
for (const r of readSample(RUNS + '/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz')) held.add(squash(r.text))
const nlu = readLabels(root + '../webmeet-dataset/syntax/eval/nlu')
for (const t of nlu.keys()) held.add(squash(t))
for (const t of nlu.files.keys()) held.add(squash(t))
const sha = text => createHash('sha1').update(text).digest()
const setOf = text => parseInt(sha(text).toString('hex').slice(0, 8), 16) % 100 === 0 ? 'dev' : 'train'
const registry = readRegistry(), labels = readLabels()
const texts = new Set(registry.byText.keys())
if (named['labels-only']) for (const t of labels.keys()) texts.add(t)
const out = openSync(outFile, 'w')   // written synchronously: a stream would buffer every line until the loop ends
const stats = {groups: 0, held: 0, noAccepted: 0, acc: 0, rejected: 0, variant: 0, noTree: 0, editOfRejected: {}, bySet: {}}
for (const text of texts) {
  const h = sha(text)
  if (((h[2] << 8) | h[3]) % sk !== si) continue
  if (stats.groups >= limit) break
  if (held.has(squash(text))) { stats.held++; continue }
  const judgedReject = [...(registry.byText.get(text)?.values() ?? [])].some(line => line.verdict === 'rejected')
  if (!judgedReject && setOf(text) !== 'dev' && h[4] / 256 >= otherRate) { stats.skippedOther = (stats.skippedOther ?? 0) + 1; continue }
  const acc = new Map(), rej = new Map()
  for (const line of labels.variants(text)) { const nf = normalForm(text, line.label); if (nf?.core && !acc.has(nf.core)) acc.set(nf.core, nf.sop) }
  for (const [core, line] of registry.byText.get(text) ?? []) {
    if (line.verdict === 'accepted') { if (!acc.has(core)) acc.set(core, normalForm(text, line.sop)?.sop ?? line.sop) }
    else rej.set(core, line)
  }
  for (const core of acc.keys()) rej.delete(core)
  if (!acc.size) { stats.noAccepted++; continue }
  const A = []
  for (const [core, sop] of acc) { const tree = treeOf(text, sop); if (tree) A.push({core, sop, tree}); else stats.noTree++ }
  if (!A.length) continue
  // the one-edit variants of every accepted reading, with their edit type
  const vby = new Map()
  for (const sop of acc.values()) for (const v of variantsOf(text, sop)) if (!acc.has(v.core) && !vby.has(v.core)) vby.set(v.core, v)
  const N = []
  for (const [core, line] of rej) {
    const tree = treeOf(text, line.sop); if (!tree) { stats.noTree++; continue }
    const edit = vby.get(core)?.edit ?? 'other'
    stats.editOfRejected[edit] = (stats.editOfRejected[edit] ?? 0) + 1
    N.push({core, sop: normalForm(text, line.sop)?.sop ?? line.sop, tree, kind: 'rejected', grade: line.grade, edit})
  }
  const vs = [...vby.values()].filter(v => !rej.has(v.core) && !(registry.byText.get(text)?.has(v.core)))
  for (let i = vs.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [vs[i], vs[j]] = [vs[j], vs[i]] }
  for (const v of vs.slice(0, perAccepted * acc.size)) { const tree = treeOf(text, v.sop); if (tree) N.push({core: v.core, sop: v.sop, tree, kind: 'variant', edit: v.edit}) }
  const set = setOf(text)
  stats.groups++; stats.acc += A.length; stats.bySet[set] = (stats.bySet[set] ?? 0) + 1
  for (const x of N) stats[x.kind]++
  writeSync(out, JSON.stringify({text, set, words: wordsOf(text).map(x => x.text), acc: A, neg: N}) + '\n')
}
closeSync(out)
console.log(JSON.stringify(stats))
