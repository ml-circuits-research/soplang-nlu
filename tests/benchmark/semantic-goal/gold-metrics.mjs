// Program-computed metrics of the semantic-goal layer on the fixed gold set (no LLM; 2026-12-08, review
// semantic-goal-agy-proposal.md 4.2). Runs in seconds and gives numbers comparable over time.
//   node tests/benchmark/semantic-goal/gold-metrics.mjs [--pred <file.jsonl>] [--gold <rows.csv>] [--json <out.json>] [--rows <out.jsonl>]
// Without --pred: the current rules (strategies/goal-rules, hints off) read the gold turns with the session, from the
// brainVSS syntax readings cached in $SOP_NLU_LOCAL_DATA/semantic-goal/gold/syntax/<model>/ (read once with
// run-baseline.mjs read; a new reader model needs that read again, minutes on the CPU).
// --pred: any system's circuits, one JSON line per turn {id | (context, input), goals: [sop]}.
// The gold: webmeet-dataset/semantic-goal/eval/gold/rows.form-2026-12-11.csv (the gold converted to the current form by
// gold-convert.mjs; rows.csv, the older form, with --gold): goal1 … goalN per turn (the main circuit of each gold
// goal) and `variants` (JSON {goalK: [other acceptable circuits]}). Query and task are both right for a request goal
// (settled case 18): every metric accepts either for the goal wire.
//
// Metrics (micro averages over the gold; each per kind of turn too: short, long, context):
//   segmentation     gold and predicted goals matched one to one by head word of the goal wire + act family; P/R/F1;
//                    missing, spurious, merged (an unmatched gold goal whose head word is inside a predicted goal),
//                    split (a spurious goal whose head word is inside a gold goal)
//   act type         on matched goals: the goal wire's type is that of the gold or a variant
//   frame roles      triples (head word, role, value head) of the goals' own wires (links left out), on matched goals,
//                    against the best variant; P/R/F1. Also the Smatch-style overlap F1 (overlap.mjs, 2026-12-04) of
//                    each matched goal against the gold's main circuit, unmatched goals counted in full
//   linking roles    gold triples whose value word comes right after a linking word of the input ("in", "for", "with",
//                    …; up to two words between): share the prediction gives the same role
//   nuances          (head word, key, value) for polarity, degree, focus, certainty, modality, quantity: P/R per key
//   references       gold slots filled by a thing to be found (a query wire: an antecedent or an unresolved thing):
//                    share where the predicted filler of the same head word and role has the same head (or the same
//                    criteria); "across" = the subset whose head word is not in the input (taken from the context, or
//                    unresolved)
//   inferred         predicted values marked inferred: share also in the gold (precision); inferred marks on values
//                    the gold has as said; recall of the gold's inferred values
//   links            given/depends: the sets of head words of the linked goals equal (matched goals)
//   exact            a matched goal whose goalCore equals the gold or a variant (any request type); share of gold
//                    goals, and turns whose every gold goal is matched exactly with nothing spurious
// Added 2026-12-11 (evaluation audit M2/M4), because the measures on matched pairs do not see what was left out:
//   act type, frame roles, references "of all gold": the unmatched gold goals counted (as wrong, with their triples
//                    and references in the denominators); spurious predicted goals count in frame precision
//   references identity  the filler must also be the same entity: the same head AND the same name words (a gold author
//                    named Alice and a predicted author named Bob share the head "author" but are not the same)
//   whole message    content words of the input that some predicted goal holds (validateGoals), beside the same share
//                    for the gold goals (the ceiling the labels reach)
//   complete turns   turns whose every gold goal is matched with nothing spurious (segmentation), and also with the
//                    right types; turnsAllExact above is the strict form
import {spawnSync} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {goalCore, isLinkingWord, parseGoalCircuit, ROLE_KEYS, validateGoals} from '../../../lib/semantic-goal.mjs'
import {overlap} from './overlap.mjs'
import {CURRENT_GOLD, goldRows} from './gold-set.mjs'
import {rulesOnGold} from './gold-rules-read.mjs'
import {rowKey} from './sample.mjs'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]

