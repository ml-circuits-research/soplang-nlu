// Hint-head data from the human labels of the public corpora (webmeet-dataset corpus-annotations/, its README): the same
// piece/label records as hints-data.mjs writes (hints.py trains on them), computed from the corpora's own annotations
// instead of our judged goal circuits. The functions of hints-data.mjs are used by import only.
//
// Labels per word (-1 = no label), as in hints-data.mjs:
//   act     only turns with ONE goal type (goal_types) that are ONE piece (strategies/goal-rules piecesOf): the type is put
//           on the word the goal stands for, found in the syntax reading of the text (syntax.clause / syntax.nominal):
//             - agreement, disagreement, acknowledgement, expressive: the first answer or greeting word of the piece from a
//               closed list of function words (yes, no, okay, thanks, ...); else as below;
//             - correction: a clause whose verb is "mean"/"meant", else as below;
//             - the clause: interrogative before imperative before a declarative clause whose verb is a wish verb
//               ("want", "like", "need" ...) before any other declarative clause before a fragment; on a tie, the clauses
//               that are no end of a relation; still more than one: no label. In that clause: a wish verb hands over to
//               the clause it takes with "to" ("I need to post" -> post, as the semantic-goal rows write it); a form of
//               "be" gives the head of its complement or subject when that is no pronoun or question word ("what is the
//               best receiver" -> receiver); a fragment gives the head of its first nominal; otherwise the verb.
//           Turns with several goal types, and turns of several pieces, give no act label (no rule ties each type to a
//           piece). MultiWOZ's user acts were written by heuristics: that source gets a smaller cap.
//   ref     `refs` entries whose word is a third-person pronoun or a pointing word said alone (hints-data pronounOf):
//             - `same`, antecedent offsets in the same piece -> the antecedent's head word (the named antecedent first
//               when the nearest one is a pronoun of another piece); antecedent in another piece of the input -> OUTSIDE;
//             - `same` with no offsets (TreeDST: the antecedent is a type, "restaurant") -> the last word before the
//               pronoun that says that type, else no label;
//             - `outside` -> OUTSIDE; except a person pronoun ("he", "her") of a word chosen by `word_by` (SMCalFlow,
//               TreeDST guesses) after a capitalised word of the same piece ("Cora and her boss"): no label;
//             - `unknown` (GAP "neither"), WinoGrande blanks: no label;
//             - NONE (no referent): GUM only, whose coreference marks every mention: an "it" that is no mention, or a
//               mention of no chain whose information status is "new" ("may it please the court").
//   person  at pronouns: speaker (I, me, my), addressee (you), group (we, they, a plural), third.
// A piece is written when it has an act or a ref label.
//
// Never trained on eval: rows of corpus-annotations/eval are read only by `eval`; `train` leaves out every text of the
// held-out places (labels.mjs loadExcluded: every eval folder of the dataset, corpus-annotations/eval included; the
// near duplicates of cutter/eval-texts.mjs) and the held-out pieces of a hints data file given with --heldout.
//
//   node hints-data-corpus.mjs train <out.jsonl> [--cap 20000] [--cap-multiwoz 5000] [--heldout <hints data.jsonl>]
//   node hints-data-corpus.mjs eval-texts <texts.jsonl> [--cap 500]     # eval texts that need a syntax reading
//   node hints-data-corpus.mjs read <texts.jsonl> <readings.jsonl>      # brainVSS on the CPU, greedy (beam 1)
//   node hints-data-corpus.mjs eval <out.jsonl> --readings <readings.jsonl> [--cap 500]
import {readFileSync, writeFileSync, readdirSync, existsSync, appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {readerInput, wordsOf, parseCircuit} from '../../lib/syntax.mjs'
import {piecesOf} from '../goal-rules/pieces.mjs'
import {loadExcluded, norm} from './labels.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'
import {DATASET, CA_TRAIN, CA_EVAL} from '../../lib/dataset-paths.mjs'
import {ACTS, PERSONS, NONE, OUTSIDE, pronounOf} from './hints-data.mjs'

const lower = s => s.toLowerCase()
const sha = s => parseInt(createHash('sha1').update(s).digest('hex').slice(0, 8), 16)
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }

