// Blind packet for the strict judge of the tiny cutter on the 50 long measure rows: per row the circuits of
// tiny cut + brainVSS (mechanical pieces), tiny cut + brainVSS (standalone pieces), tiny cut + qa-Gemini, and, for
// calibration, the Gemini cut + qa max0 circuit judged before (../../2026-12-05-cut-then-read/strict-judge).
// Circuits are normalised as there (wire ids w1, w2, ...; empty values dropped; keys in a fixed order). A circuit that the
// earlier strict judge already graded (same text, same normalised circuit) takes that verdict and is not judged again,
// except the calibration circuit. The rest is shuffled per row and labelled A, B, ...; the key goes to key.jsonl.
//   node build-packet.mjs   writes packet.jsonl, packet-1..4.jsonl, key.jsonl, reused.jsonl
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname, e2e = join(here, '../e2e'), old = join(here, '../../2026-12-05-cut-then-read/strict-judge'), qa = join(here, '../../2026-12-05-qa-formaliser')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const rows = jl(join(qa, 'measure.jsonl')).filter(r => r.bucket === '21-40' || r.bucket === '41+')
const sources = {'tiny-brainvss': join(e2e, 'readings-brainvss.jsonl'), 'tiny-brainvss-standalone': join(e2e, 'readings-brainvss-standalone.jsonl'), 'tiny-qa': join(e2e, 'readings-qa.jsonl'),
  'gemini-cut-qa-max0': join(old, '../measure/readings-qa-max0.jsonl')}
const byReader = Object.fromEntries(Object.entries(sources).map(([k, f]) => [k, new Map(jl(f).map(r => [r.id, r.sop]))]))
const ORDER = ['form', 'verb', 'auxiliary', 'negation', 'subject', 'complement', 'modifier', 'discourse', 'ellipsis', 'head', 'dependent', 'from', 'to', 'marker', 'attachment', 'conjunct', 'conjunction']
function parse(sop) { return sop.split('\n').filter(l => l.trim()).map(line => { const m = line.match(/^@(\S+)\s+(\S+)\s*(.*)$/u), pairs = [], re = /(\w+)=("(?:[^"\\]|\\.)*"|\S+)/gu; let p; while ((p = re.exec(m[3]))) pairs.push([p[1], p[2]]); return {id: m[1], type: m[2], pairs} }) }
function normal(sop) {
  const wires = parse(sop), ids = new Map(wires.map((w, i) => [w.id, 'w' + (i + 1)]))
  return wires.map(w => { const pairs = w.pairs.filter(([, v]) => v !== '""').map(([k, v]) => [k, v.startsWith('$') ? '$' + (ids.get(v.slice(1)) ?? v.slice(1)) : v]); const sorted = pairs.map((p, i) => [p, i]).sort((a, b) => (ORDER.indexOf(a[0][0]) - ORDER.indexOf(b[0][0])) || (a[1] - b[1])).map(x => x[0]); return `@${ids.get(w.id)} ${w.type} ${(w.type === 'syntax.coordination' ? pairs : sorted).map(([k, v]) => `${k}=${v}`).join(' ')}` }).join('\n')
}
// earlier verdicts by (text, normalised circuit)
const oldPacket = new Map(jl(join(old, 'packet.jsonl')).map(p => [p.n, p])), earlier = new Map()
for (const f of ['verdicts-1.jsonl', 'verdicts-2.jsonl', 'verdicts-3.jsonl', 'verdicts-4.jsonl']) for (const v of jl(join(old, f))) { const p = oldPacket.get(v.n); earlier.set(p.text + '\n' + p.circuits[v.slot], v) }
let s = 20261207
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const order = shuffle(rows.map((_, i) => i)), packet = [], key = [], reused = []
order.forEach((ri, k) => {
  const r = rows[ri], n = k + 1, distinct = new Map()
  for (const reader of Object.keys(sources)) {
    const sop = byReader[reader].get(r.id); if (!sop) throw new Error(`missing ${reader} for ${r.id}`)
    const c = normal(sop), prev = earlier.get(r.text + '\n' + c)
    if (prev && reader !== 'gemini-cut-qa-max0') { reused.push({id: r.id, bucket: r.bucket, reader, grade: prev.grade, note: prev.note}); continue }
    distinct.set(c, [...(distinct.get(c) ?? []), reader])
  }
  const items = shuffle([...distinct.entries()]), circuits = {}, slots = {}
  items.forEach(([c, readers], i) => { const slot = String.fromCharCode(65 + i); circuits[slot] = c; slots[slot] = readers })
  packet.push({n, text: r.text, circuits}); key.push({n, id: r.id, bucket: r.bucket, slots})
})
const write = (f, list) => writeFileSync(join(here, f), list.map(p => JSON.stringify(p)).join('\n') + '\n')
write('packet.jsonl', packet); write('key.jsonl', key); write('reused.jsonl', reused)
for (let q = 0; q < 4; q++) write(`packet-${q + 1}.jsonl`, packet.slice(q * 13, q === 3 ? 50 : (q + 1) * 13))
console.log(packet.length, 'rows,', packet.reduce((t, p) => t + Object.keys(p.circuits).length, 0), 'circuits to judge;', reused.length, 'reader circuits take an earlier verdict')
