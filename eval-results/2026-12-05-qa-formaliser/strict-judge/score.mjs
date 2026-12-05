// Unblinds the strict judge's verdicts (verdicts.jsonl, by packet line and slot A/B) with key.jsonl and prints
// strict acceptance by reader and length bucket, Gemini's grades, and how the strict verdicts compare with the
// lenient figure (exact label match, or DeepSeek judge accepted) for the Gemini v3 circuits.
//   node score.mjs
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {matches, coreForMatch, BUCKETS} from '../../../strategies/qa-formaliser/lib.mjs'
const here = import.meta.dirname, up = join(here, '..')
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const key = new Map(jl(join(here, 'key.jsonl')).map(k => [k.n, k]))
const rows = new Map(jl(join(up, 'measure.jsonl')).map(r => [r.id, r]))
const gem = new Map(jl(join(up, 'readings-measure-agy-v3.jsonl')).map(r => [r.id, r.sop]))
// lenient verdicts: DeepSeek judge, keyed by text and core
const packets = new Map(jl(join(up, 'judge/packets.jsonl')).map(p => [p.n, p]))
const lenient = new Map()
for (const v of jl(join(up, 'judge/verdicts.jsonl'))) { const p = packets.get(v.n); if (p) lenient.set(p.text + '\0' + coreForMatch(p.text, p.sop), v.grade) }
const out = []  // {reader, bucket, grade, note, id, lenientOk, exact}
for (const v of jl(join(here, 'verdicts.jsonl'))) {
  const k = key.get(v.n), reader = k[v.slot], row = rows.get(k.id)
  let exact = null, lenientOk = null
  if (reader === 'gemini-v3') {
    const sop = gem.get(k.id)
    exact = matches(row, sop)
    lenientOk = exact || lenient.get(row.text + '\0' + coreForMatch(row.text, sop)) === 'L8'
  }
  out.push({n: v.n, id: k.id, reader, bucket: k.bucket, grade: v.grade, note: v.note, exact, lenientOk})
}
const pct = (a, b) => `${a}/${b} (${(100 * a / b).toFixed(0)}%)`
console.log(`| Reader | ${BUCKETS.join(' | ')} | all |\n| --- | ${BUCKETS.map(() => '---:').join(' | ')} | ---: |`)
for (const reader of ['gemini-v3', 'spacy']) {
  const cell = b => { const s = out.filter(o => o.reader === reader && (b === 'all' || o.bucket === b)); return pct(s.filter(o => o.grade === 'L8').length, s.length) }
  console.log(`| ${reader} | ${[...BUCKETS, 'all'].map(cell).join(' | ')} |`)
}
const g = out.filter(o => o.reader === 'gemini-v3')
const count = (arr, f) => arr.filter(f).length
console.log('\nGemini grades:', Object.entries(g.reduce((m, o) => (m[o.grade] = (m[o.grade] ?? 0) + 1, m), {})).sort().map(([k, v]) => `${k} ${v}`).join(', '))
console.log('Gemini lenient-accepted (exact or DeepSeek L8):', count(g, o => o.lenientOk), '; of these strictly rejected:', count(g, o => o.lenientOk && o.grade !== 'L8'),
  `(exact label match rejected: ${count(g, o => o.exact && o.grade !== 'L8')}, DeepSeek-accepted non-exact rejected: ${count(g, o => !o.exact && o.lenientOk && o.grade !== 'L8')} of ${count(g, o => !o.exact && o.lenientOk)})`)
console.log('Gemini lenient-rejected but strictly accepted:', count(g, o => !o.lenientOk && o.grade === 'L8'), 'of', count(g, o => !o.lenientOk))
const s = out.filter(o => o.reader === 'spacy')
const both = new Map()
for (const o of out) { const e = both.get(o.id) ?? {}; e[o.reader] = o.grade === 'L8'; both.set(o.id, e) }
const pairs = [...both.values()]
console.log(`Both accepted ${count(pairs, e => e['gemini-v3'] && e.spacy)}, only Gemini ${count(pairs, e => e['gemini-v3'] && !e.spacy)}, only spaCy ${count(pairs, e => !e['gemini-v3'] && e.spacy)}, neither ${count(pairs, e => !e['gemini-v3'] && !e.spacy)}`)
console.log('\nGemini rejections:')
console.log("Gemini strictly accepted, lenient rejected:", g.filter(o => !o.lenientOk && o.grade === "L8").map(o => o.id + " (" + (o.note || "no note") + ")").join("; "))
for (const o of g.filter(o => o.grade !== 'L8').sort((a, b) => BUCKETS.indexOf(a.bucket) - BUCKETS.indexOf(b.bucket))) console.log(`- ${o.id} (${o.bucket}, ${o.grade}${o.lenientOk ? ', lenient accepted' : ''}${o.exact ? ', exact label' : ''}): ${o.note}`)
console.log('\nspaCy rejections by grade:', Object.entries(s.filter(o => o.grade !== 'L8').reduce((m, o) => (m[o.grade] = (m[o.grade] ?? 0) + 1, m), {})).sort().map(([k, v]) => `${k} ${v}`).join(', '))
