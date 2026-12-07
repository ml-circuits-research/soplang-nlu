// brainVSS B3c: export every message with at least one accepted circuit, with all its accepted and rejected circuits
// as holding trees (the tree builder is copied from b0/export-trees.mjs, which is a script, so that B0 is not changed).
//
//   node --max-old-space-size=12000 strategies/brainvss/b3c/export.mjs [out.jsonl]
//        (default $SOP_NLU_LOCAL_DATA/brainvss/b3c/messages.jsonl)
//
// Accepted circuits of a message: its label (webmeet-dataset/syntax/train, readLabels: accepted_by judge, written,
// agreement or plausible) and every circuit of the judged registry (syntax/verdicts/*.jsonl) whose
// newest line (readRegistry: newest line per text and core) is accepted. Rejected circuits: registry circuits whose
// newest line is rejected and whose core is no accepted circuit's core.
// Held out: the texts of fresh sample f ($SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz), by text and
// by text equal up to case and spaces; for those messages the circuits of rVSS a19b and spaCy on that sample
// (rvss.jsonl, spacy.jsonl there) are exported too, for the grouping comparison.
//
// One line per message: {text, file, area (general | webmeet), heldout, words [surface], gaps [n + 1 marks: the
// non-space characters before word 0, between words, after the last word], acc [tree], rej [tree], rvss, spacy}.
// A tree: {top [wire], wires [{t, amb, a, w [[pos, key]], c [[key, child]], p [[key, target]]}]} as in B0.
import {writeFileSync, mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {LOCAL_DATA, RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels, readRegistry, normalForm, readJsonl, readSample} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {parseCircuit, validateSyntax, wordsOf} = await import(root + 'lib/syntax.mjs')
const outFile = process.argv[2] ?? LOCAL_DATA + '/brainvss/b3c/messages.jsonl'
const freshDir = RUNS + '/2026-11-28-syntax-benchmark-fresh-f/'

// the holding tree of one valid circuit (b0/export-trees.mjs); null when the circuit is invalid or has a holding cycle
function treeOf(text, sop) {
  const check = validateSyntax(text, sop)
  if (!check.valid) return null
  const wires = parseCircuit(sop), byId = new Map(wires.map(w => [w.id, w]))
  const refsOf = w => w.slots.filter(s => s[1].startsWith('$')).map(([key, v]) => ({key, id: v.slice(1)}))
  const ownFirst = new Map(), own = new Map(wires.map(w => [w.id, []]))
  for (const {wire, key, first, last} of check.placements) { for (let i = first; i <= last; i++) own.get(wire).push([i, key]); ownFirst.set(wire, Math.min(ownFirst.get(wire) ?? Infinity, first)) }
  const relCoord = new Map()
  for (const w of wires) if (w.type === 'syntax.coordination') for (const r of refsOf(w)) if (byId.get(r.id)?.type === 'syntax.relation') relCoord.set(r.id, w.id)
  const cands = new Map(wires.map(w => [w.id, []])), pointers = []
  for (const w of wires) for (const r of refsOf(w)) {
    if (w.type === 'syntax.relation' && r.key === 'from') { const k = relCoord.get(w.id); if (k) { if (!cands.get(k).some(c => c.parent === r.id)) cands.get(k).push({parent: r.id, key: 'rel'}); cands.get(w.id).push({parent: k, key: 'conjunct'}) } else cands.get(w.id).push({parent: r.id, key: 'rel'}); continue }
    if (r.key === 'ellipsis') { pointers.push({from: w.id, key: 'ellipsis', to: r.id}); continue }
    if (w.type === 'syntax.coordination' && byId.get(r.id)?.type === 'syntax.relation') continue
    cands.get(r.id).push({parent: w.id, key: r.key})
  }
  const holder = new Map(), hkey = new Map()
  for (const w of wires) { const c = cands.get(w.id); if (!c.length) { holder.set(w.id, 'M'); continue }
    const s = [...c].sort((a, b) => (ownFirst.get(a.parent) ?? 1e9) - (ownFirst.get(b.parent) ?? 1e9)); holder.set(w.id, s[0].parent); hkey.set(w.id, s[0].key)
    for (const e of s.slice(1)) pointers.push({from: e.parent, key: e.key, to: w.id}) }
  for (const w of wires) { let x = w.id, k = 0; while (x !== 'M') { x = holder.get(x); if (x === undefined || ++k > 200) return null } }
  const kids = new Map(wires.map(w => [w.id, []])); const top = []
  for (const w of wires) holder.get(w.id) === 'M' ? top.push(w.id) : kids.get(holder.get(w.id)).push(w.id)
  const memo = new Map(); const start = id => { if (memo.has(id)) return memo.get(id); let a = ownFirst.get(id) ?? Infinity; for (const c of kids.get(id)) a = Math.min(a, start(c)); memo.set(id, a); return a }
  const idx = new Map(wires.map((w, i) => [w.id, i]))
  for (const w of wires) if (start(w.id) === Infinity) {
    const t = Math.min(...pointers.filter(q => q.from === w.id).map(q => start(q.to)))
    memo.set(w.id, Number.isFinite(t) ? t : 0)
  }
  return {top: top.map(id => idx.get(id)), wires: wires.map(w => {
    const form = w.slots.find(s => s[0] === 'form')?.[1]
    return {t: w.type.slice(7) + (form ? '.' + form : ''), amb: w.slots.some(s => s[0] === 'attachment') ? 1 : 0, a: start(w.id), w: own.get(w.id),
      c: kids.get(w.id).map(c => [hkey.get(c), idx.get(c)]), p: pointers.filter(q => q.from === w.id).map(q => [q.key, idx.get(q.to)])}
  })}
}

const norm = t => t.toLowerCase().split(/\s+/u).filter(Boolean).join(' ')
const labels = readLabels(), registry = readRegistry()
const sample = readSample(freshDir + 'sample.json.gz')
const freshText = new Set(sample.map(s => s.text)), freshNorm = new Set(sample.map(s => norm(s.text)))
const byTextOf = file => new Map(readJsonl(file).filter(r => typeof r.sop === 'string' && r.sop).map(r => [r.text, r.sop]))
const rvss = byTextOf(freshDir + 'rvss.jsonl'), spacy = byTextOf(freshDir + 'spacy.jsonl')

const texts = new Set([...labels.keys(), ...registry.byText.keys()])
const counts = {texts: texts.size, written: 0, heldout: 0, noAccepted: 0, acc: 0, rej: 0, accInvalid: 0, rejInvalid: 0, fromLabel: 0, fromRegistry: 0}
const lines = []
for (const text of texts) {
  const acc = [], rej = [], accCores = new Set()
  const label = labels.get(text)
  if (label) { const nf = normalForm(text, label.label); if (nf) { const t = treeOf(text, label.label); if (t) { acc.push(t); accCores.add(nf.core); counts.fromLabel++ } else counts.accInvalid++ } else counts.accInvalid++ }
  const circuits = registry.byText.get(text) ?? new Map()
  for (const [core, line] of circuits) if (line.verdict === 'accepted' && !accCores.has(core)) {
    const t = treeOf(text, line.sop); if (t) { acc.push(t); accCores.add(core); counts.fromRegistry++ } else counts.accInvalid++
  }
  if (!acc.length) { counts.noAccepted++; continue }
  for (const [core, line] of circuits) if (line.verdict === 'rejected' && !accCores.has(core)) {
    const t = treeOf(text, line.sop); if (t) rej.push(t); else counts.rejInvalid++
  }
  const ws = wordsOf(text)
  const gaps = [text.slice(0, ws[0]?.start ?? text.length)]
  for (let i = 0; i < ws.length; i++) gaps.push(text.slice(ws[i].end, ws[i + 1]?.start ?? text.length))
  const file = labels.files.get(text) ?? circuits.values().next().value?.run ?? ''
  const heldout = freshText.has(text) || freshNorm.has(norm(text))
  const line = {text, file, area: file.startsWith('general/') ? 'general' : 'webmeet', heldout, words: ws.map(w => w.text),
    gaps: gaps.map(g => g.replace(/\s+/gu, '')), acc, rej}
  if (heldout) { counts.heldout++; for (const [name, m] of [['rvss', rvss], ['spacy', spacy]]) { const s = m.get(text); line[name] = s ? treeOf(text, s) : null } }
  counts.acc += acc.length; counts.rej += rej.length
  lines.push(JSON.stringify(line)); counts.written++
}
mkdirSync(dirname(outFile), {recursive: true})
writeFileSync(outFile, lines.join('\n') + '\n')
console.log(JSON.stringify(counts))