export const FAMILY = {query: 'request', task: 'request', suggestion: 'request', constraint: 'request',
  info: 'statement', profile: 'statement', preference: 'statement', desire: 'statement', intention: 'statement', opinion: 'statement', commitment: 'statement', declaration: 'statement',
  answer: 'backward', correction: 'backward', agreement: 'backward', disagreement: 'backward', acknowledgement: 'backward',
  topic: 'social', expressive: 'social', attachment: 'attachment'}
const NUANCES = ['polarity', 'degree', 'focus', 'certainty', 'modality', 'quantity']
const FRAME_KEYS = new Set([...ROLE_KEYS, 'property', 'speaker', 'unit', 'rate', 'either', 'most', 'more', 'less', 'least'])
const LINKS = new Set(['given', 'depends'])
const kindOf = t => t.replace(/^semantic-goal\./u, '')
const unq = raw => { try { return JSON.parse(raw) } catch { return raw.replace(/^"|"$/gu, '') } }
const low = s => String(s).toLowerCase()

/** A parsed circuit: {wires, byId} or null. */
function parse(sop) { try { const wires = parseGoalCircuit(sop); return wires.length ? {wires, byId: new Map(wires.map(w => [w.id, w]))} : null } catch { return null } }
const vals = (w, key) => w.slots.filter(([k]) => k === key).map(([, r]) => r)
/** The head of a wire: its concept, its name, the attachment, the alternatives, or the criteria of an unresolved thing. */
function headOf(w, byId, seen = new Set()) {
  if (!w || seen.has(w.id)) return '?'
  seen.add(w.id)
  const c = vals(w, 'concept')[0]; if (c) return low(unq(c))
  const n = vals(w, 'name'); if (n.length) return n.map(r => low(unq(r))).join('_')
  if (kindOf(w.type) === 'attachment') return 'attachment'
  const e = vals(w, 'either'); if (e.length) return 'either:' + e.map(r => r.startsWith('$') ? headOf(byId.get(r.slice(1)), byId, seen) : low(unq(r))).sort().join('|')
  for (const k of ['topic', 'whole', 'theme']) { const r = vals(w, k)[0]; if (r?.startsWith('$')) return k + ':' + headOf(byId.get(r.slice(1)), byId, seen); if (r) return k + ':' + low(unq(r)) }
  const crit = ['animacy', 'gender', 'quantity'].map(k => vals(w, k)[0]).filter(Boolean)
  return crit.length ? 'unresolved:' + crit.join(':') : ''
}
/** The identity of a thing for references: its head and its name words (a name says which one), else its criteria. */
function identityOf(w, byId) {
  const names = vals(w, 'name').map(r => low(unq(r))).join(' ')
  return headOf(w, byId) + (names ? '\u0001' + names : '')
}
const valueHead = (raw, byId) => raw.startsWith('$') ? headOf(byId.get(raw.slice(1)), byId) : raw.startsWith('"') ? low(unq(raw)) : raw
/** The wires of the goal itself (links and the linked goals left out). */
function ownWires(p) {
  const keep = new Set(), queue = [p.wires[0].id]
  while (queue.length) { const id = queue.shift(); if (keep.has(id) || !p.byId.has(id)) continue; keep.add(id); for (const [k, r] of p.byId.get(id).slots) if (!LINKS.has(k) && r.startsWith('$')) queue.push(r.slice(1)) }
  return p.wires.filter(w => keep.has(w.id))
}
/** The core with query and task written alike on every wire (2026-12-11, gold conversion): settled case 18 lets a
 * request AND the thing it must deliver be either, and case 33 gives each alternative of an `either` goal its own type.
 * Before, only the goal wire was swapped, so an exact goal whose deliverable or alternative had the other type counted
 * as wrong. A `task` wire for a thing that should already exist (form.md: always `query`) is accepted too: the measure
 * cannot tell a deliverable from a found thing by the circuit alone. */
