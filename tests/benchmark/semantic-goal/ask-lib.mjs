// Semantic-goal training rows from the syntax dataset by ASKING (owner idea, 2026-12-08): the goal rules read a line of
// webmeet-dataset/syntax/train (its judged syntax circuit, cut per sentence), and where their goals hold an unresolved
// thing, a pronoun, a missing doer, a missing object or a thing with no word, the local Qwen is asked a few short
// questions (one-line answers: a candidate number, user, assistant, 0), each twice with the candidates in two orders.
// The answers both runs agree on are applied to the rules' circuits (a role the text did not say is marked
// inferred=<key>), the result goes through the schema, form and completeness checks, and only the changed wires go to the
// wire-by-wire judge. Used by ask-select.mjs (the candidates), flow/ask-engine.mjs (the pworker workflow
// workflows/pworker/sg-ask.md) and train-ask.mjs (the driver). No language model here.
import {checkComplete, goalSchema, parseGoalCircuit, reachable, unresolvedThing, valuesOf} from '../../../lib/semantic-goal.mjs'
import {nounBase, vagueWord, verbBase} from '../../../lib/goal-words.mjs'
import {wordsOf} from '../../../lib/syntax.mjs'
import {createGoalSession} from '../../../lib/goal-session.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'
import {completeness, formFindings} from './fix-rejected.mjs'

export const ASK_RULES = 'ask v1'
export const WRITER = 'qwen-ask'
const lower = s => s.toLowerCase()
const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t
const q = s => JSON.stringify(s)

// ---- the judged syntax circuit of a line, cut per sentence
/**
 * The syntax circuit of a whole line cut into one circuit per piece (sentence) of the goal rules, by aligning the words
 * of each wire with the words of the text: the wires come in the order of the text; a wire takes the first piece, from
 * the piece of the wire before it on, that still holds all its words (a word used by one wire is not used again).
 * Relations and coordinations go with the wires they join when these are in one piece (a relation between two sentences
 * is left out). A piece is kept only when every wire found a place and the wires use at least 60% of its words.
 * -> {byPiece: Map(piece text -> sop), missing: [piece text]}
 */
