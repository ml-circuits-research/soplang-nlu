// brainVSS r0b: write the independent and the joint keys (decode.py) as circuits (oracle2.mjs replay) and measure them
// on the same messages: valid, exact (= the current label's normal-form core, tests/benchmark/syntax/lib.mjs), and the
// changes from independent to joint (invalid -> valid, wrong -> exact, exact -> wrong, ...), by area.
//   node strategies/brainvss/r0b/write.mjs <decoded.jsonl> <grouping reader's circuits.jsonl | gold> <out prefix>
// Writes <out>.indep.jsonl, <out>.joint.jsonl (and with a reader, <out>.joint-fallback.jsonl: the reader's circuit
// where the joint one is invalid) ({id, text, sop, error}: the strategy contract's fields; every message of
// the sample, an invalid or missing circuit as sop null), <out>.json (the measures), <out>.md (the tables).
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels, readSample, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {replay} = await import(join(root, 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs'))
const {validateSyntax} = await import(root + 'lib/syntax.mjs')
const [inFile, readerFile, outPrefix] = process.argv.slice(2)
const labels = process.env.R0B_LABELS ? readLabels(process.env.R0B_LABELS) : readLabels()
// R0B_SAMPLE: another sample file (default: fresh f); exact is then measured against the labels of R0B_LABELS (a folder of syntactic files)
const sample = readSample(process.env.R0B_SAMPLE ?? RUNS + '/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz')
const reader = readerFile === 'gold' ? null : new Map(readFileSync(readerFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(o => [o.text, o.sop]))
const decoded = new Map(readFileSync(inFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(o => [o.text, o]))
const write = (text, moves) => { try { return replay(text, moves) } catch { return null } }
const findingsOf = (text, sop) => sop ? validateSyntax(text, sop).findings.map(f => f.code) : ['replay failed']
const SYS = ['grouping reader', 'independent', 'joint', 'joint, invalid -> grouping reader']
const blank = () => ({texts: 0, valid: 0, exact: 0})
const res = {}, trans = {}, findings = {independent: {}, joint: {}}
for (const a of ['all', 'webmeet', 'general']) { res[a] = Object.fromEntries(SYS.map(s => [s, blank()])); trans[a] = {} }
const outs = {indep: [], joint: [], fallback: []}
const state = (sop, gold, text) => !sop ? 'invalid' : normalForm(text, sop)?.core === gold ? 'exact' : 'valid, not exact'
for (const {id, text} of sample) {
  const o = decoded.get(text)
  const indep = o ? write(text, o.moves_indep) : null, joint = o ? write(text, o.moves_joint) : null
  const iv = indep && validateSyntax(text, indep).valid ? indep : null, jv = joint && validateSyntax(text, joint).valid ? joint : null
  outs.indep.push({id, text, sop: iv, error: iv ? null : o ? 'invalid circuit' : 'no grouping'})
  outs.joint.push({id, text, sop: jv, error: jv ? null : o ? 'invalid circuit' : 'no grouping'})
  if (reader) { const r = reader.get(text) ?? null; outs.fallback.push(jv ? {id, text, sop: jv, error: null} : {id, text, sop: r, error: r ? null : 'no circuit', from: 'grouping reader'}) }
  if (o) for (const [s, sop] of [['independent', indep], ['joint', joint]]) if (!(s === 'independent' ? iv : jv)) for (const f of new Set(findingsOf(text, sop))) findings[s][f] = (findings[s][f] ?? 0) + 1
  const label = labels.get(text)?.label, gold = label ? normalForm(text, label)?.core : null
  if (!gold) continue
  const own = reader ? reader.get(text) ?? null : label
  const area = id.startsWith('general/') || id.startsWith('nlu/') ? 'general' : 'webmeet'
  const cands = {'grouping reader': own, independent: iv, joint: jv, 'joint, invalid -> grouping reader': jv ?? own}
  for (const a of ['all', area]) {
    for (const [s, sop] of Object.entries(cands)) {
      const x = res[a][s]; x.texts++
      const st = state(sop, gold, text)
      if (st !== 'invalid') x.valid++
      if (st === 'exact') x.exact++
    }
    const t = state(iv, gold, text) + ' -> ' + state(jv, gold, text)
    trans[a][t] = (trans[a][t] ?? 0) + 1
  }
}
const pct = (x, n) => (100 * x / n).toFixed(2) + '%'
for (const a of Object.values(res)) for (const x of Object.values(a)) { x['valid %'] = +(100 * x.valid / x.texts).toFixed(2); x['exact %'] = +(100 * x.exact / x.texts).toFixed(2) }
writeFileSync(outPrefix + '.indep.jsonl', outs.indep.map(o => JSON.stringify(o)).join('\n') + '\n')
writeFileSync(outPrefix + '.joint.jsonl', outs.joint.map(o => JSON.stringify(o)).join('\n') + '\n')
if (reader) writeFileSync(outPrefix + '.joint-fallback.jsonl', outs.fallback.map(o => JSON.stringify(o)).join('\n') + '\n')
const result = {measures: res, transitions: trans, 'findings of invalid circuits (messages)': findings}
writeFileSync(outPrefix + '.json', JSON.stringify(result, null, 1))
let md = '| Keys | Area | Messages | Valid | Exact |\n| --- | --- | ---: | ---: | ---: |\n'
for (const s of SYS) for (const a of ['all', 'webmeet', 'general']) { const x = res[a][s]; md += `| ${s} | ${a} | ${x.texts} | ${pct(x.valid, x.texts)} | ${pct(x.exact, x.texts)} |\n` }
md += '\n| Independent -> joint | all | webmeet | general |\n| --- | ---: | ---: | ---: |\n'
const keys = [...new Set(Object.values(trans).flatMap(t => Object.keys(t)))].sort()
for (const k of keys) md += `| ${k} | ${trans.all[k] ?? 0} | ${trans.webmeet[k] ?? 0} | ${trans.general[k] ?? 0} |\n`
md += '\nFindings of the invalid circuits (messages with the finding): independent ' + JSON.stringify(findings.independent) + '; joint ' + JSON.stringify(findings.joint) + '\n'
writeFileSync(outPrefix + '.md', md)
console.log(md)