export const requestCore = core => core.replace(/semantic-goal\.task\b/gu, 'semantic-goal.query')
/** Everything the metrics need of one circuit. */
export function describe(sop) {
  const p = parse(sop)
  if (!p) return null
  const g = p.wires[0], own = ownWires(p), triples = [], nuances = [], refs = [], fillers = [], inferred = [], said = new Set(), concepts = new Set()
  for (const w of own) {
    const h = headOf(w, p.byId), inf = new Set(vals(w, 'inferred'))
    for (const c of vals(w, 'concept')) concepts.add(low(unq(c)))
    for (const [k, r] of w.slots) {
      if (k === 'inferred' || LINKS.has(k)) continue
      const v = valueHead(r, p.byId), t = `${h}\u0001${k}\u0001${v}`
      if (FRAME_KEYS.has(k)) {
        triples.push(t)
        const target = r.startsWith('$') ? p.byId.get(r.slice(1)) : null
        fillers.push({slot: `${h}\u0001${k}`, identity: target ? identityOf(target, p.byId) : v})
        if (target && kindOf(target.type) === 'query') refs.push({slot: `${h}\u0001${k}`, value: v, triple: t, identity: identityOf(target, p.byId)})
      }
      if (NUANCES.includes(k)) nuances.push(`${h}\u0001${k}\u0001${r}`)
      if (inf.has(k)) inferred.push(t); else said.add(t)
    }
  }
  const links = [...g.slots].filter(([k, r]) => LINKS.has(k) && r.startsWith('$')).map(([k, r]) => k + ':' + headOf(p.byId.get(r.slice(1)), p.byId)).sort()
  let core = null; try { core = goalCore(sop) } catch {}
  const type = kindOf(g.type)
  return {sop, type, family: FAMILY[type] ?? type, head: headOf(g, p.byId), triples, nuances, refs, fillers, inferred, said, concepts, links, core,
    cores: core ? new Set([requestCore(core)]) : new Set()}
}
const types = g => new Set(g.alts.flatMap(a => ['query', 'task'].includes(a.type) ? ['query', 'task'] : [a.type]))
// Type pairs where both readings are correct (owner, 2026-12-09; form.md "Conventions where both readings are correct",
// judge-rules.md v2): "What about X?" suggestion|query, a rule-verb request next to another request constraint|task, "I
// would like to …" desire|info, a present statement about the user profile|info. Counted as agreement and flagged
// (actType.flexible: the matched goals that agree only through one of these pairs).
export const FLEX_TYPES = [['suggestion', 'query'], ['suggestion', 'task'], ['constraint', 'task'], ['constraint', 'query'], ['desire', 'info'], ['profile', 'info']]
export const flexSame = (a, b) => FLEX_TYPES.some(([x, y]) => (a === x && b === y) || (a === y && b === x))

/** Multiset intersection size of two lists. */
function inter(a, b) { const m = new Map(); for (const x of b) m.set(x, (m.get(x) ?? 0) + 1); let n = 0; for (const x of a) { const c = m.get(x) ?? 0; if (c) { n++; m.set(x, c - 1) } } return n }

/** A maximum-weight assignment of a rows x cols weight matrix (Hungarian method, O(n^2 m)); weight <= 0 = no pair.
 * -> [[row, col]] of the pairs with a positive weight. */
export function maxWeightPairs(weight) {
  const n = weight.length, m = n ? weight[0].length : 0
  if (!n || !m) return []
  // the method minimises cost over n <= m; transpose when there are more rows than columns
  const T = n > m, R = T ? m : n, C = T ? n : m, w = (i, j) => T ? weight[j][i] : weight[i][j]
  let max = 0
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) max = Math.max(max, w(i, j))
  const cost = (i, j) => max - Math.max(0, w(i, j))
  const u = new Array(R + 1).fill(0), v = new Array(C + 1).fill(0), p = new Array(C + 1).fill(0), way = new Array(C + 1).fill(0)
  for (let i = 1; i <= R; i++) {
    p[0] = i
    let j0 = 0
    const minv = new Array(C + 1).fill(Infinity), used = new Array(C + 1).fill(false)
    do {
      used[j0] = true
      const i0 = p[j0]
      let delta = Infinity, j1 = 0
      for (let j = 1; j <= C; j++) if (!used[j]) {
        const cur = cost(i0 - 1, j - 1) - u[i0] - v[j]
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0 }
        if (minv[j] < delta) { delta = minv[j]; j1 = j }
      }
      for (let j = 0; j <= C; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta } else minv[j] -= delta
      j0 = j1
    } while (p[j0] !== 0)
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1 } while (j0)
  }
  const pairs = []
  for (let j = 1; j <= C; j++) if (p[j]) {
    const [r, c] = T ? [j - 1, p[j] - 1] : [p[j] - 1, j - 1]
    if (weight[r][c] > 0) pairs.push([r, c])
  }
  return pairs
}

