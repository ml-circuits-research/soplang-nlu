// A pool of SHORT texts (1-20 words) for the cutter's iteration 2: variety and vocabulary, so the model also handles
// short inputs (mostly one piece). Drawn from the training messages of webmeet-dataset syntactic/ (the corpus brainVSS
// v11 was built from: WebMeet tabs and the general training folders, real-segments included), never from nlu/,
// general/long-texts, real-turns-pending, the official benchmarks or the qa-formaliser measure/dev rows (checked by
// normalised text, as in pool.mjs), and never a text already in an earlier pool.
//   node strategies/cutter/short-pool.mjs <out.jsonl> [--n=30000] [--seed=3] [--skip=a.jsonl,b.jsonl] [--prefix=s]
// Rows: {id, text, words, bucket, source: <folder>, source_id: <folder/file> (the split group), row, licence: null}
// (the licence of each folder is in its SOURCE.md / README.md).
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs'
import {join, relative} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {heldOutPlaces, releasedNorms} from '../../lib/dataset-paths.mjs'   // every eval folder of the dataset and the held-out run folders (SOP_NLU_RUNS)

const nlu = join(import.meta.dirname, '../..'), data = join(nlu, '../webmeet-dataset'), syn = join(data, 'syntax/train')
const args = process.argv.slice(2), sopt = n => args.find(a => a.startsWith(`--${n}=`))?.split('=')[1]
const out = args.find(a => !a.startsWith('--')), N = +(sopt('n') ?? 30000)
const norm = s => ' ' + s.toLowerCase().replace(/\\n|\\t/gu, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '
function files(dir) { const o = []; for (const f of readdirSync(dir)) { const p = join(dir, f), s = statSync(p); if (s.isDirectory()) o.push(...files(p)); else o.push(p) } return o }

// excluded texts: a set of normalised whole texts (short texts are matched whole, not as substrings)
const excluded = new Set()
const addAll = content => { for (const m of content.matchAll(/"((?:[^"\\]|\\.)*)"/gu)) excluded.add(norm(m[1])); for (const line of content.split('\n')) { excluded.add(norm(line)); excluded.add(norm(line.split(',').slice(1).join(','))) } }
for (const d of heldOutPlaces().dirs)
  for (const f of files(d)) { if (!/\.(json|jsonl|csv|gz|tsv)$/u.test(f)) continue; let c = readFileSync(f); if (f.endsWith('.gz')) { try { c = gunzipSync(c) } catch { continue } } addAll(c.toString('utf8')); for (const row of readCsv(c.toString('utf8'))) excluded.add(norm(row[1] ?? '')), excluded.add(norm(row[0] ?? '')) }
for (const f of ['measure.jsonl', 'dev.jsonl']) for (const l of readFileSync(join(RUNS, '2026-12-05-qa-formaliser', f), 'utf8').split('\n').filter(Boolean)) excluded.add(norm(JSON.parse(l).text))
for (const n of releasedNorms(norm)) excluded.delete(n)   // released texts (lib/dataset-paths.mjs releasedTexts: the old eval rows moved to training on 2026-12-08) are not excluded
const skip = new Set((sopt('skip') ?? '').split(',').filter(Boolean).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => norm(JSON.parse(l).text))))

const all = files(syn).filter(f => f.endsWith('.csv') && !/\/(long-texts|real-turns-pending)\//u.test(f))
let seed = +(sopt('seed') ?? 3); const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const cands = []
for (const f of all) {
  const rows = readCsv(readFileSync(f, 'utf8')).slice(1)
  rows.forEach((r, i) => { const text = (r[0] ?? '').trim(); if (text && rnd() < 0.1) cands.push({f, i, text}) })
}
for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]] }
const got = [], seen = new Set(); let dropped = 0
for (const c of cands) {
  if (got.length >= N) break
  const n = wordsOf(c.text).length, k = norm(c.text)
  if (n < 1 || n > 20 || seen.has(k) || skip.has(k)) continue
  if (excluded.has(k)) { dropped++; continue }
  seen.add(k)
  const rel = relative(syn, c.f), folder = rel.split('/').slice(0, rel.startsWith('general/') ? 2 : 1).join('/')
  got.push({id: `${sopt('prefix') ?? 's'}${got.length + 1}`, text: c.text, words: n, bucket: n <= 10 ? '1-10' : '11-20', source: folder, source_id: `syntactic:${rel}`, row: `${rel}#${c.i + 1}`, licence: null})
}
writeFileSync(out, got.map(r => JSON.stringify(r)).join('\n') + '\n')
const by = {}; for (const r of got) by[r.source] = (by[r.source] ?? 0) + 1
console.log(`short pool: ${got.length} texts (1-10 ${got.filter(r => r.bucket === '1-10').length}, 11-20 ${got.filter(r => r.bucket === '11-20').length}); excluded by text ${dropped}; by folder ${JSON.stringify(by)}`)

import {RUNS} from '../../lib/local-paths.mjs'