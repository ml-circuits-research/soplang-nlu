// Fixed / broken texts between two readers of official v3 under one verdict file, per part (NLU, real pieces, normal
// text), counted per distinct text and per occurrence.
//   node compare.mjs <verdicts.jsonl> <reader A> <reader B>
import {readFileSync, readdirSync} from 'node:fs'
import {coreOf} from '../../lib/syntax.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {isProse} from '../../tests/benchmark/syntax/official/prose-filter.mjs'
import {RUNS} from '../../lib/local-paths.mjs'
const R = RUNS + '/2026-12-04-official-3', jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse)
const [vf, a, b] = process.argv.slice(2), ok = new Set(['L8', 'L9', 'L10'])
const V = new Map(jl(vf).map(v => [v.text + '\0' + v.core, v.grade]))
const read = name => new Map(readdirSync(R + '/readers').filter(f => f === name + '.jsonl' || new RegExp('^' + name + '\\.\\d+-of-\\d+\\.jsonl$').test(f)).flatMap(f => jl(R + '/readers/' + f)).map(r => [r.text, r.sop]))
const A = read(a), B = read(b)
const acc = (m, t) => { const s = m.get(t); if (!s) return false; const c = coreOf(t, s); return c ? ok.has(V.get(t + '\0' + c)) : false }
const table = f => { const [h, ...rows] = readCsv(readFileSync(R + '/' + f, 'utf8')); return rows.filter(r => r.length > 1).map(r => r[h.indexOf('text')]) }
const parts = {nlu: table('nlu.csv'), real: table('pieces.csv')}
parts.normal = parts.real.filter(t => isProse(t))
const out = {}
for (const [k, texts] of Object.entries(parts)) {
  const o = out[k] = {occurrences: texts.length, fixed: 0, broken: 0, changed: 0, fixedTexts: 0, brokenTexts: 0}
  const seen = new Set()
  for (const t of texts) {
    const x = acc(A, t), y = acc(B, t), ch = A.get(t) !== B.get(t)
    o.fixed += y && !x; o.broken += x && !y; o.changed += ch
    if (!seen.has(t)) { seen.add(t); o.fixedTexts += y && !x; o.brokenTexts += x && !y }
  }
}
console.log(JSON.stringify(out, null, 1))
