// Writes the derived piece rows (derive-pieces.mjs) into a webmeet-dataset folder, after the checks by text.
//   SNAP=$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-f634bbd node strategies/cutter/write-pieces.mjs <out folder> <pieces.jsonl>...
// Drops, by text: a piece (or its source row) that is an evaluation text or a sentence of one (the held-out sets of
// brainVSS's record build: nlu/, official benchmarks 2 and 3, public prompts, the locked dev and fresh-f sets, the
// real-segments dev set), a piece of 5+ words contained in one of them, any text of the official benchmark folders
// ($SOP_NLU_RUNS/*official*, ARC included) and of the 140 qa-formaliser measure/dev rows (whole, or contained for 5+
// words); a piece that is the text of a real-segment row already (env SEGMENTS: the real-segments folder to check;
// default the working tree's); repeated piece texts (the first kept; a repeat with
// another circuit is counted). Rows are written in source order, 200 per file, per source.
import {readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, rmSync, existsSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {wordsOf} from '../../lib/syntax.mjs'
import {readCsv, writeCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {heldOutPlaces, releasedBy} from '../../lib/dataset-paths.mjs'   // every eval folder of the dataset and the held-out run folders (SOP_NLU_RUNS)

const [out, ...inputs] = process.argv.slice(2)
const nlu = join(import.meta.dirname, '../..'), data = join(nlu, '../webmeet-dataset')
const {heldOut, squash} = await import(join(LOCAL_DATA, 'brainvss/e1/v12/held-out.mjs'))
const held = await heldOut(nlu, data)
const norm = s => ' ' + s.toLowerCase().replace(/\\n|\\t/gu, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '
const walk = dir => readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p] })

