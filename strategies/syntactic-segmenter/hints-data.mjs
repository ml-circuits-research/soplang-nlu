// Training and held-out data for the semantic-goal hint heads of syntacticSegmenter (owner decision 2026-12-06/07: the
// segmenter also gives hints for the semantic-goal layer, in the same single pass that serves brainVSS). Every label is
// computed by code from the judged goal circuits of webmeet-dataset semantic-goal/train/ (written by Codex or the rules,
// accepted by a judge; the `typed` column holds the goals whose type was converted to the 20 wire types and accepted by
// the local judge, and is read first). The unit is the piece the syntax reader reads (strategies/goal-rules piecesOf:
// sentences and layout parts; attachments are not read), with the words and gap atoms of lib/syntax.mjs readerInput.
//
// Labels per word (-1 = no label):
//   act     the wire type (one of the 20 types of docs/semantic-goal/README.md) of the goal wire whose concept or name is
//           this word (base forms by lib/goal-words.mjs baseForms). The goals are anchored to pieces in text order: a goal
//           belongs to the first piece, at or after the previous goal's piece, that holds its own concept word.
//   ref     at a third-person pronoun (he, she, it, they and their other forms) or a pointing word said alone (this,
//           these, those), where it points: the index of the antecedent word in the same piece, NONE (no referent: "it"
//           in "how long does it take"), or OUTSIDE (not in this piece: an earlier sentence or turn, or outside the text).
//           Found by counting: a goal circuit of the piece refers to an entity (a wire with a concept or name, or a quoted
//           name) more often than the piece says its word; the extra reference is the pronoun's. Agreement (number, a
//           name or not) filters the entities; a pronoun gets a label only when exactly one entity fits.
//           Rows made by judging (train/by-judging/, train-by-judging.mjs) carry a `refs` column, the reference decisions
//           of the rules accepted by the judge: there the label is that decision, and nothing is counted.
//   person  the person or group of the referent: speaker (I, me, my), addressee (you), third (a single thing or person),
//           group (we, they, a plural or several). At pronouns (by the word, and for "they" by its entity) and at the
//           words of things in the goals (group when the wire says quantity=several/all/some/many or a number above 1).
// Inferred values (`inferred=<key>`: the unseen reply, a doer filled in from context) are said by no word: a concept or
// name marked inferred labels no word, and a role marked inferred is not counted as a reference. Unresolved things
// (criteria query wires, unresolvedThing) have no word of their own and mark the pronoun with their criteria OUTSIDE.
// Split by source id (sha1 of the source id, or of the text when the row has none): 10% held out ("eval").
// Evaluation texts are never used: the semantic-goal benchmark 1 and the held-out real-pending-eval rows, the 2026-12-04
// semantic-goal sample, the real-segment dev set, and the exclusions of labels.mjs loadExcluded and
// strategies/cutter/eval-texts.mjs (nlu/, official benchmarks, public prompts, benchmark folders, qa-formaliser).
//   node strategies/syntactic-segmenter/hints-data.mjs <out.jsonl>
import {readFileSync, writeFileSync, readdirSync, statSync, existsSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {readerInput} from '../../lib/syntax.mjs'
import {parseGoalCircuit, reachable, unresolvedThing} from '../../lib/semantic-goal.mjs'
import {baseForms, nounBase, rowOf} from '../../lib/goal-words.mjs'
import {piecesOf} from '../goal-rules/pieces.mjs'
import {messagesOf} from '../../lib/goal-session.mjs'
import {loadExcluded, norm} from './labels.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'
import {DATASET, SG_EVAL, releasedNorms} from '../../lib/dataset-paths.mjs'
import {RUNS} from '../../lib/local-paths.mjs'

export const ACTS = ['info', 'profile', 'preference', 'constraint', 'desire', 'intention', 'opinion', 'query', 'task', 'suggestion',
  'commitment', 'declaration', 'answer', 'correction', 'agreement', 'disagreement', 'acknowledgement', 'topic', 'expressive', 'attachment']
export const PERSONS = ['speaker', 'addressee', 'third', 'group']
export const NONE = -2, OUTSIDE = -3
const LINKS = new Set(['given', 'depends'])
const POINTING = new Set(['this', 'these', 'those'])

const nlu = join(import.meta.dirname, '../..'), data = DATASET
const files = dir => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p] })
const lower = s => s.toLowerCase()

