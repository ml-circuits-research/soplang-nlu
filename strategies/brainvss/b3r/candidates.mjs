// brainVSS B3r step 1: the candidate pool of every message of a sample (fresh f: test; fresh e: dev split).
//   spacy        spaCy's circuit ($SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f/spacy.jsonl)
//   a19b         rVSS a19b's circuit at its own reading (beam 4): rvss.jsonl of the run when a19b wrote it (fresh f),
//                else the best of b3r/nbest.py --beam 4 (the same search: decode.py with reading.json's beam 4, no fit)
//   nb1..nbK     rVSS a19b's n-best from a beam widened to K (b3r/nbest.py), written with oracle2's replay
//   var:spacy, var:a19b   every one-edit variant of the two (b3r/variants.mjs)
// Candidates are deduplicated by core (normalForm); a candidate keeps every source that wrote it.
//   node strategies/brainvss/b3r/candidates.mjs <run dir> <nbest.jsonl> <a19b: rvss.jsonl or nbest4.jsonl> <out pool.jsonl> <out circuits.jsonl>
// pool line: {id, text, area, label (core or null), labelAccepted, cands: [{c, core, src: [...], edit, lp, inRegistry}]}
// circuits line (one per message and core, for the verifiers): {n, cid: "<message>:<c>", text, sop}
import {readFileSync, writeFileSync, createWriteStream} from 'node:fs'
import {join} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readJsonl, readLabels, readRegistry, lookup, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {replay} = await import(join(root, 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs'))
const {variantsOf} = await import(root + 'strategies/brainvss/b3r/variants.mjs')
const [runDir, nbFile, a19bFile, poolFile, circFile] = process.argv.slice(2)
const run = runDir.replace(/\/?$/u, '/')
const spacy = new Map(readJsonl(run + 'spacy.jsonl').map(r => [r.text, r]))
const write1 = r => { if (r.sop !== undefined || !r.nbest) return r; let sop = null; try { sop = r.nbest.length ? replay(r.text, r.nbest[0].moves) : null } catch { sop = null } return {...r, sop} }
const a19b = new Map(readJsonl(a19bFile).map(r => [r.text, write1(r)]))
const nbest = new Map(readJsonl(nbFile).map(r => [r.text, r]))
const labels = readLabels(), registry = readRegistry()
const pool = [], circ = createWriteStream(circFile)
const stats = {messages: 0, labelled: 0, cands: 0, bySource: {}}
let n = 0
for (const [text, s] of spacy) {
  const id = s.id, area = id.startsWith('general/') ? 'general' : 'webmeet'
  const lab = labels.get(text), label = lab ? normalForm(text, lab.label)?.core ?? null : null
  const byCore = new Map(), cands = []
  const add = (sop, src, extra = {}) => {
    const nf = sop ? normalForm(text, sop) : null
    if (!nf?.core) return null
    let c = byCore.get(nf.core)
    if (!c) {
      c = {c: cands.length, core: nf.core, sop: nf.sop, src: [], ...extra}
      const line = lookup(registry, text, nf.core)
      c.inRegistry = line ? line.verdict : null
      byCore.set(nf.core, c); cands.push(c)
    }
    if (!c.src.includes(src)) c.src.push(src)
    return c
  }
  add(s.sop, 'spacy')
  add(a19b.get(text)?.sop, 'a19b')
  const nb = nbest.get(text)?.nbest ?? []
  nb.forEach((h, i) => {
    let sop = null
    try { sop = replay(text, h.moves) } catch { sop = null }
    const c = add(sop, 'nb' + (i + 1), {lp: h.lp})
    if (c && c.lp === undefined) c.lp = h.lp
  })
  for (const [base, tag] of [[s.sop, 'var:spacy'], [a19b.get(text)?.sop, 'var:a19b']]) {
    if (!base) continue
    for (const v of variantsOf(text, base)) { const c = add(v.sop, tag); if (c && !c.edit) c.edit = v.edit }
  }
  stats.messages++; if (label) stats.labelled++; stats.cands += cands.length
  for (const c of cands) for (const t of new Set(c.src.map(x => x.replace(/^nb\d+$/u, 'nb')))) stats.bySource[t] = (stats.bySource[t] ?? 0) + 1
  for (const c of cands) circ.write(JSON.stringify({n, cid: n + ':' + c.c, text, sop: c.sop}) + '\n')
  pool.push({n, id, text, area, label, labelAccepted: label ? (lookup(registry, text, label)?.verdict ?? null) : null,
    cands: cands.map(({sop, ...rest}) => rest)})
  n++
}
circ.end()
writeFileSync(poolFile, pool.map(p => JSON.stringify(p)).join('\n') + '\n')
stats.meanCands = +(stats.cands / stats.messages).toFixed(2)
console.log(JSON.stringify(stats))
