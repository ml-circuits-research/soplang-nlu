// Builds the circuit-derived cut data for the tiny cutter (cut-from-circuit.mjs): no model, no style. Not stored in
// webmeet-dataset (the cut is computed from the sop column by code); written under $SOP_NLU_LOCAL_DATA (git-ignored).
//   node --max-old-space-size=16000 strategies/cutter/build-from-circuits.mjs [--out=$SOP_NLU_LOCAL_DATA/cutter/from-circuits/data] [--long=140000] [--short=60000] [--seed=7]
// Sources (webmeet-dataset syntactic/):
// - every judged row of general/real-segments/ (wildchat, oasst2, gsm8k, qa-pipeline); not real-segments-pieces
//   (derived from these), not long-texts or real-turns-pending;
// - a random sample of the other training messages of syntactic/: --long rows of 11+ words and --short rows of 1-10
//   words (a message of 6-10 words is twice as likely to be drawn as one of 1-5); most short messages are one piece.
// Every evaluation text is excluded by normalised text (eval-texts.mjs). Duplicate texts are kept once.
// Split by source turn (splitOf of build-dataset.mjs: the same hash as rephrasing/): real segments by their turn id,
// other messages by their file.
// Rows: the rephrasing format (cut-from-circuit.mjs rowOf), plus `round_trip` (the joined piece circuits give back the
// whole circuit's core) and `merges` (the fallback merges used). Writes train/dev/test.jsonl and stats.json.
import {readFileSync, writeFileSync, readdirSync, statSync, mkdirSync} from 'node:fs'
import {join, relative} from 'node:path'
import {execSync} from 'node:child_process'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {cutFromCircuit, roundTrip, rowOf} from './cut-from-circuit.mjs'
import {loadEvalTexts, norm} from './eval-texts.mjs'
import {splitOf} from './build-dataset.mjs'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

const nlu = join(import.meta.dirname, '../..'), data = join(nlu, '../webmeet-dataset'), syn = join(data, 'syntax/train')
const args = process.argv.slice(2), opt = (n, d) => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d
const out = opt('out', join(LOCAL_DATA, 'cutter/from-circuits/data')), LONG = +opt('long', 140000), SHORT = +opt('short', 60000)
let seed = +opt('seed', 7); const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const files = dir => readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p] })
const bucketOf = n => n <= 10 ? '1-10' : n <= 20 ? '11-20' : n <= 40 ? '21-40' : '41+'

const ev = loadEvalTexts()
const stats = {commits: {}, eval_strings: ev.strings, candidates: {}, excluded: {}, duplicates: 0, invalid: 0, rows: {}, round_trip: {}, merges: {}, pieces_per_text: {}, kinds: {}, joints: 0, split: {}}
for (const [k, d] of [['soplang-nlu', nlu], ['webmeet-dataset', data]]) stats.commits[k] = execSync('git rev-parse --short HEAD', {cwd: d}).toString().trim()
const seen = new Set(), rows = []

let done = 0
const started = Date.now()
function take(r, sop, group) {
  stats.candidates[group] = (stats.candidates[group] ?? 0) + 1
  if (++done % 20000 === 0) console.error(`${done} candidates, ${rows.length} rows, ${((Date.now() - started) / 1000).toFixed(0)} s`)
  const k = norm(r.text)
  if (seen.has(k)) { stats.duplicates++; return }
  seen.add(k)
  const why = ev.excluded(r.text)
  if (why) { stats.excluded[why] = (stats.excluded[why] ?? 0) + 1; return }
  const cut = cutFromCircuit(r.text, sop)
  if (!cut) { stats.invalid++; return }
  const rt = roundTrip(r.text, sop, cut)
  const row = {...rowOf(r, cut), round_trip: rt.exact, merges: cut.merges}
  rows.push({row, group})
}

