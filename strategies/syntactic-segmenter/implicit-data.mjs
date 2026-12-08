// Labels for the implicit-parts head (2026-12-08; strategies/syntactic-segmenter/implicit.py, docs/results/
// 2026-12-08-implicit-parts-head). Every label is made by code from data we already have; no LLM call per example
// (owner, 2026-12-08). The unit is the piece the syntax reader reads (goal-rules piecesOf), with the words and gaps of
// lib/syntax.mjs readerInput.
//
// Labels at the word that says the verb of an action wire (-1 elsewhere):
//   doer  who does it: a word index of the piece (the word of the doer's wire, the nearest occurrence before the verb,
//         else after), or a code: ABSENT (the wire has no doer), USER (the speaker, also when "I" is said), ASSISTANT
//         (the one addressed), OUTSIDE (the doer's word is not in this piece: an earlier sentence or turn, or nothing
//         in the text says it);
//   obj   what it is done to (`theme`, else `topic`), coded the same way.
// Label at the first word of a piece (-1 when nothing is known):
//   elided  1 when the piece states or asks something but holds no verb ("On Tuesday", "Coffee for me"), 0 when its
//           syntax reading has a verb.
//
// Sources (each line of the output names its source):
//   circuit  the accepted goal circuits of webmeet-dataset semantic-goal/train (the DeepSeek training filter of
//            lib/train-filter.mjs, as hints-data.mjs): every action wire whose verb word is in a piece;
//   repair   the same rows' goals that a judge-run rewrite replaced (column replaced_goals): a doer or object the
//            accepted rewrite has and the replaced goal lacked is a "missing part" (flag added=1 on that word);
//   corpus   corpus-annotations/train dialogue turns with their syntax reading (syntax/train/general/<source>):
//            an imperative clause with no subject: doer ASSISTANT (the implicit addressee); a turn that the corpus labels
//            with a goal type or slots and whose reading has no clause verb: elided 1, else 0; TreeDST: a value the
//            turn's state update adds (`added`) that the turn does not say but the context does: obj OUTSIDE at the
//            turn's first verb (the carried-over part).
// Held out: the rows of a dev file (--dev, the 700 training rows of goal-rules-roles/dev.csv, used for the measure
// against the rules) are left out of training; 1 in 10 other source ids is split "eval" (the head's own held-out).
// Never read: any eval/ folder, legacy/, the official benchmark (excluded as in hints-data.mjs).
//   node strategies/syntactic-segmenter/implicit-data.mjs <out.jsonl> [--dev dev.csv] [--corpus-rows 4000]
import {readFileSync, writeFileSync, readdirSync, statSync, existsSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {readerInput, parseCircuit} from '../../lib/syntax.mjs'
import {parseGoalCircuit, reachable, unresolvedThing} from '../../lib/semantic-goal.mjs'
import {baseForms} from '../../lib/goal-words.mjs'
import {piecesOf} from '../goal-rules/pieces.mjs'
import {messagesOf} from '../../lib/goal-session.mjs'
import {usableGoalsOf} from '../../lib/train-filter.mjs'
import {pronounOf} from './hints-data.mjs'
import {loadExcluded, norm} from './labels.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'
import {DATASET} from '../../lib/dataset-paths.mjs'

export const ABSENT = -2, OUTSIDE = -3, USER = -4, ASSISTANT = -5
export const CODES = {[ABSENT]: 'absent', [OUTSIDE]: 'outside', [USER]: 'user', [ASSISTANT]: 'assistant'}
const lower = s => s.toLowerCase()
const unq = raw => { try { return JSON.parse(raw) } catch { return raw.slice(1, -1) } }
const files = dir => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p] })
const VERBAL = new Set(['tense', 'aspect', 'modality', 'agent'])
const LINKS = new Set(['given', 'depends'])