export function splitGold(text, sop, pieces) {
  const byPiece = new Map(), missing = []
  const read = pieces.filter(p => !p.attachment).map(p => p.text)
  if (read.length === 1 && (read[0] === text.trim() || read[0] === text)) { byPiece.set(read[0], sop); return {byPiece, missing} }
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return {byPiece, missing: read} }
  // piece spans in the text
  const spans = []
  let at = 0
  for (const p of read) {
    const i = text.indexOf(p, at)
    if (i < 0) return {byPiece, missing: read}
    spans.push([i, i + p.length]); at = i + p.length
  }
  const norm = t => lower(t).replace(/^['’]+/u, '').replace(/’/gu, "'")
  const toks = wordsOf(text).map(w => ({t: norm(w.text), used: false, piece: spans.findIndex(([s, e]) => w.start >= s && w.start < e)}))
  const wordsOfWire = w => valuesOf(w).flatMap(([, v]) => wordsOf(String(v)).map(x => norm(x.text))).filter(Boolean)
  const take = (words, p, mark) => {
    const free = toks.filter(x => x.piece === p && !x.used), picked = []
    for (const w of words) { const k = free.findIndex(x => x.t === w && !picked.includes(x)); if (k < 0) return false; picked.push(free[k]) }
    if (mark) for (const x of picked) x.used = true
    return true
  }
  const place = new Map(), bad = new Set()
  let cursor = 0
  const joins = []
  for (const w of wires) {
    if (w.type === 'syntax.relation' || w.type === 'syntax.coordination') { joins.push(w); continue }
    const words = wordsOfWire(w)
    if (!words.length) { joins.push(w); continue }
    let p = -1
    for (let k = cursor; k < read.length && p < 0; k++) if (take(words, k, true)) p = k
    if (p < 0) { if (process.env.ASK_DEBUG) console.error('no place', w.id, words); bad.add(cursor); continue }
    place.set(w.id, p); cursor = p
  }
  // joins: with the wires they join, when these are in one piece (their own words, a marker, in that piece too)
  for (const w of joins) {
    const ps = new Set(w.slots.filter(([, v]) => v.startsWith('$')).map(([, v]) => place.get(v.slice(1))))
    if (ps.size !== 1 || ps.has(undefined)) continue
    const [p] = ps
    if (take(wordsOfWire(w), p, true)) place.set(w.id, p)
  }
  read.forEach((piece, p) => {
    let own = wires.filter(w => place.get(w.id) === p)
    // drop wires that refer to a wire of another piece, until none does
    for (let changed = true; changed;) {
      const ids = new Set(own.map(w => w.id)), before = own.length
      own = own.filter(w => w.slots.every(([, v]) => !v.startsWith('$') || ids.has(v.slice(1))))
      changed = own.length !== before
    }
    const words = toks.filter(x => x.piece === p && /[\p{L}\p{N}]/u.test(x.t)), used = words.filter(x => x.used).length
    if (bad.has(p) || !own.some(w => w.type === 'syntax.clause' || w.type === 'syntax.nominal') || used < 0.6 * words.length) { missing.push(piece); return }
    byPiece.set(piece, own.map(w => ['@' + w.id + ' ' + w.type, ...w.slots.map(([k, v]) => k + '=' + v)].join(' ')).join('\n'))
  })
  return {byPiece, missing}
}

// ---- the rules
/** The goal rules on one line (no context): -> {pieces, goals, decisions, unread}. syntaxOf: piece text -> sop or null. */
export async function readRules(row, syntaxOf) {
  const unread = []
  const reader = {async propose(text) {
    const sop = syntaxOf(text)
    if (!sop) { unread.push(text); return {candidates: [], error: 'not read'} }
    return {candidates: [{sop}], error: null}
  }}
  const session = await createGoalSession({strategy: goalRules, reader})
  let goals = [], error = null, decisions = [], pieces = []
  try {
    for (const m of messagesOfContext(row.context)) await session.send(m)
    const turn = session.memory.turns?.length ?? 0
    ;({goals, error} = await session.send({role: 'request', text: row.input}))
    const parts = session.memory.parts
    pieces = parts.filter(p => p.turn === turn).map(p => p.text)
    decisions = (session.memory.decisions ?? []).filter(d => d.part !== null && parts[d.part]?.turn === turn)
      .map(d => ({kind: d.kind, count: d.count, chosen: d.chosen ?? null, ...(d.word ? {word: d.word} : {}), labels: d.labels ?? [], piece: parts[d.part]?.text,
        at: d.at === null || d.at === undefined ? null : {turn: parts[d.at]?.turn, sameTurn: parts[d.at]?.turn === turn, samePiece: d.at === d.part, piece: parts[d.at]?.text}}))
  } catch (e) { error = 'strategy failed: ' + e.message }
  await session.close()
  return {pieces, goals: goals.filter(g => !g.error).map(g => g.sop), decisions, unread, error}
}
const messagesOfContext = context => context?.trim() ? [] : []   // syntax lines have no context

// ---- the candidates: the noun phrases of the line, numbered in reading order
const PRONOUNS = new Set(['i', 'me', 'my', 'mine', 'myself', 'you', 'your', 'yours', 'yourself', 'we', 'us', 'our', 'ours', 'he', 'him', 'his', 'she', 'her', 'hers',
  'it', 'its', 'itself', 'they', 'them', 'their', 'theirs', 'this', 'that', 'these', 'those', 'one', 'ones', 'something', 'anything', 'everything', 'nothing',
  'someone', 'anyone', 'everyone', 'what', 'which', 'who', 'whom', 'there', 'here', 'themselves', 'himself', 'herself'])
const QUANTIFIERS = new Set(['all', 'some', 'any', 'none', 'each', 'every', 'both', 'either', 'neither', 'much', 'many', 'few', 'more', 'most', 'less', 'least', 'other', 'others', 'another', 'several', 'lot', 'lots', 'bit'])
const quoted = (line, key) => [...line.matchAll(new RegExp(`\\s${key}=("(?:[^"\\\\]|\\\\.)*")`, 'gu'))].map(m => { try { return JSON.parse(m[1]) } catch { return '' } }).filter(Boolean)
/** [{n, phrase, head, piece (index)}]: the nominals of the syntax circuits (a pronoun head is no candidate), at most `max`,
 * the ones nearest before the last asked piece kept. */
export function candidateList(pieces, syntaxOf, {max = 40, upTo = pieces.length - 1} = {}) {
  const out = [], seen = new Set()
  pieces.forEach((p, k) => {
    if (k > upTo + 1) return
    const toks = wordsOf(p).map(w => w.text), headsSeen = new Map(), circuit = syntaxOf(p) ?? ''
    // the nominals that are the subject of a clause (or of a coordination that is one): things that can be a doer
    const subjects = new Set([...circuit.matchAll(/\ssubject=\$(\w+)/gu)].map(m => m[1]))
    for (const m of circuit.matchAll(/^@(\w+) syntax\.coordination\b(.*)$/gmu)) if (subjects.has(m[1])) for (const c of m[2].matchAll(/conjunct=\$(\w+)/gu)) subjects.add(c[1])
    for (const line of circuit.split('\n')) {
      if (!/\ssyntax\.nominal\b/u.test(line)) continue
      const head = quoted(line, 'head')[0]
      if (!head) continue
      // the occurrence of the head in the text: the n-th nominal with this head is its n-th occurrence
      const nth = headsSeen.get(head) ?? 0; headsSeen.set(head, nth + 1)
      const occ = toks.map((t, i) => t === head ? i : -1).filter(i => i >= 0), pos = occ[Math.min(nth, occ.length - 1)] ?? 1e6
      if (PRONOUNS.has(lower(head)) || vagueWord(head) || QUANTIFIERS.has(lower(head)) || !/\p{L}/u.test(head)) continue
      const deps = quoted(line, 'dependent').filter(d => !['the', 'a', 'an'].includes(lower(d)))
      // the words in the order of the text ("Step 2", not "2 Step"), each dependent at its occurrence nearest the head
      const at = w => { const o = toks.map((t, i) => t === w ? i : -1).filter(i => i >= 0); return o.length ? o.reduce((b, i) => Math.abs(i - pos) < Math.abs(b - pos) ? i : b) : 1e6 }
      const phrase = [...deps.map(d => [d, at(d)]), [head, pos]].sort((a, b) => a[1] - b[1]).map(([w]) => w).join(' '), key = k + '\0' + lower(phrase)
      if (seen.has(key)) continue
      seen.add(key)
      out.push({phrase, head, piece: k, pos, name: /^\p{Lu}/u.test(head) && pos !== 0, subject: subjects.has(/^@(\w+)/u.exec(line)?.[1])})
    }
  })
  const kept = out.length > max ? out.slice(-max) : out
  return kept.map((c, i) => ({...c, n: i + 1}))
}

// ---- the questions
// kinds: ref (an unresolved thing or a pronoun left as a word: which candidate), doer (an action with no doer), holder (a
// state with nothing it is said of), object (a verb with no object), head (a thing with no word: which candidate).
export const KINDS = ['ref', 'doer', 'holder', 'object', 'head']
const POINTING = new Set(['it', 'its', 'itself', 'this', 'that', 'these', 'those', 'they', 'them', 'their', 'theirs', 'he', 'him', 'his', 'she', 'her', 'hers', 'one', 'ones'])
const ownWires = sop => { const ws = parseGoalCircuit(sop); const own = ws.length ? reachable(ws, ws[0].id, {links: false}) : new Set(); return ws.filter(w => own.has(w.id)) }
const conceptOf = w => { const c = w.slots.find(([k]) => k === 'concept'); try { return c ? JSON.parse(c[1]) : null } catch { return null } }
const hasContent = w => w.slots.some(([k]) => ['concept', 'name', 'text', 'either', 'topic', 'whole'].includes(k))
/** The piece of a wire: the first piece whose words hold its concept or name (base forms compared), else null. */
function pieceOfWire(w, pieces) {
  const words = valuesOf(w).filter(([k]) => k === 'concept' || k === 'name').map(([, v]) => lower(v))
  if (!words.length) return null
  const forms = t => { const x = lower(t); return [x, verbBase(x).lemma, nounBase(x).lemma] }
  const k = pieces.findIndex(p => wordsOf(p).some(t => forms(t.text).some(f => words.includes(f))))
  return k < 0 ? null : k
}
/** Who points at a wire: [{wire, key}] among the goal's own wires. */
const pointersTo = (wires, id) => wires.flatMap(w => w.slots.filter(([, v]) => v === '$' + id).map(([k]) => ({wire: w, key: k})))

/**
 * The questions of one line: [{id, kind, targets: [{goal, wire}], word?, piece, text, decision?, chosen?}]. One question
 * per thing: the same wire written in several goals (a clause that is also the doer of another goal) is asked once and
 * filled everywhere. Bound pronouns (the rules chose an antecedent) are asked too, blind, with no target: the answer is a
 * reference entry only. No question that needs a candidate when the line has none (ref, head, object).
 */
export function questionsOf(read, cands) {
  const {pieces, goals, decisions} = read, out = new Map()
  const refDecisions = decisions.filter(d => d.kind === 'reference' && d.piece && pieces.includes(d.piece))
  const nth = new Map(), total = new Map()
  for (const d of refDecisions) { const k = d.piece + '\0' + lower(d.word ?? ''); total.set(k, (total.get(k) ?? 0) + 1) }
  for (const d of refDecisions) { const k = d.piece + '\0' + lower(d.word ?? ''); nth.set(k, (nth.get(k) ?? 0) + 1); d.n = nth.get(k); d.of = total.get(k) }
  const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth']
  const wordOf = d => `the word «${d.word}»${d.of > 1 ? ` (its ${ORD[d.n] ?? d.n + 'th'} use there)` : ''}`
  const decisionOf = d => ({piece: d.piece, word: d.word, n: d.n, kind: d.kind})
  const free = refDecisions.filter(d => !d.chosen)
  const crit = slots => slots.filter(([k]) => ['quantity', 'animacy', 'gender'].includes(k)).map(([k, v]) => k + '=' + v).sort().join(' ')
  const add = (key, q, target) => { if (!out.has(key)) out.set(key, {...q, targets: []}); if (target) out.get(key).targets.push(target) }
  goals.forEach((sop, gi) => {
    let wires; try { wires = ownWires(sop) } catch { return }
    const sign = w => w.slots.filter(([, v]) => !v.startsWith('$')).map(([k, v]) => k + '=' + v).join(' ')
    for (const w of wires) {
      const ptr = pointersTo(wires, w.id)[0]
      // an unresolved thing: a query with criteria and no word
      if (!hasContent(w) && unresolvedThing(w) && ptr) {
        const verb = conceptOf(ptr.wire), piece = pieceOfWire(ptr.wire, pieces), c = crit(w.slots)
        const key = `ref|${piece}|${verb}|${ptr.key}|${c}`
        if (!out.has(key)) {
          // the pronoun of the same sentence whose criteria are the wire's (in order of the text)
          const k = free.findIndex(d => (piece === null || d.piece === pieces[piece]) && crit(CRITERIA[lower(d.word ?? '')] ?? []) === c)
          const d = k >= 0 ? free.splice(k, 1)[0] : null
          add(key, {kind: 'ref', word: d?.word ?? null, piece: d ? pieces.indexOf(d.piece) : piece, decision: d ? decisionOf(d) : null,
            text: `what does ${d ? wordOf(d) : 'the thing the program left unknown'} refer to${verb ? ` (the ${ptr.key} of «${verb}»)` : ''}?`})
        }
        add(key, {}, {goal: gi, wire: w.id})
      }
    }
    const byId = new Map(wires.map(w => [w.id, w]))
    for (const f of checkComplete(sop)) {
      const w = byId.get(f.wire)
      if (!w) continue
      // a doer, object or holder: one question per verb of a sentence (the same event may be written in two goals)
      const verb = conceptOf(w), piece = pieceOfWire(w, pieces), key = `${f.gap}|${f.key ?? ''}|${piece}|${['missing-doer', 'missing-object'].includes(f.gap) && verb ? verb : sign(w)}`
      if (f.gap === 'missing-doer' && f.key === 'holder') add(key, {kind: 'holder', piece, text: `what or who is «${verb}» said of?`}, {goal: gi, wire: w.id})
      else if (f.gap === 'missing-doer') add(key, {kind: 'doer', piece, text: `who does «${verb}»?`}, {goal: gi, wire: w.id})
      else if (f.gap === 'missing-object') add(key, {kind: 'object', piece, text: `what is «${verb}» done to (its object)?`}, {goal: gi, wire: w.id})
      else if (f.gap === 'undecided-reference') add(key, {kind: 'ref', word: verb, piece, pronounWord: true, text: `what does the word «${verb}» refer to?`}, {goal: gi, wire: w.id})
      else if (f.gap === 'fragment' || f.gap === 'no-content') {
        const said = w.slots.filter(([k]) => k !== 'inferred').map(([k, v]) => `${k}=${v.startsWith('$') ? '…' : v}`).join(' '), p = pointersTo(wires, w.id)[0]
        add(key, {kind: 'head', piece: piece ?? (p ? pieceOfWire(p.wire, pieces) : null),
          text: `the thing the program wrote only as «${said}»${p ? ` (the ${p.key} of «${conceptOf(p.wire) ?? '…'}»)` : ''}: which thing is it?`}, {goal: gi, wire: w.id})
      }
    }
  })
  // bound pronouns: the rules' choice checked blind (no change of the circuits; a reference entry)
  for (const d of refDecisions) if (d.chosen && d.chosen !== 'the unseen reply' && !/^(?:clause|attachment):/u.test(d.chosen))
    add(`bound|${d.piece}|${d.word}|${d.n}`, {kind: 'ref', word: d.word, piece: pieces.indexOf(d.piece), decision: decisionOf(d), chosen: d.chosen,
      chosenPiece: d.at?.piece ? pieces.indexOf(d.at.piece) : null, ruleCandidates: d.count ?? null, text: `what does ${wordOf(d)} refer to?`})
  // a pronoun is asked about only when a thing is named before it (an earlier sentence, or earlier in its own sentence):
  // with none, the answer can only be 0 (the rules' unresolved thing already says so)
  const positionOf = d => { const toks = wordsOf(d.piece).map(t => lower(t.text)).map((t, i) => t === lower(d.word ?? '') ? i : -1).filter(i => i >= 0); return toks[d.n - 1] ?? 1e6 }
  const before = x => {
    if (x.chosen) return true
    if (x.decision) { const at = positionOf(x.decision); return cands.some(c => c.piece < x.piece || c.piece === x.piece && c.pos < at) }
    return x.piece === null || x.piece === undefined || x.piece < 0 || cands.some(c => c.piece <= x.piece)
  }
  const needsCandidates = x => x.kind === 'ref' || x.kind === 'head' || x.kind === 'object'
  return [...out.values()].filter(x => !needsCandidates(x) || cands.length).filter(x => x.kind !== 'ref' || before(x)).map((x, i) => ({...x, id: 'Q' + (i + 1)}))
}
// ---- the focus (owner, 2026-12-08): ask only where the text itself holds the answer and the rules struggle
// An answer outside the line (a thing of an earlier turn) is the rules' job (a query with criteria, symbolic), and such
// rows teach little. So a question is kept only when the line names a thing that can answer it, near it (its own
// sentence before it, or the sentence before), and a pronoun the rules already linked is checked only when their choice
// is uncertain (two or more things of the pronoun's number near it, or the chosen thing two or more sentences back): a
// disagreement there is the most useful example (the rules were wrong).
const SPEAKER_WORDS = new Set(['i', 'me', 'my', 'mine', 'myself', 'we', 'us', 'our', 'ours', 'you', 'your', 'yours', 'yourself'])
const numberWanted = word => CRITERIA[lower(word ?? '')]?.find(([k]) => k === 'quantity')?.[1] ?? null
const candNumber = c => c.name ? '1' : nounBase(c.head).plural ? 'several' : '1'
/** The candidates near a question, before its word: its own sentence (before the pronoun when there is one) and the one before. */
function nearBefore(x, cands, pieces) {
  if (x.piece === null || x.piece === undefined || x.piece < 0) return cands
  let at = 1e6
  if (x.decision) { const toks = wordsOf(x.decision.piece).map(t => lower(t.text)).map((t, i) => t === lower(x.decision.word ?? '') ? i : -1).filter(i => i >= 0); at = toks[x.decision.n - 1] ?? 1e6 }
  return cands.filter(c => c.piece === x.piece - 1 || c.piece === x.piece && (x.kind !== 'ref' || c.pos < at))
}
export const SCORE_BANDS = [['high', 6], ['middle', 3], ['low', 1]]
export const bandOf = score => SCORE_BANDS.find(([, min]) => score >= min)?.[0] ?? 'none'
/**
 * The questions worth asking on a line, with the line's score: {questions (renumbered), score, band, signals: {name: n},
 * dropped: {outside: n, certainBound: n}}. Signals and weights: an unresolved thing or a pronoun the rules left as the
 * word, with a thing of its number near it (3); a pronoun the rules linked with an uncertain choice (2, +1 when three or
 * more things fit or the chosen thing is two or more sentences back); a missing doer, object, or what a state is said
 * of, with a thing near it (for a doer or a holder: a name or the subject of a clause, or "I", "we", "you") (2); a thing with no word, with a thing near it (2); a text of
 * several sentences (1, when some question is kept). At most `max` questions a line, the heaviest kept (the score counts
 * the kept ones only, the rules' links checked at most three times).
 */
/** A rules' choice that is itself a pronoun: its chain names no thing (the rules' label of a chain is its end). */
export const chainOutside = chosen => PRONOUNS.has(lower(chosen ?? '')) || POINTING.has(lower(chosen ?? ''))
export const MAX_QUESTIONS = 8
export function focus(read, cands, questions, {max = MAX_QUESTIONS} = {}) {
  const dropped = {outside: 0, certainBound: 0, overMax: 0}, found = []
  const sig = (x, name, w) => found.push({x, name, w})
  for (const x of questions) {
    const near = nearBefore(x, cands, read.pieces)
    if (x.chosen) {
      const want = numberWanted(x.word), fit = near.filter(c => !want || candNumber(c) === want)
      // linked to an earlier pronoun whose chain names no thing: the rules say "outside"; asked only when the text names a
      // thing of the pronoun's number near it (then the rules may have missed it)
      if (chainOutside(x.chosen)) { if (!fit.length) { dropped.certainBound++; continue } sig(x, 'chain-outside', 2); continue }
      const distant = x.chosenPiece !== null && x.chosenPiece !== undefined && x.chosenPiece >= 0 && x.piece - x.chosenPiece >= 2
      if (fit.length < 2 && !distant) { dropped.certainBound++; continue }
      sig(x, 'bound-uncertain', fit.length >= 3 || distant ? 3 : 2); continue
    }
    if (x.kind === 'ref') {
      const want = numberWanted(x.word), fit = near.filter(c => !want || candNumber(c) === want)
      if (!fit.length) { dropped.outside++; continue }
      sig(x, x.pronounWord ? 'pronoun-undecided' : 'thing-unresolved', 3); continue
    }
    // a doer (or what a state is said of): a name or the subject of a clause near it, or "I", "we", "you" there; an
    // object or a thing with no word: any thing near it
    const doerKind = x.kind === 'doer' || x.kind === 'holder'
    const speaker = doerKind && [x.piece - 1, x.piece].some(k => k >= 0 && read.pieces[k] && wordsOf(read.pieces[k]).some(t => SPEAKER_WORDS.has(lower(t.text))))
    if (!(doerKind ? near.some(c => c.name || c.subject) : near.length) && !speaker) { dropped.outside++; continue }
    sig(x, x.kind === 'head' ? 'no-word' : 'missing-' + x.kind, 2)
  }
  // at most `max` questions a line (a long text with many pronouns): the heaviest, in their order
  const keep = new Set([...found].sort((a, b) => b.w - a.w).slice(0, max))
  dropped.overMax = found.length - keep.size
  const kept = found.filter(f => keep.has(f)), signals = {}
  let score = 0
  // the rules' links checked count at most three times in the score, so lines where the rules left gaps are not pushed
  // back by texts full of pronouns
  let checks = 0
  for (const f of kept) { signals[f.name] = (signals[f.name] ?? 0) + 1; if (!['bound-uncertain', 'chain-outside'].includes(f.name) || ++checks <= 3) score += f.w }
  if (kept.length && read.pieces.length > 1) { signals.long = 1; score += 1 }
  return {questions: kept.map((f, i) => ({...f.x, id: 'Q' + (i + 1)})), score, band: bandOf(score), signals, dropped}
}

/** The gap kinds of the rules' goals of a line (checkComplete, own wires): {kind: count}. */
export function gapCounts(goals) {
  const c = {}
  for (const sop of goals) {
    let ids; try { ids = new Set(ownWires(sop).map(w => w.id)) } catch { c.form = (c.form ?? 0) + 1; continue }
    for (const f of checkComplete(sop)) if (ids.has(f.wire)) c[f.gap] = (c[f.gap] ?? 0) + 1
  }
  return c
}
const PRONOUN_RE = /\b(?:it|its|itself|they|them|their|theirs|he|him|his|she|her|hers|this|that|these|those|one|ones)\b/iu
export const hasPronoun = text => PRONOUN_RE.test(text)

// ---- the request text (packs: instructions in the prefix, the item, the question after the data)
export const ASK_PREFIX = `You read a short text a user wrote and answer a few short questions about what its words mean: what a word such as "it", "this" or "they" refers to, who does an action, what an action is done to, what a vague thing is. A program already read the text; where it could not decide, it asks you. Answer from the text only: never guess what the text does not support.

The person who wrote the text is "user"; the one it is written to (an assistant) is "assistant". A command ("send the file") is done by the assistant; "I", "me", "my" are the user; "you" is the assistant.
The numbered things are the noun phrases of the text, with the sentence they are in. Answer 0 when the thing is not in the text (it is outside: the situation, something said before that is not shown) or the text does not say and it is not clear. Answer none for a word that refers to nothing ("it" in "it rains" or "it is easy to", a generic "you" or "they") and for a thing the text introduces as new ("something else", "one of them" when no group is named).

`
export const ASK_QUESTION = `
Answer every question of the request, in order, on ONE line and nothing else (no words of explanation): the answers separated by " | ", each a thing number, user, assistant, 0 or none, as the question allows. Example for three questions: 3 | user | 0
`
const tag = c => `«${clip(c.phrase, 80)}» (sentence ${c.piece + 1})`
const allowed = x => x.kind === 'doer' || x.kind === 'holder' ? 'a number, user, assistant or 0' : x.kind === 'ref' ? 'a number, 0 or none' : 'a number or 0'
/** The text of one request: the sentences, the numbered things (in the given order), the questions. order: 'forward' | 'reverse'. */
export function askItem(pieces, cands, questions, order = 'forward') {
  const list = order === 'reverse' ? [...cands].reverse() : cands
  return `TEXT, cut in sentences:
${pieces.map((p, k) => `[sentence ${k + 1}] ${clip(p, 600)}`).join('\n')}

THINGS:
${list.length ? list.map((c, i) => `${i + 1}. ${tag(c)}`).join('\n') : '(none)'}

QUESTIONS (${questions.length}):
${questions.map((x, i) => `${i + 1}. ${x.piece !== null && x.piece >= 0 ? `In sentence ${x.piece + 1}, ` : ''}${x.text} (${allowed(x)})`).join('\n')}
`
}
/** The value set of a question's answer: numbers 0..n, and the words it allows. */
export const answerWords = x => x.kind === 'doer' || x.kind === 'holder' ? ['user', 'assistant'] : x.kind === 'ref' ? ['none'] : []
const answerLine = a => (typeof a === 'string' ? a : a === null || a === undefined ? '' : Array.isArray(a) ? a.join(' | ') : String(a))
  .replace(/<think>[\s\S]*?<\/think>/gu, '').replace(/```\w*/gu, '').trim().split('\n').map(l => l.trim()).filter(Boolean).at(-1)?.replace(/^[-*]\s*/u, '').replace(/^ANSWERS?:?\s+/iu, '') ?? ''
/**
 * One answer line -> [{value}] per question (value: a candidate of `cands` resolved from the order asked, 'user',
 * 'assistant', 0, 'none'), or null when the line does not hold one valid answer per question. The same check as the
 * `### validate` block of workflows/pworker/sg-ask.md.
 */
export function parseAsk(answer, questions, cands, order = 'forward') {
  const list = order === 'reverse' ? [...cands].reverse() : cands
  const parts = answerLine(answer).split('|').map(s => s.trim().replace(/[.;,]$/u, '').replace(/^\d+[.):]\s+(?=\S)/u, '').toLowerCase())
  if (parts.length !== questions.length) return null
  const out = []
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k], x = questions[k]
    if (/^\d{1,3}$/u.test(p)) {
      const n = Number(p)
      if (n === 0) { out.push({value: 0}); continue }
      if (n > list.length) return null
      out.push({value: list[n - 1]}); continue
    }
    if (!answerWords(x).includes(p)) return null
    out.push({value: p})
  }
  return out
}
const same = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && a && b && a.n === b.n)
/** The answers both orders agree on: [{question, value}] (value as parseAsk), and the disagreements counted. */
export function agreed(questions, forward, reverse) {
  const ok = [], differ = []
  questions.forEach((x, k) => {
    const a = forward?.[k]?.value, b = reverse?.[k]?.value
    if (a === undefined || b === undefined) return
    if (same(a, b)) ok.push({question: x, value: a}); else differ.push(x)
  })
  return {ok, differ}
}