/** Matches gold goals ({alts: [described]}) and predicted goals (described) one to one by head + family: a bipartite
 * matching of maximum cardinality among the compatible pairs (the same head word and act family as the gold or one of
 * its variants), then of maximum score (frame triples in common, an exact core counting 1000), then of the least
 * distance in position. Before 2026-12-11 (evaluation audit M5) the pairs were taken greedily by score, which could
 * leave a gold goal unmatched when another assignment matched both. */
export function match(gold, pred) {
  const cand = gold.map(() => pred.map(() => null))
  let top = 0
  gold.forEach((g, gi) => pred.forEach((p, pi) => {
    if (!p || !g.alts.some(a => a.head === p.head && a.family === p.family)) return
    const same = Math.max(...g.alts.map(a => ([...p.cores].some(c => a.cores.has(c)) ? 1000 : 0) + inter(p.triples, a.triples)))
    cand[gi][pi] = {same, dist: Math.abs(gi - pi)}
    top = Math.max(top, same)
  }))
  // weight = cardinality first (BIG exceeds every sum of the lower parts), then score, then nearness
  const D = gold.length + pred.length + 1, pairsMax = Math.min(gold.length, pred.length) + 1
  const BIG = (top + 1) * D * pairsMax
  const weight = cand.map(row => row.map(c => c ? BIG + c.same * D + (D - 1 - c.dist) : 0))
  return maxWeightPairs(weight).sort((x, y) => x[0] - y[0])
}

/** The score of a reading against the accepted goals of a training row, for labels by decision flips
 * (strategies/goal-rules/goalscore-data.mjs): -(spurious predicted goals) - (accepted goals left unmatched), so
 * 2 x matched - predicted - accepted on a fully adjudicated row (row.annotation === 'full'). On a partial row (evaluation
 * audit D1, 2026-12-11) a spurious goal counts only when it touches what the accepted goals hold (a head or value word
 * in common); one over words no accepted goal holds lies on an unannotated span and is masked.
 * -> {score, matched, spurious, masked, missing} */