/** Whether a word of the text can say a concept or name value (as hints-data.mjs matches). */
export function matches(word, value) {
  const w = lower(word), v = lower(value)
  if (!/[\p{L}\p{N}]/u.test(w)) return false
  if (w === v) return true
  const head = v.split(/[-\s]/u)[0]
  return baseForms(w).has(v) || baseForms(w).has(head) && head.length > 2
}
const inferredOf = w => new Set(w.slots.filter(([k]) => k === 'inferred').map(([, r]) => r.replace(/^"|"$/gu, '')))
const said = (w, key) => !inferredOf(w).has(key)
/** The words of a wire: its concept, else its names; [] when inferred or none. */
function wordsOfWire(w) {
  const c = w.slots.find(([k, r]) => k === 'concept' && r.startsWith('"'))
  if (c) return said(w, 'concept') ? unq(c[1]).split(/[\s-]+/u).filter(Boolean).slice(-1) : []
  const n = w.slots.filter(([k, r]) => k === 'name' && r.startsWith('"')).map(([, r]) => unq(r))
  return n.length && said(w, 'name') ? n.slice(-1).flatMap(x => x.split(/\s+/u)).slice(-1) : []
}
/** An action wire: a concept with a verbal key (tense, aspect, modality, agent) or a doer/object of an action. */
const isAction = w => w.slots.some(([k]) => VERBAL.has(k)) && w.slots.some(([k, r]) => k === 'concept' && r.startsWith('"'))

/** The goals of a row: [{wires, head}] from goal cells (typed column read first, as hints-data.mjs). */
export function goalsOfCells(header, r, only = null) {
  let typed = {}
  const ti = header.indexOf('typed')
  if (ti >= 0 && r[ti]) { try { typed = JSON.parse(r[ti]) } catch {} }
  const out = []
  header.forEach((h, k) => {
    if (!/^goal\d+$/u.test(h) || !r[k]?.trim() || only && !only.has(h)) return
    const g = goalOfSop(typed[h] ?? r[k]); if (g) out.push({...g, col: h})
  })
  return out
}
export function goalOfSop(sop) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return null }
  if (!wires.length) return null
  const own = reachable(wires, wires[0].id, {links: false})
  return {wires: wires.filter(w => own.has(w.id)), head: wires[0]}
}

/**
 * The doer and object labels of the action wires of a row's goals, per piece of the input.
 * -> [{text, words, gaps, doer, obj, verbs: [{i, concept, doer, obj, doerKind, objKind}]}]
 */