// ---- the filler: answers into the circuits
const ORDER = goalSchema.order
const sortSlots = slots => {
  const rank = k => k === 'inferred' ? 1e6 : (ORDER.indexOf(k) < 0 ? 1e5 : ORDER.indexOf(k))
  return slots.map((s, i) => [s, i]).sort((a, b) => rank(a[0][0]) - rank(b[0][0]) || a[1] - b[1]).map(([s]) => s)
}
const render = wires => wires.map(w => ['@' + w.id + ' ' + w.type, ...sortSlots(w.slots).map(([k, v]) => k + '=' + v)].join(' ')).join('\n')
const CRITERIA = {it: [['quantity', '1'], ['animacy', 'nonhuman']], its: [['quantity', '1'], ['animacy', 'nonhuman']], itself: [['quantity', '1'], ['animacy', 'nonhuman']],
  this: [['quantity', '1'], ['animacy', 'nonhuman']], that: [['quantity', '1'], ['animacy', 'nonhuman']], he: [['quantity', '1'], ['animacy', 'human'], ['gender', 'male']],
  him: [['quantity', '1'], ['animacy', 'human'], ['gender', 'male']], his: [['quantity', '1'], ['animacy', 'human'], ['gender', 'male']],
  she: [['quantity', '1'], ['animacy', 'human'], ['gender', 'female']], her: [['quantity', '1'], ['animacy', 'human'], ['gender', 'female']], hers: [['quantity', '1'], ['animacy', 'human'], ['gender', 'female']],
  they: [['quantity', 'several']], them: [['quantity', 'several']], their: [['quantity', 'several']], these: [['quantity', 'several']], those: [['quantity', 'several']],
  one: [['quantity', '1']], ones: [['quantity', 'several']]}

