// brainVSS E7: the locked candidate pools of a held-out set, identical for every chooser (E7, ModernBERT, B2, spaCy).
// Candidates of a message: spaCy's circuit, the held-out rVSS's circuit, and every valid one-edit variant of each
// (b3r/variants.mjs); deduplicated by core (normalForm); a candidate keeps every source that wrote it (src bits: 1 spaCy,
// 2 rVSS, 4 variant of spaCy's, 8 variant of rVSS's). Label of a candidate: 1 when its core is an accepted reading of
// the message (the label and its variants of the set's syntactic files, or a circuit the registry holds as accepted),
// 0 when the registry holds it as rejected, -1 when nobody judged it.
//   node --max-old-space-size=24000 strategies/brainvss/e7/pool.mjs fresh-f <inputs.jsonl> <out pool.jsonl> <out circuits.jsonl>
//   node --max-old-space-size=24000 strategies/brainvss/e7/pool.mjs nlu <inputs.jsonl> <out pool.jsonl> <out circuits.jsonl>
// fresh f: spaCy = $SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f/spacy.jsonl, rVSS = $SOP_NLU_LOCAL_DATA/brainvss/b3/rvss-nf.jsonl
//   (a19b's recipe trained without the fresh-f texts); nlu: $SOP_NLU_RUNS/2026-11-29-nlu-benchmark/{spacy,rvss}.jsonl
//   (rVSS a19b, never trained on nlu).
// pool line: {mid, text, area, nacc, cands: [{core, src, lab, kind, edit, tree}]}  (kind: 0 accepted, 1 rejected, 3 unknown)
// circuits line (for ModernBERT and B2): {n: mid, cid: "<mid>:<i>", text, sop}
import {readFileSync, openSync, writeSync, closeSync} from 'node:fs'
import {LOCAL_DATA, RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readJsonl, readLabels, readRegistry, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {variantsOf} = await import(root + 'strategies/brainvss/b3r/variants.mjs')
const {treeOf} = await import(root + 'strategies/brainvss/e7/tree.mjs')
const [mode, inFile, poolFile, circFile] = process.argv.slice(2)
const FF = RUNS + '/2026-11-28-syntax-benchmark-fresh-f/', NL = RUNS + '/2026-11-29-nlu-benchmark/'
const spacy = new Map(readJsonl(mode === 'nlu' ? NL + 'spacy.jsonl' : FF + 'spacy.jsonl').map(r => [r.text, r.sop]))
const rvss = new Map(readJsonl(mode === 'nlu' ? NL + 'rvss.jsonl' : LOCAL_DATA + '/brainvss/b3/rvss-nf.jsonl').map(r => [r.text, r.sop]))
const labels = mode === 'nlu' ? readLabels(root + '../webmeet-dataset/syntax/eval/nlu') : readLabels()
const registry = readRegistry()
const pool = openSync(poolFile, 'w'), circ = openSync(circFile, 'w')
const stats = {messages: 0, cands: 0, withAccepted: 0, labelled: {1: 0, 0: 0, '-1': 0}}
for (const line of readFileSync(inFile, 'utf8').split('\n')) {
  if (!line.trim()) continue
  const {mid, text, area} = JSON.parse(line)
  const acc = new Set(labels.variants(text).map(l => normalForm(text, l.label)?.core).filter(Boolean))
  const reg = registry.byText.get(text) ?? new Map()
  for (const [core, l] of reg) if (l.verdict === 'accepted') acc.add(core)
  const byCore = new Map(), cands = []
  const add = (sop, bit, edit) => {
    const nf = sop ? normalForm(text, sop) : null
    if (!nf?.core) return
    let c = byCore.get(nf.core)
    if (!c) {
      const tree = treeOf(text, nf.sop)
      if (!tree) return
      const lab = acc.has(nf.core) ? 1 : reg.get(nf.core)?.verdict === 'rejected' ? 0 : -1
      c = {core: nf.core, sop: nf.sop, src: 0, lab, kind: lab === 1 ? 0 : lab === 0 ? 1 : 3, edit, tree}
      byCore.set(nf.core, c); cands.push(c)
    }
    c.src |= bit
  }
  add(spacy.get(text), 1); add(rvss.get(text), 2)
  for (const [base, bit] of [[spacy.get(text), 4], [rvss.get(text), 8]]) {
    if (!base) continue
    for (const v of variantsOf(text, base)) add(v.sop, bit, v.edit)
  }
  stats.messages++; stats.cands += cands.length; if (cands.some(c => c.lab === 1)) stats.withAccepted++
  for (const c of cands) stats.labelled[c.lab]++
  cands.forEach((c, i) => writeSync(circ, JSON.stringify({n: mid, cid: mid + ':' + i, text, sop: c.sop}) + '\n'))
  writeSync(pool, JSON.stringify({mid, text, area, nacc: acc.size, cands: cands.map(({sop, ...rest}) => rest)}) + '\n')
}
closeSync(pool); closeSync(circ)
stats.meanCands = +(stats.cands / stats.messages).toFixed(2)
console.log(JSON.stringify(stats))
