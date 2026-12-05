// Blind packet for the strict judge of cut-then-read on the 50 long measure rows (21-40 and 41+ words). For each row:
// the circuits of cut+brainVSS and cut+qa-Gemini (clause-level cut, max0, and pieces merged back up to 20 words,
// max20) and, for calibration with the earlier strict judge, the whole-text qa-Gemini v3 circuit. Circuits are
// normalised (wire ids w1, w2, ... in order, empty values dropped, keys in a fixed order), identical circuits are judged
// once, and the circuits of a row are shuffled and labelled A, B, C, ... The key goes to key.jsonl.
//   node build-packet.mjs   writes packet.jsonl and packet-1..4.jsonl (13, 13, 13, 11 rows: one judge each)
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname, up = join(here, '..'), qa = join(here, '../../2026-12-05-qa-formaliser')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const rows = jl(join(qa, 'measure.jsonl')).filter(r => r.bucket === '21-40' || r.bucket === '41+')
const sources = {
  'cut-brainvss-max0': join(up, 'measure/readings-brainvss-max0.jsonl'), 'cut-brainvss-max20': join(up, 'measure/readings-brainvss-max20.jsonl'),
  'cut-qa-max0': join(up, 'measure/readings-qa-max0.jsonl'), 'cut-qa-max20': join(up, 'measure/readings-qa-max20.jsonl'),
  'whole-qa-gemini-v3': join(qa, 'readings-measure-agy-v3.jsonl'),
}
const byReader = Object.fromEntries(Object.entries(sources).map(([k, f]) => [k, new Map(jl(f).map(r => [r.id, r.sop]))]))
const ORDER = ['form', 'verb', 'auxiliary', 'negation', 'subject', 'complement', 'modifier', 'discourse', 'ellipsis',
  'head', 'dependent', 'from', 'to', 'marker', 'attachment', 'conjunct', 'conjunction']
function parse(sop) {
  return sop.split('\n').filter(l => l.trim()).map(line => {
    const m = line.match(/^@(\S+)\s+(\S+)\s*(.*)$/u)
    const pairs = [], re = /(\w+)=("(?:[^"\\]|\\.)*"|\S+)/gu
    let p
    while ((p = re.exec(m[3]))) pairs.push([p[1], p[2]])
    return {id: m[1], type: m[2], pairs}
  })
}
function normal(sop) {
  const wires = parse(sop), ids = new Map(wires.map((w, i) => [w.id, 'w' + (i + 1)]))
  return wires.map(w => {
    const pairs = w.pairs.filter(([, v]) => v !== '""').map(([k, v]) => [k, v.startsWith('$') ? '$' + (ids.get(v.slice(1)) ?? v.slice(1)) : v])
    const sorted = pairs.map((p, i) => [p, i]).sort((a, b) => (ORDER.indexOf(a[0][0]) - ORDER.indexOf(b[0][0])) || (a[1] - b[1])).map(x => x[0])
    return `@${ids.get(w.id)} ${w.type} ${(w.type === 'syntax.coordination' ? pairs : sorted).map(([k, v]) => `${k}=${v}`).join(' ')}`
  }).join('\n')
}
let s = 20261206
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const order = shuffle(rows.map((_, i) => i))
const packet = [], key = []
order.forEach((ri, k) => {
  const r = rows[ri], n = k + 1, distinct = new Map()
  for (const reader of Object.keys(sources)) {
    const sop = byReader[reader].get(r.id)
    if (!sop) throw new Error(`missing ${reader} for ${r.id}`)
    const c = normal(sop)
    distinct.set(c, [...(distinct.get(c) ?? []), reader])
  }
  const items = shuffle([...distinct.entries()])
  const circuits = {}, slots = {}
  items.forEach(([c, readers], i) => { const slot = String.fromCharCode(65 + i); circuits[slot] = c; slots[slot] = readers })
  packet.push({n, text: r.text, circuits})
  key.push({n, id: r.id, bucket: r.bucket, words: r.words, slots})
})
const write = (f, list) => writeFileSync(join(here, f), list.map(p => JSON.stringify(p)).join('\n') + '\n')
write('packet.jsonl', packet); write('key.jsonl', key)
for (let q = 0; q < 4; q++) write(`packet-${q + 1}.jsonl`, packet.slice(q * 13, q === 3 ? 50 : (q + 1) * 13))
console.log(packet.length, 'rows,', packet.reduce((t, p) => t + Object.keys(p.circuits).length, 0), 'circuits')