/**
 * The wires of a candidate thing, to be put into a goal: the subtree (own wires, no links) of the first wire of the row's
 * goals whose concept or name is the candidate's head (base form), else one new query wire. -> {root: {type, slots}, rest: [wire]}
 * with fresh ids from `fresh`.
 */
function thingWires(c, goals, fresh) {
  const head = lower(c.head), lemma = nounBase(head).lemma
  for (const sop of goals) {
    let wires; try { wires = parseGoalCircuit(sop) } catch { continue }
    const own = reachable(wires, wires[0].id, {links: false})
    // only a thing wire (a query) is copied, never an event or a statement that merely has the noun as its concept
    const hit = wires.find(w => own.has(w.id) && w !== wires[0] && w.type === 'semantic-goal.query' && valuesOf(w).some(([k, v]) => (k === 'concept' && [head, lemma].includes(lower(v))) || (k === 'name' && lower(v) === head)))
    if (!hit) continue
    const sub = reachable(wires, hit.id, {links: false}), byId = new Map(wires.map(w => [w.id, w])), ids = new Map()
    for (const id of sub) if (id !== hit.id && byId.get(id)?.type === 'semantic-goal.query') ids.set(id, fresh(byId.get(id).type))
    const map = slots => slots.map(([k, v]) => [k, v.startsWith('$') && ids.has(v.slice(1)) ? '$' + ids.get(v.slice(1)) : v]).filter(([, v]) => !v.startsWith('$') || [...ids.values()].includes(v.slice(1)))
    return {root: {type: hit.type, slots: map(hit.slots)}, rest: [...ids].map(([old, id]) => ({id, type: byId.get(old).type, slots: map(byId.get(old).slots)}))}
  }
  const plural = nounBase(head).plural && lemma !== head
  // a name ("Dyson Sphere"): its capitalised words, in order; else the noun in base form
  if (c.name) return {root: {type: 'semantic-goal.query', slots: c.phrase.split(/\s+/u).filter(x => /^\p{Lu}/u.test(x)).map(x => ['name', q(x)])}, rest: []}
  return {root: {type: 'semantic-goal.query', slots: [['concept', q(lemma)], ...(plural ? [['quantity', 'several']] : [])]}, rest: []}
}