// ---- closed word lists (function words only: answer words, greetings, wish verbs, the copula, question words)
const TYPE_WORDS = {
  agreement: new Set(['yes', 'yeah', 'yep', 'yup', 'sure', 'ok', 'okay', 'alright', 'absolutely', 'definitely', 'certainly']),
  disagreement: new Set(['no', 'nope', 'nah']),
  acknowledgement: new Set(['ok', 'okay', 'alright', 'yes', 'yeah']),
  expressive: new Set(['thanks', 'thank', 'hello', 'hi', 'hey', 'bye', 'goodbye', 'sorry', 'cheers', 'wow']),
}
const WISH = new Set(['want', 'wanna', 'like', 'love', 'need', 'wish', 'hope', 'prefer', "'d"])
const BE = new Set(['be', 'is', 'are', 'am', 'was', 'were', "'s", "'re", "'m", 'been', 'being'])
const WH = new Set(['what', 'which', 'who', 'whom', 'whose', 'where', 'when', 'why', 'how', 'there', 'that', 'anything', 'something', 'one'])
const MEAN = new Set(['mean', 'meant'])
const HEAD_STOP = new Set(['of', 'who', 'which', 'that', 'whose', 'with', 'in', 'on', 'at', 'for', 'from', 'to', "'s", 'by', 'about', 'as', 'like'])
const DETERMINERS = new Set(['the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'some', 'any'])

// ---- the main word of a one-goal piece, from its syntax reading
const unq = v => v?.startsWith('"') ? JSON.parse(v) : v
function readingOf(sop) {
  const wires = parseCircuit(sop), byId = new Map(wires.map(w => [w.id, w]))
  const one = (w, k) => unq(w.slots.find(([key]) => key === k)?.[1] ?? null)
  const all = (w, k) => w.slots.filter(([key]) => key === k).map(([, v]) => v)
  const ref = v => v?.startsWith('$') ? byId.get(v.slice(1)) : null
  const ends = new Set(), relFrom = new Map()
  for (const w of wires) if (w.type === 'syntax.relation') {
    const to = ref(one(w, 'to')), from = ref(one(w, 'from'))
    if (to) ends.add(to.id)
    if (from && to) (relFrom.get(from.id) ?? relFrom.set(from.id, []).get(from.id)).push({to, markers: all(w, 'marker').map(unq).map(lower)})
  }
  return {wires, byId, one, all, ref, ends, relFrom, clauses: wires.filter(w => w.type === 'syntax.clause')}
}
/** the word a clause stands for (see the header), or null */
function clauseWord(R, c, depth = 0) {
  const verb = R.one(c, 'verb'), form = R.one(c, 'form')
  const nominalHead = n => { if (!n) return null; if (n.type === 'syntax.coordination') n = R.ref(R.all(n, 'conjunct')[0]); if (!n || n.type !== 'syntax.nominal') return null
    const h = R.one(n, 'head'); return h && !WH.has(lower(h)) && !pronounOf(h) && !/^(i|you|we|me|us)$/iu.test(h) ? h : null }
  if (!verb) return form === 'fragment' ? nominalHead(R.ref(R.all(c, 'complement')[0])) : null
  const v = lower(verb)
  if (WISH.has(v) && depth < 3) {
    const next = (R.relFrom.get(c.id) ?? []).find(r => r.to.type === 'syntax.clause' && R.one(r.to, 'form') === 'nonfinite')
    if (next) return clauseWord(R, next.to, depth + 1)
  }
  if (BE.has(v)) {
    for (const n of R.all(c, 'complement')) { const h = nominalHead(R.ref(n)); if (h) return h }
    return nominalHead(R.ref(R.one(c, 'subject')))
  }
  return verb
}
function mainWord(sop, type) {
  let R
  try { R = readingOf(sop) } catch { return null }
  if (type === 'correction') { const m = R.clauses.find(c => MEAN.has(lower(R.one(c, 'verb') ?? ''))); if (m) return R.one(m, 'verb') }
  const rank = c => { const f = R.one(c, 'form'), v = lower(R.one(c, 'verb') ?? '')
    return f === 'interrogative' ? 0 : f === 'imperative' ? 1 : f === 'declarative' && WISH.has(v) ? 2 : f === 'declarative' ? 3 : f === 'fragment' ? 4 : 9 }
  const cands = R.clauses.filter(c => rank(c) < 9)
  if (!cands.length) return null
  const best = Math.min(...cands.map(rank))
  let top = cands.filter(c => rank(c) === best)
  if (top.length > 1) top = top.filter(c => !R.ends.has(c.id))
  return top.length === 1 ? clauseWord(R, top[0]) : null
}
/** act labels of a one-goal, one-piece turn: [index, type] or null */
function actOf(words, type, sop) {
  const lw = words.map(lower)
  if (TYPE_WORDS[type]) { const i = lw.findIndex(w => TYPE_WORDS[type].has(w)); if (i >= 0) return i }
  if (!sop) return null
  const m = mainWord(sop, type)
  if (!m) return null
  const first = wordsOf(m)[0]?.text
  const i = first ? lw.indexOf(lower(first)) : -1
  return i >= 0 ? i : null
}

// ---- references
/** the head word index of a span [s, e) of the piece's words (offsets relative to the piece) */
function headIndex(ws, s, e) {
  const idx = ws.map((w, i) => i).filter(i => ws[i].start >= s && ws[i].end <= e)
  if (!idx.length) return null
  let cut = idx.length
  // the head noun ends before a preposition, a relative word, or a participle after a noun ("the main point made in")
  const content = k => idx.slice(0, k).some(i => !DETERMINERS.has(lower(ws[i].text)))
  for (let k = 1; k < idx.length; k++) { const w = lower(ws[idx[k]].text); if (HEAD_STOP.has(w) || content(k) && /..(ed|ing)$/u.test(w) && k + 1 < idx.length) { cut = k; break } }
  const kept = idx.slice(0, cut).filter(i => !DETERMINERS.has(lower(ws[i].text)) || idx.length === 1)
  return kept.length ? kept.at(-1) : idx[0]
}
const personOf = (pr, plural) => PERSONS.indexOf(pr.person === 'speaker' ? (pr.plural ? 'group' : 'speaker') : pr.person === 'addressee' ? 'addressee' : plural ? 'group' : 'third')

/** the pieces of a row with labels: [{text, words, gaps, act, ref, person, why}] */
export function rowPieces(src, r, readings, {acts = true} = {}) {
  const input = r.input
  let goals = []; try { goals = JSON.parse(r.goal_types || '[]') } catch {}
  let refs = []; try { refs = JSON.parse(r.refs || '[]') } catch {}
  let orig = null
  const pieces = []
  let cursor = 0
  for (const p of piecesOf(input)) {
    const at = input.indexOf(p.text, cursor)
    if (at < 0) return []                       // pieces not found in order: no offsets, no labels
    cursor = at + p.text.length
    if (p.attachment) continue
    const {words, gaps} = readerInput(p.text), ws = wordsOf(p.text)
    if (ws.length !== words.length) return []
    pieces.push({text: p.text, start: at, end: at + p.text.length, words, gaps, ws, act: new Array(words.length).fill(-1), ref: new Array(words.length).fill(-1), person: new Array(words.length).fill(-1), why: []})
  }
  if (!pieces.length) return []
  // act
  if (acts && goals.length === 1 && pieces.length === 1 && ACTS.includes(goals[0])) {
    const P = pieces[0], sop = readings.get(norm(P.text)) ?? readings.get(norm(input)) ?? null
    const i = actOf(P.words, goals[0], sop)
    if (i !== null) { P.act[i] = ACTS.indexOf(goals[0]); P.why.push(sop ? 'act' : 'act-word') }
  }
  // ref
  const pieceAt = off => pieces.find(P => off >= P.start && off < P.end)
  const labelled = new Set()
  for (const d of refs) {
    if (d.kind === 'blank' || !d.word || d.start == null || d.refers === 'unknown') continue
    const pr = pronounOf(d.word)
    if (!pr || pr.person !== 'third' || /\s/u.test(d.word.trim())) continue
    const P = pieceAt(d.start); if (!P) continue
    const i = P.ws.findIndex(w => w.start === d.start - P.start); if (i < 0) continue
    if (pr.pointing && i + 1 < P.words.length && /^\p{L}/u.test(P.words[i + 1]) && !P.gaps[i + 1]) continue      // "this book": a determiner
    let to = null
    if (d.refers === 'outside') {
      if (d.word_by && pr.referent === 'person' && P.words.slice(1, i).some(w => /^\p{Lu}/u.test(w))) continue
      to = OUTSIDE
    } else if (d.refers === 'same') {
      let s = d.antecedent_start, e = d.antecedent_end
      // the nearest antecedent is a pronoun (any person: "my whim, he said"): the named one, in this piece or OUTSIDE;
      // no named one: no label
      const ante = String(d.antecedent ?? '').trim()
      if (s != null && (pronounOf(ante) || /^(i|me|my|mine|you|your|yours|we|us|our|ours|myself|yourself|ourselves)$/iu.test(ante))) {
        if (!d.antecedent_named) continue
        const k = input.lastIndexOf(d.antecedent_named, d.start)
        if (k >= P.start && k + d.antecedent_named.length <= P.end) { s = k; e = k + d.antecedent_named.length } else { s = e = null; to = OUTSIDE }
      }
      if (to === OUTSIDE) {} else if (s != null && e != null) {
        if (s >= P.start && e <= P.end) to = headIndex(P.ws, s - P.start, e - P.start)
        else if (s >= 0 && e <= input.length) to = OUTSIDE
      } else if (d.antecedent && d.antecedent_start == null && d.antecedent_named === undefined) {
        // a type ("restaurant", "calendarEvent"): the last word before the pronoun that says it
        const typeWords = String(d.antecedent).replace(/([a-z])([A-Z])/gu, '$1 $2').toLowerCase().split(/\s+/u)
        for (let j = i - 1; j >= 0; j--) if (typeWords.includes(lower(P.words[j]).replace(/s$/u, ''))) { to = j; break }
      }
      if (to === i) to = null
    }
    if (to === null) continue
    P.ref[i] = to; labelled.add(P.start + ':' + i); P.why.push('ref')
    P.person[i] = personOf(pr, pr.plural)
  }
  // NONE: GUM marks every mention
  if (src === 'gum') {
    try { orig = JSON.parse(r.original) } catch {}
    const ments = orig?.mentions ?? []
    for (const P of pieces) P.ws.forEach((w, i) => {
      if (lower(w.text) !== 'it' || P.ref[i] !== -1) return
      const off = P.start + w.start
      const m = ments.find(m => m.start === off && m.end === off + 2)
      if (!m || !m.chain && !(m.links ?? []).length && m.infstat === 'new') { P.ref[i] = NONE; P.person[i] = PERSONS.indexOf('third'); P.why.push('none') }
    })
  }
  // person at the other pronouns of the written pieces
  for (const P of pieces) if (P.why.length) P.words.forEach((w, i) => {
    if (P.person[i] >= 0) return
    const pr = pronounOf(w); if (!pr || pr.pointing) return
    P.person[i] = personOf(pr, pr.plural)
  })
  return pieces.filter(P => P.why.length).map(P => ({text: P.text, words: P.words, gaps: P.gaps.map(g => g.slice(0, 3)), act: P.act, ref: P.ref, person: P.person, why: [...new Set(P.why)]}))
}

// ---- reading the layer
const SOURCES = dir => readdirSync(dir).filter(s => existsSync(join(dir, s))).sort()
function* rowsOf(dir) {
  for (const f of readdirSync(dir).filter(f => f.endsWith('.csv')).sort()) {
    const [h, ...rows] = readCsv(readFileSync(join(dir, f), 'utf8'))
    for (const r of rows) if (r.length > 1) yield Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))
  }
}
const oneGoalOnePiece = r => { try { return JSON.parse(r.goal_types || '[]').length === 1 && piecesOf(r.input).filter(p => !p.attachment).length === 1 } catch { return false } }

