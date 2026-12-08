// Pretraining data for the tiny cutter's encoder: messages of webmeet-dataset syntactic/ (the training corpus of the
// readers) with a per-word syntax label taken from their circuit: the type of the wire that places the word and the
// key ("clause.verb", "nominal.head", "relation.marker", ...), and whether the word starts a new wire. It teaches the
// encoder words and syntax before it learns the cut from the few thousand cut texts.
// Excluded by normalised text: nlu/, the official benchmarks, the qa-formaliser measure/dev rows, general/long-texts,
// real-turns-pending, and every text of the cutter pools (so no test text is seen in pretraining).
//   node strategies/cutter/pretrain-data.mjs <out.jsonl> [--n=200000] [--seed=5] [--pools=a.jsonl,b.jsonl] [--eval-texts=1]
// --eval-texts=1: also leave out every text that eval-texts.mjs excludes (public prompts, benchmark folders, near
// duplicates); --pools takes any JSONL with a `text` field (the circuit-derived dev/test rows, for iteration 3).
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {wordsOf, validateSyntax, parseCircuit} from '../../lib/syntax.mjs'
import {loadEvalTexts} from './eval-texts.mjs'
import {heldOutPlaces, releasedNorms} from '../../lib/dataset-paths.mjs'   // every eval folder of the dataset and the held-out run folders (SOP_NLU_RUNS)

const nlu = join(import.meta.dirname, '../..'), data = join(nlu, '../webmeet-dataset'), syn = join(data, 'syntax/train')
const args = process.argv.slice(2), sopt = n => args.find(a => a.startsWith(`--${n}=`))?.split('=')[1]
const out = args.find(a => !a.startsWith('--')), N = +(sopt('n') ?? 200000)
const norm = s => ' ' + s.toLowerCase().replace(/\\n|\\t/gu, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '
function files(dir) { const o = []; for (const f of readdirSync(dir)) { const p = join(dir, f), s = statSync(p); if (s.isDirectory()) o.push(...files(p)); else o.push(p) } return o }
const excluded = new Set()
for (const d of heldOutPlaces().dirs)
  for (const f of files(d)) { if (!/\.(json|jsonl|csv|gz|tsv)$/u.test(f)) continue; let c = readFileSync(f); if (f.endsWith('.gz')) { try { c = gunzipSync(c) } catch { continue } } const t = c.toString('utf8'); for (const m of t.matchAll(/"((?:[^"\\]|\\.)*)"/gu)) excluded.add(norm(m[1])); for (const line of t.split('\n')) excluded.add(norm(line)); for (const row of readCsv(t)) { excluded.add(norm(row[0] ?? '')); excluded.add(norm(row[1] ?? '')) } }
for (const f of ['measure.jsonl', 'dev.jsonl']) for (const l of readFileSync(join(RUNS, '2026-12-05-qa-formaliser', f), 'utf8').split('\n').filter(Boolean)) excluded.add(norm(JSON.parse(l).text))
for (const n of releasedNorms(norm)) excluded.delete(n)   // released texts (lib/dataset-paths.mjs releasedTexts: the old eval rows moved to training on 2026-12-08) are not excluded
for (const f of (sopt('pools') ?? '').split(',').filter(Boolean)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) excluded.add(norm(JSON.parse(l).text))

const evalTexts = sopt('eval-texts') ? loadEvalTexts() : null
let seed = +(sopt('seed') ?? 5); const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const cands = []
for (const f of files(syn).filter(f => f.endsWith('.csv') && !/\/(long-texts|real-turns-pending)\//u.test(f))) {
  const rows = readCsv(readFileSync(f, 'utf8')); const head = rows[0] ?? []; const si = head.indexOf('sop')
  for (const r of rows.slice(1)) if (r[0] && r[si] && rnd() < 0.3) cands.push([r[0], r[si]])
}
for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]] }
const got = [], seen = new Set(), labels = new Map(); let bad = 0, dropped = 0
for (const [text, sop] of cands) {
  if (got.length >= N) break
  const k = norm(text); if (seen.has(k)) continue
  if (excluded.has(k) || evalTexts?.excluded(text)) { dropped++; continue }
  const w = wordsOf(text); if (!w.length || w.length > 120) continue
  let check; try { check = validateSyntax(text, sop) } catch { bad++; continue }
  if (!check.valid) { bad++; continue }
  const types = new Map(parseCircuit(sop).map(x => [x.id, x.type.replace('syntax.', '')]))
  const role = new Array(w.length).fill('none'), wire = new Array(w.length).fill(null)
  for (const p of check.placements) for (let i = p.first; i <= p.last; i++) { role[i] = `${types.get(p.wire)}.${p.key}`; wire[i] = p.wire + (i === p.first ? '' : '') }
  const start = wire.map((x, i) => (i === 0 || x !== wire[i - 1]) ? 1 : 0)
  seen.add(k); got.push({text, spans: w.map(v => [v.start, v.end]), roles: role, starts: start})
  for (const r of role) labels.set(r, (labels.get(r) ?? 0) + 1)
}
writeFileSync(out, got.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(`pretrain: ${got.length} messages; excluded by text ${dropped}; circuits not valid ${bad}; labels ${labels.size}: ${[...labels].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([l, c]) => `${l} ${c}`).join(', ')}`)

import {RUNS} from '../../lib/local-paths.mjs'