export function labelScore(row, predSops) {
  const g = row.goals.map(x => ({alts: [x.main, ...x.variants].map(describe).filter(Boolean)})).filter(x => x.alts.length)
  const p = predSops.map(describe), pairs = match(g, p), used = new Set(pairs.map(x => x[1]))
  const labelled = new Set(row.goals.flatMap(x => [...x.main.matchAll(/="([^"]*)"/gu)].map(m => m[1].toLowerCase())))
  const onAnnotated = d => !d || [...d.concepts].some(c => labelled.has(c)) || d.triples.some(t => { const [h, , v] = t.split('\u0001'); return labelled.has(h) || labelled.has(v) })
  const spurious = p.filter((d, i) => !used.has(i)), counted = row.annotation === 'full' ? spurious : spurious.filter(onAnnotated)
  const missing = g.length - pairs.length
  return {score: -(counted.length + missing) || 0, matched: pairs.length, spurious: spurious.length, masked: spurious.length - counted.length, missing}
}

const tally = () => ({turns: 0, gold: 0, pred: 0, matched: 0, missing: 0, spurious: 0, merged: 0, split: 0, invalidPred: 0, typeOk: 0, typeFlex: 0,
  frameTp: 0, framePred: 0, frameGold: 0, linkTotal: 0, linkOk: 0, nuance: Object.fromEntries(NUANCES.map(k => [k, {tp: 0, pred: 0, gold: 0}])),
  refTotal: 0, refOk: 0, refAcrossTotal: 0, refAcrossOk: 0, infPred: 0, infOk: 0, infOnSaid: 0, infGold: 0, infFound: 0, linksTotal: 0, linksOk: 0,
  exact: 0, rowsExact: 0, overlapMatched: 0, overlapTest: 0, overlapGold: 0,
  refIdOk: 0, refAllTotal: 0, frameGoldAll: 0, framePredAll: 0, words: 0, wordsHeld: 0, goldWordsHeld: 0, rowsMatched: 0, rowsMatchedTyped: 0})

/** Words of the input after a linking word (up to two words between): Set of lower-case words. */
function afterLinking(input) {
  const ws = (input.match(/[\p{L}\p{N}'-]+/gu) ?? []).map(low), out = new Set()
  ws.forEach((w, i) => { if (i && isLinkingWord(w) && !['and', 'or', 'but'].includes(w)) for (let k = i + 1; k <= i + 3 && k < ws.length; k++) out.add(ws[k]) })
  return out
}

// Smatch overlaps of a turn, by gold row and by the predicted circuits (2026-12-11, audit M5: keyed by the row alone, a
// second prediction for the same row got the first one's overlap)
const overlapCache = new WeakMap()
function scoreTurn(row, predSops, t) {
  const gold = row.goals.map(g => ({alts: [g.main, ...g.variants].map(describe).filter(Boolean)})).filter(g => g.alts.length)
  const pred = predSops.map(describe)
  t.turns++; t.gold += gold.length; t.pred += pred.length; t.invalidPred += pred.filter(p => !p).length
  const pairs = match(gold, pred), mg = new Set(pairs.map(p => p[0])), mp = new Set(pairs.map(p => p[1]))
  t.matched += pairs.length
  const missingG = gold.map((g, i) => i).filter(i => !mg.has(i)), spuriousP = pred.map((p, i) => i).filter(i => !mp.has(i))
  t.missing += missingG.length; t.spurious += spuriousP.length
  t.merged += missingG.filter(i => pred.some(p => p && gold[i].alts.some(a => a.head && p.concepts.has(a.head)))).length
  t.split += spuriousP.filter(i => pred[i] && gold.some(g => g.alts.some(a => a.concepts.has(pred[i].head)))).length
  const linking = afterLinking(row.input), inputWords = new Set((row.input.match(/[\p{L}\p{N}'-]+/gu) ?? []).map(low))
  let exactAll = pairs.length === gold.length && !spuriousP.length, typedAll = exactAll
  if (exactAll && gold.length) t.rowsMatched++
  // unmatched goals in the denominators (audit M4): the gold's main circuit of a missing goal, every spurious goal
  for (const gi of missingG) { t.frameGoldAll += gold[gi].alts[0].triples.length; t.refAllTotal += gold[gi].alts[0].refs.length }
  for (const pi of spuriousP) if (pred[pi]) t.framePredAll += pred[pi].triples.length
  // whole message (audit M2): content words of the input held by the prediction, and by the gold
  const cover = sops => { try { return validateGoals({context: row.context ?? '', input: row.input, goals: sops}).coverage } catch { return {contentWords: 0, missing: 0} } }
  const cp = cover(predSops), cg = cover(row.goals.map(g => g.main))
  t.words += cp.contentWords; t.wordsHeld += cp.contentWords - cp.missing; t.goldWordsHeld += cg.contentWords - cg.missing
  for (const [gi, pi] of pairs) {
    const g = gold[gi], p = pred[pi]
    const ts = types(g)
    if (ts.has(p.type)) t.typeOk++
    else if ([...ts].some(x => flexSame(x, p.type))) { t.typeOk++; t.typeFlex++ }
    else typedAll = false
    // the variant that fits the prediction best (most frame triples in common)
    const best = g.alts.map(a => ({a, n: inter(p.triples, a.triples)})).sort((x, y) => y.n - x.n)[0].a
    t.frameTp += inter(p.triples, best.triples); t.framePred += p.triples.length; t.frameGold += best.triples.length
    t.framePredAll += p.triples.length; t.frameGoldAll += best.triples.length
    const predSlots = new Map(); for (const tr of p.triples) { const [h, k, v] = tr.split('\u0001'); if (!predSlots.has(h + '\u0001' + v)) predSlots.set(h + '\u0001' + v, new Set()); predSlots.get(h + '\u0001' + v).add(k) }
    for (const tr of best.triples) {
      const [h, k, v] = tr.split('\u0001')
      if (!ROLE_KEYS.includes(k) || !linking.has(v)) continue
      t.linkTotal++; if (predSlots.get(h + '\u0001' + v)?.has(k)) t.linkOk++
    }
    for (const k of NUANCES) {
      const pn = p.nuances.filter(x => x.split('\u0001')[1] === k), gn = best.nuances.filter(x => x.split('\u0001')[1] === k)
      t.nuance[k].tp += inter(pn, gn); t.nuance[k].pred += pn.length; t.nuance[k].gold += gn.length
    }
    const predBySlot = new Map(); for (const tr of p.triples) { const [h, k, v] = tr.split('\u0001'); const s = h + '\u0001' + k; if (!predBySlot.has(s)) predBySlot.set(s, []); predBySlot.get(s).push(v) }
    const predIds = new Map(); for (const r of p.fillers) { if (!predIds.has(r.slot)) predIds.set(r.slot, []); predIds.get(r.slot).push(r.identity) }
    for (const r of best.refs) {
      const fill = predBySlot.get(r.slot) ?? [], ok = fill.includes(r.value), across = r.value.startsWith('unresolved') || !inputWords.has(r.value.split(/[_:]/u).pop())
      t.refTotal++; t.refAllTotal++; if (ok) t.refOk++
      if ((predIds.get(r.slot) ?? []).includes(r.identity)) t.refIdOk++
      if (across) { t.refAcrossTotal++; if (ok) t.refAcrossOk++ }
    }
    t.infPred += p.inferred.length
    for (const x of p.inferred) { if (best.inferred.includes(x)) t.infOk++; else if (best.said.has(x)) t.infOnSaid++ }
    t.infGold += best.inferred.length; t.infFound += best.inferred.filter(x => p.inferred.includes(x)).length
    t.linksTotal++; if (g.alts.some(a => a.links.join(' ') === p.links.join(' '))) t.linksOk++
    if (p.core && g.alts.some(a => [...a.cores].some(c => p.cores.has(c)))) t.exact++; else exactAll = false
  }
  if (exactAll && gold.length) t.rowsExact++
  if (typedAll && gold.length) t.rowsMatchedTyped++
  // Smatch-style overlap (overlap.mjs) per matched goal against the gold's main circuit; unmatched goals count in the
  // denominators only (a whole long turn as one graph took minutes)
  const byPred = overlapCache.get(row) ?? overlapCache.set(row, new Map()).get(row), predKey = JSON.stringify(predSops)
  let o = byPred.get(predKey)
  if (!o) {
    o = {matched: 0, test: 0, gold: 0}
    for (const [gi, pi] of pairs) { const x = overlap([predSops[pi]], [row.goals[gi].main], {restarts: 1}); o.matched += x.matched; o.test += x.testTriples; o.gold += x.goldTriples }
    for (const pi of spuriousP) o.test += overlap([predSops[pi]], [predSops[pi]], {restarts: 0}).testTriples
    for (const gi of missingG) o.gold += overlap([row.goals[gi].main], [row.goals[gi].main], {restarts: 0}).goldTriples
    byPred.set(predKey, o)
  }
  t.overlapMatched += o.matched; t.overlapTest += o.test; t.overlapGold += o.gold
  return {id: row.id, kind: row.kind, gold: gold.length, pred: pred.length, matched: pairs.length, exact: exactAll}
}

const pc = (a, b) => b ? +(100 * a / b).toFixed(1) : null
const f1 = (p, r) => p != null && r != null && p + r ? +(2 * p * r / (p + r)).toFixed(1) : null
function summary(t) {
  const sp = pc(t.matched, t.pred), sr = pc(t.matched, t.gold), fp = pc(t.frameTp, t.framePred), fr = pc(t.frameTp, t.frameGold)
  const op = pc(t.overlapMatched, t.overlapTest), or = pc(t.overlapMatched, t.overlapGold)
  return {turns: t.turns, goldGoals: t.gold, predGoals: t.pred, invalidPred: t.invalidPred,
    segmentation: {precision: sp, recall: sr, f1: f1(sp, sr), matched: t.matched, missing: t.missing, spurious: t.spurious, merged: t.merged, split: t.split},
    actType: {accuracy: pc(t.typeOk, t.matched), of: t.matched, flexible: t.typeFlex},
    frameRoles: {precision: fp, recall: fr, f1: f1(fp, fr), tp: t.frameTp, pred: t.framePred, gold: t.frameGold},
    overlapTurns: {precision: op, recall: or, f1: f1(op, or)},
    linkingRoles: {accuracy: pc(t.linkOk, t.linkTotal), of: t.linkTotal},
    nuances: Object.fromEntries(NUANCES.map(k => [k, {precision: pc(t.nuance[k].tp, t.nuance[k].pred), recall: pc(t.nuance[k].tp, t.nuance[k].gold), gold: t.nuance[k].gold, pred: t.nuance[k].pred}])),
    references: {accuracy: pc(t.refOk, t.refTotal), of: t.refTotal, across: pc(t.refAcrossOk, t.refAcrossTotal), acrossOf: t.refAcrossTotal},
    inferred: {precision: pc(t.infOk, t.infPred), predicted: t.infPred, onSaidValues: t.infOnSaid, recall: pc(t.infFound, t.infGold), gold: t.infGold},
    links: {accuracy: pc(t.linksOk, t.linksTotal), of: t.linksTotal},
    exact: {goals: pc(t.exact, t.gold), goalsOfMatched: pc(t.exact, t.matched), turnsAllExact: pc(t.rowsExact, t.turns)},
    // 2026-12-11 (audit M2/M4): measures that count what was left out
    ofAllGold: {actType: pc(t.typeOk, t.gold), frameRoles: {precision: pc(t.frameTp, t.framePredAll), recall: pc(t.frameTp, t.frameGoldAll),
      f1: f1(pc(t.frameTp, t.framePredAll), pc(t.frameTp, t.frameGoldAll))}, references: pc(t.refOk, t.refAllTotal), referencesOf: t.refAllTotal,
      referenceIdentity: pc(t.refIdOk, t.refAllTotal)},
    referenceIdentity: {accuracy: pc(t.refIdOk, t.refTotal), of: t.refTotal},
    wholeMessage: {contentWords: t.words, held: t.wordsHeld, recall: pc(t.wordsHeld, t.words), goldRecall: pc(t.goldWordsHeld, t.words)},
    completeTurns: {allMatched: pc(t.rowsMatched, t.turns), allMatchedTyped: pc(t.rowsMatchedTyped, t.turns), allExact: pc(t.rowsExact, t.turns)}}
}

/** The gold of rows.csv: [{id, kind, context, input, goals: [{main, variants}]}]. */
export function loadGold(file = CURRENT_GOLD()) {
  return goldRows(file).map(r => {
    const variants = r.variants ? JSON.parse(r.variants) : {}
    const goals = Object.keys(r).filter(k => /^goal\d+$/u.test(k) && r[k].trim()).sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)))
      .map(k => ({main: r[k], variants: variants[k] ?? []}))
    // annotation (training exports, goalscore-rows.mjs): full | partial; the gold has none (adjudicated as a whole)
    return {id: r.id, kind: r.kind, context: r.context, input: r.input, goals, ...(r.annotation ? {annotation: r.annotation} : {})}
  }).filter(r => r.goals.length)
}

export function score(gold, predOf) {
  const all = tally(), byKind = {}, perTurn = []
  for (const row of gold) {
    const sops = predOf(row) ?? []
    perTurn.push(scoreTurn(row, sops, all))
    scoreTurn(row, sops, byKind[row.kind] ??= tally())
  }
  return {all: summary(all), byKind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, summary(v)])), perTurn}
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t0 = Date.now(), goldFile = named.gold ? resolve(named.gold) : CURRENT_GOLD(), gold = loadGold(goldFile)
  let predOf, source
  if (named.pred) {
    const lines = readFileSync(resolve(named.pred), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
    const byId = new Map(lines.filter(l => l.id).map(l => [l.id, l.goals])), byKey = new Map(lines.map(l => [rowKey(l.context ?? '', l.input ?? ''), l.goals]))
    predOf = r => byId.get(r.id) ?? byKey.get(rowKey(r.context, r.input)); source = named.pred
  } else {
    const {preds, notRead, model} = rulesOnGold(gold)
    predOf = r => preds.get(rowKey(r.context, r.input)); source = `goal-rules (HEAD), brainVSS ${model} syntax${notRead ? `, ${notRead} pieces not read` : ''}`
  }
  const res = score(gold, predOf), seconds = +((Date.now() - t0) / 1000).toFixed(1)
  const out = {source, gold: goldFile, seconds, ...res.all, byKind: res.byKind}
  if (named.json) writeFileSync(resolve(named.json), JSON.stringify(out, null, 1) + '\n')
  if (named.rows) writeFileSync(resolve(named.rows), res.perTurn.map(r => JSON.stringify(r)).join('\n') + '\n')
  const a = res.all, line = (k, v) => console.log(k.padEnd(22) + v)
  console.log(`gold-metrics: ${source}; gold ${basename(goldFile)}; ${a.turns} turns, ${a.goldGoals} gold goals, ${a.predGoals} predicted; ${seconds} s`)
  line('segmentation', `P ${a.segmentation.precision} R ${a.segmentation.recall} F1 ${a.segmentation.f1} (missing ${a.segmentation.missing}, spurious ${a.segmentation.spurious}, merged ${a.segmentation.merged}, split ${a.segmentation.split})`)
  line('act type', `${a.actType.accuracy}% of ${a.actType.of} matched (${a.actType.flexible} through a flexible type pair)`)
  line('frame roles', `P ${a.frameRoles.precision} R ${a.frameRoles.recall} F1 ${a.frameRoles.f1}; Smatch overlap F1 ${a.overlapTurns.f1}`)
  line('linking-word roles', `${a.linkingRoles.accuracy}% of ${a.linkingRoles.of}`)
  line('nuances', NUANCES.map(k => `${k} P ${a.nuances[k].precision} R ${a.nuances[k].recall} (${a.nuances[k].gold})`).join('; '))
  line('references', `${a.references.accuracy}% of ${a.references.of}; across the text ${a.references.across}% of ${a.references.acrossOf}`)
  line('inferred', `precision ${a.inferred.precision}% of ${a.inferred.predicted} (on said values ${a.inferred.onSaidValues}), recall ${a.inferred.recall}% of ${a.inferred.gold}`)
  line('given/depends', `${a.links.accuracy}% of ${a.links.of}`)
  line('exact goals', `${a.exact.goals}% of gold goals; turns all exact ${a.exact.turnsAllExact}%`)
  line('of all gold goals', `act type ${a.ofAllGold.actType}%, frame roles P ${a.ofAllGold.frameRoles.precision} R ${a.ofAllGold.frameRoles.recall} F1 ${a.ofAllGold.frameRoles.f1}, references ${a.ofAllGold.references}% (same entity ${a.ofAllGold.referenceIdentity}%) of ${a.ofAllGold.referencesOf}`)
  line('reference identity', `${a.referenceIdentity.accuracy}% of ${a.referenceIdentity.of} on matched goals (same head and name)`)
  line('whole message', `content words held ${a.wholeMessage.recall}% of ${a.wholeMessage.contentWords} (gold goals: ${a.wholeMessage.goldRecall}%)`)
  line('complete turns', `all gold goals matched ${a.completeTurns.allMatched}%, with right types ${a.completeTurns.allMatchedTyped}%, all exact ${a.completeTurns.allExact}%`)
  for (const [k, v] of Object.entries(res.byKind)) line('  ' + k, `seg F1 ${v.segmentation.f1}, type ${v.actType.accuracy}, frame F1 ${v.frameRoles.f1}, refs ${v.references.accuracy}, exact ${v.exact.goals}`)
}