/** syntax readings of the syntax layer's training messages, for the texts wanted (norm -> sop) */
function syntaxReadings(wanted) {
  const out = new Map(), root = join(DATASET, 'syntax/train/general')
  for (const s of SOURCES(root)) for (const r of rowsOf(join(root, s))) {
    const n = norm(r.text ?? ''); if (wanted.has(n) && r.sop && !out.has(n)) out.set(n, r.sop)
  }
  return out
}

function stats(lines) {
  const st = {pieces: lines.length, act: {}, actWords: 0, ref: {pointer: 0, none: 0, outside: 0}, person: {}, bySource: {}}
  for (const l of lines) {
    const s = st.bySource[l.src] ??= {pieces: 0, act: 0, ref: 0}; s.pieces++
    for (const a of l.act) if (a >= 0) { st.act[ACTS[a]] = (st.act[ACTS[a]] ?? 0) + 1; st.actWords++; s.act++ }
    for (const x of l.ref) if (x !== -1) { st.ref[x >= 0 ? 'pointer' : x === NONE ? 'none' : 'outside']++; s.ref++ }
    for (const x of l.person) if (x >= 0) st.person[PERSONS[x]] = (st.person[PERSONS[x]] ?? 0) + 1
  }
  return st
}

// ---- main
const mode = process.argv[2]
if (import.meta.url === `file://${process.argv[1]}`) {
  if (mode === 'train') {
    const out = process.argv[3], cap = Number(arg('--cap', 20000)), capMw = Number(arg('--cap-multiwoz', 5000))
    const excluded = loadExcluded(), evalTexts = loadEvalTexts()
    const heldout = arg('--heldout')
    if (heldout) for (const l of readFileSync(heldout, 'utf8').split('\n')) if (l.trim()) { const r = JSON.parse(l); if (r.split === 'eval') excluded.add(norm(r.text)) }
    const skip = {rowsExcluded: 0, piecesExcluded: 0}
    // the syntax readings of the one-goal one-piece turns
    const wanted = new Set()
    for (const s of SOURCES(CA_TRAIN)) for (const r of rowsOf(join(CA_TRAIN, s))) if (oneGoalOnePiece(r)) { wanted.add(norm(r.input)); for (const p of piecesOf(r.input)) wanted.add(norm(p.text)) }
    const readings = syntaxReadings(wanted)
    console.error(`one-goal one-piece texts ${wanted.size}, with a syntax reading ${readings.size}`)
    const lines = [], coverage = {}
    for (const s of SOURCES(CA_TRAIN)) {
      const mine = [], cov = coverage[s] = {rows: 0, oneGoalOnePiece: 0, withReading: 0, actLabelled: 0}
      for (const r of rowsOf(join(CA_TRAIN, s))) {
        cov.rows++
        if (excluded.has(norm(r.input))) { skip.rowsExcluded++; continue }
        if (oneGoalOnePiece(r)) { cov.oneGoalOnePiece++; if (readings.has(norm(r.input)) || readings.has(norm(piecesOf(r.input)[0].text))) cov.withReading++ }
        for (const p of rowPieces(s, r, readings)) {
          if (!p.words.length || p.words.length > 160) continue
          if (excluded.has(norm(p.text)) || evalTexts.excluded(p.text)) { skip.piecesExcluded++; continue }
          if (p.act.some(a => a >= 0)) cov.actLabelled++
          mine.push({...p, src: 'corpus/' + s, origin: 'corpus-annotations', sid: String(r.source_id).slice(0, 64), split: 'train'})
        }
      }
      // cap per source: a fixed draw by the hash of the source id and text
      const c = s === 'multiwoz' ? capMw : cap
      // pieces with a reference label first (they are few), then the rest
      const hasRef = p => p.ref.some(x => x !== -1) ? 0 : 1
      mine.sort((a, b) => hasRef(a) - hasRef(b) || sha(a.sid + a.text) - sha(b.sid + b.text))
      lines.push(...mine.slice(0, c)); cov.written = Math.min(c, mine.length); cov.labelledPieces = mine.length
      console.error(s, JSON.stringify(cov))
    }
    writeFileSync(out, lines.map(l => JSON.stringify(l)).join('\n') + '\n')
    const st = {...stats(lines), skip, coverage, cap, capMultiwoz: capMw}
    writeFileSync(out.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(st, null, 1) + '\n')
    console.log(JSON.stringify({pieces: st.pieces, act: st.actWords, ref: st.ref}))
  } else if (mode === 'eval-texts') {
    const out = process.argv[3], cap = Number(arg('--cap', 500)), texts = []
    for (const s of SOURCES(CA_EVAL)) {
      const mine = []
      for (const r of rowsOf(join(CA_EVAL, s))) if (oneGoalOnePiece(r)) mine.push(piecesOf(r.input).find(p => !p.attachment).text)
      mine.sort((a, b) => sha(a) - sha(b))
      texts.push(...mine.slice(0, cap).map(text => ({src: s, text})))
    }
    writeFileSync(out, texts.map(t => JSON.stringify(t)).join('\n') + '\n')
    console.log(texts.length, 'texts')
  } else if (mode === 'read') {
    const [inp, out] = process.argv.slice(3)
    const {brainvss} = await import('../brainvss/index.mjs')
    const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).text) : [])
    const r = await brainvss.open({beam: 1})
    let n = 0
    for (const l of readFileSync(inp, 'utf8').split('\n').filter(Boolean)) {
      const {text} = JSON.parse(l); if (done.has(text)) continue
      let sop = null; try { const a = await r.analyse(text); sop = a.analyses?.[0]?.sop ?? null } catch {}
      appendFileSync(out, JSON.stringify({text, sop}) + '\n'); done.add(text)
      if (++n % 200 === 0) console.error(n, 'read')
    }
    await r.close?.()
    process.exit(0)
  } else if (mode === 'eval') {
    const out = process.argv[3], cap = Number(arg('--cap', 500))
    const readings = new Map()
    for (const l of readFileSync(arg('--readings'), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (r.sop) readings.set(norm(r.text), r.sop) }
    const lines = []
    for (const s of SOURCES(CA_EVAL)) {
      const mine = []
      for (const r of rowsOf(join(CA_EVAL, s))) {
        // acts only where the text was read (the capped draw of eval-texts); refs on every row
        const one = oneGoalOnePiece(r), read = one && readings.has(norm(piecesOf(r.input).find(p => !p.attachment).text))
        for (const p of rowPieces(s, r, read ? readings : new Map(), {acts: read})) if (p.words.length && p.words.length <= 160)
          mine.push({...p, src: 'corpus-eval/' + s, origin: 'corpus-annotations eval', sid: String(r.source_id).slice(0, 64), split: 'eval'})
      }
      mine.sort((a, b) => sha(a.sid + a.text) - sha(b.sid + b.text))
      // refs pieces are kept whole; act-only pieces are already capped by the reading draw
      lines.push(...mine)
    }
    writeFileSync(out, lines.map(l => JSON.stringify(l)).join('\n') + '\n')
    const st = stats(lines)
    writeFileSync(out.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(st, null, 1) + '\n')
    console.log(JSON.stringify({pieces: st.pieces, act: st.act, ref: st.ref}))
  } else if (mode === 'nounkind') {
    // the kind of the thing a noun or name stands for (nounkind.py): person, animal, group (an organisation), thing.
    // GUM entity types (person, animal, organization; the rest: thing), LitBank (PER; ORG: group; FAC, GPE, LOC, VEH:
    // thing), GAP (the two names of each snippet: person). The head word of each mention (headIndex); pronouns and
    // relative words give no label. Chain check: a mention whose chain (same document) holds "he"/"she"/"who" ... and
    // whose type is no person, or whose type is person and whose chain holds only "it"/"which": no label.
    // train: GUM train, GAP train, LitBank train less every 10th document (by hash); eval: GUM eval, GAP eval, those
    // LitBank documents.
    const out = process.argv[3], lines = []
    const KIND = {person: 'person', animal: 'animal', organization: 'group', PER: 'person', ORG: 'group'}
    const KINDS = ['person', 'animal', 'group', 'thing']
    const PHYSICAL = new Set(['place', 'object', 'substance', 'plant', 'FAC', 'LOC', 'GPE', 'VEH'])
    const PERSONAL = /^(he|she|him|her|his|hers|himself|herself|who|whom|whose)$/iu, THINGISH = /^(it|its|itself|which)$/iu
    const NOT_HEAD = /^(i|me|my|mine|you|your|yours|we|us|our|ours|myself|yourself|ourselves|yourselves|who|whom|whose|which|that|what|one|ones|there|here)$/iu
    const docOf = (src, r, o) => src === 'gap' ? r.source_id : o.doc
    const litEval = doc => sha('litbank:' + doc) % 10 === 0
    const chainSigns = new Map()     // doc|chain -> {personal, thingish}
    const parsed = []
    for (const [root, split] of [[CA_TRAIN, 'train'], [CA_EVAL, 'eval']]) for (const src of ['gum', 'litbank', 'gap']) {
      if (!existsSync(join(root, src))) continue
      for (const r of rowsOf(join(root, src))) {
        let o; try { o = JSON.parse(r.original) } catch { continue }
        parsed.push({src, r, o, split: src === 'litbank' ? (litEval(o.doc) ? 'eval' : 'train') : split})
        if (src !== 'gap') for (const m of o.mentions ?? []) if (m.chain != null) {
          const k = o.doc + '|' + m.chain, c = chainSigns.get(k) ?? chainSigns.set(k, {personal: false, thingish: false}).get(k)
          if (PERSONAL.test(m.text.trim())) c.personal = true
          if (THINGISH.test(m.text.trim())) c.thingish = true
        }
      }
    }
    const st = {train: {}, eval: {}, chainDropped: 0, pieces: {train: 0, eval: 0}}
    for (const {src, r, o, split} of parsed) {
      const spans = []
      if (src === 'gap') { for (const k of ['A', 'B']) if (o[k] && o[k + '_offset'] != null) spans.push({start: o[k + '_offset'], end: o[k + '_offset'] + o[k].length, kind: 'person', name: true}) }
      else for (const m of o.mentions ?? []) {
        if (m.mention_type === 'PRON' || pronounOf(m.text.trim()) || NOT_HEAD.test(m.text.trim())) continue
        const kind = KIND[m.entity] ?? 'thing'
        const c = m.chain != null ? chainSigns.get(o.doc + '|' + m.chain) : null
        if (c && (kind !== 'person' && c.personal || kind === 'person' && c.thingish && !c.personal)) { st.chainDropped++; continue }
        spans.push({start: m.start, end: m.end, kind, name: m.mention_type === 'PROP', time: m.entity === 'time' ? 1 : PHYSICAL.has(m.entity) ? 2 : 0})
      }
      if (!spans.length) continue
      let cursor = 0
      for (const p of piecesOf(r.input)) {
        const at = r.input.indexOf(p.text, cursor); if (at < 0) break
        cursor = at + p.text.length
        if (p.attachment) continue
        const {words, gaps} = readerInput(p.text), ws = wordsOf(p.text)
        if (!words.length || words.length > 160 || ws.length !== words.length) continue
        // time (2026-12-08, the time/physical classes of nounkind.py, field time): 1 at the head of a GUM mention of entity
        // type time; 2 of a physical thing or place (GUM place, object, substance, plant; LitBank FAC, LOC, GPE, VEH); 0 at
        // the head of every other labelled mention (abstract, event, person, organization, animal); -1 elsewhere
        const kind = new Array(words.length).fill(-1), time = new Array(words.length).fill(-1), conflict = new Set()
        for (const sp of spans) {
          if (sp.start < at || sp.end > at + p.text.length) continue
          const i = headIndex(ws, sp.start - at, sp.end - at)
          if (i === null || pronounOf(words[i]) || NOT_HEAD.test(words[i]) || !/\p{L}/u.test(words[i])) continue
          const k = KINDS.indexOf(sp.kind)
          if (kind[i] >= 0 && kind[i] !== k) conflict.add(i); else kind[i] = k
          if (time[i] > 0 && sp.time !== time[i]) conflict.add(i); else time[i] = sp.time ?? 0
        }
        for (const i of conflict) { kind[i] = -1; time[i] = -1 }
        if (!kind.some(k => k >= 0)) continue
        for (const k of kind) if (k >= 0) st[split][KINDS[k]] = (st[split][KINDS[k]] ?? 0) + 1
        st.pieces[split]++
        lines.push(JSON.stringify({text: p.text, words, gaps: gaps.map(g => g.slice(0, 3)), kind, time, src, sid: String(r.source_id).slice(0, 64), split}))
      }
    }
    writeFileSync(out, lines.join('\n') + '\n')
    writeFileSync(out.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(st, null, 1) + '\n')
    console.log(JSON.stringify(st))
  } else {
    console.error('usage: hints-data-corpus.mjs train|eval-texts|read|eval|nounkind ...'); process.exit(1)
  }
}
