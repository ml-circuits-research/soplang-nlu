// brainVSS E7b: brainVSS's own reading as a reader on a held-out set. Each history of the reader's beam (decode.py
// n-best moves) is written as a circuit (oracle2.mjs replay, validateSyntax); histories with the same core are one
// circuit, their mixture weights (score.py --hist-out: the soft reading's w_h) summed. The reader's top-1 is the
// circuit of highest weight; its 1-3 readings add circuits by weight until their mass reaches tau (at most 3).
// Verdicts: accepted = the label or one of its variants, or a circuit the registry (fresh f) / the nlu run's Codex
// verdicts (nlu) / a Codex judgement (--judged files) holds as accepted; rejected likewise; else unknown.
//   node --max-old-space-size=8000 strategies/brainvss/e7b/readings.mjs <fresh-f|nlu> <inputs.jsonl> <decoded.jsonl>
//        <hist.jsonl> <out.json> [--judged a.jsonl,b.jsonl] [--unknown-out <jsonl>] [--taus 0.5,0.7,0.8,0.9,0.95] [--labels <label cores jsonl>]
// unknown-out lines: {mid, text, core, sop, who: ["top1"] or ["readings"]} for a Codex sample (judge-sample in run.sh).
import {readFileSync, writeFileSync} from 'node:fs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {emptyRegistry, addToRegistry, defaultRegistryDir, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {readdirSync} = await import('node:fs')
const {replay} = await import(root + 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs')
const {validateSyntax} = await import(root + 'lib/syntax.mjs')
const args = process.argv.slice(2), [mode, inFile, decFile, histFile, outFile] = args
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d }
const taus = opt('--taus', '0.5,0.6,0.7,0.8,0.9,0.95').split(',').map(Number), MAXR = +opt('--max', 3)   // --max 8 --taus 1.01: every circuit of the beam
const jl = f => readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l))
const inputs = jl(inFile), dec = new Map(jl(decFile).map(o => [o.id, o])), hist = new Map(jl(histFile).map(o => [o.mid, o]))
// the label cores of the set (E7's label-cores.mjs output, written when E7 built its pools: the same labels as E7's
// comparison; the dataset's syntactic files no longer load in a 10 GB heap)
const labCores = new Map()
for (const o of jl(opt('--labels', root + '.local-data/brainvss/e7/labels-' + (mode === 'nlu' ? 'nlu' : 'fresh-f') + '.jsonl')))
  (labCores.get(o.mid) ?? labCores.set(o.mid, new Set()).get(o.mid)).add(o.core)
// the registry's lines for this set's texts only (the whole registry no longer fits in a 10 GB heap), with the
// registry's own rules (addToRegistry: the newest line of a circuit counts)
const texts = new Set(inputs.map(o => o.text))
let registry = null
if (mode !== 'nlu') {
  registry = emptyRegistry()
  for (const name of readdirSync(defaultRegistryDir).filter(f => f.endsWith('.jsonl')).sort())
    for (const line of readFileSync(defaultRegistryDir + '/' + name, 'utf8').split('\n')) {
      if (!line.trim()) continue
      const row = JSON.parse(line); if (texts.has(row.text)) addToRegistry(registry, row, name)
    }
}
const verdict = new Map()     // mid \0 core -> 1 / 0
for (const f of (opt('--judged', '') || '').split(',').filter(Boolean))
  for (const o of jl(f)) verdict.set(o.mid + '\0' + o.core, o.verdict === 'accepted' ? 1 : 0)
