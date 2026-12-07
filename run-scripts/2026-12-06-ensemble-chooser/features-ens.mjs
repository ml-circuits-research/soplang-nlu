// Ensemble candidate features (strategies/brainvss/ensemble.mjs) for augment.mjs lines on stdin -> one line per text:
// {set, id, n, text, gold?, rvssError, candidates: [{core, sop, outside, compete, right?, ...features}],
//  seg: {words, gaps, labels}} for segscore.py (../2026-12-06-reranker), which adds segTag ... segTie per candidate.
// A line without rVSS readings (augmentError) keeps brainVSS's pool alone.
//   node features-ens.mjs [official reader files, comma list] < aug.jsonl > features.jsonl
// With official reader files, firstMatchesOfficial says whether the pool's first candidate is the official circuit.
import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import {circuitOf} from '../../strategies/brainvss/readings.mjs'
import {ensembleCandidates} from '../../strategies/brainvss/ensemble.mjs'
import {normalForm} from '../../tests/benchmark/syntax/lib.mjs'
import {wordLabels} from '../../strategies/syntactic-segmenter/labels.mjs'
import {readerInput, coreOf} from '../../lib/syntax.mjs'

const official = new Map()
for (const f of (process.argv[2] ?? '').split(',').filter(Boolean)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) { const o = JSON.parse(l); official.set(o.text, o.sop) }
for await (const line of createInterface({input: process.stdin})) {
  if (!line) continue
  const r = JSON.parse(line)
  const pool = r.candidates ?? []
  const {candidates, features, compete} = ensembleCandidates(pool, r.cosines ?? [], r.rvss ?? [], 3)
  const gold = r.moves ? normalForm(r.text, circuitOf(r.text, r.moves).sop)?.core : undefined
  const out = candidates.map((c, i) => ({...c, ...features[i], compete: compete[i], ...(gold !== undefined ? {right: c.core === gold} : {})}))
  const inp = readerInput(r.text)
  const labels = candidates.map(c => { try { const L = wordLabels(r.text, c.sop); return L && {tags: L.tags, starts: L.starts, np: L.np, slot: L.slot, tf: L.tf, tt: L.tt} } catch { return null } })
  const first = pool[0] && official.has(r.text) ? coreOf(r.text, pool[0].sop) === (official.get(r.text) && coreOf(r.text, official.get(r.text))) : undefined
  console.log(JSON.stringify({set: r.set ?? 'official', id: r.id, n: r.n, text: r.text, gold, error: r.error, rvssError: r.rvssError ?? r.augmentError ?? null,
    firstMatchesOfficial: first, candidates: out, seg: {words: inp.words, gaps: inp.gaps.map(g => g.slice(0, 3)), labels}}))
}
