// Candidate features of decoded pools (decode.mjs output on stdin) -> one line per text on stdout:
// {set, id, n, text, gold?, candidates: [{core, sop, greedy, margin, cosine, wires, clauses, coordinations, relations,
//  fragments, parts, published}], seg: {words, gaps, labels: [per candidate the syntacticSegmenter labels or null]}}
// margin = candidate log probability minus the best one of the text; parts = connected groups of wires (wires joined
// by any reference, relations included: more than 1 = pieces left untied to each other); published = position among the historical readings 1-3 (or null).
// gold (dev records only): the core of the record's moves, so a candidate is right when its core is the gold core.
import {createInterface} from 'node:readline'
import {readingIndices, circuitOf, shapeOf} from '../../strategies/brainvss/readings.mjs'
import {normalForm} from '../../tests/benchmark/syntax/lib.mjs'
import {wordLabels} from '../../strategies/syntactic-segmenter/labels.mjs'
import {readerInput, coreOf} from '../../lib/syntax.mjs'
import {readFileSync} from 'node:fs'

if (import.meta.url === `file://${process.argv[1]}`) {
  // node features.mjs [official reader files, comma list]: marks firstMatchesOfficial (the pool's first candidate has
  // the core of the official circuit; false when the library read the text by another path)
  const official = new Map()
  for (const f of (process.argv[2] ?? '').split(',').filter(Boolean)) for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) { const o = JSON.parse(l); official.set(o.text, o.sop) }
  for await (const line of createInterface({input: process.stdin})) {
    const r = JSON.parse(line)
    const pool = r.candidates.map(c => ({...c}))
    const best = Math.max(...pool.map(c => c.logp))
    const published = pool.length ? readingIndices(pool, 0) : []
    const gold = r.moves ? normalForm(r.text, circuitOf(r.text, r.moves).sop)?.core : undefined
    const candidates = pool.map((c, i) => ({core: c.core, sop: c.sop, greedy: Number(c.greedy), margin: c.logp - best,
      cosine: r.cosines[i] ?? 1, ...shapeOf(c.sop), published: published.includes(i) ? published.indexOf(i) + 1 : null,
      ...(gold !== undefined ? {right: c.core === gold} : {})}))
    const inp = readerInput(r.text)
    const labels = pool.map(c => { try { const L = wordLabels(r.text, c.sop); return L && {tags: L.tags, starts: L.starts, np: L.np, slot: L.slot, tf: L.tf, tt: L.tt} } catch { return null } })
    const first = pool[0] && official.has(r.text) ? coreOf(r.text, pool[0].sop) === (official.get(r.text) && coreOf(r.text, official.get(r.text))) : undefined
    console.log(JSON.stringify({set: r.set ?? 'official', id: r.id, n: r.n, text: r.text, gold, retried: r.retried, error: r.error, firstMatchesOfficial: first,
      candidates, seg: {words: inp.words, gaps: inp.gaps.map(g => g.slice(0, 3)), labels}}))
  }
}