const res = {messages: 0, 'reader top-1': {valid: 0, exact: 0, accepted: 0, rejected: 0, unknown: 0}, readings: {}}
for (const t of taus) res.readings[t] = {messages: 0, readings: 0, single: 0, 'label among': 0, 'accepted among (known)': 0, 'single accepted': 0, 'single rejected': 0, 'single unknown': 0, 'all unknown': 0}
const unknown = new Map()
for (const o of inputs) {
  const d = dec.get(o.mid) ?? dec.get(String(o.mid)), h = hist.get(o.mid)
  if (!d || !h || !d.nbest) continue
  res.messages++
  const lab = labCores.get(o.mid) ?? new Set()
  const reg = registry?.byText.get(o.text) ?? new Map()
  const v = core => lab.has(core) ? 1 : verdict.has(o.mid + '\0' + core) ? verdict.get(o.mid + '\0' + core)
    : reg.get(core)?.verdict === 'accepted' ? 1 : reg.get(core)?.verdict === 'rejected' ? 0 : -1
  const byCore = new Map()
  h.rank.forEach((r, i) => {
    const nb = d.nbest[r]; if (!nb) return
    let sop = null; try { sop = replay(o.text, nb.moves) } catch { sop = null }
    const ok = sop && validateSyntax(o.text, sop).valid
    const core = ok ? normalForm(o.text, sop)?.core : null
    const key = core ?? '\0invalid' + r
    const c = byCore.get(key) ?? {core, sop, w: 0}; c.w += h.w[i]; byCore.set(key, c)
  })
  const C = [...byCore.values()].sort((a, b) => b.w - a.w)
  if (!C.length) continue
  const top = C[0], T = res['reader top-1']
  if (top.core) {
    T.valid++; if (lab.has(top.core)) T.exact++
    const tv = v(top.core); T[tv === 1 ? 'accepted' : tv === 0 ? 'rejected' : 'unknown']++
    if (tv === -1) unknown.set(o.mid + '\0' + top.core, {mid: o.mid, text: o.text, core: top.core, sop: top.sop, who: ['top1']})
  } else T.rejected++
  for (const t of taus) {
    const R = res.readings[t]; let cum = 0, k = 0
    while (k < Math.min(MAXR, C.length)) { cum += C[k].w; k++; if (cum >= t) break }
    const sel = C.slice(0, k).filter(c => c.core), vs = sel.map(c => v(c.core))
    R.messages++; R.readings += k; if (k === 1) R.single++
    if (sel.some(c => lab.has(c.core))) R['label among']++
    if (vs.includes(1)) R['accepted among (known)']++
    else if (vs.length && vs.every(x => x === -1)) R['all unknown']++
    if (k === 1) R[vs[0] === 1 ? 'single accepted' : vs[0] === 0 || !vs.length ? 'single rejected' : 'single unknown']++
    if (t === 0.8) for (const c of sel) if (v(c.core) === -1) { const u = unknown.get(o.mid + '\0' + c.core) ?? {mid: o.mid, text: o.text, core: c.core, sop: c.sop, who: []}; if (!u.who.includes('readings')) u.who.push('readings'); unknown.set(o.mid + '\0' + c.core, u) }
  }
}
const n = res.messages, pc = x => +(100 * x / Math.max(1, n)).toFixed(2)
const T = res['reader top-1']
res.summary = {'top-1 valid %': pc(T.valid), 'top-1 exact (label) %': pc(T.exact), 'top-1 accepted (known) %': pc(T.accepted), 'top-1 rejected %': pc(T.rejected), 'top-1 unknown %': pc(T.unknown)}
for (const t of taus) {
  const R = res.readings[t]
  res.summary['tau ' + t] = {'label among %': pc(R['label among']), 'accepted among (known) %': pc(R['accepted among (known)']), 'mean readings': +(R.readings / Math.max(1, n)).toFixed(2),
    'single %': pc(R.single), 'singles: accepted / rejected / unknown': [R['single accepted'], R['single rejected'], R['single unknown']]}
}
writeFileSync(outFile, JSON.stringify(res, null, 1))
if (opt('--unknown-out', null)) writeFileSync(opt('--unknown-out'), [...unknown.values()].map(u => JSON.stringify(u)).join('\n') + '\n')
console.log(JSON.stringify(res.summary, null, 1))