/** The pronoun facts of a word, from lexicon/en.goal (function words only): {person, number, referent, gender, kind} or null. */
export function pronounOf(word) {
  const w = lower(word)
  const row = rowOf(w, 'pronoun')
  const one = k => row?.attrs?.[k]?.[0] ?? row?.attrs?.[k] ?? null
  if (row) {
    const person = one('person')
    return {person: person === 'user' ? 'speaker' : person === 'assistant' ? 'addressee' : 'third', number: one('number'), referent: one('referent'),
      gender: one('gender'), plural: one('number') === 'plural'}
  }
  if (POINTING.has(w)) return {person: 'third', number: w === 'this' ? 'singular' : 'plural', referent: 'thing', pointing: true, plural: w !== 'this'}
  return null
}

/** Whether a word can stand for a concept or name value. */
function matches(word, value) {
  const w = lower(word), v = lower(value)
  if (!/[\p{L}\p{N}]/u.test(w)) return false
  if (w === v) return true
  const head = v.split(/[-\s]/u)[0]
  return baseForms(w).has(v) || baseForms(w).has(head) && head.length > 2
}

const unq = raw => { try { return JSON.parse(raw) } catch { return raw.slice(1, -1) } }
/** An unresolved thing (lib/semantic-goal.mjs unresolvedThing) whose criteria are those of the pronoun: number, animacy, gender. */
const unresolvedFits = (w, pr) => {
  if (!unresolvedThing(w)) return false
  const atom = key => w.slots.find(([k]) => k === key)?.[1] ?? null
  const animacy = pr.referent === 'person' ? 'human' : pr.referent === 'thing' ? 'nonhuman' : null
  return atom('quantity') === (pr.plural ? 'several' : '1') && atom('animacy') === animacy && atom('gender') === (pr.gender ?? null)
}
const valueOf = (w, key) => w.slots.filter(([k, r]) => k === key && r.startsWith('"')).map(([, r]) => unq(r))
const PLURAL_Q = new Set(['several', 'all', 'some', 'many', 'few', 'both', 'more'])
function isGroup(wire) {
  for (const [k, r] of wire.slots) if (k === 'quantity') { if (PLURAL_Q.has(r)) return true; if (/^\d+$/u.test(r) && Number(r) > 1) return true }
  return false
}

/** The keys of a wire whose values were inferred from context, not said (`inferred=<key>`, docs/semantic-goal/form.md). */
const inferredOf = wire => new Set(wire.slots.filter(([k]) => k === 'inferred').map(([, r]) => r.replace(/^"|"$/gu, '')))
/** One entity key per wire: its concept, or its names joined; null for a wire with neither. With said: null when that
 * concept or name was inferred (the unseen reply `concept="reply" inferred=concept`, a filled-in doer): no word of the
 * text says it, so it anchors no goal and labels no word. */
const keyOf = (wire, {said = false} = {}) => {
  const inf = said ? inferredOf(wire) : new Set()
  const c = valueOf(wire, 'concept')[0]; if (c) return inf.has('concept') ? null : 'c:' + lower(c)
  const n = valueOf(wire, 'name'); return n.length && !inf.has('name') ? 'n:' + n.map(lower).join(' ') : null
}
const wordsOfKey = key => key.slice(2).split(' ')

