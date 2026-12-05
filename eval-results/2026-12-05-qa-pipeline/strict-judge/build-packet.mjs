// Blind packet for the strict judge of kept pipeline circuits: draws kept rows (half unanimous, half repaired when
// there are enough, spread over the length buckets by a seeded shuffle), normalises the circuits as
// ../../2026-12-05-qa-formaliser/strict-judge/build-packet.mjs does (wire ids renamed in order, empty values dropped,
// keys in a fixed order) and shuffles them. The status (unanimous or repaired) goes to key-<name>.jsonl only.
//   node build-packet.mjs <pipeline-*.jsonl> <name> [--n 60] [--seed 20261205] [--exclude <key-*.jsonl>]
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const here = import.meta.dirname
const args = process.argv.slice(2), named = {}
const [file, name] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')))
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]
const total = Number(named.n ?? 60)
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const excluded = new Set(named.exclude ? jl(named.exclude).map(r => r.id) : [])
const rows = jl(file).filter(r => r.status !== 'dropped' && !excluded.has(r.id))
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
let s = Number(named.seed ?? 20261205)
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const shuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const buckets = ['1-10', '11-20', '21-40', '41+']
// round robin over buckets within each status: the same number from each bucket where possible
function draw(list, n) {
  const by = buckets.map(b => shuffle(list.filter(r => r.bucket === b))), out = []
  while (out.length < n && by.some(x => x.length)) for (const x of by) if (x.length && out.length < n) out.push(x.shift())
  return out
}
const rep = rows.filter(r => r.status === 'repaired'), una = rows.filter(r => r.status === 'unanimous')
const nRep = Math.min(rep.length, Math.floor(total / 2)), picked = shuffle([...draw(rep, nRep), ...draw(una, total - nRep)])
writeFileSync(join(here, `packet-${name}.jsonl`), picked.map((r, i) => JSON.stringify({n: i + 1, text: r.text, sop: normal(r.sop)})).join('\n') + '\n')
writeFileSync(join(here, `key-${name}.jsonl`), picked.map((r, i) => JSON.stringify({n: i + 1, id: r.id, source: r.source, bucket: r.bucket, status: r.status})).join('\n') + '\n')
console.log(`${picked.length} rows: ${picked.filter(r => r.status === 'repaired').length} repaired, ${picked.filter(r => r.status === 'unanimous').length} unanimous`)
