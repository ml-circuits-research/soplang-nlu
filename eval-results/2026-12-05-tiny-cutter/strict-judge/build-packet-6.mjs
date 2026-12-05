// Round 6 of the strict judge (c17: pieces cut with the DeepSeek style token, max 0 and max 20); round 5's header was:
// Round 5 of the strict judge (2026-12-05 pieces-c17): the tiny cutter it2 (DeepSeek style) with brainVSS c17ns (trained
// with derived piece labels cut without a style token), at max 0 and with pieces merged back up to 20 words (max 20), and
// brainVSS c14 at max 20; on the 50 long rows. (c14 at max 0 is round 4's tiny2-brainvss.)
// Verdicts of round 1 (this folder) and of ../../2026-12-05-cut-then-read/strict-judge are reused for identical circuits.
// Circuits are normalised as there (wire ids w1, w2, ...; empty values dropped; keys in a fixed order). A circuit that the
// earlier strict judge already graded (same text, same normalised circuit) takes that verdict and is not judged again,
// except the calibration circuit. The rest is shuffled per row and labelled A, B, ...; the key goes to key.jsonl.
//   node build-packet-6.mjs   writes r6-packet.jsonl, r6-packet-1..2.jsonl, r6-key.jsonl, r6-reused.jsonl
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname, e2e = join(here, '../e2e'), old = join(here, '../../2026-12-05-cut-then-read/strict-judge'), qa = join(here, '../../2026-12-05-qa-formaliser')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const rows = jl(join(qa, 'measure.jsonl')).filter(r => r.bucket === '21-40' || r.bucket === '41+')
const p17 = join(here, '../../2026-12-05-pieces-c17')
const sources = {'tiny2-c17': join(p17, 'e2e-ds-c17-max0/readings-brainvss.jsonl'), 'tiny2-c17-max20': join(p17, 'e2e-ds-c17-max20/readings-brainvss.jsonl')}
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
const r1 = new Map(jl(join(here, 'packet.jsonl')).map(p => [p.n, p]))
for (const f of ['verdicts-1.jsonl', 'verdicts-2.jsonl', 'verdicts-3.jsonl', 'verdicts-4.jsonl']) for (const v of jl(join(here, f))) { const p = r1.get(v.n); earlier.set(p.text + '\n' + p.circuits[v.slot], v) }
const r2 = new Map(jl(join(here, 'r2-packet.jsonl')).map(p => [p.n, p]))
for (const f of ['r2-verdicts-1.jsonl', 'r2-verdicts-2.jsonl', 'r2-verdicts-3.jsonl']) for (const v of jl(join(here, f))) { const p = r2.get(v.n); earlier.set(p.text + '\n' + p.circuits[v.slot], v) }
const r3 = new Map(jl(join(here, 'r3-packet.jsonl')).map(p => [p.n, p]))
for (const f of ['r3-verdicts-1.jsonl', 'r3-verdicts-2.jsonl']) for (const v of jl(join(here, f))) { const p = r3.get(v.n); earlier.set(p.text + '\n' + p.circuits[v.slot], v) }
const r4 = new Map(jl(join(here, 'r4-packet.jsonl')).map(p => [p.n, p]))
for (const f of ['r4-verdicts-1.jsonl', 'r4-verdicts-2.jsonl']) for (const v of jl(join(here, f))) { const p = r4.get(v.n); earlier.set(p.text + '\n' + p.circuits[v.slot], v) }
const r5 = new Map(jl(join(here, 'r5-packet.jsonl')).map(p => [p.n, p]))
for (const f of ['r5-verdicts-1.jsonl', 'r5-verdicts-2.jsonl']) for (const v of jl(join(here, f))) { const p = r5.get(v.n); earlier.set(p.text + '\n' + p.circuits[v.slot], v) }
let s = 20261212
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const order = shuffle(rows.map((_, i) => i)), packet = [], key = [], reused = []
order.forEach((ri, k) => {
  const r = rows[ri], n = k + 1, distinct = new Map()
  for (const reader of Object.keys(sources)) {
    const sop = byReader[reader].get(r.id); if (!sop) throw new Error(`missing ${reader} for ${r.id}`)
    const c = normal(sop), prev = earlier.get(r.text + '\n' + c)
    if (prev) { reused.push({id: r.id, bucket: r.bucket, reader, grade: prev.grade, note: prev.note}); continue }
    distinct.set(c, [...(distinct.get(c) ?? []), reader])
  }
  const items = shuffle([...distinct.entries()]), circuits = {}, slots = {}
  items.forEach(([c, readers], i) => { const slot = String.fromCharCode(65 + i); circuits[slot] = c; slots[slot] = readers })
  packet.push({n, text: r.text, circuits}); key.push({n, id: r.id, bucket: r.bucket, slots})
})
const write = (f, list) => writeFileSync(join(here, f), list.map(p => JSON.stringify(p)).join('\n') + '\n')
write('r6-packet.jsonl', packet); write('r6-key.jsonl', key); write('r6-reused.jsonl', reused)
for (let q = 0; q < 2; q++) write(`r6-packet-${q + 1}.jsonl`, packet.slice(q * 25, (q + 1) * 25))
console.log(packet.length, 'rows,', packet.reduce((t, p) => t + Object.keys(p.circuits).length, 0), 'circuits to judge;', reused.length, 'reader circuits take an earlier verdict')