// every text of the official benchmark folders and nlu/, as one normalised string (containment) and a set (whole)
const textsOf = (v, acc) => { if (Array.isArray(v)) v.forEach(x => textsOf(x, acc)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (typeof x === 'string' && /text|message|segment|piece/u.test(k)) acc.push(x); else textsOf(x, acc) } return acc }
const bigs = []; const whole = new Set()   // one normalised string per held-out file (one string for all would pass the length limit of a string)
for (const d of heldOutPlaces().dirs) for (const f of walk(d)) {
  if (!/\.(json|jsonl|csv|gz|md|txt|tsv)$/u.test(f)) continue
  let c = readFileSync(f); if (f.endsWith('.gz')) { try { c = gunzipSync(c) } catch { continue } }
  const s = c.toString('utf8'); bigs.push(norm(s.replace(/\\"/gu, '"').replace(/""/gu, '"')))
  if (/\.jsonl(\.gz)?$/u.test(f)) for (const l of s.split('\n')) { try { for (const t of textsOf(JSON.parse(l), [])) whole.add(norm(t)) } catch {} }
  else if (/\.json(\.gz)?$/u.test(f)) { try { for (const t of textsOf(JSON.parse(s), [])) whole.add(norm(t)) } catch {} }
  else if (f.endsWith('.csv')) { try { const [h, ...rs] = readCsv(s); const at = h.findIndex(x => /text/u.test(x)); if (at >= 0) for (const r of rs) if (r[at]) whole.add(norm(r[at])) } catch {} }
}
// a prefilter for the containment checks: every word 4-gram of the normalised evaluation texts, hashed into a bit set
const bits = new Uint32Array(1 << 25)   // 2^30 bits
const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 2 }
const grams = n => { const w = n.trim().split(' '), out = []; for (let i = 0; i + 4 <= w.length; i++) out.push(hash(w.slice(i, i + 4).join(' '))); return out }
const addGrams = str => { const w = str.split(' '); for (let i = 0; i + 4 <= w.length; i++) { const h = hash(w.slice(i, i + 4).join(' ')); bits[h >>> 5] |= 1 << (h & 31) } }
const maybeInside = n => grams(n).every(h => bits[h >>> 5] & (1 << (h & 31)))
for (const big of bigs) for (let i = 0; i < big.length; i += 1 << 24) { const a = big.lastIndexOf(' ', i) + 1, b = big.indexOf(' ', Math.min(big.length, i + (1 << 24) + 200)); addGrams(big.slice(a, b < 0 ? big.length : b)) }
for (const t of held.joined.split('\u0001')) addGrams(norm(t).trim())
const e2e = ['measure.jsonl', 'dev.jsonl'].flatMap(f => readFileSync(join(RUNS, '2026-12-05-qa-formaliser', f), 'utf8').split('\n').filter(Boolean).map(l => norm(JSON.parse(l).text)))
const released = releasedBy(norm)   // released texts (lib/dataset-paths.mjs releasedTexts: the old eval rows moved to training on 2026-12-08) are not excluded
function evaluation(t) {
  if (released(t)) return false
  const s = squash(t), n = norm(t), long = wordsOf(t).length >= 5
  if (held.all.has(s) || whole.has(n) || e2e.includes(n)) return true
  return long && (e2e.some(x => x.includes(n)) || (maybeInside(n) && (held.joined.includes(s) || bigs.some(big => big.includes(n)))))
}
const rowTexts = new Set()
for (const f of walk(process.env.SEGMENTS ?? join(data, 'syntax/train/general/real-segments')).filter(f => f.endsWith('.csv'))) for (const r of readCsv(readFileSync(f, 'utf8')).slice(1)) if (r[0]) rowTexts.add(squash(r[0]))

const stats = {input: 0, kept: 0, dropped: {}, repeatsWithOtherCircuit: 0, bySource: {}, byAcceptedBy: {}, byKind: {}, words: {}}
const drop = why => { stats.dropped[why] = (stats.dropped[why] ?? 0) + 1 }
const seen = new Map(), srcEval = new Map(), kept = []
for (const file of inputs) for (const line of readFileSync(file, 'utf8').split('\n')) {
  if (!line) continue
  const p = JSON.parse(line); stats.input++
  const s = squash(p.text)
  if (seen.has(s)) { if (seen.get(s) !== p.sop) stats.repeatsWithOtherCircuit++; drop('repeated piece text'); continue }
  seen.set(s, p.sop)
  if (!srcEval.has(p.source_text)) srcEval.set(p.source_text, evaluation(p.source_text))
  if (srcEval.get(p.source_text)) { drop('source row is an evaluation text'); continue }
  if (evaluation(p.text)) { drop('evaluation text'); continue }
  if (rowTexts.has(s)) { drop('already a real-segment row'); continue }
  kept.push(p)
}
if (existsSync(out)) for (const f of readdirSync(out)) if (f !== 'README.md') rmSync(join(out, f), {recursive: true})
mkdirSync(out, {recursive: true})
const header = ['text', 'sop', 'source', 'accepted_by', 'written_by', 'piece_kind', 'source_text']
const bySource = new Map()
for (const p of kept) { const src = p.file.split('/')[0]; if (!bySource.has(src)) bySource.set(src, []); bySource.get(src).push(p) }
for (const [src, list] of bySource) {
  mkdirSync(join(out, src), {recursive: true})
  for (let i = 0; i * 200 < list.length; i++) writeFileSync(join(out, src, String(i + 1).padStart(4, '0') + '.csv'),
    writeCsv(header, list.slice(i * 200, i * 200 + 200).map(p => [p.text, p.sop, p.source, p.accepted_by, 'derived-from-gold', p.kind, p.source_text])))
  stats.bySource[src] = list.length
}
for (const p of kept) {
  stats.byAcceptedBy[p.accepted_by] = (stats.byAcceptedBy[p.accepted_by] ?? 0) + 1
  stats.byKind[p.kind] = (stats.byKind[p.kind] ?? 0) + 1
  const n = wordsOf(p.text).length, b = n <= 5 ? '1-5' : n <= 10 ? '6-10' : n <= 20 ? '11-20' : n <= 40 ? '21-40' : '41+'
  stats.words[b] = (stats.words[b] ?? 0) + 1
}
stats.kept = kept.length
console.log(JSON.stringify(stats, null, 1))

import {LOCAL_DATA, RUNS} from '../../lib/local-paths.mjs'