/** The goals of a row: [{type, wires (own, links not followed), all}] with the typed column read first. */
function goalsOf(header, r) {
  let typed = {}
  const ti = header.indexOf('typed')
  if (ti >= 0 && r[ti]) { try { typed = JSON.parse(r[ti]) } catch {} }
  const out = []
  header.forEach((h, k) => {
    if (!/^goal\d+$/u.test(h) || !r[k]?.trim()) return
    let wires
    try { wires = parseGoalCircuit(typed[h] ?? r[k]) } catch { return }
    if (!wires.length) return
    const own = reachable(wires, wires[0].id, {links: false})
    out.push({type: wires[0].type.replace('semantic-goal.', ''), wires: wires.filter(w => own.has(w.id)), head: wires[0]})
  })
  return out
}

/** The judged reference decisions of a row (the `refs` column of the rows made by judging, train-by-judging.mjs): for
 * each piece text, a list of {word, n (its occurrence in the piece), refers: same|outside|none, antecedent}; null when
 * the row has no such column (the counting below is used then). */
function refsOf(header, r) {
  const i = header.indexOf('refs')
  if (i < 0 || !r[i]) return null
  let list
  try { list = JSON.parse(r[i]) } catch { return null }
  const m = new Map()
  for (const d of list) if (d.kind === 'reference' && d.word) { if (!m.has(d.piece)) m.set(d.piece, []); m.get(d.piece).push(d) }
  // an empty list (rows written by Qwen, write-rare.mjs, or judged rows with no reference decision: `refs` = []) holds
  // no decision: count as for written rows, but without the "no referent" label (rowLabels noNone)
  return m.size ? m : list.length ? null : 'empty'
}

