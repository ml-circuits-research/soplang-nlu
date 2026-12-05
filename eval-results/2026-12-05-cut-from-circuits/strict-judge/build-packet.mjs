// Strict judge of the circuit-cut tiny cutter (cut-from-circuits) end to end, on the 50 long rows of the qa-formaliser
// measure set: the new cutter with brainVSS c14 (and c17ns). Method of ../../2026-12-05-tiny-cutter/strict-judge:
// circuits normalised (wire ids w1, w2, ...; empty values dropped; keys in a fixed order); a circuit already graded by
// the earlier strict judges (same text, same normalised circuit) takes that verdict; the rest is shuffled per row and
// labelled A, B, ...; the key goes to key.jsonl.
//   node build-packet.mjs   writes packet.jsonl, packet-1..2.jsonl, key.jsonl, reused.jsonl
import {readFileSync, writeFileSync, readdirSync, existsSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname, qa = join(here, '../../2026-12-05-qa-formaliser')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const rows = jl(join(qa, 'measure.jsonl')).filter(r => r.bucket === '21-40' || r.bucket === '41+')
const sources = Object.fromEntries([['circ-c14', '../e2e-c14/readings-brainvss.jsonl'], ['circ-c17ns', '../e2e-c17ns/readings-brainvss.jsonl']].filter(([, f]) => existsSync(join(here, f))).map(([k, f]) => [k, join(here, f)]))
const byReader = Object.fromEntries(Object.entries(sources).map(([k, f]) => [k, new Map(jl(f).map(r => [r.id, r.sop]))]))
const ORDER = ['form', 'verb', 'auxiliary', 'negation', 'subject', 'complement', 'modifier', 'discourse', 'ellipsis', 'head', 'dependent', 'from', 'to', 'marker', 'attachment', 'conjunct', 'conjunction']
function parse(sop) { return sop.split('\n').filter(l => l.trim()).map(line => { const m = line.match(/^@(\S+)\s+(\S+)\s*(.*)$/u), pairs = [], re = /(\w+)=("(?:[^"\\]|\\.)*"|\S+)/gu; let p; while ((p = re.exec(m[3]))) pairs.push([p[1], p[2]]); return {id: m[1], type: m[2], pairs} }) }
function normal(sop) {
  const wires = parse(sop), ids = new Map(wires.map((w, i) => [w.id, 'w' + (i + 1)]))
  return wires.map(w => { const pairs = w.pairs.filter(([, v]) => v !== '""').map(([k, v]) => [k, v.startsWith('$') ? '$' + (ids.get(v.slice(1)) ?? v.slice(1)) : v]); const sorted = pairs.map((p, i) => [p, i]).sort((a, b) => (ORDER.indexOf(a[0][0]) - ORDER.indexOf(b[0][0])) || (a[1] - b[1])).map(x => x[0]); return `@${ids.get(w.id)} ${w.type} ${(w.type === 'syntax.coordination' ? pairs : sorted).map(([k, v]) => `${k}=${v}`).join(' ')}` }).join('\n')
}
// earlier verdicts: every packet/verdict pair of the two earlier strict-judge folders
const earlier = new Map()
for (const dir of [join(here, '../../2026-12-05-cut-then-read/strict-judge'), join(here, '../../2026-12-05-tiny-cutter/strict-judge')]) {
  const files = readdirSync(dir)
  for (const pf of files.filter(f => /^(r\d+-)?packet\.jsonl$/u.test(f))) {
    const prefix = pf.replace('packet.jsonl', ''), packet = new Map(jl(join(dir, pf)).map(p => [p.n, p]))
    for (const vf of files.filter(f => f.startsWith(prefix + 'verdicts-') && (prefix || !/^r\d/u.test(f)))) for (const v of jl(join(dir, vf))) { const p = packet.get(v.n); if (p?.circuits[v.slot]) earlier.set(p.text + '\n' + p.circuits[v.slot], v) }
  }
}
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
  if (items.length) { packet.push({n, text: r.text, circuits}); key.push({n, id: r.id, bucket: r.bucket, slots}) }
})
const write = (f, list) => writeFileSync(join(here, f), list.map(p => JSON.stringify(p)).join('\n') + '\n')
write('packet.jsonl', packet); write('key.jsonl', key); write('reused.jsonl', reused)
const half = Math.ceil(packet.length / 2)
write('packet-1.jsonl', packet.slice(0, half)); write('packet-2.jsonl', packet.slice(half))
console.log(`${earlier.size} earlier verdicts; ${packet.length} rows, ${packet.reduce((t, p) => t + Object.keys(p.circuits).length, 0)} circuits to judge; ${reused.length} reader circuits take an earlier verdict`)