// ---- real segments ----
const seg = join(syn, 'general/real-segments')
const src = new Map()
for (const f of [join(seg, 'sources.jsonl'), join(seg, 'qa-pipeline/sources.jsonl')]) for (const l of readFileSync(f, 'utf8').split('\n')) if (l.trim()) { const o = JSON.parse(l); src.set(o.row, o) }
for (const folder of ['wildchat', 'oasst2', 'gsm8k', 'qa-pipeline']) for (const f of readdirSync(join(seg, folder)).filter(x => x.endsWith('.csv')).sort()) {
  const [h, ...cells] = readCsv(readFileSync(join(seg, folder, f), 'utf8')), col = n => h.indexOf(n)
  cells.forEach((c, i) => {
    const text = (c[col('text')] ?? '').trim(), sop = c[col('sop')]
    if (!text || !sop || !c[col('accepted_by')]) return
    const key = `${folder}/${f}#${i + 1}`, m = src.get(key)
    const source = folder === 'qa-pipeline' ? m?.source ?? 'qa-pipeline' : folder
    take({id: `g${rows.length + 1}`, text: c[col('text')], source, source_id: m ? `${source}:${m.source_id}` : `syntactic:general/real-segments/${folder}/${f}`, turn: m?.turn ?? null,
      segment_row: `general/real-segments/${key}`, licence: m?.licence ?? null, bucket: bucketOf(wordsOf(text).length)}, sop, 'real-segments')
  })
}

// ---- other training messages ----
const cands = []
for (const f of files(syn).filter(x => x.endsWith('.csv') && !/\/general\/(real-segments|real-segments-pieces|long-texts|real-turns-pending)\//u.test(x))) {
  const [h, ...cells] = readCsv(readFileSync(f, 'utf8')), col = n => h.indexOf(n)
  if (col('text') < 0 || col('sop') < 0) continue
  const rel = relative(syn, f), folder = rel.split('/').slice(0, rel.startsWith('general/') ? 2 : 1).join('/')
  cells.forEach((c, i) => {
    const text = c[col('text')], sop = c[col('sop')]
    if (!text?.trim() || !sop || (col('accepted_by') >= 0 && !c[col('accepted_by')])) return
    const n = wordsOf(text).length
    cands.push({text, sop, n, r: rnd(), meta: {source: folder, source_id: `syntactic:${rel}`, segment_row: `${rel}#${i + 1}`, bucket: bucketOf(n)}})
  })
}
stats.candidates['other messages (all)'] = cands.length
console.error(`other messages: ${cands.length}, of 11+ words ${cands.filter(c => c.n > 10).length}`)
// every message of 11+ words; then 6-10 words before 1-5 words, weighted 2:1, in random order
const long = cands.filter(c => c.n > 10).sort((a, b) => a.r - b.r), short = cands.filter(c => c.n <= 10).sort((a, b) => a.r / (a.n > 5 ? 2 : 1) - b.r / (b.n > 5 ? 2 : 1))
let before = rows.length
for (const c of long) { if (rows.length - before >= LONG) break; take({id: `m${rows.length + 1}`, text: c.text, ...c.meta}, c.sop, 'messages 11+ words') }
before = rows.length
for (const c of short) { if (rows.length - before >= SHORT) break; take({id: `m${rows.length + 1}`, text: c.text, ...c.meta}, c.sop, 'messages 1-10 words') }

// ---- split, stats, write ----
const split = {train: [], dev: [], test: []}
for (const {row, group} of rows) {
  const s = splitOf(row.source_id); split[s].push(row)
  const g = stats.rows[group] ??= {rows: 0, round_trip: 0}; g.rows++; g.round_trip += row.round_trip ? 1 : 0
  stats.split[s] = (stats.split[s] ?? 0) + 1
  for (const [k, v] of Object.entries(row.merges)) stats.merges[k] = (stats.merges[k] ?? 0) + v
  const key = `${group} ${row.bucket}`, pp = stats.pieces_per_text[key] ??= {texts: 0, pieces: 0, one_piece: 0}
  pp.texts++; pp.pieces += row.pieces.length; pp.one_piece += row.pieces.length === 1 ? 1 : 0
  for (const p of row.pieces) stats.kinds[p.kind] = (stats.kinds[p.kind] ?? 0) + 1
  stats.joints += row.joints.length
}
const turns = k => new Set(split[k].map(r => r.source_id))
stats.turns_shared_between_splits = [...turns('train')].filter(t => turns('dev').has(t) || turns('test').has(t)).length + [...turns('dev')].filter(t => turns('test').has(t)).length
mkdirSync(out, {recursive: true})
for (const [k, rs] of Object.entries(split)) writeFileSync(join(out, `${k}.jsonl`), rs.map(o => JSON.stringify(o)).join('\n') + '\n')
writeFileSync(join(out, 'stats.json'), JSON.stringify(stats, null, 1) + '\n')
console.log(JSON.stringify(stats, null, 1))