export function rowLabels({context = '', input, goals, refs = null}) {
  // refs 'empty': the row has a refs column with no decision. Counting still finds antecedents there, but "nothing more
  // is referred to than said" is no sign of "no referent" in those goals (a hand check of 15 such labels found most
  // wrong: "split it", "reporting it", "if it's legitimate"), so the NONE label is left out.
  const noNone = refs === 'empty'
  if (noNone) refs = null
  const pieces = piecesOf(input).filter(p => !p.attachment).map(p => ({text: p.text, ...readerInput(p.text)}))
  const contextWords = new Set(messagesOf(context).flatMap(m => readerInput(m.text).words.map(lower)))
  // Anchor each goal to a piece: among the pieces at or after the previous goal's that hold the words of its own head, the
  // one that also holds the most words of its other wires (the first on a tie). The verb "be" (a statement with only a
  // place or a time, form.md) is in most pieces: it anchors only with at least one other word of the goal.
  let at = 0
  const holds = (P, k) => wordsOfKey(k).every(v => P.words.some(w => matches(w, v)))
  for (const g of goals) {
    const k = keyOf(g.head, {said: true})
    g.piece = -1
    if (!k) continue
    const others = [...new Set(g.wires.slice(1).map(w => keyOf(w, {said: true})).filter(Boolean))]
    let best = -1, bestScore = -1
    for (let p = at; p < pieces.length; p++) {
      if (!holds(pieces[p], k)) continue
      const score = others.filter(o => holds(pieces[p], o)).length
      if (score > bestScore) { best = p; bestScore = score }
    }
    if (best < 0 || k === 'c:be' && bestScore < 1) continue
    g.piece = best; at = best
  }
  const out = []
  pieces.forEach((P, pi) => {
    const n = P.words.length
    const act = new Array(n).fill(-1), ref = new Array(n).fill(-1), person = new Array(n).fill(-1)
    const mine = goals.filter(g => g.piece === pi)
    // act: the wires of the goals of this piece, the goal wire first; a word keeps the first type it gets
    const claim = (wire, type) => {
      const k = keyOf(wire, {said: true}); if (!k) return
      for (const v of wordsOfKey(k)) for (let i = 0; i < n; i++) if (act[i] < 0 && matches(P.words[i], v)) { act[i] = ACTS.indexOf(type); break }
    }
    for (const g of mine) if (ACTS.includes(g.type)) claim(g.head, g.type)
    for (const g of mine) for (const w of g.wires.slice(1)) { const t = w.type.replace('semantic-goal.', ''); if (ACTS.includes(t)) claim(w, t) }
    // person at the words of things
    for (const g of mine) for (const w of g.wires) {
      const k = keyOf(w, {said: true}); if (!k || k.startsWith('c:') && w.slots.some(([key]) => key === 'tense')) continue
      for (const v of wordsOfKey(k)) for (let i = 0; i < n; i++) if (person[i] < 0 && !pronounOf(P.words[i]) && matches(P.words[i], v)) person[i] = PERSONS.indexOf(isGroup(w) || nounBase(P.words[i]).plural && k.startsWith('c:') ? 'group' : 'third')
    }
    // ref: count the references to each entity in the goals of this piece against the words that say it
    const counted = new Map(), info = new Map()
    for (const g of mine) {
      const byId = new Map(g.wires.map(w => [w.id, w]))
      for (const w of g.wires) { const inf = inferredOf(w); for (const [key, raw] of w.slots) {
        // a role filled in from context (`agent=$x inferred=agent`) is no reference said in this piece
        if (LINKS.has(key) || key === 'concept' || key === 'name' || key === 'inferred' || inf.has(key)) continue
        let k = null, ent = null
        if (raw.startsWith('$') && byId.has(raw.slice(1))) { ent = byId.get(raw.slice(1)); k = keyOf(ent) }
        else if (raw.startsWith('"') && /^\p{Lu}/u.test(unq(raw)) && key !== 'property' && key !== 'manner') k = 'n:' + lower(unq(raw))
        if (!k) continue
        counted.set(k, (counted.get(k) ?? 0) + 1)
        if (!info.has(k)) info.set(k, {name: k.startsWith('n:'), group: ent ? isGroup(ent) : false, assistant: ent ? ent.slots.some(([kk, r]) => kk === 'possessor' && r === 'assistant') : false})
      } }
    }
    const said = k => P.words.filter(w => wordsOfKey(k).some(v => matches(w, v))).length
    const extra = [...counted].filter(([k, c]) => c > said(k)).map(([k]) => k)
    const pron = []
    for (let i = 0; i < n; i++) {
      const pr = pronounOf(P.words[i]); if (!pr) continue
      if (pr.pointing && i + 1 < n && /^[\p{L}]/u.test(P.words[i + 1]) && !P.gaps[i + 1]) continue      // "this book": a determiner
      if (pr.person === 'speaker') { person[i] = PERSONS.indexOf(pr.plural ? 'group' : 'speaker'); continue }
      if (pr.person === 'addressee') { person[i] = PERSONS.indexOf('addressee'); continue }
      pron.push({i, pr, w: lower(P.words[i])})
    }
    const fits = (pr, k) => {
      const e = info.get(k)
      if (pr.referent === 'person' && !e.name && !wordsOfKey(k).some(v => /^\p{Lu}/u.test(v))) return pr.gender === null ? true : !e.group     // a person noun may be "he"
      if (pr.referent === 'thing' && e.name && !pr.pointing) return false
      if (pr.plural) return e.group || wordsOfKey(k).length > 1 && e.name || [...contextWords, ...P.words.map(lower)].some(w => nounBase(w).plural && wordsOfKey(k).includes(nounBase(w).lemma))
      return !e.group
    }
    if (refs) {
      // judged decisions: the label is the accepted decision itself (no counting)
      const judged = refs.get(P.text) ?? [], seenWord = new Map()
      for (const p of pron) {
        const k = (seenWord.get(p.w) ?? 0) + 1; seenWord.set(p.w, k)
        const d = judged.find(x => lower(x.word) === p.w && (x.n ?? 1) === k)
        if (!d) continue
        if (d.refers === 'none') ref[p.i] = NONE
        else if (d.refers === 'outside') ref[p.i] = OUTSIDE
        else {
          const ante = lower(String(d.antecedent ?? '').split('[')[0]).split(/[\s-]+/u).filter(Boolean)
          const occ = []
          for (let j = 0; j < n; j++) if (j !== p.i && ante.length && ante.some(v => matches(P.words[j], v))) occ.push(j)
          if (!occ.length) continue
          const before = occ.filter(j => j < p.i)
          ref[p.i] = before.length ? before.at(-1) : occ[0]
        }
        person[p.i] = PERSONS.indexOf(p.pr.plural ? 'group' : 'third')
      }
      pron.length = 0
    }
    for (const p of pron) {
      if (mine.length === 0) continue
      // a pronoun the goals keep as its own word (`concept="it"`, the form before 2026-12-07) or as an unresolved thing
      // with the pronoun's criteria (`quantity=1 animacy=nonhuman`): undecided, outside the piece
      if (mine.some(g => g.wires.some(w => valueOf(w, 'concept').some(c => lower(c) === p.w) || unresolvedFits(w, p.pr)))) { ref[p.i] = OUTSIDE; person[p.i] = PERSONS.indexOf(p.pr.plural ? 'group' : 'third'); continue }
      const cands = extra.filter(k => fits(p.pr, k))
      const sameKind = pron.filter(q => q.pr.plural === p.pr.plural && q.pr.referent === p.pr.referent)
      if (!cands.length) {
        // nothing more is referred to than said: "it" has no referent ("how long does it take")
        if (p.w === 'it' && !extra.length && !noNone) { ref[p.i] = NONE; person[p.i] = PERSONS.indexOf('third') }
        continue
      }
      if (cands.length !== 1 || sameKind.length > 1 && pron.some(q => q !== p && q.pr.plural === p.pr.plural && q.pr.referent !== p.pr.referent)) continue
      const k = cands[0], e = info.get(k)
      const occ = []
      for (let j = 0; j < n; j++) if (j !== p.i && wordsOfKey(k).some(v => matches(P.words[j], v))) occ.push(j)
      if (occ.length) {
        const before = occ.filter(j => j < p.i)
        ref[p.i] = before.length ? before.at(-1) : occ[0]
      } else {
        const earlier = pieces.slice(0, pi).some(Q => Q.words.some(w => wordsOfKey(k).some(v => matches(w, v))))
        const inContext = [...contextWords].some(w => wordsOfKey(k).some(v => matches(w, v)))
        if (!earlier && !inContext && !e.assistant) continue          // the referent's word is said nowhere: no label
        ref[p.i] = OUTSIDE
      }
      person[p.i] = PERSONS.indexOf(p.pr.plural && (e.group || e.name && wordsOfKey(k).length > 1) ? 'group' : p.pr.plural ? 'group' : 'third')
    }
    out.push({text: P.text, words: P.words, gaps: P.gaps.map(g => g.slice(0, 3)), act, ref, person})
  })
  return out
}