export function verbLabels({context = '', input, goals}) {
  const pieces = piecesOf(input).filter(p => !p.attachment).map(p => ({text: p.text, ...readerInput(p.text)}))
  const contextWords = messagesOf(context).flatMap(m => readerInput(m.text).words)
  const out = pieces.map(P => ({text: P.text, words: P.words, gaps: P.gaps.map(g => g.slice(0, 3)), doer: P.words.map(() => -1), obj: P.words.map(() => -1), verbs: []}))
  const taken = pieces.map(() => new Set())
  for (const g of goals) {
    const byId = new Map(g.wires.map(w => [w.id, w]))
    for (const w of g.wires) {
      if (!isAction(w) || !said(w, 'concept')) continue
      const concept = unq(w.slots.find(([k]) => k === 'concept')[1])
      // the verb's word: the first piece (and word) not yet taken that says the concept
      let pi = -1, vi = -1
      for (let p = 0; p < pieces.length && pi < 0; p++) for (let i = 0; i < pieces[p].words.length; i++)
        if (!taken[p].has(i) && matches(pieces[p].words[i], concept)) { pi = p; vi = i; break }
      if (pi < 0) continue
      taken[pi].add(vi)
      const P = pieces[pi], code = key => {
        const slot = w.slots.find(([k]) => k === key)
        if (!slot) return [ABSENT, 'absent']
        const kind = said(w, key) ? 'said' : 'inferred'
        const raw = slot[1]
        if (raw === 'user') return [USER, kind]
        if (raw === 'assistant') return [ASSISTANT, kind]
        let target = null, words = []
        if (raw.startsWith('$')) { target = byId.get(raw.slice(1)); if (!target) return [OUTSIDE, kind]; words = wordsOfWire(target) }
        else if (raw.startsWith('"')) words = unq(raw).split(/\s+/u).slice(-1)
        else return [null, null]
        // an unresolved thing (a pronoun's criteria): the pronoun word of the piece before the verb, else outside
        if (target && !words.length && unresolvedThing(target)) {
          const prons = P.words.map((x, j) => [x, j]).filter(([x, j]) => j !== vi && pronounOf(x)?.person === 'third')
          const before = prons.filter(([, j]) => j < vi)
          const j = (before.at(-1) ?? prons[0])?.[1]
          return j === undefined ? [OUTSIDE, kind] : [j, kind]
        }
        const occ = words.length ? P.words.map((x, j) => j !== vi && words.some(v => matches(x, v)) ? j : -1).filter(j => j >= 0) : []
        if (occ.length) { const b = occ.filter(j => j < vi); return [b.length ? b.at(-1) : occ[0], kind] }
        // a thing said earlier and taken up here by a pronoun ("Yesterday, he listened"): the said pronoun is the
        // word (the rules bind it); the doer's nearest before the verb, the object's nearest after
        if (kind === 'said') {
          const prons = P.words.map((x, j) => j !== vi && pronounOf(x)?.person === 'third' ? j : -1).filter(j => j >= 0)
          const j = key === 'agent' ? prons.filter(j => j < vi).at(-1) : prons.find(j => j > vi)
          if (j !== undefined) return [j, kind]
        }
        return [OUTSIDE, kind]
      }
      const [d, dk] = code('agent')
      let [o, ok] = code('theme')
      if (o === ABSENT) [o, ok] = code('topic')
      if (d === null || o === null) continue
      out[pi].doer[vi] = d; out[pi].obj[vi] = o
      out[pi].verbs.push({i: vi, concept, doer: d, obj: o, doerKind: dk, objKind: ok})
    }
  }
  return out
}

