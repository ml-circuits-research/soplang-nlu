// brainVSS E1: one to three readings from the reader's own scores (the owner's addition). A message gets every distinct
// valid circuit of its decoded n-best (decode.py --nbest) whose total log-score is within delta of the best one, at most
// three: one reading where the best path leads by more than delta, more where the reader's margins are small ("the
// margin is where 'I'm not sure' lives"). Measured per delta and area: label among the readings, single readings wrong,
// mean readings (as two-readings.mjs).
//   node readings.mjs <decoded.jsonl> <out.json> [--gold <moves.jsonl>] [--deltas 0,0.5,1,...] [--max 3] [--spacy <spacy.jsonl>]
// Labels: the current labels by text (readLabels), area from the id; with --gold, the replayed gold moves, area from origin.
import {writeFileSync} from 'node:fs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels, normalForm, readJsonl} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {replay} = await import(root + 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs')
const {validateSyntax} = await import(root + 'lib/syntax.mjs')
const args = process.argv.slice(2), [decFile, outFile] = args
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d }
const spacyFile = opt('--spacy', null)   // also spaCy's circuit as a reading (fresh f: $SOP_NLU_RUNS/.../spacy.jsonl), counted in the at most 3
const goldFile = opt('--gold', null), deltas = opt('--deltas', '0,0.25,0.5,0.75,1,1.5,2,3,4').split(',').map(Number), maxR = +opt('--max', 3)
const core = (text, sop) => (sop ? normalForm(text, sop)?.core : null) ?? null
let label, areaOf
if (goldFile) {
  const g = new Map(readJsonl(goldFile).map(o => [o.text, o]))
  label = text => { const o = g.get(text); if (!o) return null; try { return replay(text, o.moves) } catch { return null } }
  areaOf = (id, text) => (g.get(text)?.origin === 'general' ? 'general' : 'webmeet')
} else {
  const labels = readLabels(); label = text => labels.get(text)?.label ?? null
  areaOf = id => (id ?? '').startsWith('general/') ? 'general' : 'webmeet'
}
const spacy = spacyFile ? new Map(readJsonl(spacyFile).map(r => [r.text, r.sop])) : null
const msgs = []
for (const o of readJsonl(decFile)) {
  const gc = core(o.text, label(o.text)); if (gc === null) continue
  const nb = (o.nbest ?? (o.moves ? [{moves: o.moves, logp: o.logp}] : [])).map(r => {
    try { const sop = replay(o.text, r.moves); return validateSyntax(o.text, sop).valid ? {core: core(o.text, sop), logp: r.logp} : null } catch { return null } }).filter(r => r && r.core)
  let sp = null
  if (spacy) { const s = spacy.get(o.text); try { if (s && validateSyntax(o.text, s).valid) sp = core(o.text, s) } catch { sp = null } }
  msgs.push({area: areaOf(o.id, o.text), gc, nb, sp})
}
const res = {}
for (const d of deltas) {
  const R = res['delta ' + d] = {}
  for (const a of ['all', 'webmeet', 'general']) {
    let n = 0, covered = 0, single = 0, singleWrong = 0, readings = 0, firstExact = 0
    for (const m of msgs) {
      if (a !== 'all' && m.area !== a) continue
      n++
      const best = m.nb.length ? m.nb[0].logp : 0, rs = []
      for (const r of m.nb) if (r.logp >= best - d && !rs.includes(r.core) && rs.length < maxR) rs.push(r.core)
      if (m.sp && !rs.includes(m.sp)) { if (rs.length >= maxR) rs.pop(); rs.push(m.sp) }
      readings += rs.length; if (rs.includes(m.gc)) covered++; if (rs[0] === m.gc) firstExact++
      if (rs.length === 1) { single++; if (rs[0] !== m.gc) singleWrong++ }
    }
    R[a] = {messages: n, 'first reading exact %': +(100 * firstExact / n).toFixed(1), 'label among the readings %': +(100 * covered / n).toFixed(1),
      'single readings wrong %': +(100 * singleWrong / Math.max(1, single)).toFixed(1), 'single readings share %': +(100 * single / n).toFixed(1), 'mean readings': +(readings / n).toFixed(2)}
  }
}
console.log(JSON.stringify(res, null, 1))
writeFileSync(outFile, JSON.stringify(res, null, 1) + '\n')
