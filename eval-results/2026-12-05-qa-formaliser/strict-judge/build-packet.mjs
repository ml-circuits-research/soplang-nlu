// Blind packet for the strict judge: for each measure row, the Gemini v3 circuit and the spaCy circuit, normalised
// (wire ids renamed in order, empty values dropped, keys in a fixed order) so that the reader's style does not show,
// in an order fixed by a seeded shuffle, labelled A/B. The key goes to key.jsonl.
//   node build-packet.mjs
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname, up = join(here, '..')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const rows = jl(join(up, 'measure.jsonl'))
const gem = new Map(jl(join(up, 'readings-measure-agy-v3.jsonl')).map(r => [r.text, r.sop]))
const spa = new Map(jl(join(up, 'readers/spacy.jsonl')).map(r => [r.text, r.sop]))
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
    // stable sort by key order; within one key keep the written order (word order of dependents, conjuncts)
    const sorted = pairs.map((p, i) => [p, i]).sort((a, b) => (ORDER.indexOf(a[0][0]) - ORDER.indexOf(b[0][0])) || (a[1] - b[1])).map(x => x[0])
    // a coordination keeps conjunct/conjunction interleaving as written
    const out = w.type === 'syntax.coordination' ? pairs : sorted
    return `@${ids.get(w.id)} ${w.type} ${out.map(([k, v]) => `${k}=${v}`).join(' ')}`
  }).join('\n')
}
// seeded PRNG (mulberry32)
let s = 20261205
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const order = rows.map((r, i) => i)
for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
const packet = [], key = []
order.forEach((ri, k) => {
  const r = rows[ri], n = k + 1, gFirst = rnd() < 0.5
  const g = gem.get(r.text), sp = spa.get(r.text)
  if (!g || !sp) throw new Error('missing circuit for ' + r.id)
  const [a, b] = gFirst ? [g, sp] : [sp, g]
  packet.push({n, text: r.text, A: normal(a), B: normal(b)})
  key.push({n, id: r.id, bucket: r.bucket, words: r.words, A: gFirst ? 'gemini-v3' : 'spacy', B: gFirst ? 'spacy' : 'gemini-v3'})
})
writeFileSync(join(here, 'packet.jsonl'), packet.map(p => JSON.stringify(p)).join('\n') + '\n')
writeFileSync(join(here, 'key.jsonl'), key.map(p => JSON.stringify(p)).join('\n') + '\n')
console.log(packet.length, 'rows written')