/**
 * Applies the agreed answers to the rules' goals of a line. -> [{goal (index), original, sop, touched: [wire ids], answers:
 * [{id, kind, wire, value}], findings: [...] (checks: form, then completeness), inferred: n}] for every goal an answer changed;
 * and refs: the reference entries [{piece, kind, word, n, refers, where, antecedent, by}].
 */
export function fill(read, cands, answers) {
  const byGoal = new Map(), refs = []
  for (const a of answers) {
    const x = a.question
    if (x.decision) {
      const v = a.value, place = typeof v === 'object' ? (v.piece === x.piece ? 'same' : 'sentence') : v === 'none' ? 'none' : 'outside'
      // the rules' link compared at the end of its chain: a pronoun taken up from an earlier pronoun that itself names no
      // thing ("he" ... "his" ... "him") ends outside the text, so an answer 0 agrees with it
      const rulesEnd = x.chosen && !chainOutside(x.chosen) ? x.chosen : null
      // the same thing: the same head (the rules' label is a concept or a name: "Mistress Mary" and the head "Mary")
      const base = t => nounBase(lower(t)).lemma
      const same = rulesEnd && typeof v === 'object' && (base(v.head) === base(rulesEnd.split(/\s+/u).at(-1)) || lower(v.phrase) === lower(rulesEnd))
      const agreesRules = rulesEnd ? !!same : v === 0 || v === 'none' && !x.chosen
      refs.push({piece: x.decision.piece, kind: x.decision.kind, word: x.decision.word, n: x.decision.n, refers: place === 'sentence' ? 'outside' : place,
        where: place, antecedent: place === 'same' ? v.head : null, means: typeof v === 'object' ? v.phrase : null, by: 'ask', rules: agreesRules ? 'agree' : 'differ', ...(x.chosen ? {checked: x.chosen} : {})})
    }
    for (const t of x.targets ?? []) {
      if (!byGoal.has(t.goal)) byGoal.set(t.goal, [])
      byGoal.get(t.goal).push({...a, wire: t.wire})
    }
  }
  const out = []
  for (const [gi, list] of byGoal) {
    const original = read.goals[gi]
    let wires; try { wires = parseGoalCircuit(original).map(w => ({...w, slots: [...w.slots]})) } catch { continue }
    const used = new Set(wires.map(w => w.id)), counters = {}
    const fresh = type => { const l = ({'semantic-goal.query': 'q', 'semantic-goal.task': 't', 'semantic-goal.info': 'i'})[type] ?? 'w'; let id; do { counters[l] = (counters[l] ?? 0) + 1; id = l + 'a' + counters[l] } while (used.has(id)); used.add(id); return id }
    const byId = id => wires.find(w => w.id === id)
    const touched = new Set(), done = []
    let inferred = 0
    // a thing that already is a wire of this goal (not the goal wire): that wire is pointed at, nothing is copied
    const ownThing = c => {
      const head = lower(c.head), lemma = nounBase(head).lemma, own = reachable(wires, wires[0].id, {links: false})
      return wires.find(w => w !== wires[0] && own.has(w.id) && valuesOf(w).some(([k, v]) => (k === 'concept' && [head, lemma].includes(lower(v))) || (k === 'name' && lower(v) === head)))?.id ?? null
    }
    const addThing = (c) => {
      const mine = ownThing(c)
      if (mine) return mine
      const t = thingWires(c, read.goals, fresh); const id = fresh(t.root.type); wires.push({id, type: t.root.type, slots: t.root.slots}, ...t.rest); touched.add(id); for (const r of t.rest) touched.add(r.id); return id
    }
    for (const {question: x, value, wire} of list) {
      const w = byId(wire)
      if (!w) continue
      if (x.kind === 'ref') {
        // what the text says of the unresolved thing itself (a property, a role) stays on it; its criteria give way
        const said = w.slots.filter(([k]) => !['quantity', 'animacy', 'gender'].includes(k))
        const mine = typeof value === 'object' && !said.length ? ownThing(value) : null
        // the answer names the thing that holds the unresolved one ("their" in "their ignorance" answered "their
        // ignorance"): it cannot refer to itself; the answer is not applied
        const holds = id => { const seen = new Set(), up = [id]; while (up.length) { const cur = up.pop(); if (seen.has(cur)) continue; seen.add(cur); for (const o of wires) if (o.slots.some(([, v]) => v === '$' + cur)) up.push(o.id) } return seen }
        if (mine && holds(w.id).has(mine)) continue
        if (mine && mine !== w.id) {
          // the thing is said in this goal already: the roles that pointed at the unresolved wire point at it
          for (const o of wires) for (const s of o.slots) if (s[1] === '$' + w.id) { s[1] = '$' + mine; touched.add(o.id) }
          wires.splice(wires.indexOf(w), 1)
        } else if (typeof value === 'object') {
          const t = thingWires(value, read.goals, fresh)
          w.type = t.root.type; w.slots = [...t.root.slots, ...said.filter(([k]) => !t.root.slots.some(([r]) => r === k && ['concept', 'name'].includes(k)))]; wires.push(...t.rest)
          touched.add(w.id); for (const r of t.rest) touched.add(r.id)
        } else if (value === 0 && x.pronounWord) {
          const crit = CRITERIA[lower(x.word ?? '')]
          if (crit) { const rest = w.slots.filter(([k]) => k !== 'concept'); w.type = 'semantic-goal.query'; w.slots = [...crit.filter(([k]) => !rest.some(([r]) => r === k)), ...rest]; touched.add(w.id) }
        } else if (value === 'none' && ['it', 'its'].includes(lower(x.word ?? '')) && !said.length) {
          // "it" with no referent ("it rains", "it is easy to"): the roles that point at it are left out, and the wire
          for (const o of wires) { const n = o.slots.length; o.slots = o.slots.filter(([, v]) => v !== '$' + w.id); if (o.slots.length !== n) touched.add(o.id) }
          wires.splice(wires.indexOf(w), 1)
        } else continue
      } else if (x.kind === 'doer' || x.kind === 'holder' || x.kind === 'object') {
        if (value === 0 || value === 'none') continue
        const key = x.kind === 'doer' ? 'agent' : 'theme'
        if (w.slots.some(([k]) => k === key)) continue
        const v = typeof value === 'object' ? '$' + addThing(value) : value
        w.slots.push([key, v], ['inferred', key]); inferred++; touched.add(w.id)
      } else if (x.kind === 'head') {
        if (typeof value !== 'object' || w.slots.some(([k]) => k === 'concept')) continue
        w.slots.unshift(['concept', q(nounBase(lower(value.head)).lemma)]); w.slots.push(['inferred', 'concept']); inferred++; touched.add(w.id)
      }
      done.push({id: x.id, kind: x.kind, wire, value: typeof value === 'object' ? {n: value.n, phrase: value.phrase} : value})
    }
    if (!touched.size) continue
    const sop = render(wires)
    const findings = formFindings(sop)
    const kept = [...touched].filter(id => wires.some(w => w.id === id)), found = findings.length ? findings : completeness(sop)
    // a finding on a wire the answers touched is the filler's; on another wire, a gap the rules left (not asked, or answered 0)
    out.push({goal: gi, original, sop, touched: kept, answers: done, inferred, findings: found.map(f => ({...f, touched: !f.wire || kept.includes(f.wire)}))})
  }
  return {goals: out, refs}
}
