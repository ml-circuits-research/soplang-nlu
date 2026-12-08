// The fresh evaluation pool of the semantic-goal layer (owner request 2026-12-08): about 3,000 real user turns that never
// reached any of our data, in webmeet-dataset/semantic-goal/eval/fresh/<source>/ (evaluation only: the path has a folder
// named eval, so every training script refuses or skips it, lib/dataset-paths.mjs). The official benchmark draws from it
// (run-official.mjs, --pool fresh, the default).
//
// Steps before this script (webmeet-dataset tools/fresh-eval/, README.md there):
//   1. extract.py: one user turn per conversation (and its earlier user turns as context) from the new downloads
//      -> <work>/candidates.jsonl
//   2. neardup.py against ALL our data (every layer of the dataset with eval, verdicts, legacy; the raw downloads; the
//      WildChat-1M shards; the qa-pipeline downloads; the brainVSS, segmenter and other training texts of local-data;
//      the run folders) -> <work>/cand-hits.jsonl
// This script:
//   - leaves out a candidate whose input is the same text (normalised) as, or a near-duplicate (word 3-gram Jaccard
//     >= 0.6) of, any text of our data, or half or more of whose sentences (5 words or more) are found in our data;
//   - leaves out a text with a credential or contact details (sample.mjs unsafe), and a text that is not prose
//     (tests/benchmark/syntax/official/prose-filter.mjs: code, tables, markup, another script; input or any context message);
//   - leaves out a text that does not read as English (fewer than 15% of its words, or none of a text under 4 words, are
//     English function words: the list FUNCTION below; WildChat marks the language per conversation, and some
//     "English" turns are romanised Hindi or Urdu), and a pasted transcript (a line that starts with "User:",
//     "Assistant:", "System:", "Human:" or "AI:");
//   - leaves out near-duplicates inside the pool (the same test, in a seeded order);
//   - draws per source and kind of row (context / long: 100 words or more / short) by the quotas below, in a seeded
//     SHA-256 order of the source ids;
//   - writes eval/fresh/<source>/NNNN.csv (100 rows a file; origin fresh-1) and eval/fresh/build.json (the counts).
//   node tests/benchmark/semantic-goal/fresh-pool.mjs <work dir> [--force]
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {writeCsv} from '../syntax/lib.mjs'
import {unsafe, wordCount} from './sample.mjs'
import {proseCheck} from '../syntax/official/prose-filter.mjs'
import {messagesOf} from '../../../lib/goal-session.mjs'
import {SG_EVAL} from '../../../lib/dataset-paths.mjs'

export const FRESH = join(SG_EVAL, 'fresh')
const SALT = 'fresh-eval-1'
// rows per source and kind (filled from `short` of the same source when a kind runs out)
const QUOTA = {
  'wildchat-4.8m': {context: 250, long: 450, short: 700},
  'arena-140k': {context: 150, long: 200, short: 550},
  'hh-rlhf-test': {context: 300, long: 30, short: 370},
}
const HEADER = ['context', 'input', 'source_id', 'origin', 'converted', 'typed', 'typed_note', 'accepted_goals']

const work = process.argv[2], force = process.argv.includes('--force')
if (!work) { console.error('usage: fresh-pool.mjs <work dir> [--force]'); process.exit(2) }
if (existsSync(join(FRESH, 'build.json')) && !force) { console.error(`${FRESH} exists (it may hold published goals); --force writes it again`); process.exit(1) }