// ---- main
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), named = {}, pos = []
  for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else pos.push(args[i]) }
  const outFile = pos[0]
  if (!outFile) { console.error('usage: implicit-data.mjs <out.jsonl> [--dev dev.csv] [--corpus-rows N]'); process.exit(1) }
  const excluded = loadExcluded(), evalTexts = loadEvalTexts()
  const devInputs = new Set()
  if (named.dev) { const [h, ...rows] = readCsv(readFileSync(named.dev, 'utf8')); for (const r of rows) if (r.length > 1) devInputs.add(norm(r[h.indexOf('input')])) }
  const splitOf = sid => parseInt(createHash('sha1').update(sid).digest('hex').slice(0, 8), 16) % 10 === 0 ? 'eval' : 'train'
  const stats = {circuit: {rows: 0, pieces: 0, verbs: 0, doer: {}, obj: {}, doerInferred: 0, objInferred: 0}, repair: {rows: 0, goals: 0, doerAdded: 0, objAdded: 0},
    corpus: {}, devRowsLeftOut: 0, piecesExcluded: 0, written: {train: 0, eval: 0}}
  const lines = []
  const keep = p => p.words.length && p.words.length <= 160 && !excluded.has(norm(p.text)) && !evalTexts.excluded(p.text)
  const tally = (o, k) => { o[k] = (o[k] ?? 0) + 1 }
  const kindName = x => x >= 0 ? 'pointer' : CODES[x]
  // 1 + 2: semantic-goal/train circuits and repairs
  const sgTrain = join(DATASET, 'semantic-goal', 'train')
  for (const f of files(sgTrain).filter(f => f.endsWith('.csv')).sort()) {
    const [header, ...rows] = readCsv(readFileSync(f, 'utf8'))
    const src = f.slice(sgTrain.length + 1).replace(/\/\d+\.csv$/u, '')
    const col = name => header.indexOf(name)
    for (const r of rows) {
      if (r.length < 2) continue
      const input = r[col('input')], context = r[col('context')] ?? ''
      if (!input?.trim() || !r[col('accepted_by')]?.trim()) continue
      if (excluded.has(norm(input))) continue
      if (devInputs.has(norm(input))) { stats.devRowsLeftOut++; continue }
      const sid = r[col('source_id')] || input, split = splitOf(sid)
      const use = usableGoalsOf(header, r)
      const goals = goalsOfCells(header, r, use?.cols)
      if (!goals.length) continue
      stats.circuit.rows++
      const pieces = verbLabels({context, input, goals})
      // repair: the replaced goal of a column against its accepted rewrite, verb by verb (same piece, same word)
      const added = new Map()   // piece text -> Set of "i:doer" / "i:obj"
      const rep = col('replaced_goals') >= 0 && r[col('replaced_goals')] ? (() => { try { return JSON.parse(r[col('replaced_goals')]) } catch { return null } })() : null
      if (rep) {
        stats.repair.rows++
        for (const g of goals) {
          const old = rep[g.col]?.[0]?.sop; if (!old) continue
          const og = goalOfSop(old); if (!og) continue
          stats.repair.goals++
          const before = verbLabels({context, input, goals: [og]}), after = verbLabels({context, input, goals: [g]})
          after.forEach((P, k) => {
            for (const v of P.verbs) {
              const o = before[k]?.verbs.find(x => x.i === v.i)
              const set = added.get(P.text) ?? added.set(P.text, new Set()).get(P.text)
              if (v.doer !== ABSENT && (!o || o.doer === ABSENT)) { set.add(v.i + ':doer'); stats.repair.doerAdded++ }
              if (v.obj !== ABSENT && (!o || o.obj === ABSENT)) { set.add(v.i + ':obj'); stats.repair.objAdded++ }
            }
          })
        }
      }
      for (const P of pieces) {
        if (!P.verbs.length) continue
        if (!keep(P)) { stats.piecesExcluded++; continue }
        stats.circuit.pieces++
        for (const v of P.verbs) {
          stats.circuit.verbs++; tally(stats.circuit.doer, kindName(v.doer)); tally(stats.circuit.obj, kindName(v.obj))
          if (v.doerKind === 'inferred') stats.circuit.doerInferred++
          if (v.objKind === 'inferred') stats.circuit.objInferred++
        }
        const a = added.get(P.text) ?? new Set()
        const addedArr = P.words.map((_, i) => a.has(i + ':doer') || a.has(i + ':obj') ? 1 : 0)
        stats.written[split]++
        lines.push(JSON.stringify({text: P.text, words: P.words, gaps: P.gaps, doer: P.doer, obj: P.obj, elided: P.words.map(() => -1), added: addedArr,
          source: addedArr.some(Boolean) ? 'repair' : 'circuit', src, sid: sid.slice(0, 64), split, verbs: P.verbs}))
      }
    }
  }
  // 3: corpus-annotations dialogue turns with their syntax readings
  const CORPORA = (named.corpora ?? 'treedst,smcalflow,multiwoz,sgd,taskmaster,topv2,snips-nlu-benchmark').split(',')
  const cap = Number(named['corpus-rows'] ?? 4000)
  const caTrain = join(DATASET, 'corpus-annotations', 'train')
  const ENTITY_SLOT = /name|title|event|restaurant|hotel|attraction|movie|song|artist|contact|person|recipient|object/iu
  for (const source of CORPORA) {
    const st = stats.corpus[source] = {rows: 0, read: 0, imperative: 0, elided: 0, verb: 0, carried: 0}
    const synDir = join(DATASET, 'syntax', 'train', 'general', source)
    if (!existsSync(synDir)) { st.noSyntax = true; continue }
    // the candidate turns first (spread over the files), then only their readings
    const caFiles = files(join(caTrain, source)).filter(f => f.endsWith('.csv')).sort()
    const step = Math.max(1, Math.floor(caFiles.length / Math.ceil(cap * 3 / 100)))
    const cand = []
    for (let k = 0; k < caFiles.length; k += step) {
      const [h, ...rows] = readCsv(readFileSync(caFiles[k], 'utf8'))
      for (const r of rows) if (r.length > 1) cand.push([h, r])
    }
    const want = new Set(cand.map(([h, r]) => r[h.indexOf('input')]))
    const sop = new Map()
    for (const f of files(synDir).filter(f => f.endsWith('.csv'))) { const [h, ...rows] = readCsv(readFileSync(f, 'utf8')); const ti = h.indexOf('text'), si = h.indexOf('sop'); for (const r of rows) if (r[si] && want.has(r[ti])) sop.set(r[ti], r[si]) }
    console.error(source, 'candidates', cand.length, 'with a reading', sop.size)
    {
      const c0 = cand
      for (const [h, r] of c0) {
      const c = name => h.indexOf(name)
      {
        if (st.rows >= cap) break
        const input = r[c('input')], context = r[c('context')] ?? ''
        if (!input?.trim() || excluded.has(norm(input)) || devInputs.has(norm(input))) continue
        const pieces = piecesOf(input).filter(p => !p.attachment)
        if (pieces.length !== 1) continue                 // one piece: the turn's labels belong to it
        const P = {text: pieces[0].text, ...readerInput(pieces[0].text)}
        if (!keep(P)) continue
        const circuit = sop.get(input) ?? sop.get(P.text)
        if (!circuit) continue
        let wires; try { wires = parseCircuit(circuit) } catch { continue }
        st.rows++
        const n = P.words.length, doer = new Array(n).fill(-1), obj = new Array(n).fill(-1), elided = new Array(n).fill(-1)
        const clauses = wires.filter(w => w.type === 'syntax.clause' && w.slots.some(([k]) => k === 'verb'))
        const goalTypes = (() => { try { return JSON.parse(r[c('goal_types')] || '[]') } catch { return [] } })()
        const roles = (() => { try { return JSON.parse(r[c('roles')] || '[]') } catch { return [] } })()
        const verbAt = w => { const v = unq(w.slots.find(([k]) => k === 'verb')[1]).split(/\s+/u).at(-1); return P.words.findIndex(x => lower(x) === lower(v)) }
        if (clauses.length) { elided[0] = 0; st.verb++ }
        else if (goalTypes.length || roles.length) { elided[0] = 1; st.elided++ }
        for (const w of clauses) {
          const form = w.slots.find(([k]) => k === 'form')?.[1]
          if (form === 'imperative' && !w.slots.some(([k]) => k === 'subject')) { const i = verbAt(w); if (i >= 0) { doer[i] = ASSISTANT; st.imperative++ } }
        }
        // 2026-12-08: the carry-over labels are off by default (--carried yes keeps them): they sit on the first verb, not
        // on the verb that takes the thing; the spot check judged 1 of 5 right (docs/results/2026-12-08-implicit-parts-head)
        if (source === 'treedst' && clauses.length && named.carried === 'yes') {
          let orig; try { orig = JSON.parse(r[c('original')]) } catch { orig = null }
          const ctx = lower(context), here = lower(input)
          for (const path of orig?.added ?? []) {
            const parts = path.split('/'), value = parts.at(-1), slot = parts.at(-3) ?? ''
            if (!ENTITY_SLOT.test(slot) || !/\p{L}/u.test(value) || value.length < 3) continue
            if (here.includes(lower(value)) || !ctx.includes(lower(value))) continue
            const i = verbAt(clauses[0])
            if (i >= 0 && !wires.some(x => x.type === 'syntax.nominal' && clauses[0].slots.some(([k, ref]) => k === 'complement' && ref === '$' + x.id))) { obj[i] = OUTSIDE; st.carried++ }
            break
          }
        }
        const split = splitOf(r[c('source_id')] || input)
        stats.written[split]++
        lines.push(JSON.stringify({text: P.text, words: P.words, gaps: P.gaps.map(g => g.slice(0, 3)), doer, obj, elided, added: new Array(n).fill(0), source: 'corpus', src: source, sid: (r[c('source_id')] || '').slice(0, 64), split}))
      }
      }
    }
  }
  writeFileSync(outFile, lines.join('\n') + '\n')
  writeFileSync(outFile.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(stats, null, 1))
  console.log(JSON.stringify(stats, null, 1))
}
