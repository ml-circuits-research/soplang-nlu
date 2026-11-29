// brainVSS E1d step 1: the readings of spaCy and of a second reader on every message of a benchmark sample, each circuit
// with its level (levelOf in tests/benchmark/syntax/lib.mjs, exactly as the run's tables count it) and with who settled
// it: a judge (this run's verdict, the registry, or a label a judge accepted or wrote) or not (an agreement of readers, a
// label nobody judged). Also the distinct circuits, for the verifiers, and the circuits no judge has read, as Codex parts.
//   node --max-old-space-size=24000 strategies/brainvss/e1d/circuits.mjs <run dir> <spacy.jsonl> <second.jsonl> <out prefix>
//        [--parts <dir>] [--write-parts 1] [--only <texts.jsonl>]   (with --write-parts: write the circuits that no judge has
//        settled as <dir>/part-<k>.csv + key.jsonl, 3 parts; --only: of those messages only)
// Writes <prefix>.readings.jsonl ({id, area, text, spacy: {sop, core, level, by}, second: {...}}) and <prefix>.circuits.jsonl
// ({n, text, sop}: every distinct valid circuit, in normal form). The levels read <dir>/part-*.verdicts.jsonl too, when
// --parts is given (verdicts of this experiment, matched by n through key.jsonl).
import {writeFileSync, existsSync, readdirSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const L = await import(root + 'tests/benchmark/syntax/lib.mjs')
const args = process.argv.slice(2), named = {}, pos = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else pos.push(args[i]) }
const [runDir, spacyFile, secondFile, prefix] = pos
const sample = L.readSample(join(runDir, 'sample.json.gz'))
const areaOf = new Map(sample.map(r => [r.text, r.id.startsWith('general/') ? 'general' : 'webmeet']))
const read = f => { const rows = L.withCores(L.readJsonl(f)); const m = new Map(rows.map(r => [r.text, r])); return sample.map(s => m.get(s.text) ?? {text: s.text, sop: null, core: null, normal: null}) }
const spacy = read(spacyFile), second = read(secondFile)
const registry = L.readRegistry(L.defaultRegistryDir)
let present = null
const labelsNow = () => present ??= L.readLabels(L.syntacticDirOf(L.defaultRegistryDir))
const labelsBefore = L.readLabelsBefore(runDir, labelsNow)
const {verdicts: runV} = L.readRunVerdicts(runDir)
// this experiment's verdicts override nothing the run settled: they only settle circuits nobody settled
const mine = new Map()
const partsDir = named.parts
const keyFile = partsDir ? join(partsDir, 'key.jsonl') : null
const key = keyFile && existsSync(keyFile) ? new Map(L.readJsonl(keyFile).map(o => [o.n, o])) : new Map()
if (partsDir && existsSync(partsDir)) for (const f of readdirSync(partsDir).filter(f => /^part-\d+\.verdicts\.jsonl$/u.test(f)).sort()) {
  for (const v of L.readJsonl(join(partsDir, f))) { const k = key.get(v.n); if (k) mine.set(k.text + '\0' + k.core, {grade: v.grade, note: v.note}) }
}
const variant = (labels, text, core) => L.variantsOf(labels, text).find(line => line.core === core)
const JUDGE = new Set(L.JUDGED_BY)
function settle(row) {
  if (!row.core) return {level: 'L0', by: 'invalid'}
  const level = L.levelOf(row, registry, runV, labelsBefore, labelsNow)
  const v = runV.get(row.text)?.get(row.core)
  const known = variant(labelsBefore, row.text, row.core)
  let by
  if (known && !v?.rejudge) by = JUDGE.has(known.accepted_by) ? 'label-judged' : 'label-' + (known.accepted_by || 'none')
  else if (v) by = v.by === 'judge' ? 'run-judge' : 'run-' + v.by
  else if (L.lookup(registry, row.text, row.core)) by = 'registry'
  else { const now = variant(typeof labelsNow === 'function' ? labelsNow() : labelsNow, row.text, row.core); by = now ? (JUDGE.has(now.accepted_by) ? 'labels-now-judged' : 'labels-now-' + (now.accepted_by || 'none')) : 'waiting' }
  const judged = by === 'label-judged' || by === 'run-judge' || by === 'registry' || by === 'labels-now-judged'
  const m = mine.get(row.text + '\0' + row.core)
  // a circuit no judge settled takes this experiment's verdict when there is one (the level a judge gives it)
  if (!judged && m) return {level: m.grade === 'L8' ? 'L8' : m.grade, by: 'e1d-judge', judged: true, before: level}
  return {level, by, judged}
}
const out = [], circuits = new Map()
sample.forEach((s, k) => {
  const r = {id: s.id, area: areaOf.get(s.text), text: s.text}
  for (const [name, row] of [['spacy', spacy[k]], ['second', second[k]]]) {
    r[name] = {sop: row.normal, core: row.core, ...settle(row)}
    if (row.core && !circuits.has(s.text + '\0' + row.core)) circuits.set(s.text + '\0' + row.core, {n: circuits.size + 1, text: s.text, sop: row.normal, core: row.core})
  }
  out.push(r)
})
writeFileSync(prefix + '.readings.jsonl', out.map(o => JSON.stringify(o)).join('\n') + '\n')
writeFileSync(prefix + '.circuits.jsonl', [...circuits.values()].map(o => JSON.stringify(o)).join('\n') + '\n')
const count = {}
for (const r of out) for (const name of ['spacy', 'second']) { const k = name + ' ' + r[name].by; count[k] = (count[k] ?? 0) + 1 }
console.log(JSON.stringify({messages: out.length, circuits: circuits.size, by: count}))
if (partsDir) {
  mkdirSync(partsDir, {recursive: true})
  const seen = new Set([...key.values()].map(o => o.text + '\0' + o.core))
  let n = Math.max(0, ...key.keys()) + 1
  const fresh = []
  const only = named.only ? new Set(L.readJsonl(named.only).map(o => o.text)) : null
  for (const r of out) if (!only || only.has(r.text)) for (const name of ['spacy', 'second']) {
    const c = r[name]; if (!c.core || c.judged) continue
    const k = r.text + '\0' + c.core; if (seen.has(k)) continue
    seen.add(k); fresh.push({n: n++, text: r.text, sop: c.sop, core: c.core})
  }
  if (fresh.length && named['write-parts']) {
    const have = readdirSync(partsDir).filter(f => /^part-\d+\.csv$/u.test(f)).length
    const size = Math.ceil(fresh.length / 3)
    for (let i = 0; i < fresh.length; i += size) writeFileSync(join(partsDir, `part-${have + i / size + 1}.csv`), L.writeCsv(['n', 'text', 'sop'], fresh.slice(i, i + size).map(r => [r.n, r.text, r.sop])))
    writeFileSync(keyFile, [...key.values(), ...fresh.map(({n, text, core}) => ({n, text, core}))].map(o => JSON.stringify(o)).join('\n') + '\n')
  }
  console.log(JSON.stringify({'circuits no judge settled': fresh.length, written: Boolean(named['write-parts'])}))
}