// English function words (pronouns, determiners, prepositions, auxiliaries, conjunctions): no content word
const FUNCTION = new Set(`a an the this that these those i me my you your he him his she her it its we us our they them their
what which who whom whose when where why how is are was were be been being am do does did have has had can could will would
shall should may might must of in on at to for from with by about into over under after before between through during
without within and or but if then so than as not no yes please there here all any some each every`.split(/\s+/u))
const englishLike = t => { const w = t.toLowerCase().match(/[a-z']+/gu) ?? [], f = w.filter(x => FUNCTION.has(x)).length; return w.length < 4 ? f > 0 : f / w.length >= 0.15 }
const transcript = t => /^\s*(user|assistant|system|human|ai)\s*:/imu.test(t)
const jsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const sha = s => createHash('sha256').update(s).digest('hex')
const norm = s => s.normalize('NFKC').toLowerCase().replace(/[\W_]+/gu, ' ').trim()
const shingles = n => { const w = n.split(' '); const s = new Set(); for (let i = 0; i + 2 < w.length; i++) s.add(w.slice(i, i + 3).join(' ')); return s }

const cands = jsonl(join(work, 'candidates.jsonl')), hits = new Map(jsonl(join(work, 'cand-hits.jsonl')).map(h => [h.id, h]))
const left = {ourData: 0, ourDataExact: 0, ourDataNear: 0, ourDataSentences: 0, unsafe: 0, notProse: 0, notEnglish: 0, transcript: 0, poolDuplicate: 0}
const ok = []
for (const c of cands) {
  const h = hits.get(c.id)
  if (h) {
    const found = Math.max(0, ...Object.values(h.pieces ?? {}))
    const why = h.exact.length ? 'ourDataExact' : Object.keys(h.near).length ? 'ourDataNear' : h.ownPieces && found / h.ownPieces >= 0.5 ? 'ourDataSentences' : null
    if (why) { left.ourData++; left[why]++; continue }
  }
  if (unsafe(c.input) || (c.context && unsafe(c.context))) { left.unsafe++; continue }
  const messages = [c.input, ...messagesOf(c.context).map(m => m.text)]
  if (!messages.every(t => proseCheck(t).prose)) { left.notProse++; continue }
  if (!messages.every(englishLike)) { left.notEnglish++; continue }
  if (messages.some(transcript)) { left.transcript++; continue }
  ok.push({...c, kind: c.context ? 'context' : c.words >= 100 ? 'long' : 'short', order: sha(SALT + '\0' + c.source + '\0' + c.source_id)})
}
ok.sort((a, b) => a.order < b.order ? -1 : 1)
// near-duplicates inside the pool: the first in the seeded order is kept
const kept = [], exact = new Set(), index = new Map()
for (const c of ok) {
  const n = norm(c.input), s = shingles(n)
  if (exact.has(n)) { left.poolDuplicate++; continue }
  const shared = new Map()
  for (const g of s) for (const i of index.get(g) ?? []) shared.set(i, (shared.get(i) ?? 0) + 1)
  let dup = false
  for (const [i, k] of shared) { const t = kept[i].s; if (k / (t.size + s.size - k) >= 0.6) { dup = true; break } }
  if (dup) { left.poolDuplicate++; continue }
  exact.add(n); kept.push({c, s})
  for (const g of s) { if (!index.has(g)) index.set(g, []); index.get(g).push(kept.length - 1) }
}
// the draw by quotas
const chosen = [], available = {}
for (const [source, q] of Object.entries(QUOTA)) {
  const mine = kept.map(k => k.c).filter(c => c.source === source)
  available[source] = mine.reduce((o, c) => (o[c.kind] = (o[c.kind] ?? 0) + 1, o), {})
  let spare = 0
  for (const kind of ['context', 'long', 'short']) {
    const want = q[kind] + (kind === 'short' ? spare : 0), got = mine.filter(c => c.kind === kind).slice(0, want)
    chosen.push(...got)
    if (kind !== 'short') spare += want - got.length
  }
}
// write
const count = (rows, f) => rows.reduce((o, r) => (o[f(r)] = (o[f(r)] ?? 0) + 1, o), {})
for (const source of Object.keys(QUOTA)) {
  const rows = chosen.filter(c => c.source === source), dir = join(FRESH, source)
  mkdirSync(dir, {recursive: true})
  for (let i = 0; i * 100 < rows.length; i++) {
    const part = rows.slice(i * 100, i * 100 + 100).map(c => [c.context, c.input, c.source_id, 'fresh-1', '', '', '', ''])
    writeFileSync(join(dir, String(i + 1).padStart(4, '0') + '.csv'), writeCsv(HEADER, part, '\n'))
  }
}
const build = {built: new Date().toISOString().slice(0, 10), salt: SALT, candidates: cands.length, leftOut: left, afterFilters: kept.length,
  available, quota: QUOTA, rows: chosen.length, bySource: count(chosen, c => c.source), byKind: count(chosen, c => c.kind),
  bySourceKind: count(chosen, c => `${c.source} ${c.kind}`), words: {median: chosen.map(c => c.words).sort((a, b) => a - b)[chosen.length >> 1], max: Math.max(...chosen.map(c => c.words))}}
writeFileSync(join(FRESH, 'build.json'), JSON.stringify(build, null, 1) + '\n')
console.log(JSON.stringify(build, null, 1))