// ---- main
if (import.meta.url === `file://${process.argv[1]}`) {
  const outFile = process.argv[2]
  if (!outFile) { console.error('usage: hints-data.mjs <out.jsonl>'); process.exit(1) }
  const sg = join(data, 'semantic-goal')
  const excluded = loadExcluded(), evalTexts = loadEvalTexts()
  const addCsv = f => { const [h, ...rows] = readCsv(readFileSync(f, 'utf8')); for (const r of rows) for (const c of ['input', 'context']) if (h.indexOf(c) >= 0 && r[h.indexOf(c)]) { excluded.add(norm(r[h.indexOf(c)])); for (const p of piecesOf(r[h.indexOf(c)])) excluded.add(norm(p.text)) } }
  for (const f of files(SG_EVAL).filter(f => f.endsWith('.csv'))) addCsv(f)   // the eval pool, every origin
  for (const l of readFileSync(join(RUNS, '2026-12-04-semantic-goal-1/sample.jsonl'), 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l); for (const t of [r.input, ...messagesOf(r.context ?? '').map(m => m.text)]) { excluded.add(norm(t)); for (const p of piecesOf(t)) excluded.add(norm(p.text)) }
  }
  const segDev = join(RUNS, '2026-12-04-real-segments-dev/segments.csv')
  if (existsSync(segDev)) { const [h, ...rows] = readCsv(readFileSync(segDev, 'utf8')); for (const r of rows) if (r.length > 1) excluded.add(norm(r[h.indexOf('text')])) }
  for (const n of releasedNorms(norm)) excluded.delete(n)   // released texts (lib/dataset-paths.mjs releasedTexts: the old eval rows moved to training on 2026-12-08) are not excluded
  const stats = {rows: 0, rowsExcluded: 0, pieces: 0, piecesExcluded: 0, written: {train: 0, eval: 0}, act: {}, ref: {pointer: 0, none: 0, outside: 0}, person: {}, actWords: 0, refWords: 0, personWords: 0, byOrigin: {}}
  const lines = []
  for (const f of files(join(sg, 'train')).filter(f => f.endsWith('.csv')).sort()) {
    const [header, ...rows] = readCsv(readFileSync(f, 'utf8'))
    const src = f.slice(join(sg, 'train').length + 1).replace(/\/\d+\.csv$/u, '')
    for (const r of rows) {
      if (r.length < 2) continue
      const input = r[header.indexOf('input')], context = r[header.indexOf('context')] ?? ''
      if (!input?.trim() || !r[header.indexOf('accepted_by')]?.trim()) continue   // a row not judged yet holds no goal
      stats.rows++
      if (excluded.has(norm(input))) { stats.rowsExcluded++; continue }
      const sid = r[header.indexOf('source_id')] || input
      // who wrote the row's goals (for the counts per origin): generated dialogues, goals written by Qwen, rule goals
      // corrected by Qwen, rule goals accepted by judging, the rest (Codex or the rules, accepted by a judge)
      const by = r[header.indexOf('written_by')] ?? '', origin = by.startsWith('qwen-gen') ? 'qwen-gen (synthetic dialogues)' : by === 'qwen-write' ? 'qwen-write'
        : /qwen-(ref-)?fix/u.test(by) ? 'rules + qwen-fix/qwen-ref-fix' : src.startsWith('by-judging') || /^goal-rules/u.test(by) ? 'rules accepted by judging' : 'earlier (Codex or rules, judged)'
      const os = stats.byOrigin[origin] ??= {rows: 0, act: 0, actRare: 0, ref: 0, person: 0}
      os.rows++
      const split = parseInt(createHash('sha1').update(sid).digest('hex').slice(0, 8), 16) % 10 === 0 ? 'eval' : 'train'
      for (const p of rowLabels({context, input, goals: goalsOf(header, r), refs: refsOf(header, r)})) {
        stats.pieces++
        if (!p.words.length || p.words.length > 160) continue
        if (excluded.has(norm(p.text)) || evalTexts.excluded(p.text)) { stats.piecesExcluded++; continue }
        if (!p.act.some(x => x >= 0) && !p.ref.some(x => x !== -1) && !p.person.some(x => x >= 0)) continue
        for (const a of p.act) if (a >= 0) { stats.act[ACTS[a]] = (stats.act[ACTS[a]] ?? 0) + 1; stats.actWords++; os.act++; if (a !== 0 && a !== 7 && a !== 8) os.actRare++ }
        for (const x of p.ref) if (x !== -1) { stats.ref[x >= 0 ? 'pointer' : x === NONE ? 'none' : 'outside']++; stats.refWords++; os.ref++ }
        for (const x of p.person) if (x >= 0) { stats.person[PERSONS[x]] = (stats.person[PERSONS[x]] ?? 0) + 1; stats.personWords++; os.person++ }
        stats.written[split]++
        lines.push(JSON.stringify({...p, src, origin, sid: sid.slice(0, 64), split}))
      }
    }
  }
  writeFileSync(outFile, lines.join('\n') + '\n')
  writeFileSync(outFile.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(stats, null, 1) + '\n')
  console.log(JSON.stringify(stats))
}
