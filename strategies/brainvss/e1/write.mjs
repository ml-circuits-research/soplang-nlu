// brainVSS E1: the reader's moves -> circuits (oracle2.mjs replay, the same writer as the rVSS sets), checked by
// validateSyntax, and compared with the labels.
//   node write.mjs <decoded.jsonl> <outputs.jsonl> [--gold <moves.jsonl>]
// Labels: by default the current labels (tests/benchmark/syntax/lib.mjs readLabels, as two-readings.mjs), the area from
// the id (general/...); with --gold, the circuit replayed from that file's moves (the dev split of the training set),
// the area from its origin. Exact = the normal-form core equals the label's. Every message of the decoded file is
// counted; messages with no label are left out of the exact share (counted apart).
// outputs: {id, text, sop, error, ms, exact, area}
import {readFileSync, writeFileSync} from 'node:fs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels, normalForm, readJsonl} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {replay} = await import(root + 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs')
const {validateSyntax} = await import(root + 'lib/syntax.mjs')
const args = process.argv.slice(2)
const [decFile, outFile] = args
const gi = args.indexOf('--gold'), goldFile = gi >= 0 ? args[gi + 1] : null
const core = (text, sop) => (sop ? normalForm(text, sop)?.core : null) ?? null
let label, areaOf
if (goldFile) {
  const g = new Map(readJsonl(goldFile).map(o => [o.text, o]))
  label = text => { const o = g.get(text); if (!o) return null; try { return replay(text, o.moves) } catch { return null } }
  areaOf = (id, text) => (g.get(text)?.origin === 'general' ? 'general' : 'webmeet')
} else {
  const labels = readLabels()
  label = text => labels.get(text)?.label ?? null
  areaOf = id => (id ?? '').startsWith('general/') ? 'general' : 'webmeet'
}
const blank = () => ({messages: 0, labelled: 0, valid: 0, exact: 0, errors: {}})
const res = {all: blank(), webmeet: blank(), general: blank()}
const out = []
for (const o of readJsonl(decFile)) {
  let sop = null, error = o.error
  if (!error) {
    try { sop = replay(o.text, o.moves); const v = validateSyntax(o.text, sop); if (!v.valid) { error = 'invalid circuit: ' + (v.errors?.[0]?.code ?? v.errors?.[0] ?? 'invalid'); } }
    catch (e) { error = 'replay: ' + e.message; sop = null }
  }
  const valid = !error
  const lab = label(o.text), gc = core(o.text, lab)
  const exact = valid && gc !== null && core(o.text, sop) === gc
  const area = areaOf(o.id, o.text)
  for (const a of ['all', area]) {
    const x = res[a]; x.messages++; if (valid) x.valid++
    if (gc !== null) { x.labelled++; if (exact) x.exact++ }
    if (error) { const k = error.slice(0, 50); x.errors[k] = (x.errors[k] ?? 0) + 1 }
  }
  out.push({id: o.id, text: o.text, sop: valid ? sop : null, error, ms: o.ms, exact, area})
}
for (const a of Object.keys(res)) { const x = res[a]; x['valid %'] = +(100 * x.valid / x.messages).toFixed(2); x['exact %'] = +(100 * x.exact / x.labelled).toFixed(2) }
writeFileSync(outFile, out.map(o => JSON.stringify(o)).join('\n') + '\n')
console.log(JSON.stringify(res, null, 1))
