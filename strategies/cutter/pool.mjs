// Builds the text pool for the cutter's training data: long segments (21+ words, and a share of 11-20) of real user
// turns from webmeet-dataset syntax/train/general/real-segments (WildChat, oasst2, GSM8K training texts).
// Excluded by text (normalised substring match): every text of the official benchmarks ($SOP_NLU_RUNS/*official*),
// webmeet-dataset nlu/, and the qa-formaliser end-to-end rows (docs/results/2026-12-05-qa-formaliser measure/dev).
//   node strategies/cutter/pool.mjs <out.jsonl> [--long=2200] [--mid=500] [--seed=1] [--skip=<earlier pool.jsonl>] [--prefix=t]
// Writes {id, text, words, bucket, source, source_id, turn, licence, row} per text; split is decided later by source_id.
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {heldOutPlaces, releasedBy} from '../../lib/dataset-paths.mjs'   // every eval folder of the dataset and the held-out run folders (SOP_NLU_RUNS)

const nlu = join(import.meta.dirname, '../..'), data = join(nlu, '../webmeet-dataset')
const args = process.argv.slice(2), opt = (n, d) => +(args.find(a => a.startsWith(`--${n}=`))?.split('=')[1] ?? d)
const out = args.find(a => !a.startsWith('--')), sopt = n => args.find(a => a.startsWith(`--${n}=`))?.split('=')[1]
const skip = new Set(sopt('skip') ? readFileSync(sopt('skip'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).text) : [])
const norm = s => ' ' + s.toLowerCase().replace(/\\n|\\t/gu, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '

// ---- the excluded texts: one normalised string per held-out file ----
function files(dir) { const outF = []; for (const f of readdirSync(dir)) { const p = join(dir, f), s = statSync(p); if (s.isDirectory()) outF.push(...files(p)); else outF.push(p) } return outF }
const excludedDirs = heldOutPlaces().dirs
const bigs = []
for (const d of excludedDirs) for (const f of files(d)) {
  if (!/\.(json|jsonl|csv|gz|md|txt|tsv)$/u.test(f)) continue
  let c = readFileSync(f); if (f.endsWith('.gz')) { try { c = gunzipSync(c) } catch { continue } }
  bigs.push(norm(c.toString('utf8').replace(/\\"/gu, '"').replace(/""/gu, '"')))
}
const e2e = ['measure.jsonl', 'dev.jsonl'].flatMap(f => readFileSync(join(RUNS, '2026-12-05-qa-formaliser', f), 'utf8').split('\n').filter(Boolean).map(l => norm(JSON.parse(l).text)))
const released = releasedBy(norm)   // released texts (lib/dataset-paths.mjs releasedTexts: the old eval rows moved to training on 2026-12-08) are not excluded
const excluded = t => { if (released(t)) return false; const n = norm(t); return bigs.some(big => big.includes(n)) || e2e.some(x => x.includes(n) || n.includes(x)) }

// ---- the candidates ----
const seg = join(data, 'syntax/train/general/real-segments')
const src = new Map(readFileSync(join(seg, 'sources.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => { const o = JSON.parse(l); return [o.row, o] }))
const cands = [], seen = new Set()
for (const s of ['wildchat', 'oasst2', 'gsm8k']) for (const f of readdirSync(join(seg, s)).sort()) {
  const rows = readCsv(readFileSync(join(seg, s, f), 'utf8')).slice(1)
  rows.forEach((r, i) => {
    const text = (r[0] ?? '').trim(), n = wordsOf(text).length
    if (n < 11 || seen.has(text) || skip.has(text)) return
    seen.add(text)
    const m = src.get(`${s}/${f}#${i + 1}`)
    if (!m || m.sha256 === undefined) return
    cands.push({text, words: n, bucket: n <= 20 ? '11-20' : n <= 40 ? '21-40' : '41+', source: s, source_id: `${s}:${m.source_id}`, turn: m.turn, licence: m.licence, row: m.row})
  })
}
// deterministic shuffle
let seed = opt('seed', 1); const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]] }
const take = (pred, k) => { const got = []; let dropped = 0; for (const c of cands) { if (got.length >= k) break; if (!pred(c)) continue; if (excluded(c.text)) { dropped++; continue } got.push(c) } return [got, dropped] }
const [long, d1] = take(c => c.words > 20 && c.words <= 150, opt('long', 2200))
const [mid, d2] = take(c => c.bucket === '11-20', opt('mid', 500))
const all = [...long, ...mid].map((c, i) => ({id: `${sopt('prefix') ?? 't'}${i + 1}`, ...c}))
writeFileSync(out, all.map(r => JSON.stringify(r)).join('\n') + '\n')
const count = k => all.filter(r => r.bucket === k).length
console.log(`candidates ${cands.length}; taken ${all.length} (11-20 ${count('11-20')}, 21-40 ${count('21-40')}, 41+ ${count('41+')}); excluded by text ${d1 + d2}; sources ${['wildchat', 'oasst2', 'gsm8k'].map(s => s + ' ' + all.filter(r => r.source === s).length).join(', ')}; turns ${new Set(all.map(r => r.source_id)).size}`)

import {RUNS} from '../../lib/local-paths.mjs'