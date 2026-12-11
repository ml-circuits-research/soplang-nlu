// Pass 1 of goal-rules: each piece of a text by itself. A syntax circuit becomes units (one per goal to be) whose
// nodes hold content words in base form and standard roles; grammar is removed by the tables of lexicon/en.goal
// (lib/goal-words.mjs). References are left as placeholders for pass 2; types are left for pass 3.
import {parseCircuit, validateSyntax, wordsOf} from '../../lib/syntax.mjs'
import {degreeOf, grammarWord, isClass, isVerbLemma, knownLemma, nounBase, numberOf, one, rowOf, sequencesIn, tables, usageOf, verbBase, wordRows} from '../../lib/goal-words.mjs'
import {goalSchema} from '../../lib/semantic-goal.mjs'
import {count, decide, get, has, node, put} from './decisions.mjs'
import {kindAt, physicalAt, timeAt} from './nounkind.mjs'
import {stackOn} from './switches.mjs'
import {fw, nodeFeatures, pieceFeatures, segDecide} from './goalscore.mjs'
/** The features of a segmentation point of pass 1 (goalscore.mjs): the piece, the mood of the clause, the linking word,
 * the facts of the node it hangs on. */
const segFeats = (ctx, info, word, n) => [...pieceFeatures(ctx.pieceText, {part: ctx.part, turnRole: ctx.part.role}), 'mood=' + (info?.mood ?? 'none'),
  ...(word ? ['link=' + (fw(word) ?? '')] : []), ...(n ? nodeFeatures(n) : [])]
import {unitGroups} from '../../lib/reader-units.mjs'
import {hintedLinkRole, hintedTime} from './rolehint.mjs'
import {chooseRole, logLinkDecision} from './linkscore.mjs'
import {inlineExpression, isOperand, operationOf} from './arith.mjs'
import {dateNode, isoDate, monthOf, yearLike} from './dates.mjs'

const lower = text => (text ?? '').toLowerCase()
const vals = (wire, key) => wire.slots.filter(([k]) => k === key).map(([, raw]) => JSON.parse(raw))
const val = (wire, key) => vals(wire, key)[0]
const refs = (wire, key) => wire.slots.filter(([k, raw]) => (!key || k === key) && raw.startsWith('$')).map(([, raw]) => raw.slice(1))
const formOf = wire => wire.slots.find(([k]) => k === 'form')?.[1]
const capitalised = word => /^\p{Lu}/u.test(word)
// SOP_GOAL_COORDINATION=off (measurement): things joined by "and" as before 2026-12-08 (only the first said alone or asked
// is a goal; nothing said once for all is shared).
/** Measurement switch of the 2026-12-08 group 3 fixes (degree runs, articles dropped from modifiers, phrasal nouns,
 * texts in capitals): SOP_GOAL_GRAMMAR=off reads as before them. */
const grammarOn = () => process.env.SOP_GOAL_GRAMMAR !== 'off'
const coordinationOn = () => process.env.SOP_GOAL_COORDINATION !== 'off'
// Goal types (switch typeasks, 2026-12-09, docs/results/2026-12-09-goal-types): a piece that opens with a question word
// asks even with no question mark ("how to bake bread at home", "what kanji looks like two swords"). Joining and
// hesitation words before it are skipped; "what a …" (an exclamation) and a piece that ends with "!" do not ask.
const LEAD = new Set(['and', 'so', 'but', 'ok', 'okay', 'oh', 'well', 'then', 'also', 'um', 'uh', 'hmm', 'now'])
export function opensAsking(text) {
  const words = (text.match(/[\p{L}\p{N}'’]+/gu) ?? []).map(lower)
  let i = 0
  while (i < words.length - 1 && LEAD.has(words[i])) i++
  return isClass(words[i] ?? '', 'question') && !['a', 'an'].includes(words[i + 1]) && !/!\s*$/u.test(text)
}
const asksPiece = text => /\?\s*$/u.test(text) || stackOn('typeasks') && opensAsking(text)

/** The units of one piece: [{kind, node, mood, form, flags, part, position}]. */
export function convertPiece(memory, part, piece) {
  if (piece.attachment) {
    const n = node('attachment', {text: piece.text, cue: piece.cue, part: part.index, position: 0, sign: 'new'})
    memory.mentions.push({node: n, part: part.index, turn: part.turn, position: 0, role: 'subject', number: 'singular', personLike: false, attachment: true})
    return [{kind: 'attachment', node: n, mood: 'attachment', part, position: 0, flags: {}}]
  }
  if (!piece.sop) { count(memory, 'unreadPieces'); return [] }
  let wires
  try { wires = parseCircuit(piece.sop) } catch { count(memory, 'unreadPieces'); return [] }
  const ctx = {memory, part, wires, byId: new Map(wires.map(w => [w.id, w])), pos: new Map(), first: new Map(), units: [],
    relsFrom: new Map(), words: []}
  // Bug batch B16 (switch dotted): the words of "i.e." and "e.g." (abbreviations that introduce a restatement or an
  // example; function words) become nothing.
  ctx.abbr = new Set(stackOn('dotted') ? unitGroups(piece.text, ['abbr']).filter(g => EXAMPLE_ABBR.has(g.text.toLowerCase())).flatMap(g => Array.from({length: g.last - g.first + 1}, (_, k) => g.first + k)) : [])
  const check = validateSyntax(piece.text, piece.sop)
  ctx.last = new Map()
  for (const {wire, key, first, last} of check.placements) {
    ;(ctx.pos.get(wire) ?? ctx.pos.set(wire, []).get(wire)).push({key, first})
    ctx.first.set(wire, Math.min(ctx.first.get(wire) ?? Infinity, first))
    ctx.last.set(wire, Math.max(ctx.last.get(wire) ?? -1, last))
  }
  repairs(ctx)
  wires = ctx.wires
  for (const w of wires) if (w.type === 'syntax.relation') {
    const from = refs(w, 'from')[0]
    ;(ctx.relsFrom.get(from) ?? ctx.relsFrom.set(from, []).get(from)).push(w)
  }
  ctx.words = piece.text.split(/\s+/u)
  // 2026-12-08: a piece written in title case ("I Found A Will In My Husband's Files"): capitals say nothing of names.
  ctx.titleCase = !!part.shoutedText && grammarOn()
  // Positions covered by a scope run ("from now on"): those words become nothing.
  ctx.spans = wordsOf(piece.text); ctx.pieceText = piece.text
  const partWords = ctx.spans.map(w => lower(w.text))
  ctx.partWords = partWords
  ctx.scope = new Set()
  for (const {row, at} of sequencesIn(partWords)) if (one(row, 'mark') === 'scope') for (let k = 0; k < row.words.length; k++) ctx.scope.add(at + k)
  const tied = new Set()
  for (const w of wires) {
    if (w.type === 'syntax.relation') refs(w, 'to').forEach(id => tied.add(id))
    else refs(w).forEach(id => tied.add(id))
  }
  let roots = wires.filter(w => !tied.has(w.id) && (w.type === 'syntax.clause' || w.type === 'syntax.coordination'))
  if (!roots.length) roots = wires.filter(w => !tied.has(w.id) && w.type === 'syntax.nominal')
  for (const root of roots) {
    try { convertRoot(ctx, root) } catch (error) { count(memory, 'pass1Errors'); memory.lastError = error.stack }
  }
  return ctx.units.sort((a, b) => a.position - b.position)
}

// ---- self-repairs: the speaker corrects a word ("Stop yoga, oops, pilates", "my Amazon, I mean Walmart package",
// "Would you cancel um cancel my ride?"). The corrected words replace the words they correct; the repair words become
// nothing. The repair words are the rows with repair=yes (lexicon/en.goal/words.sop, verbs.sop).

function repairs(ctx) {
  let wires = ctx.wires
  const drop = ids => { wires = wires.filter(w => !ids.has(w.id)); for (const w of wires) w.slots = w.slots.filter(([, raw]) => !ids.has(raw.slice(1))) }
  const nominal = id => ctx.byId.get(id)?.type === 'syntax.nominal'
  const unmarked = w => w.type === 'syntax.relation' && !w.slots.some(([k]) => k === 'marker')
  // Y takes X's place: X's grammar dependents ("my") go to Y when Y has none; relations from Y stay; X goes.
  const replace = (x, y) => {
    const X = ctx.byId.get(x), Y = ctx.byId.get(y)
    // "my one hour yoga, I mean two hours": Y corrects the words of X ending in a word like its head; X stays.
    const deps = vals(X, 'dependent'), yDeps = vals(Y, 'dependent'), base = w => nounBase(lower(w)).lemma
    const k = deps.findIndex(d => base(d) === base(val(Y, 'head') ?? ''))
    if (k >= yDeps.length && yDeps.length === Y.slots.filter(([key]) => key === 'dependent').length && Y.slots.length === yDeps.length + 1) {
      const fixed = [...deps.slice(0, k - yDeps.length), ...yDeps, val(Y, 'head'), ...deps.slice(k + 1)]
      let i = 0
      X.slots = X.slots.map(([key, raw]) => key === 'dependent' ? [key, JSON.stringify(fixed[i++])] : [key, raw])
      drop(new Set([y]))
      return
    }
    const grammar = w => vals(w, 'dependent').filter(d => grammarWord(d))
    if (!grammar(Y).length) {
      // The moved words keep their places in the text (positioned() pairs a key's values with its places in order).
      const places = (ctx.pos.get(x) ?? []).filter(p => p.key === 'dependent')
      const moved = vals(X, 'dependent').map((d, i) => [d, places[i]]).filter(([d]) => grammarWord(d))
      Y.slots.unshift(...moved.map(([d]) => ['dependent', JSON.stringify(d)]))
      ctx.pos.set(y, [...moved.map(([, p]) => p ?? {key: 'dependent', first: -1}), ...(ctx.pos.get(y) ?? [])])
    }
    for (const w of wires) if (w.id !== y) w.slots = w.slots.map(([k, raw]) => raw === '$' + x && !(w.type === 'syntax.relation' && k === 'from') ? [k, '$' + y] : [k, raw])
    const gone = new Set([x, ...wires.filter(w => w.type === 'syntax.relation' && (refs(w, 'from')[0] === x || refs(w, 'to')[0] === x)).map(w => w.id)])
    drop(gone)
  }
  const repairWord = w => one(rowOf(lower(w), 'discourse') ?? {attrs: {}}, 'repair') === 'yes'
  // "X, oops, Y": a clause with a repair word and a relation without a linking word from X to Y.
  for (const clause of wires.filter(w => w.type === 'syntax.clause' && vals(w, 'discourse').some(repairWord))) {
    const r = wires.find(w => unmarked(w) && nominal(refs(w, 'from')[0]) && nominal(refs(w, 'to')[0]) &&
      (ctx.first.get(refs(w, 'from')[0]) ?? Infinity) < (ctx.first.get(refs(w, 'to')[0]) ?? -1))
    if (!r) continue
    const [x, y] = [refs(r, 'from')[0], refs(r, 'to')[0]]
    const i = clause.slots.findIndex(([k, raw]) => k === 'discourse' && repairWord(JSON.parse(raw)))
    clause.slots.splice(i, 1)
    drop(new Set([r.id]))
    replace(x, y)
  }
  // "X, I mean Y": a clause of a repair verb with the subject "I" and one complement Y, right after X.
  for (const m of wires.filter(w => w.type === 'syntax.clause' && one(tables.verbs.get(mainVerb(val(w, 'verb') ?? '').lemma) ?? {attrs: {}}, 'repair') === 'yes')) {
    const subject = refs(m, 'subject')[0], [y, ...more] = refs(m, 'complement')
    if (!subject || !y || more.length || lower(val(ctx.byId.get(subject), 'head')) !== 'i' || !nominal(y)) continue
    if (m.slots.some(([k]) => !['form', 'verb', 'subject', 'complement'].includes(k))) continue
    const at = ctx.first.get(subject)
    const linked = wires.find(w => unmarked(w) && refs(w, 'to')[0] === y && nominal(refs(w, 'from')[0]))
    const x = linked ? refs(linked, 'from')[0] : wires.find(w => w.type === 'syntax.nominal' && w.id !== subject && ctx.last.get(w.id) === at - 1)?.id
    if (!x) continue
    drop(new Set([m.id, subject, ...wires.filter(w => w.type === 'syntax.relation' && (refs(w, 'to')[0] === m.id || refs(w, 'from')[0] === m.id)).map(w => w.id), ...(linked ? [linked.id] : [])]))
    replace(x, y)
  }
  // "Would you cancel um cancel my ride?": two clauses of the same verb side by side without a conjunction; the first
  // has no complement: the second restarts it and keeps its subject.
  for (const k of wires.filter(w => w.type === 'syntax.coordination' && !w.slots.some(([key]) => key === 'conjunction'))) {
    const [a, b, ...rest] = refs(k, 'conjunct').map(id => ctx.byId.get(id))
    if (rest.length || a?.type !== 'syntax.clause' || b?.type !== 'syntax.clause') continue
    if (lower(val(a, 'verb')) !== lower(val(b, 'verb')) || refs(a, 'complement').length || refs(b, 'subject').length) continue
    b.slots.unshift(...a.slots.filter(([key]) => key === 'auxiliary' || key === 'subject'))
    const form = a.slots.find(([key]) => key === 'form'); b.slots = b.slots.map(([key, raw]) => key === 'form' ? form : [key, raw])
    drop(new Set([a.id]))
    for (const w of wires) if (w.id !== k.id) w.slots = w.slots.map(([key, raw]) => raw === '$' + k.id ? [key, '$' + b.id] : [key, raw])
    drop(new Set([k.id]))
  }
  // "the Butcher's Daughter": a capitalised name owned by a capitalised name with no other word is one name.
  for (const r of wires.filter(w => w.type === 'syntax.relation' && ["'s", '’s'].includes(val(w, 'marker')))) {
    const X = ctx.byId.get(refs(r, 'from')[0]), Y = ctx.byId.get(refs(r, 'to')[0])
    if (X?.type !== 'syntax.nominal' || Y?.type !== 'syntax.nominal') continue
    if (X.slots.length !== 1) { if (stackOn('titleowner')) titleOwner(ctx, wires, r, X, Y, drop); continue }
    const [xh, yh] = [val(X, 'head') ?? '', val(Y, 'head') ?? '']
    if (!capitalised(xh) || !capitalised(yh) || /\s/u.test(xh + yh) || vals(Y, 'dependent').some(d => !rowOf(lower(d), 'article'))) continue
    if (wires.some(w => w !== r && w.type === 'syntax.relation' && refs(w, 'from')[0] === Y.id)) continue
    X.slots = [...Y.slots.filter(([k]) => k === 'dependent'), ['head', JSON.stringify(`${yh}${val(r, 'marker')} ${xh}`)]]
    ctx.pos.set(X.id, [...(ctx.pos.get(Y.id) ?? [])])
    for (const w of wires) w.slots = w.slots.map(([k, raw]) => raw === '$' + Y.id && w !== r ? [k, '$' + X.id] : [k, raw])
    drop(new Set([r.id, Y.id]))
  }
  // "the 4:30 PM": a clock time said in two words is one value ("4:30pm"), as "9am" (lexicon/en.goal/words.sop, class clock).
  for (const X of wires.filter(w => w.type === 'syntax.nominal' && rowOf(lower(val(w, 'head') ?? ''), 'clock'))) {
    const deps = vals(X, 'dependent'), last = deps[deps.length - 1]
    if (!/^\d{1,2}(?:[:.]\d\d)?$/u.test(last ?? '')) continue
    let seen = 0
    X.slots = X.slots.filter(([k]) => k !== 'dependent' || ++seen < deps.length)
      .map(([k, raw]) => k === 'head' ? [k, JSON.stringify(last + lower(JSON.parse(raw)).replaceAll('.', ''))] : [k, raw])
    const places = ctx.pos.get(X.id) ?? [], dp = places.filter(p => p.key === 'dependent'), lastPlace = dp[dp.length - 1]
    ctx.pos.set(X.id, places.filter(p => p !== lastPlace).map(p => p.key === 'head' && lastPlace ? {...p, first: lastPlace.first} : p))
  }
  if (wires.length === ctx.wires.length) return
  ctx.wires = wires
  ctx.byId = new Map(wires.map(w => [w.id, w]))
}

function convertRoot(ctx, root) {
  if (root.type === 'syntax.coordination') {
    const conjuncts = refs(root, 'conjunct').map(id => ctx.byId.get(id))
    if (conjuncts.every(c => c?.type === 'syntax.clause')) {
      let subject = null
      const before = ctx.units.length
      for (const c of conjuncts) {
        const unit = clauseUnit(ctx, c, {inheritedSubject: refs(c, 'subject').length || formOf(c) === 'imperative' ? null : subject, extraRelations: ctx.relsFrom.get(root.id) ?? []})
        subject = unit?.subjectValues ?? subject
      }
      if (stackOn('goalor') && lower(vals(root, 'conjunction')[0] ?? '') === 'or') alternativeGoals(ctx, before)
      return
    }
  }
  if (root.type === 'syntax.clause') return clauseUnit(ctx, root, {})
  // A nominal or a coordination of nominals said alone: the thing itself.
  // 2026-12-08: things joined by "and" said alone ("Also articles and tenses") are one goal each; before, only the
  // first was kept.
  const values = convertArg(ctx, root.id, 'subject', null, {mood: 'fragment'})
  const all = values.filter(v => v.node).map(v => v.node)
  const cutThings = all.length > 1 ? segDecide(ctx.memory, 'coord-things', segFeats(ctx, {mood: 'fragment'}, 'and', all[0]), coordinationOn()) : true
  const things = all.slice(0, cutThings ? undefined : 1), coordinated = things.length > 1 ? {} : undefined
  things.forEach((n, i) => ctx.units.push({kind: 'thing', node: n, mood: 'fragment', form: 'fragment', flags: {}, part: ctx.part,
    position: (ctx.first.get(root.id) ?? 0) + i * 1e-3, question: asksPiece(ctx.part.text), coordinated}))
  if (things.length > 1) count(ctx.memory, 'coordinatedThingsAsGoals', things.length - 1)
}

/**
 * goalor (meaning conservation B3, 2026-12-11; form.md, settled case 33): requests, questions or statements joined by
 * "or" are one goal that lists them as alternatives in `either`, as "or" between things does: "Open the door or close
 * the window" is `@g1 semantic-goal.task either=$t1 either=$t2` with the two actions as its wires. Before, they were two
 * goals, the same as with "and", and a consumer could not tell "do both" from "do one". The clause units made since
 * `before` become one unit whose node holds them.
 */
function alternativeGoals(ctx, before) {
  const made = ctx.units.slice(before)
  const clauses = made.filter(u => u.kind === 'clause' && u.node)
  if (clauses.length < 2) return
  const first = clauses[0]
  const choice = node('event', {concept: null, mood: first.mood, part: ctx.part.index, position: first.position})
  for (const u of clauses) put(choice, 'either', {node: u.node})
  ctx.units.splice(before, made.length, ...made.filter(u => !clauses.includes(u)), {...first, node: choice})
  count(ctx.memory, 'alternativeGoals', clauses.length)
}

// ---- conditions of the decision tables (lexicon/en.goal/decisions.sop and linking.sop)
function holds(name, facts) {
  return !!facts[name]
}
function fromTable(rows, facts, match) {
  return rows.find(row => Object.entries(match).every(([k, v]) => one(row, k) === v) && (row.attrs.when ?? []).every(c => holds(c, facts)) &&
    !(row.attrs.unless ?? []).some(c => holds(c, facts)))
}

/** A clause as a unit of its own, and the expressive units of its discourse words. */
function clauseUnit(ctx, clause, {inheritedSubject, extraRelations = []}) {
  const discourse = vals(clause, 'discourse')
  const position = ctx.first.get(clause.id) ?? 0
  // thanksfor: a clause of discourse words and "for" + what it is about, nothing else ("Thanks for the answer")
  const forRels = stackOn('thanksfor') && discourse.length && !val(clause, 'verb') && !refs(clause, 'subject').length && !refs(clause, 'complement').length
    ? (ctx.relsFrom.get(clause.id) ?? []).filter(r => lower(vals(r, 'marker').join(' ')) === 'for') : []
  let result, made
  if (forRels.length) {
    const before = ctx.units.length
    made = discourseUnits(ctx, discourse, position)
    const unit = ctx.units.slice(before).filter(u => u.kind === 'expressive').at(-1)
    if (unit) ctx.relsFrom.set(clause.id, (ctx.relsFrom.get(clause.id) ?? []).filter(r => !forRels.includes(r)))
    result = convertClause(ctx, clause, {inheritedSubject, extraRelations})
    if (unit) expressiveFor(ctx, forRels, unit)
  } else {
    result = convertClause(ctx, clause, {inheritedSubject, extraRelations})
    made = discourseUnits(ctx, discourse, position)
  }
  void made
  // insitu: a statement holding an asked thing ("oppo is sponsor of which country's team") asks
  if (ctx.insitu && result.mood === 'statement' && result.node) { result = {...result, mood: 'question'}; count(ctx.memory, 'insituQuestions') }
  ctx.insitu = false
  if (result.mood === 'expressive' || !result.node) return result
  // "Also, …": a discourse word that adds or hedges puts its value on the clause (settled case 21).
  for (const w of discourse.flatMap(splitWords).map(lower)) { const row = nuanceRow(w); if (row && result.node.kind === 'event') putNuance(result.node, row) }
  const split = result.node.splitThemes
  if (split?.length > 1) {
    // segcoord: one goal per asked thing. The clause keeps its other themes and the first asked thing; each other
    // asked thing gets a copy of the clause with that thing as its only theme.
    const moved = split.slice(1)
    moved.forEach((inner, i) => {
      const copy = node(result.node.kind), uid = copy.uid
      Object.assign(copy, result.node, {uid, splitThemes: null, slots: result.node.slots.filter(([k]) => k !== 'theme').concat([['theme', {node: inner}]])})
      ctx.units.push({kind: 'clause', ...result, node: copy, part: ctx.part, position: position + (i + 1) * 1e-3})
    })
    result.node.slots = result.node.slots.filter(([k, v]) => !(k === 'theme' && moved.includes(v.node)))
    result.node.splitThemes = null
    count(ctx.memory, 'coordinatedClausesAsGoals', moved.length)
  }
  ctx.units.push({kind: result.mood === 'fragment' ? 'fragment' : 'clause', ...result, part: ctx.part, position})
  return result
}

/** Goal segmentation (2026-12-09): a clause tied to a statement or a question by a linking word that adds a fact of
 * its own is a goal of its own: "while"/"whereas" joining two statements ("Mila makes $10 an hour while Agnes makes
 * $15", switch segfacts); "if" + a plain fact before a "how many"/"how much" question ("If each euro is worth two
 * dollars, how much …?", switch segif). Returns whether the clause became a unit. */
const FACT_LINKS = new Set(['while', 'whereas'])
/** segcoord: a clause that asks (a question word among its modifiers or the heads of its subject and complements:
 * "what X is", "how that offers …", "why they exist"). */
function askedClause(ctx, clause) {
  const heads = ['subject', 'complement'].flatMap(k => refs(clause, k)).map(id => ctx.byId.get(id)).filter(w => w?.type === 'syntax.nominal')
    .flatMap(w => [...vals(w, 'head'), ...vals(w, 'dependent')])
  return [...vals(clause, 'modifier'), ...heads].flatMap(splitWords).some(w => isClass(lower(w), 'question'))
}
function factClause(ctx, info, target, marker) {
  // the learned scorer (goalscore.mjs, switch goalsplit) may cut or join at these points; without it the switches
  // segfacts and segif decide, as before
  const scored = stackOn('goalsplit')
  if (!(scored || stackOn('segfacts') || stackOn('segif')) || info.nested || !info.clause || target.type !== 'syntax.clause' || formOf(target) !== 'declarative') return false
  if (!refs(target, 'subject').length) return false
  const m = lower(marker)
  const auxiliaries = vals(target, 'auxiliary').flatMap(splitWords).map(lower)
  const whileOk = FACT_LINKS.has(m) && info.mood === 'statement'
  const ifOk = m === 'if' && info.mood === 'question' && info.facts.quantity_asked && !auxiliaries.some(a => one(tables.auxiliaries.get(a) ?? {attrs: {}}, 'chain') === 'modal') &&
    !['were', 'had'].includes(lower(val(target, 'verb') ?? ''))
  if (!whileOk && !ifOk) return false
  if (!segDecide(ctx.memory, whileOk ? 'fact-while' : 'fact-if', segFeats(ctx, info, m, null), stackOn(whileOk ? 'segfacts' : 'segif'))) return false
  const joined = whileOk
  clauseUnit(ctx, target, {})
  count(ctx.memory, joined ? 'joinedFactsAsGoals' : 'conditionFactsAsGoals')
  return true
}

/** segfacts: a relative clause set off by a comma (", which can fit 200 pairs", ", who pays $50") adds a fact about
 * the thing: a goal of its own, the thing as its subject when it has none. */
function commaRelative(ctx, info, n, r, target, marker) {
  if (!(stackOn('segfacts') || stackOn('goalsplit')) || info?.nested || !['statement', 'question'].includes(info?.mood) || formOf(target) !== 'declarative') return false
  if (!/^(?:which|who)$/u.test(lower(marker))) return false
  const at = ctx.first.get(r.id), span = ctx.spans?.[at]
  if (!span || !/,\s*$/u.test(ctx.pieceText.slice(0, span.start))) return false
  if (!segDecide(ctx.memory, 'comma-relative', segFeats(ctx, info, lower(marker), n), stackOn('segfacts'))) return false
  clauseUnit(ctx, target, {inheritedSubject: refs(target, 'subject').length ? null : [{node: n}]})
  count(ctx.memory, 'commaRelativesAsGoals')
  return true
}

/** Lost words (switch thanksfor, 2026-12-09): "Thanks for the answer", "Thank you for helping me out": the thing or the
 * action after "for" is what the expression is about, its topic (form.md, expressive; before: the words after "for"
 * were lost and the topic was the reply to be found). */
function expressiveFor(ctx, rels, unit) {
  for (const r of rels) {
    const target = ctx.byId.get(refs(r, 'to')[0])
    if (!target) continue
    const info = {ctx, clause: null, mood: 'statement', relations: [], repaired: [], complements: [], facts: {}}
    const values = target.type === 'syntax.clause'
      ? [convertClause(ctx, target, {nested: {mood: 'statement', controller: null, role: 'topic'}})].filter(x => x?.node).map(x => ({node: x.node}))
      : convertArg(ctx, target.id, 'topic', unit.node, info)
    for (const v of values) put(unit.node, 'topic', v)
    if (values.length) { unit.node.ownTopic = true; count(ctx.memory, 'expressiveTopicsSaid') }
  }
}

/** The expressive units of a clause's discourse words (silent words and adverbs alone give none). */
function discourseUnits(ctx, discourse, position) {
  let n = 0
  for (const phrase of discourseGroups(discourse)) {
    const words = phrase.split(/\s+/u).map(lower)
    if (words.every(w => isClass(w, 'discourse', 'silent', 'yes') || isClass(w, 'adverb'))) continue
    if (!segDecide(ctx.memory, 'discourse', [...segFeats(ctx, {}, null, null), ...words.map(w => 'dw=' + (fw(w) ?? ''))], true)) continue
    ctx.units.push({kind: 'expressive', node: expressiveNode(phrase), mood: 'expressive', form: 'fragment', flags: {}, part: ctx.part,
      position: position + ctx.units.length * 1e-3 - 0.5})
    n++
  }
  return n
}

/** Goal segmentation (switch segreaction, 2026-12-09): a clause of discourse words only ("Thank you" in "Thank you, can
 * you …?"), tied by a relation with no linking word to the clause it precedes, gives its expressive goals; before, it
 * was read as a theme of that clause and lost. Returns whether it was such a clause. */
function reactionClause(ctx, target, marker) {
  if (marker || !stackOn('segreaction') || target.type !== 'syntax.clause' || formOf(target) !== 'fragment') return false
  if (target.slots.some(([k]) => k !== 'form' && k !== 'discourse')) return false
  const discourse = vals(target, 'discourse')
  if (!discourse.length) return false
  if (discourseUnits(ctx, discourse, ctx.first.get(target.id) ?? 0)) count(ctx.memory, 'reactionClausesAsGoals')
  return true
}

/** The discourse words of a clause as expressions: a word joins the one before it when it is a pronoun ("thank
 * you"), an adverb ("hey there") or the one addressed after a greeting ("Hey assistant"). */
function discourseGroups(values) {
  const groups = []
  for (const value of values) {
    const w = lower(value.split(/\s+/u)[0]), last = groups.at(-1)
    const addressed = last && isClass(last[0].split(/\s+/u)[0], 'greeting') && !wordRows(w).length && !isVerbLemma(w)
    const lone = last && last.length === 1 && one(rowOf(last[0], 'pronoun') ?? {attrs: {}}, 'case') === 'possessive'   // "My bad"
    if (last && (isClass(w, 'pronoun') || isClass(w, 'adverb') || addressed || lone)) last.push(value)
    else groups.push([value])
  }
  return groups.map(g => g.join(' '))
}

/** "Thanks" -> concept "thanks"; "thank you" -> concept "thank", agent user, recipient assistant; "Hey Anna" ->
 * concept "hey", recipient "Anna". */
function expressiveNode(phrase) {
  const words = phrase.split(/\s+/u)
  const content = words.filter(w => !isClass(w, 'pronoun') && !isClass(w, 'discourse', 'silent', 'yes') && !isClass(w, 'adverb'))
  const toYou = words.some(w => isClass(w, 'pronoun', 'person', 'assistant'))
  const n = node('event', {concept: toYou ? verbBase(content[0] ?? words[0]).lemma : lower(content[0] ?? words[0])})
  // Head words (switch headthanks, 2026-12-09): "thank you" is the expression "thanks" (form.md: a word that exists
  // only in the plural keeps its form); the doer and the one thanked stay (the judge asks for them).
  if (toYou && n.concept === 'thank' && stackOn('headthanks')) n.concept = 'thanks'
  if (toYou) { put(n, 'agent', {atom: 'user'}); put(n, 'recipient', {atom: 'assistant'}) }
  else if (isClass(content[0] ?? '', 'greeting')) for (const w of content.slice(1)) put(n, 'recipient', {word: w})
  return n
}

// ---- a clause
function convertClause(ctx, clause, options) {
  return enterWire(ctx, clause.id, {mood: 'statement', node: null}, () => convertClauseOnce(ctx, clause, options))
}
/**
 * The one guard for entering a syntax wire (meaning conservation B1, audit 2026-12-11). Three cases are kept apart:
 * an active traversal (the wire is being converted: entering it again from inside is a real cycle, cut and counted as
 * syntaxCycles), a wire already converted before (a shared subgraph, as the thing of "buy and sell stocks": converted
 * again and counted as syntaxShared, never taken for a cycle), and a first visit. Each entry has one owner: convertArg
 * for a wire met as an argument, convertClause for a clause met elsewhere; convertArgOnce, already inside the guard,
 * converts a clause with convertClauseOnce. Before 2026-12-11 both convertArg and convertClause guarded the same id,
 * so every clause met as an argument ("John enjoys singing and dancing") was dropped as a false cycle.
 */
function enterWire(ctx, id, onCycle, convert) {
  ctx.activeWires ??= new Set(); ctx.convertedWires ??= new Set()
  if (ctx.activeWires.has(id)) { count(ctx.memory, 'syntaxCycles'); return onCycle }
  if (ctx.convertedWires.has(id)) count(ctx.memory, 'syntaxShared')
  ctx.activeWires.add(id)
  try { return convert() } finally { ctx.activeWires.delete(id); ctx.convertedWires.add(id) }
}
function convertClauseOnce(ctx, clause, {inheritedSubject = null, extraRelations = [], nested = null}) {
  const {memory} = ctx
  let verbWords = splitWords(val(clause, 'verb') ?? ''), verbAux = [], verbRest = []
  // Bug batch B6 (switch verbwords): a verb slot of several words ("be advise", "including establishing"): the
  // auxiliaries before the verb are auxiliaries, the words after it modifiers (a particle there makes a phrasal verb,
  // settled case 3); none is dropped.
  if (verbWords.length > 1 && stackOn('verbwords')) {
    const at = (ctx.pos.get(clause.id) ?? []).find(p => p.key === 'verb')?.first
    let j = 0
    while (j < verbWords.length - 1 && tables.auxiliaries.has(lower(verbWords[j]))) j++
    verbAux = verbWords.slice(0, j).map(lower)
    verbRest = verbWords.slice(j + 1).map((text, k) => ({text, first: at === undefined ? -1 : at + j + 1 + k}))
    verbWords = [verbWords[j]]
    count(ctx.memory, 'verbWordsRouted')
  }
  if (verbWords.length > 1) count(ctx.memory, 'verbWordsDropped', verbWords.length - 1)
  const form = formOf(clause), verbWord = verbWords[0], auxes = [...vals(clause, 'auxiliary').flatMap(splitWords).map(lower), ...verbAux]
  const negations = vals(clause, 'negation'), discourse = vals(clause, 'discourse')
  let modifiers = positioned(ctx, clause, 'modifier')
  if (verbRest.length) modifiers = [...modifiers, ...verbRest].sort((a, b) => a.first - b.first)
  let complements = refs(clause, 'complement').sort((a, b) => (ctx.first.get(a) ?? 0) - (ctx.first.get(b) ?? 0))
  const relations = [...(ctx.relsFrom.get(clause.id) ?? []), ...extraRelations]
  const subjectId = refs(clause, 'subject')[0]
  const subjectWire = ctx.byId.get(subjectId)
  const subjectHead = lower(subjectWire && val(subjectWire, 'head'))
  // A particle after the verb (or after its first thing: "pick it up") forms one phrasal verb with it: "pick-up"
  // (settled case 3). A particle that is also a preposition joins only when no thing follows it directly.
  const verbAt = (ctx.pos.get(clause.id) ?? []).find(p => p.key === 'verb')?.first
  let particle = null
  if (verbWord && verbAt !== undefined && !tables.auxiliaries.has(lower(verbWord))) {
    const starts = [...complements.map(id => ctx.first.get(id)), ...relations.map(r => ctx.first.get(r.id) ?? ctx.first.get(refs(r, 'to')[0]))].filter(x => x !== undefined)
    const firstComp = complements.length ? ctx.first.get(complements[0]) : undefined
    particle = modifiers.find(m => {
      const row = rowOf(m.text, 'particle')
      if (!row || m.first <= verbAt) return false
      const followed = complements.some(id => ctx.first.get(id) === m.first + 1)
      if (one(row, 'preposition') === 'yes' && followed) return false
      if (m.first === verbAt + 1) return true
      return firstComp === verbAt + 1 && m.first > firstComp && !starts.some(x => x > firstComp && x < m.first)
    }) ?? null
    if (particle) { particle.used = true; modifiers = modifiers.filter(m => m !== particle) }
  }
  // A linking word read as a modifier right before a complement is the marker of that complement ("Answer in at
  // most two sentences" read with "in" as a modifier).
  const repaired = []
  for (const m of modifiers) {
    if (!tables.linking.has(lower(m.text))) continue
    const next = complements.find(id => ctx.first.get(id) === m.first + 1)
    if (next) { repaired.push({marker: m.text, to: next}); complements = complements.filter(id => id !== next); m.used = true }
  }
  modifiers = modifiers.filter(m => !m.used)
  // Facts for the decision tables.
  const subtree = clauseWords(ctx, clause)
  const auxRows = auxes.map(a => tables.auxiliaries.get(a)).filter(Boolean)
  const questionWords = subtree.filter(w => isClass(w, 'question'))
  const verbRow = lemma => tables.verbs.get(lemma) ?? {attrs: {}}
  const toClauses = relations.filter(r => lower(vals(r, 'marker').join(' ')) === 'to' && ctx.byId.get(refs(r, 'to')[0])?.type === 'syntax.clause')
  // Round 2, fix 7: a verb of wish=conditional ("like") is a wish only with the conditional ("I would like a tea"),
  // not in "I like the idea" (a preference, by acts.sop).
  const wishRow = one(verbRow(mainVerb(verbWord).lemma), 'wish')
  const wish = wishRow === 'yes' || wishRow === 'conditional' && auxRows.some(r => one(r, 'conditional') === 'yes')
  const facts = {
    negation: negations.length > 0 || modifiers.some(m => lower(m.text) === 'never'),
    limit: sequencesIn(subtree).some(s => one(s.row, 'mark') === 'limit'),
    scope: sequencesIn(subtree).some(s => one(s.row, 'mark') === 'scope'),
    show_verb: one(verbRow(mainVerb(verbWord).lemma), 'request') === 'query' ||
      wish && toClauses.some(r => one(verbRow(mainVerb(val(ctx.byId.get(refs(r, 'to')[0]), 'verb') ?? '').lemma), 'request') === 'query'),
    request_aux: auxRows.length > 0 && one(auxRows[0], 'request') === 'yes',
    assistant_subject: isClass(subjectHead, 'pronoun', 'person', 'assistant'),
    necessity: auxRows.some(r => one(r, 'modality') === 'necessity'),
    discourse_only: !verbWord && !complements.length && !relations.length && !subjectId && discourse.length > 0,
    quantity_asked: hasSequence(subtree, ['how', 'many']) || hasSequence(subtree, ['how', 'much']),
    amount_asked: hasSequence(subtree, ['how', 'much']),
    user_subject: isClass(subjectHead, 'pronoun', 'person', 'user') && one(rowOf(subjectHead, 'pronoun'), 'case') === 'subject',
    wish_verb: wish,
    receive_verb: one(verbRow(mainVerb(verbWord).lemma), 'receive') === 'yes',
    past: auxRows.length ? one(auxRows[0], 'tense') === 'past' : /past/u.test(mainVerb(verbWord).form) && mainVerb(verbWord).form !== 'participle',
    future: auxRows.length > 0 && one(auxRows[0], 'tense') === 'future',
    be_verb: mainVerb(verbWord).lemma === 'be'
  }
  const moodRow = fromTable(tables.moods, facts, {form}) ?? {attrs: {mood: ['statement']}}
  let mood = nested?.mood ?? one(moodRow, 'mood')
  // typeasks: a declarative clause at the start of a piece that opens with a question word and ends with "?" asks
  // ("why the dominance came to its end?"); before: a statement.
  if (!nested && mood === 'statement' && form === 'declarative' && stackOn('typeasks') && /\?\s*$/u.test(ctx.part.text) && opensAsking(ctx.part.text) &&
    (ctx.first.get(clause.id) ?? Infinity) <= Math.min(...[...ctx.first.values()])) { mood = 'question'; count(memory, 'typeAsksByWord') }
  // typeabsolute: a nonfinite clause with a subject of its own ("1 being the worst and 5 being the best", "each
  // weighing 5 ounces") states something; it is no request (before: a request, mood.2 of decisions.sop).
  if (!nested && mood === 'request' && form === 'nonfinite' && subjectId && stackOn('typeabsolute')) { mood = 'statement'; count(memory, 'typeAbsolute') }
  // whosubject (2026-12-10): a clause that opens the piece with a question word as its subject ("who painted the night
  // watch", "who wrote the national anthem of south africa") asks, with or without "?": a subject question has the word
  // order of a statement, so the reader may call it declarative or nonfinite (before: a statement)
  if (!nested && stackOn('whosubject') && (mood === 'statement' || mood === 'request' && form === 'nonfinite') && subjectId && verbWord) {
    const sw = ctx.byId.get(subjectId)
    const asks = sw?.type === 'syntax.nominal' && (isClass(lower(val(sw, 'head') ?? ''), 'question') && !vals(sw, 'dependent').length || vals(sw, 'dependent').some(d => isClass(lower(d), 'question')))
    if (asks && (ctx.first.get(subjectId) ?? Infinity) <= Math.min(...[...ctx.first.values()]) && opensAsking(ctx.part.text)) { mood = 'question'; count(memory, 'subjectQuestions') }
  }
  if (mood === 'expressive') return {mood, node: null}
  if (mood === 'fragment' && !nested) return fragment(ctx, clause, {relations, modifiers, complements, subjectId, facts})
  let verb = mainVerb(verbWord)
  if (verbWord && !verb.verified) count(memory, 'unverifiedVerbForms')
  // Tense, aspect, modality, voice, from the auxiliary chain (auxiliaries.sop) and the verb ending.
  let tense = null, aspect = null, modality = null
  for (const row of auxRows) {
    tense ??= one(row, 'tense') ?? null
    if (one(row, 'modality') && !(mood === 'request' && one(row, 'request') === 'yes')) modality ??= one(row, 'modality')
  }
  const hasBe = auxRows.some(r => one(r, 'chain') === 'be'), hasHave = auxRows.some(r => one(r, 'chain') === 'have')
  const participle = /participle|past/u.test(verb.form)
  const passive = hasBe && participle && verb.lemma !== 'be' && verb.form !== 'ing'
  if (verb.form === 'ing' && hasBe) aspect = 'progressive'
  // "has been processed" too. aspects (meaning conservation B9, 2026-12-11; settled case 6): the perfect progressive ("has
  // been running") keeps both, perfect first, as one value of two words the writer splits; before, perfect replaced
  // progressive.
  if (hasHave && (participle || auxRows.some(r => one(r, 'word') === 'been'))) aspect = aspect === 'progressive' && stackOn('aspects') ? 'perfect progressive' : 'perfect'
  if (verb.modal && verb.modality && mood !== 'request') modality ??= verb.modality
  tense ??= /past/u.test(verb.form) && !auxRows.length ? 'past' : 'present'
  // A clause inside another without a finite verb ("to cancel", "making") has no tense of its own.
  if (nested && form === 'nonfinite') tense = null
  const polarity = facts.negation ? 'negative' : form === 'interrogative' && !questionWords.length && mood !== 'request' ? 'asked' : null
  if (particle) verb = {...verb, lemma: verb.lemma + '-' + lower(particle.text)}
  // Head words (switch headphrasal, 2026-12-09): a linking word right after the particle belongs to the phrasal verb
  // ("come up with a title": concept="come-up-with" theme=title; settled case 3); what it links is the theme.
  if (particle && stackOn('headphrasal')) {
    let next = relations.find(r => !r.repaired && ctx.first.get(r.id) === particle.first + 1 && splitWords(vals(r, 'marker').join(' ')).length === 1)
    // phrasaltime (2026-12-11): a linking word of time (linking.sop gives it the time role) that opens a clause of its
    // own ("went out after the music stopped"), or one whose only role is time ("stayed up until midnight"), keeps its
    // time role and its before/after relation; it is not part of the phrasal verb (before: "go-out-after").
    if (next && stackOn('phrasaltime')) {
      const rows = (tables.linking.get(lower(vals(next, 'marker').join(' '))) ?? []).filter(row => !one(row, 'switch') || stackOn(one(row, 'switch')))
      const timeRow = row => ['sure', 'role', 'may'].some(k => row.attrs[k]?.includes('time'))
      const opensClause = ctx.byId.get(refs(next, 'to')[0])?.type === 'syntax.clause'
      if (rows.length && (opensClause && rows.some(timeRow) || rows.every(row => row.attrs.sure?.includes('time')))) { next = null; count(memory, 'phrasalTimeKept') }
    }
    if (next) { verb = {...verb, lemma: verb.lemma + '-' + lower(vals(next, 'marker').join(' '))}; (ctx.absorbed ??= new Set()).add(next.id); count(memory, 'phrasalPrepositionsJoined') }
  }
  const info = {ctx, clause, mood, facts, tense, aspect, modality, polarity, passive, relations, repaired, modifiers, complements, subjectId,
    subjectHead, inheritedSubject, nested, verb}
  const wrap = wrapperOf(info, auxRows)
  if (wrap) return unwrap(info, wrap)
  const assigned = assignedTask(info)
  if (assigned) return assigned
  if (verb.lemma === 'be' && !auxRows.some(r => one(r, 'chain') !== 'be' && one(r, 'chain') !== 'do' && one(r, 'chain') !== 'modal') && (complements.length || modifiers.length || repaired.length || subjectHead === 'there')) {
    // fillerwords (2026-12-11): an intensifier before the described word ("was truly transformative") is emphasis, not the thing described
    let emph = null
    if (stackOn('fillerwords') && info.modifiers.length > 1) {
      const row = info.modifiers.map(m => emphasisRow(lower(m.text))).find(Boolean)
      if (row) { emph = row; info.modifiers = info.modifiers.filter(m => !emphasisRow(lower(m.text))) }
    }
    const collapsed = copula(info)
    if (collapsed) { if (emph && collapsed.node) putNuance(collapsed.node, emph); return collapsed }
  }
  return event(info)
}

/** "Your task is to explain …", "your job is to …" (settled case 7): "your" + a thing + "is to" + a clause is a
 * wrapper; the clause inside is a request to the one addressed. */
function assignedTask(info) {
  const {ctx, verb, mood, complements, relations, subjectId} = info
  if (verb.lemma !== 'be' || mood !== 'statement' || complements.length || info.nested) return null
  const subject = ctx.byId.get(subjectId)
  if (subject?.type !== 'syntax.nominal' || !vals(subject, 'dependent').some(d => isClass(d, 'pronoun', 'person', 'assistant') && one(rowOf(lower(d), 'pronoun'), 'case') === 'possessive')) return null
  const to = relations.find(r => lower(vals(r, 'marker').join(' ')) === 'to' && ctx.byId.get(refs(r, 'to')[0])?.type === 'syntax.clause')
  if (!to) return null
  const target = ctx.byId.get(refs(to, 'to')[0])
  const inner = convertClause(ctx, target, {nested: {mood: 'request', controller: [{atom: 'assistant'}], role: null, wrapped: true}})
  if (!inner?.node) return null
  count(ctx.memory, 'wrappersRemoved')
  if (inner.node.kind === 'event') inner.node.tense = null
  const innerVerb = mainVerb(val(target, 'verb') ?? '').lemma
  return {node: inner.node, mood: 'request', form: formOf(info.clause), flags: {...info.facts, show_verb: one(tables.verbs.get(innerVerb) ?? {attrs: {}}, 'request') === 'query'}}
}

/** The base form of a clause's verb; a form of "be", "have" or "do" read by its row in auxiliaries.sop. */
function mainVerb(word) {
  const row = tables.auxiliaries.get(lower(word))
  const chain = row && one(row, 'chain')
  if (chain === 'modal') return {lemma: lower(word), form: 'base', verified: true, modal: true, modality: one(row, 'modality')}
  if (chain === 'be' || chain === 'have' || chain === 'do') {
    return {lemma: chain, form: one(row, 'tense') === 'past' ? 'past' : lower(word) === 'been' ? 'participle' : lower(word) === 'being' ? 'ing' : 'third', verified: true}
  }
  return verbBase(word ?? '')
}
const hasSequence = (words, seq) => words.some((_, i) => seq.every((w, k) => words[i + k] === w))

/** A wrapper of lexicon/en.goal/wrappers.sop that this clause is, with the clause it wraps: {row, relation, target} or null. */
function wrapperOf(info, auxRows) {
  const {ctx, verb, mood, modifiers, relations} = info
  for (const row of tables.wrappers) {
    if (one(row, 'verb') !== verb.lemma) continue
    if (one(row, 'switch') && !stackOn(one(row, 'switch'))) continue
    if (one(row, 'bare') === 'yes' && info.complements.length) continue
    if (one(row, 'form') === 'ing' && verb.form !== 'ing') continue
    if (one(row, 'form') === 'participle' && !(/participle|past/u.test(verb.form) && auxRows.some(r => one(r, 'chain') === 'be'))) continue
    if (one(row, 'mood') && one(row, 'mood') !== mood) continue
    if ((one(row, 'negation') === 'yes') !== (info.polarity === 'negative') && (one(row, 'negation') === 'yes' || one(row, 'certainty') || one(row, 'emphasis'))) continue
    if (one(row, 'speaker') && lower(val(ctx.byId.get(info.subjectId) ?? {slots: []}, 'head') ?? '') !== one(row, 'speaker')) continue
    // nonspeaker=yes (2026-12-11, switch semimodal): the wrapper's subject is not the speaker ("The letter needs to …",
    // "You need to …"; the user's own "I need to …" stays a wish, form.md type table)
    // ("How many cans would be needed to feed …": the passive "be needed" is no semi-modal)
    if (one(row, 'nonspeaker') === 'yes' && (!info.subjectId || info.passive || isClass(info.subjectHead ?? '', 'pronoun', 'person', 'user'))) continue
    if (one(row, 'person') === 'yes' && !isClass(info.subjectHead ?? '', 'pronoun', 'case', 'subject')) continue
    const modifier = one(row, 'modifier') ? modifiers.find(m => lower(m.text) === one(row, 'modifier')) : null
    if (one(row, 'modifier') && !modifier) continue
    const object = row.attrs.object ? info.complements.find(id => row.attrs.object.includes(lower(val(ctx.byId.get(id), 'head') ?? ''))) : null
    if (row.attrs.object && !object) continue
    const marker = one(row, 'marker')
    const verbAt = (ctx.pos.get(info.clause.id) ?? []).find(p => p.key === 'verb')?.first ?? -1
    const relation = relations.find(r => {
      const target = ctx.byId.get(refs(r, 'to')[0]), words = splitWords(vals(r, 'marker').join(' ')).map(lower)
      if (target?.type !== 'syntax.clause' || one(row, 'place') !== 'any' && (ctx.first.get(target.id) ?? Infinity) < verbAt) return false
      // inner=subject (2026-12-11, switch causehave): the clause inside has a subject of its own ("Have the story start
      // …": the causative; "have fun learning" is no wrapper)
      if (one(row, 'inner') === 'subject' && !refs(target, 'subject').length) return false
      return marker === 'none' ? words.every(w => isClass(w, 'relative')) : words.join(' ') === marker
    })
    if (relation) return {row, relation, modifier, object, target: ctx.byId.get(refs(relation, 'to')[0])}
  }
  return null
}

/** The clause a wrapper wraps, as the clause itself: it takes the wrapper's subject, tense and polarity, the values
 * the wrapper gives, and the wrapper's other modifiers and relations. */
function unwrap(info, {row, relation: wrapping, modifier, object, target}) {
  const {ctx, mood} = info
  count(ctx.memory, 'wrappersRemoved')
  if (object) info.complements = info.complements.filter(id => id !== object)
  // subject=none (switch semimodal): the wrapper's subject is the "it" that announces the clause ("Is it possible to
  // run X?"); it gives the clause inside no doer
  let subject = one(row, 'subject') === 'we' ? [{atom: 'user'}, {atom: 'assistant'}] : one(row, 'subject') === 'none' ? [] : info.inheritedSubject
  if (!subject?.length && info.subjectId && one(row, 'subject') !== 'none') subject = info.facts.assistant_subject && mood === 'request' ? [{atom: 'assistant'}] : convertArg(ctx, info.subjectId, 'subject', null, info)
  if (!subject?.length && mood === 'request') subject = [{atom: 'assistant'}]
  const inner = convertClause(ctx, target, {nested: {mood: info.nested?.mood ?? mood, controller: subject ?? [], role: null, wrapped: true}})
  if (!inner?.node) return {mood, node: null}
  const n = inner.node
  if (n.kind === 'event') {
    // A finite clause inside ("I think it was late") keeps its own tense.
    n.tense = one(row, 'tense') ?? (n.tense && formOf(target) === 'declarative' ? n.tense : info.tense)
    if (one(row, 'modality') && mood !== 'request') n.modality ??= one(row, 'modality')
    if (one(row, 'negation') !== 'yes') n.polarity ??= info.polarity
    n.form = info.clause && formOf(info.clause)
  }
  putNuance(n, row)
  const host = n.kind === 'event' ? n : null
  if (host) {
    modifiersOf({...info, modifiers: info.modifiers.filter(m => m !== modifier)}, host)
    for (const r of [...info.relations.filter(r => r !== wrapping), ...info.repaired.map(x => ({repaired: x}))]) relation(info, host, r)
  }
  const innerVerb = mainVerb(val(target, 'verb') ?? '').lemma
  const innerSubject = refs(target, 'subject')[0], innerHead = lower(val(ctx.byId.get(innerSubject) ?? {slots: []}, 'head') ?? '')
  const flags = {...info.facts, show_verb: info.facts.show_verb || one(tables.verbs.get(innerVerb) ?? {attrs: {}}, 'request') === 'query',
    wrapped_statement: !!one(row, 'emphasis') && !!innerSubject && !isClass(innerHead, 'pronoun', 'person', 'assistant')}
  return {node: n, mood, form: formOf(info.clause), flags, subjectValues: subject}
}
/** The values of a key with the place of their first word; a value of several words gives one entry per word. */
const EXAMPLE_ABBR = new Set(['i.e.', 'e.g.'])
function positioned(ctx, wire, key) {
  const places = (ctx.pos.get(wire.id) ?? []).filter(p => p.key === key)
  const out = vals(wire, key).flatMap((text, i) => splitWords(text).map((word, k) => ({text: word, first: (places[i]?.first ?? -1) + (places[i] ? k : 0)})))
  return ctx.abbr?.size ? out.filter(w => !ctx.abbr.has(w.first) && !EXAMPLE_ABBR.has(w.text.toLowerCase() + '.')) : out
}
/** 2026-12-08 (rules stack): the word index of a nominal's head word (the first conjunct of a coordination), or null. */
function headWordIndex(ctx, wire) {
  if (wire?.type === 'syntax.coordination') wire = ctx.byId.get(refs(wire, 'conjunct')[0])
  if (wire?.type !== 'syntax.nominal') return null
  return positioned(ctx, wire, 'head').at(-1)?.first ?? null
}
/** Rules stack, switch timekind: the time class of the noun kind head reads the head word of a nominal as a time. */
/** askedwire: after a passive ("What year was The Hobbit published?") the question noun left over is an adjunct, and the
 * time class, which reads the fronted noun low (0.28 for "year"), only has to be a likely reading. */
const timeLoose = (ctx, wire) => (ctx.part?.timekind?.[headWordIndex(ctx, wire) ?? -1] ?? 0) >= 0.2
const timeKind = (ctx, wire) => timeAt(ctx.part, headWordIndex(ctx, wire)) === 'time'
/** Whether the time class has read the head word of a nominal at all (the head ran and the switch timekind is on). */
const timeRead = (ctx, wire) => stackOn('timekind') && typeof ctx.part?.timekind?.[headWordIndex(ctx, wire) ?? -1] === 'number'
const splitWords = text => text.split(/\s+/u).map(w => w.replace(/^[^\p{L}\p{N}'’]+|[^\p{L}\p{N}'’%+]+$/gu, '')).filter(Boolean)
/** The lower-case words of a clause and of the nominals hanging on it (not of nested clauses), in text order. */
function clauseWords(ctx, clause) {
  const ids = new Set([clause.id]), queue = [clause.id]
  while (queue.length) {
    const id = queue.pop(), wire = ctx.byId.get(id)
    if (!wire) continue
    const next = [...refs(wire), ...(ctx.relsFrom.get(id) ?? []).flatMap(r => [r.id, ...refs(r, 'to')])]
    for (const n of next) if (!ids.has(n) && ctx.byId.get(n)?.type !== 'syntax.clause') { ids.add(n); queue.push(n) }
  }
  const positions = []
  for (const id of ids) {
    const wire = ctx.byId.get(id), places = ctx.pos.get(id) ?? []
    const counters = {}
    for (const [k, raw] of wire.slots) if (raw.startsWith('"')) {
      const list = places.filter(p => p.key === k), i = counters[k] = (counters[k] ?? -1) + 1
      const at = list[i]?.first ?? 1e6
      JSON.parse(raw).split(/\s+/u).forEach((w, j) => positions.push({w: lower(w), at: at + j / 100}))
    }
  }
  return positions.sort((a, b) => a.at - b.at).map(p => p.w)
}

// ---- roles of a clause
function event(info) {
  const {ctx, clause, mood, tense, aspect, modality, polarity, passive, verb, nested} = info
  // "be" with no description ("The book is on the table") and a modal without its verb ("Yes, I can") leave no
  // content word: the wire has none.
  const bare = verb.lemma === 'be' || verb.modal
  if (bare) count(ctx.memory, 'wiresWithoutConcept')
  const n = node('event', {concept: bare ? null : verb.lemma || null, copula: verb.lemma === 'be', mood, form: formOf(clause), part: ctx.part.index, position: ctx.first.get(clause.id) ?? 0,
    tense, aspect, modality, polarity, flags: info.facts, uid0: clause.id, finite: !!nested && /^(?:declarative|interrogative)$/u.test(formOf(clause) ?? ''),
    head: (ctx.pos.get(clause.id) ?? []).find(p => p.key === 'verb')?.first})
  ctx.memory.events.set(n.uid, n)
  // The subject: agent, or theme of a passive. A command's subject is the assistant.
  let subjectValues = info.inheritedSubject
  if (!subjectValues && info.subjectId) {
    const weatherIt = one(tables.verbs.get(verb.lemma) ?? {attrs: {}}, 'subject') === 'none' && info.subjectHead === 'it'
    // "It costs $10 to enter": "it" before the clause it announces refers to nothing.
    const expletive = info.subjectHead === 'it' && info.relations.some(r => ctx.byId.get(refs(r, 'to')[0])?.type === 'syntax.clause' && /^(?:to|that)?$/u.test(lower(vals(r, 'marker').join(' '))))
    subjectValues = weatherIt || expletive ? [] : convertArg(ctx, info.subjectId, 'subject', n, info)
  }
  if (subjectValues?.length && one(tables.verbs.get(verb.lemma) ?? {attrs: {}}, 'subject') === 'none' && nested?.wrapped && subjectValues.every(v => v.node?.kind === 'ref' && v.node.word === 'it')) subjectValues = []
  if (!subjectValues?.length && !info.subjectId && (mood === 'request') && !nested) subjectValues = [{atom: 'assistant'}]
  if (!subjectValues?.length && !info.subjectId && nested?.controller) subjectValues = nested.controller
  for (const v of subjectValues ?? []) put(n, passive ? 'theme' : 'agent', v)
  if (mood === 'request' && !nested && !info.subjectId && !has(n, 'agent') && !passive) put(n, 'agent', {atom: 'assistant'})
  if (mood === 'request' && info.facts.assistant_subject) { drop(n, 'agent'); put(n, 'agent', {atom: 'assistant'}) }
  // A complement asked by "what"/"which" with a noun that names a role ("what time"): asked in that role.
  const nominal = info.complements.filter(id => {
    const wire = ctx.byId.get(id), noun = wire?.type === 'syntax.nominal' && vals(wire, 'dependent').some(d => isClass(d, 'question')) && nounBase(val(wire, 'head') ?? '').lemma
    // askedtime (2026-12-11): "what day does the shop open", "it was published what year?": a question noun the time
    // class reads as a time names the time role like "what time" (form.md, case 27 table); before: the noun became the
    // goal with the action as its property, or a statement about it. The noun itself is not kept: the schema has no
    // place for the type of an asked value.
    // Only "what"/"which": "how many hours" asks a number (quantity=asked), not a time.
    if (noun && stackOn('askedtime') && !has(n, 'time') && vals(wire, 'dependent').flatMap(splitWords).map(lower).some(d => d === 'what' || d === 'which') &&
      !vals(wire, 'dependent').flatMap(splitWords).map(lower).some(d => d === 'how') && (timeKind(ctx, wire) || passive && stackOn('askedwire') && timeLoose(ctx, wire)) && !/\bwhat\s+if\b/iu.test(ctx.part.text ?? '')) {
      put(n, 'time', askedValue(ctx, wire, noun)); ctx.insitu = true; count(ctx.memory, 'askedTimeNoun')
      return false
    }
    if (!noun || !goalSchema.slots[noun] || ['concept', 'name', 'text'].includes(noun) || !ROLES.has(noun)) return true
    put(n, noun, {atom: 'asked'})
    return false
  })
  // Complements said beside the thing an action is done to that tell when ("this week", "tomorrow afternoon", "5 days
  // ago", "April 28th"): time.
  // hintedTime: rolehint.mjs, SOP_GOAL_ROLEHINT; timeKind (rules stack, timekind): a later complement the time class reads as a time
  const timeIds = new Set(nominal.filter((id, i) => timeLike(ctx, id, i, info) || hintedTime(ctx, id, i) || i > 0 && timeKind(ctx, ctx.byId.get(id))))
  // Complements: two nominals are recipient and theme; a person with a clause is the recipient.
  const clauseLike = id => { const w = ctx.byId.get(id); return w?.type === 'syntax.clause' || w?.type === 'syntax.coordination' && refs(w, 'conjunct').every(c => ctx.byId.get(c)?.type === 'syntax.clause') }
  const clauseThemes = info.relations.filter(r => clauseLike(refs(r, 'to')[0]) && (!vals(r, 'marker').length || lower(vals(r, 'marker')[0]) === 'to'))
  for (const id of timeIds) for (const v of convertArg(ctx, id, 'complement', n, info)) {
    if (v.node && info.ago && (ctx.first.get(id) ?? 0) < info.ago.first) { put(v.node, 'property', {word: 'ago'}); info.ago.used = true }
    put(n, 'time', v)
  }
  let compValues = nominal.filter(id => !timeIds.has(id)).map(id => ({id, values: convertArg(ctx, id, 'complement', n, info)}))
  // A rate: "12 euros an hour" — a thing with "a"/"an" and nothing else, after a thing with a number, is `rate`.
  compValues = compValues.filter(({id, values}, i) => {
    const wire = ctx.byId.get(id), prev = compValues[i - 1]?.values.find(v => v.node)?.node
    const deps = wire?.type === 'syntax.nominal' ? vals(wire, 'dependent').map(lower) : []
    const thing = values.find(v => v.node)?.node
    if (i > 0 && prev && prev.slots.some(([k, v]) => k === 'quantity' && v.num !== undefined) && deps.length === 1 && rowOf(deps[0], 'article')?.attrs.sign?.[0] === 'new' && thing) {
      put(prev, 'rate', thing.concept ? {word: thing.concept} : {node: thing}); thing.discarded = true
      return false
    }
    return true
  })
  const personComplement = compValues.length === 1 && compValues[0].values.every(v => personLike(ctx, v))
  // frames (B7): object control ("told Mary to leave", "persuaded the woman to leave") makes the one thing before the
  // "to" clause the recipient whatever its kind; an object predicative ("elected John president") makes the second thing
  // the result of the first, not a theme after a recipient.
  const objectControl = compValues.length === 1 && clauseThemes.length > 0 && frameOf(verb.lemma, 'control') === 'object'
  const predicative = compValues.length === 2 && frameOf(verb.lemma, 'predicative') === 'object'
  if (objectControl || predicative) count(ctx.memory, 'verbFrames')
  compValues.forEach(({values}, i) => {
    // hearer (2026-12-11): the one person after a verb of telling, giving or showing (verbs.sop hearer=yes) is its recipient
    const hearer = stackOn('hearer') && compValues.length === 1 && personComplement && one(tables.verbs.get(verb.lemma) ?? {attrs: {}}, 'hearer') === 'yes'
    const role = predicative ? (i === 0 ? 'theme' : 'result') : objectControl ? 'recipient'
      : compValues.length >= 2 && i === 0 ? 'recipient' : compValues.length === 1 && (clauseThemes.length || hearer) && personComplement ? 'recipient' : 'theme'
    for (const v of values) put(n, role, v)
  })
  // A describing word after the thing ("make the stairs red"): the state the thing is brought to.
  const firstComp = info.complements.length ? Math.min(...info.complements.map(id => ctx.first.get(id) ?? Infinity)) : Infinity
  const result = verb.lemma !== 'be' && info.modifiers.find(m => m.first > firstComp && describingWord(m.text))
  const themes = n.slots.filter(([k]) => k === 'theme')
  if (result && themes.length) {
    const state = node('event', {concept: degreeOf(result.text)?.lemma ?? lower(result.text), part: ctx.part.index, position: result.first})
    for (const [, v] of themes) put(state, 'theme', v)
    drop(n, 'theme'); put(n, 'theme', {node: state})
    info.modifiers = info.modifiers.filter(m => m !== result)
    count(ctx.memory, 'resultStates')
  }
  // Modifiers: question words, time words, descriptions of manner.
  modifiersOf(info, n)
  // blank: a gap to fill said as a modifier of the action ("it was invented by ____" read so): the answer slot
  if (stackOn('blank') && vals(clause, 'modifier').some(m => /^_{2,}$/u.test(m.trim()))) { put(n, 'theme', {atom: 'asked'}); ctx.insitu = true; count(ctx.memory, 'blankAsked') }
  // Relations: a linking word gives a role by linking.sop or stays as its own key.
  // linkroles: a theme given by a linking word ("spend on sneakers") does not stand for the amount "how much" asks
  const themeBefore = has(n, 'theme')
  for (const r of [...info.relations, ...info.repaired.map(x => ({repaired: x}))]) relation(info, n, r)
  if (info.facts.quantity_asked && !(stackOn('linkroles') ? themeBefore : has(n, 'theme')) && !nominalHas(n, 'quantity')) {
    // "How much will he spend?": what is measured is open; its head word is the amount asked (form.md, "Unresolved things").
    put(n, 'theme', {node: node('thing', {sign: 'new', concept: info.facts.amount_asked ? AMOUNT : null, slots: [['quantity', {atom: 'asked'}]], part: ctx.part.index, position: n.position})})
  }
  // relgap, a gap with no pronoun word in the clause (the syntax made the "that" a marker): no subject of its own = the subject is
  // the gap; a subject but no theme = the object is the gap ("the book that Tolkien wrote": theme=$q1).
  // relgapfix: a past participle with no auxiliary and no linking word ("a chicken breast baked in oil", "a witch named
  // Steven", "based on their elo") is a passive: the thing is what is done to (theme), never the doer; with a theme of its
  // own already, no gap is filled.
  const participle = stackOn('relgapfix') && formOf(clause) === 'nonfinite' && !info.subjectId && /participle|past/u.test(verb.form ?? '') && verb.form !== 'ing'
  if (stackOn('relgap') && info.nested?.relative && !info.nested.gapFilled && verb.lemma !== 'be' && n.kind === 'event' && participle) {
    if (!has(n, 'theme') && !has(n, 'agent')) put(n, 'theme', {node: info.nested.relative})
    count(ctx.memory, 'participleGaps')
  } else
  if (stackOn('relgap') && info.nested?.relative && !info.nested.gapFilled && verb.lemma !== 'be' && n.kind === 'event') {
    if (!info.subjectId && !has(n, 'agent') && !has(n, 'theme')) put(n, passive ? 'theme' : 'agent', {node: info.nested.relative})
    else if (!info.subjectId && !has(n, 'agent')) put(n, 'agent', {node: info.nested.relative})
    else if (info.subjectId && !has(n, 'theme')) put(n, 'theme', {node: info.nested.relative})
  }
  // "Which books did Tolkien write?": the thing asked is the goal, the action its property (settled case 2).
  const askedThing = n.slots.find(([k, v]) => (k === 'theme' || k === 'agent') && v.node?.kind === 'thing' && v.node.asked)
  if (askedThing && verb.lemma !== 'be') {
    const thing = askedThing[1].node
    thing.asked = null
    n.slots = n.slots.filter(s => s !== askedThing)
    put(thing, 'property', {node: n})
    if (stackOn('relgap')) put(n, askedThing[0], {node: thing})   // the asked thing keeps its role in the clause (a cycle)
    thing.position = n.position
    count(ctx.memory, 'askedThingsAsGoal')
    return {node: thing, mood, form: formOf(clause), flags: info.facts, subjectValues}
  }
  return {node: n, mood, form: formOf(clause), flags: info.facts, subjectValues}
}
const ROLES = new Set(['agent', 'theme', 'recipient', 'possessor', 'location', 'time', 'source', 'destination', 'beneficiary', 'instrument',
  'manner', 'cause', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier'])
/** A describing word by its use in the lexicon (lexicon/en.valency/pos.sop): mostly an adjective, and no grammar word. */
function describingWord(word) {
  const w = lower(word), use = usageOf(degreeOf(w)?.lemma ?? w)
  return !wordRows(w).length && !tables.linking.has(w) && !/ly$/u.test(w) && (use.adjective ?? 0) > Math.max(use.adverb ?? 0, use.noun ?? 0, use.verb ?? 0)
}
/** Whether a complement of a clause tells when: a deictic time word in it, "ago" after it, an ordinal head with no
 * article (a date), or, when it is not the first complement, a time determiner opening it ("this week"). */
function timeLike(ctx, id, index, info) {
  const wire = ctx.byId.get(id)
  if (wire?.type !== 'syntax.nominal') return false
  const deps = vals(wire, 'dependent').flatMap(splitWords).map(lower)
  if (timeWords(wire)) return true
  info.ago ??= info.modifiers.find(m => lower(m.text) === 'ago') ?? null
  const before = info.complements.filter(c => (ctx.first.get(c) ?? Infinity) < (info.ago?.first ?? -1)).sort((a, b) => ctx.first.get(a) - ctx.first.get(b))
  if (info.ago && !info.ago.used && before.at(-1) === id && deps.some(d => numberOf(d))) return true
  if (index > 0 && deps.length && isClass(deps[0], 'time_determiner')) return true
  if (index > 0 && (ctx.relsFrom.get(id) ?? []).some(r => !/['’]s$/u.test(vals(r, 'marker').join(' ')) && isClass(val(ctx.byId.get(refs(r, 'to')[0]) ?? {slots: []}, 'head') ?? '', 'time_adverb'))) return true
  return false
}
/** Rules stack (forpurpose): the head word of a nominal is an action word: the -ing form of a known verb, or a bare
 * word the lexicon uses mostly as a verb. */
function actionWord(ctx, wire) {
  if (wire?.type === 'syntax.coordination') wire = ctx.byId.get(refs(wire, 'conjunct')[0])
  if (wire?.type !== 'syntax.nominal') return false
  const h = lower(splitWords(val(wire, 'head') ?? '').at(-1) ?? '')
  if (!h) return false
  const v = verbBase(h)
  if (v.verified && v.form === 'ing') return true
  // a bare word with no determiner or describing word that the lexicon uses mostly as a verb ("for review")
  const use = usageOf(h)
  return !vals(wire, 'dependent').length && (use.verb ?? 0) > Math.max(use.noun ?? 0, use.adjective ?? 0)
}
/** A nominal that says a time by its words: a deictic time word that is not a possessor ("tomorrow afternoon", not
 * "yesterday's reminder"), "ago", or an ordinal head with no article (a date: "April 28th"). */
function timeWords(wire) {
  if (wire?.type !== 'syntax.nominal') return false
  const deps = vals(wire, 'dependent').flatMap(splitWords).map(lower), head = splitWords(val(wire, 'head') ?? '').map(lower)
  if (deps.some(d => d === "'s" || d === '’s')) return false
  if ([...deps, ...head].some(w => isClass(w, 'time_adverb'))) return true
  // Round 2, fix 9: a year, a number of four digits from 1000 to 2099 said alone ("in 1978", "since 2020"), is a time.
  if (!deps.length && head.length === 1 && /^(?:1\d|20)\d\d$/u.test(head[0])) return true
  // Round 3, fix 3a: a clock time ("10:30", "10:30 am", "5 pm") or a decade ("the 90s", "1990s") is a time point.
  if ([...deps, ...head].some(w => /^\d{1,2}:\d\d(?:[ap]\.?m\.?)?$|^\d{1,2}(?:[:.]\d\d)?[ap]\.?m\.?$|^['’]?(?:1\d|20)?\d0['’]?s$/u.test(w) ||
    /^[ap]\.?m\.?$/u.test(w) && [...deps, ...head].some(x => /^\d{1,2}(?:[:.]\d\d)?$/u.test(x)))) return true
  return numberOf(head.at(-1) ?? '')?.kind === 'ordinal' && !deps.some(d => isClass(d, 'article'))
}
const nominalHas = (n, key) => n.slots.some(([, v]) => v.node && v.node.slots.some(([k, x]) => k === key && x.atom === 'asked'))
const drop = (n, key) => { n.slots = n.slots.filter(([k]) => k !== key) }

// The keys of the speaker's nuance (docs/semantic-goal/form.md, settled case 21): a word or run of words.sop or
// sequences.sop with one of these keys puts the standard value on the wire it bears on.
const NUANCE = ['focus', 'certainty', 'emphasis', 'attitude']
/** The degree a degree word gives (words.sop, degree=V: "very" high, "slightly" low, "too" excess), or null. */
const degreeValue = w => wordRows(w).map(r => one(r, 'degree')).find(Boolean) ?? null
// particular (2026-12-11): "especially", "particularly" are focus=particular only with the switch; without it they stay words as before
const nuanceRow = w => wordRows(w).find(r => NUANCE.some(k => one(r, k)) && (one(r, 'focus') !== 'particular' || stackOn('particular')))
const emphasisRow = w => tables.sequences.find(r => one(r, 'switch') === 'fillerwords' && one(r, 'emphasis') && r.words.length === 1 && r.words[0] === w)
function putNuance(n, row) {
  for (const k of NUANCE) if (one(row, k) && !has(n, k)) put(n, k, {atom: one(row, k)})
}

/** sofar (2026-12-11): "so far" is the time up to now only as an adverb of a clause that is no copula ("the discussion
 * so far", "So far, it works", "what have we decided so far"); not before a linking word or a particle ("so far from
 * the beach", "so far away", "so far as I know") and not as what "be" says ("the station is so far": a distance). */
function soFarIsTime(info, last) {
  if (info.verb?.lemma === 'be') return false
  const words = info.ctx.partWords ?? [], at = last?.first
  const next = at === undefined ? null : words[at + 1]?.replace(/[^\p{L}']/gu, '')
  return !next || !(tables.linking.has(next) || isClass(next, 'particle'))
}

/** fillerwords (2026-12-11): a conjunct that is only a trailer of sequences.sop ("etc", "and so on"; mark=silent, switch=fillerwords). */
const trailerConjunct = w => !!w && w.type === 'syntax.nominal' && stackOn('fillerwords') && !vals(w, 'dependent').length &&
  tables.sequences.some(r => one(r, 'switch') === 'fillerwords' && silentMark(r) && r.words.length === 1 && r.words[0] === lower((val(w, 'head') ?? '').replace(/\.$/u, '')))
function modifiersOf(info, n) {
  const {ctx, mood} = info
  const mods = info.modifiers
  for (let i = 0; i < mods.length; i++) {
    const m = mods[i], w = lower(m.text)
    if (m.used) continue
    const run = tables.sequences.find(r => (one(r, 'role') || silentMark(r) || NUANCE.some(k => one(r, k))) && (!one(r, 'switch') || stackOn(one(r, 'switch'))) &&
      r.words.every((x, k) => lower(mods[i + k]?.text) === x) && !(one(r, 'switch') === 'sofar' && !soFarIsTime(info, mods[i + r.words.length - 1])))
    if (run) {
      // relation=L (sofar, 2026-12-11): the value is a wire of its own with that relation ("so far": time=$t, concept="now"
      // relation=until, like "until now")
      if (one(run, 'role')) for (const v of decorate([{word: one(run, 'value')}], {relation: one(run, 'relation')})) put(n, one(run, 'role'), v)
      putNuance(n, run); i += run.words.length - 1; continue
    }
    if (ctx.scope.has(m.first) && mood === 'request') continue   // "from now on", "always" in a request: a standing rule
    if (ctx.scope.has(m.first) && !tables.linking.has(w) && !isClass(w, 'adverb') && !isClass(w, 'negation')) { put(n, 'frequency', {word: w}); continue }
    const question = rowOf(w, 'question')
    if (question) {
      const next = lower(mods[i + 1]?.text)
      if (w === 'how' && (next === 'much' || next === 'many')) { i++; continue }   // quantity asked: see event()
      const run = askedRun(w, next)
      if (run) { put(n, run, {atom: 'asked'}); i++; continue }
      if (w === 'how' && next && !isClass(next, 'question')) { put(n, 'manner', {atom: 'asked'}); count(ctx.memory, 'howWithDescription'); i++; continue }
      const role = one(question, 'role')
      if (role !== 'place') put(n, role, {atom: 'asked'})
      continue
    }
    if (isClass(w, 'negation')) continue
    // 2026-12-08: a run of sequences.sop that gives a degree ("a little", "a bit": degree=low). Before a describing word it
    // is that word's degree ("feeling a little tired": manner=$i1, @i1 concept="tired" degree=low); alone, the action's.
    const degreeRun = degreeRunAt(mods, i)
    if (degreeRun) {
      const target = mods[i + degreeRun.words.length], value = {atom: one(degreeRun, 'degree')}
      if (target && target.first === mods[i + degreeRun.words.length - 1].first + 1 && describingWord(target.text)) {
        const lemma = degreeOf(lower(target.text))?.lemma ?? lower(target.text)
        if (n.concept === lemma) { if (!has(n, 'degree')) put(n, 'degree', value) }
        else { const p = node('thing', {concept: lemma, sign: 'new', part: ctx.part.index, position: target.first}); put(p, 'degree', value); put(n, 'manner', {node: p}) }
        i += degreeRun.words.length
      } else { if (!has(n, 'degree')) put(n, 'degree', value); i += degreeRun.words.length - 1 }
      continue
    }
    // An article read as a modifier is no manner.
    if (grammarOn() && rowOf(w, 'article')) { count(ctx.memory, 'articlesDropped'); continue }
    // Round 3, fix 3b (settled case 22): a degree word right before the describing word the wire says ("is very
    // stressful", "is too technical") is the wire's degree.
    const deg = degreeValue(w), nextMod = mods[i + 1]
    if (deg && nextMod && nextMod.first === m.first + 1 && n.concept && describingWord(nextMod.text) && [lower(nextMod.text), degreeOf(lower(nextMod.text))?.lemma].includes(n.concept)) {
      if (!has(n, 'degree')) put(n, 'degree', {atom: deg})
      continue
    }
    const nuance = nuanceRow(w)
    if (nuance) {
      // An adding word right before a describing word is a degree ("too big"): nothing.
      const next = mods[i + 1]
      if (!(one(nuance, 'focus') === 'addition' && next && next.first === m.first + 1 && describingWord(next.text))) putNuance(n, nuance)
      continue
    }
    const adverb = rowOf(w, 'adverb')
    const verbAt = info.clause ? (ctx.pos.get(info.clause.id) ?? []).find(p => p.key === 'verb')?.first ?? -1 : -1
    if (adverb && one(adverb, 'role') === 'location' && m.first < verbAt) continue   // "Hi there, I need…"
    if (adverb && one(adverb, 'role') && !(w === 'only' && mood === 'request')) { put(n, one(adverb, 'role'), {word: w}); continue }
    if (mood === 'request' && isClass(w, 'adverb', 'silent', 'yes')) continue
    if (isClass(w, 'time_adverb')) { put(n, 'time', {word: w}); continue }
    if (isClass(w, 'adverb', 'silent', 'yes') || isClass(w, 'discourse', 'silent', 'yes')) continue
    // strandedend (2026-12-10): "where does the water … come from": a linking word left at the end of a question that opens with a
    // question word holds the answer slot, in its role (source for "from"), when the action has none yet
    if (stackOn('strandedend') && tables.linking.has(w) && n.kind === 'event' && !n.slots.some(([, v]) => v.atom === 'asked') && opensAsking(ctx.part.text) &&
      new RegExp(String.raw`(?:^|\s)${w.replace(/[^\p{L}]/gu, '')}\s*[?.!]*\s*$`, 'iu').test(ctx.part.text)) {
      const role = linkRole(ctx, w, {event: true}, {})
      if (role && role !== 'theme') { put(n, role, {atom: 'asked'}); count(ctx.memory, 'strandedLinkingAsked'); continue }
    }
    if (tables.linking.has(w)) { count(ctx.memory, 'particlesDropped'); continue }
    const degree = rowOf(w, 'degree')
    if (degree && mods[i + 1]) { put(n, one(degree, 'key'), {word: lower(mods[i + 1].text)}); i++; continue }
    if (rowOf(w, 'quantity')) { put(n, 'quantity', {atom: one(rowOf(w, 'quantity'), 'value')}); continue }
    const number = numberOf(w)
    if (number?.kind === 'times') { put(n, 'frequency', {num: number.value}); continue }
    if (isClass(w, 'pointing')) continue
    put(n, 'manner', {word: w})
    count(ctx.memory, 'adverbAsManner')
  }
}

/** The run of sequences.sop with degree=V that starts at mods[i] ("a little", "a bit"), or null. */
function degreeRunAt(mods, i) {
  if (!grammarOn()) return null
  return tables.sequences.find(r => one(r, 'degree') && r.words.every((x, k) => lower(mods[i + k]?.text) === x &&
    (k === 0 || mods[i + k].first === mods[i + k - 1].first + 1))) ?? null
}

/** The role a question run of sequences.sop asks ("how long": duration), or null. */
function askedRun(w, next) {
  const row = tables.sequences.find(r => one(r, 'asked') && r.words.length === 2 && r.words[0] === w && r.words[1] === next)
  return row ? one(row, 'asked') : null
}

/** A number with a fractional part ("2.5", "0.5", ".75"): {value, kind: 'decimal'} or null (numberOf reads whole numbers). */
function decimalOf(word) {
  const w = String(word ?? '').replace(/,/gu, '')
  return stackOn('measure') && /^\d*\.\d+$/u.test(w) ? {value: Number(w), kind: 'decimal'} : null
}

function isPerson(v) {
  if (v.atom === 'user' || v.atom === 'assistant') return true
  const n = v.node
  if (!n) return false
  return n.kind === 'ref' && n.referent === 'person'
}
const isName = v => !!v.node && v.node.kind === 'thing' && v.node.names.length > 0 && !v.node.concept
/** frames (meaning conservation B7, 2026-12-11): a column of the verb's row in lexicon/en.goal/verbs.sop (control=object|
 * subject, predicative=object), or null when the switch is off. Declarative data: the rules name no verb. */
const frameOf = (lemma, column) => stackOn('frames') && lemma ? one(tables.verbs.get(lemma.split('-')[0]) ?? {attrs: {}}, column) ?? null : null
/** A person for the choice of recipient: the user, the assistant, a person pronoun, and with frames on also a name or a
 * common noun the noun-kind head reads as living ("Mary", "the woman"). isPerson stays the narrow test elsewhere. */
function personLike(ctx, v) {
  if (isPerson(v)) return true
  if (!stackOn('frames')) return false
  if (isName(v)) return true
  const t = v.node
  return !!t && t.kind === 'thing' && t.head !== undefined && kindAt(ctx.part, t.head) === 'living'
}

/** The linking word of a marker that linking.sop knows: a marker of several words ("out of", "based on") is read by
 * its first word when that word has rows, otherwise by its last linking word. */
function linkWordOf(marker) {
  // 2026-12-08: a marker of several words with rows of its own ("based on", "in order to", "compared to") is read whole.
  const whole = lower(marker).trim().replace(/\s+/gu, ' ')
  if (whole.includes(' ') && tables.linking.has(whole)) return whole
  const words = whole.split(/\s+/u)
  return tables.linking.has(words[0]) ? words[0] : [...words].reverse().find(x => tables.linking.has(x)) ?? words.at(-1)
}
// The roles that carry the order or position of a relation word on the thing's wire (form.md, settled case 23).
const RELATION_ROLES = new Set(['time', 'location', 'destination'])
/** The relation value (order or position) a linking word gives in a role, or null. */
function relationOf(w, role, row) {
  // linkroles (2026-12-09): "through" + a means keeps its relation ("look through the logs": instrument, relation=through)
  if (!RELATION_ROLES.has(role) && !(role === 'instrument' && stackOn('linkroles'))) return null
  return (row && one(row, 'relation')) ?? (tables.linking.get(w) ?? []).map(r => one(r, 'relation')).find(Boolean) ?? null
}

/** 2026-12-08: the facts of the action a linking word hangs on (linking.sop conditions): express_verb = a verb of
 * saying or writing (verbs.sop express=yes: "explain it in German", "write an essay on X"). */
function verbFacts(n) {
  const lemma = n?.kind === 'event' && n.concept ? n.concept.split('-')[0] : null
  return {express_verb: !!lemma && one(tables.verbs.get(lemma) ?? {attrs: {}}, 'express') === 'yes'}
}
/** 2026-12-08: what the noun kind head (nounkind.mjs) says of the thing after a linking word, at its head word: living (a
 * person, an animal or a group: "for my daughter", "with the villagers") or thing ("for photo editing", "with a knife").
 * The user and the assistant are living. A name is left to the rules (the head is read for common nouns only). */
function kindFacts(ctx, target, values) {
  if (values.length && values.every(v => v.atom === 'user' || v.atom === 'assistant')) return {living: true, thing: false}
  let wire = target
  if (wire?.type === 'syntax.coordination') wire = ctx.byId.get(refs(wire, 'conjunct')[0])
  const t = values.find(v => v.node)?.node
  if (wire?.type !== 'syntax.nominal' || !t || t.kind !== 'thing' || t.names.length || !t.concept) return {}
  const kind = kindAt(ctx.part, positioned(ctx, wire, 'head').at(-1)?.first)
  return kind ? {living: kind === 'living', thing: kind === 'thing'} : {}
}

/**
 * The role of a linking word (linking.sop), deciding where the table leaves several roles. No linking word is a key
 * (owner, 2026-12-04): an undecided word takes the first of its candidate roles, through decide(). out receives the
 * relation (order or position) and the polarity the word gives to the thing.
 */
function linkRole(ctx, marker, facts, out = {}, fallback = 'theme') {
  const w = linkWordOf(marker)
  if (w === '\'s' || w === '’s') return 'possessor'
  // A row with switch=S (linking.sop) counts only when that switch of switches.mjs is on (rows added by a measured fix).
  const rows = (tables.linking.get(w) ?? []).filter(row => !one(row, 'switch') || stackOn(one(row, 'switch')))
  const finish = (row, role) => {
    if (one(row, 'polarity')) out.polarity = one(row, 'polarity')
    const relation = relationOf(w, role, row)
    if (relation) out.relation = relation
    return role
  }
  for (const row of rows) {
    if (one(row, 'sure')) return finish(row, one(row, 'sure'))
    if (row.attrs.when && row.attrs.when.every(c => holds(c, facts))) {
      if (one(row, 'role')) return finish(row, one(row, 'role'))
      const options = (row.attrs.may ?? []).map(role => ({label: role}))
      return finish(row, scoredDecision(ctx, w, options, facts).label)
    }
  }
  const open = rows.filter(row => !row.attrs.when && (row.attrs.may ?? []).length)
  const may = open.flatMap(row => row.attrs.may)
  if (may.length) return finish(open[0], scoredDecision(ctx, w, may.map(role => ({label: role})), facts).label)
  ctx.memory.stats.droppedLinking ??= {}
  ctx.memory.stats.droppedLinking[w] = (ctx.memory.stats.droppedLinking[w] ?? 0) + 1
  // Bug batch B7 (switch keeplinking): a marker the table does not know keeps its phrase, as theme of an action
  // (topic of a thing), and the decision is logged; before, the whole phrase or clause was dropped.
  if (stackOn('keeplinking') && fallback) return decide(ctx.memory, 'linking-role', [{label: fallback}], {rule: 'unknown linking word', part: ctx.part, word: w}).label
  count(ctx.memory, 'linkingWordsDropped')
  return null
}

/** A linking-role decision among a row's open roles: the first (the table's order), or with the switch linkscore the
 * scorer's choice among the same candidates (linkscore.mjs). The relation wire is ctx.site (set by the caller). */
function scoredDecision(ctx, w, options, facts) {
  // linkroles: `unit` ("two slices of cake") only between two things; on an action it is no candidate
  if (options.length > 1 && ctx.site?.host?.kind !== 'thing') options = options.filter(o => o.label !== 'unit')
  logLinkDecision(ctx, w, options.map(o => o.label), facts)
  const scored = stackOn('linkscore') ? chooseRole(ctx, w, options, facts) : undefined
  const d = decide(ctx.memory, 'linking-role', options, {rule: scored ? 'linkscore' : 'first', part: ctx.part, word: w, ...(scored ? {chosen: scored.choice} : {})})
  if (scored) ctx.memory.decisions.at(-1).scores = scored.scores.map(x => x.role + ' ' + x.p.toFixed(2))
  return d
}

/**
 * The values of a role with what the linking word gives the thing (form.md, settled case 23): the relation goes on the
 * thing's wire ("until Friday": a wire concept="friday" relation=until); "between" makes one wire with the things as
 * `theme`; a polarity ("without", "unless") goes on the thing. A word, a number or an atom gets a wire of its own; a
 * thing bound to an earlier one, or one that already has a relation, is held by a new wire as its `theme`.
 */
function decorate(values, {relation, polarity} = {}) {
  if (!relation && !polarity) return values
  const holder = () => node('thing', {type: 'info', sign: 'new'})
  if (relation === 'between') {
    const h = holder()
    for (const v of values) put(h, 'theme', v)
    put(h, 'relation', {atom: relation})
    if (polarity) h.polarity = polarity
    return [{node: h}]
  }
  return values.map(v => {
    let t
    if (v.node && !v.node.target && v.node.kind !== 'ref' && !v.node.isGoal && !has(v.node, 'relation')) t = v.node
    else if (v.word) t = node('thing', {type: 'info', sign: 'new', concept: v.word})
    else { t = holder(); put(t, 'theme', v) }
    if (relation) put(t, 'relation', {atom: relation})
    if (polarity) t.polarity ??= polarity
    return {node: t}
  })
}

// mark=discourse (rules stack switch discourse, 2026-12-08): a discourse phrase that links the sentence to what was said
// ("in this case", "on the other hand"): also nothing.
const silentMark = r => one(r, 'mark') === 'silent' || one(r, 'mark') === 'discourse' && stackOn('discourse')
const silentRun = words => tables.sequences.some(r => silentMark(r) && r.words.join(' ') === words)
function relation(info, n, r) {
  const {ctx} = info
  const marker = r.repaired ? r.repaired.marker : ctx.absorbed?.has(r.id) ? '' : vals(r, 'marker').join(' ')
  const targetId = r.repaired ? r.repaired.to : refs(r, 'to')[0]
  const target = ctx.byId.get(targetId)
  if (!target) return
  // timespan (2026-12-11): a fixed expression of linking.sop said as a linking word, a bare noun and "of" ("in terms of X")
  // is read whole, as the row's word, with what follows "of"
  if (!r.repaired && marker && stackOn('timespan') && target.type === 'syntax.nominal' && !vals(target, 'dependent').length) {
    const ofRel = (ctx.relsFrom.get(target.id) ?? []).find(x => lower(vals(x, 'marker').join(' ')) === 'of' && !ctx.absorbed?.has(x.id))
    const whole = lower(`${marker} ${val(target, 'head') ?? ''} of`)
    if (ofRel && tables.linking.has(whole)) { (ctx.absorbed ??= new Set()).add(ofRel.id); count(ctx.memory, 'fixedLinkingWords'); return relation(info, n, {repaired: {marker: whole, to: refs(ofRel, 'to')[0]}}) }
  }
  if (!r.repaired && ctx.scope.has(ctx.first.get(r.id) ?? -1)) return   // "From now on": the run becomes nothing
  // "For instance", "for example", "in fact": a run of sequences.sop marked silent, read as a linking word and a
  // one-word nominal, becomes nothing (it is no beneficiary or location).
  if (marker && target.type === 'syntax.nominal' && !vals(target, 'dependent').length && silentRun(lower(marker) + ' ' + lower(val(target, 'head') ?? ''))) return
  // with the switch: the nominal's own words too ("in this case", "on the other hand"), when it has no relations
  if (marker && stackOn('discourse') && target.type === 'syntax.nominal' && vals(target, 'dependent').length && !(ctx.relsFrom.get(target.id) ?? []).length &&
    silentRun([marker, ...vals(target, 'dependent'), val(target, 'head') ?? ''].flatMap(splitWords).map(lower).join(' '))) { count(ctx.memory, 'discourseRunsDropped'); return }
  const clauseTargets = target.type === 'syntax.coordination' && refs(target, 'conjunct').every(id => ctx.byId.get(id)?.type === 'syntax.clause')
    ? refs(target, 'conjunct').map(id => ctx.byId.get(id)) : target.type === 'syntax.clause' ? [target] : null
  if (clauseTargets?.length === 1 && reactionClause(ctx, target, marker)) return
  if (clauseTargets?.length === 1 && factClause(ctx, info, target, marker)) return
  if (clauseTargets) {
    const otherTheme = n.slots.some(([k, v]) => k === 'theme' && !isPerson(v))
    const verbAt = info.clause ? (ctx.pos.get(info.clause.id) ?? []).find(p => p.key === 'verb')?.first ?? -1 : -1
    const facts = {clause: true, clause_theme: !otherTheme, passive: info.passive, after_verb: verbAt >= 0 && (ctx.first.get(target.id) ?? -1) > verbAt, ...verbFacts(n)}
    // No marker, "that", or a question word opening the clause: the clause is what is said, known or asked: theme.
    const complementizer = !marker || splitWords(marker).every(w => isClass(w, 'relative') || isClass(w, 'question') && !tables.linking.has(lower(w)))
    const out = {}
    ctx.site = {rel: r, target, host: n}
    // frames (B7): the "to" infinitive of a verb with control= is what is told or promised: its theme
    const control = n.kind === 'event' ? frameOf(n.concept, 'control') : null
    const framed = control && lower(marker) === 'to' && clauseTargets.every(c => formOf(c) === 'nonfinite')
    const role = complementizer || framed ? 'theme' : linkRole(ctx, marker, facts, out)
    if (!role) return
    // linkneg: "not because …" negates the link to a clause, which has no wire of its own to carry it: counted, still
    // open (settled case 34)
    if (vals(r, 'negation').length) count(ctx.memory, 'linkNegationsOnClauses')
    // the controller: the recipient, else the doer; with control=subject in verbs.sop ("promised Mary to leave") the doer
    const controller = control === 'subject' && framed ? [] : n.slots.filter(([k]) => k === 'recipient').map(([, v]) => v)
    const nestedMood = role === 'condition' ? 'condition' : info.mood
    let splitAsked
    // coordsplit (2026-12-11): finite clauses with subjects of their own joined by "and"/"but" with no linking word to
    // the clause they hang on ("what bothers me is these accusations and i feel like they are made up"): only the first
    // is that clause's argument; each later one is a statement of its own (before: all were folded into the argument)
    const conj = target.type === 'syntax.coordination' ? lower(vals(target, 'conjunction')[0] ?? '') : ''
    const ownLater = stackOn('coordsplit') && !marker && !info.nested && clauseTargets.length > 1 && (conj === 'and' || conj === 'but') &&
      clauseTargets.every(c => /^(?:declarative|interrogative)$/u.test(formOf(c) ?? '') && refs(c, 'subject').length) &&
      !clauseTargets.slice(1).some(c => askedClause(ctx, c))   // "explain what it is, and how that offers …": asked clauses stay inside
    if (ownLater) for (const t of clauseTargets.slice(1)) { clauseUnit(ctx, t, {}); count(ctx.memory, 'coordinatedClausesSplit') }
    for (const t of ownLater ? clauseTargets.slice(0, 1) : clauseTargets) {
      const inner = convertClause(ctx, t, {nested: {mood: nestedMood, controller: controller.length ? controller : n.slots.filter(([k]) => k === 'agent').map(([, v]) => v), role}})
      if (inner?.node) { inner.node.nestedRole = role; if (out.polarity && inner.node.kind === 'event') inner.node.polarity ??= out.polarity; if (out.relation) put(inner.node, 'relation', {atom: out.relation}); put(n, role, {node: inner.node}) }
      // Goal segmentation (switch segcoord, 2026-12-09): asked things joined under one request or question verb
      // ("explain what X is, and how Y …", "describe X, why they exist, and which …") are one goal each.
      // The learned scorer (goalscore.mjs, switch goalsplit) may cut or join here, the rules' choice being segcoord.
      if (inner?.node && clauseTargets.length > 1 && clauseTargets.every(c => askedClause(ctx, c)) && role === 'theme' && complementizer && !info.nested && n.kind === 'event' &&
        (info.mood === 'request' || info.mood === 'question') && (splitAsked ??= segDecide(ctx.memory, 'coord-asked', segFeats(ctx, info, 'and', n), stackOn('segcoord')))) { (n.splitThemes ??= []).push(inner.node) }
    }
    if (clauseTargets.length > 1) count(ctx.memory, 'coordinatedClausesInOneRole')
    return
  }
  let values = convertArg(ctx, targetId, 'relation', n, info)
  if (!marker) { for (const v of values) put(n, 'theme', v); return }
  const facts = {event: n.kind === 'event' && !!n.concept, passive: info.passive, person: values.length > 0 && values.every(isPerson), name: values.length > 0 && values.every(isName), time_word: values.some(v => v.word && isClass(v.word, 'time_adverb')),
    plain: !values.some(v => v.node && has(v.node, 'quantity')), quantity: values.some(v => v.node && has(v.node, 'quantity')),
    ...verbFacts(n), ...kindFacts(ctx, target, values)}
  // Rules stack (timekind): a thing the time class reads as a time ("this weekend", "a year", "2-3 years") is a time point
  // and a time value for the linking table (linking.sop: "for" + a time is the duration, "in"/"on" + a time the time).
  // physical: the time class reads it as a place or a physical thing ("on the cheek": a place, not the topic).
  // Only a common noun or a number read so (not a question word, a pronoun, the user or the assistant: "what is it about").
  const commonThing = values.some(v => v.node && v.node.kind === 'thing' && (v.node.concept || get(v.node, 'quantity')?.num !== undefined) || v.word && !isClass(v.word, 'question') && !isClass(v.word, 'pronoun'))
  const timeByKind = commonThing && !facts.person && !facts.name && timeKind(ctx, target)
  if (timeByKind) count(ctx.memory, 'timeKindLinked')
  facts.physical = commonThing && !facts.person && !facts.living && !timeByKind && physicalAt(ctx.part, headWordIndex(ctx, target))
  // Rules stack (forpurpose): "for" + a thing is the purpose only when the thing is an action word (a gerund or a word
  // used mostly as a verb: "for editing"); otherwise the row's first candidate (linking.sop condition thing_action).
  facts.thing_action = !stackOn('forpurpose') || actionWord(ctx, target)
  facts.time_point = facts.time_word || timeWords(target) || timeByKind
  // Bug batch B3 (switch timevalue): a counted thing ("for 3 people", "within 2 miles") is a time value only when it is
  // a time point (with the noun kind head on, the time class reads "2 days" as a time), not any number with a noun.
  facts.time_value = facts.time_point || !(stackOn('timevalue') && timeRead(ctx, target)) && values.some(v => v.node && v.node.concept && get(v.node, 'quantity')?.num !== undefined)
  const out = {}
  const timeForced = values.some(v => v.word && isClass(v.word, 'time_adverb')) || timeWords(target) && !/^(?:from|to|until|till|since|before|after|by)$/u.test(lower(marker))
  const decisionsBefore = ctx.memory.decisions.length
  ctx.site = {rel: r, target, host: n}
  // the corpus role hint chooses among the row's open roles (rolehint.mjs, SOP_GOAL_ROLEHINT; off by default)
  const role = hintedLinkRole(ctx, decisionsBefore, timeForced ? 'time' : linkRole(ctx, marker, facts, out), target, out, r => relationOf(linkWordOf(marker), r))
  if (!role) return
  if (timeForced) { const relation = relationOf(linkWordOf(marker), 'time'); if (relation) out.relation = relation }
  negatedLink(ctx, r, out)
  // dates (B12): a year said alone with an order word ("since 2020", "before 1990") is a date of year precision
  if (stackOn('dates') && role === 'time' && out.relation && values.length === 1 && yearLike(values[0].num)) {
    values = [{node: dateNode({year: values[0].num}, String(values[0].num), {part: ctx.part.index, position: ctx.first.get(targetId) ?? 0})}]
    count(ctx.memory, 'datesRead')
  }
  for (const v of decorate(insituValues(ctx, values), out)) put(n, role, v)
}

/**
 * linkneg (meaning conservation B4, 2026-12-11; form.md, settled case 34): a negation the syntax puts on a linking word
 * ("Send the report not to Alice": syntax.relation marker="to" negation="not") negates the thing of that link, not the
 * action: polarity=negative on the thing's wire, as "without" does (settled case 23). A row that already gives
 * polarity=negative ("not without sugar") is negated back. Before, the negation was dropped and the sentence read as
 * "Send the report to Alice". r: the syntax relation (none for a repaired link); out: what decorate() puts on the thing.
 */
function negatedLink(ctx, r, out) {
  if (!r?.slots || !vals(r, 'negation').length || !stackOn('linkneg')) return
  if (out.polarity === 'negative') delete out.polarity
  else out.polarity = 'negative'
  count(ctx.memory, 'linkNegations')
}

// The head word of what "how much" asks when no noun says what is measured: the amount (form.md, "Unresolved things").
const AMOUNT = 'amount'
// Arithmetic (switch arithop, 2026-12-10; arith.mjs): the operation as one thing, its operands as ordered themes.
function operationNode(ctx, operation, operands, id) {
  const n = node('thing', {concept: operation, sign: 'new', operation: true, part: ctx.part.index, position: ctx.first.get(id) ?? 0})
  for (const v of operands) put(n, 'theme', v.node ? v : {num: v.num ?? numberOf(v.word).value})
  count(ctx.memory, 'arithmeticOperations')
  return n
}
// Pure tests on the syntax wires (no conversion: converting registers mentions, so a wire is converted only once it is
// known to be an operation or an operand).
const isNumberWord = w => { const n = numberOf(w ?? ''); return !!n && ['numeral', 'cardinal'].includes(n.kind) }
function looksOperation(ctx, id, depth = 0) {
  const w = ctx.byId.get(id)
  if (!w || depth > 6) return false
  if (w.type === 'syntax.coordination') return !!operationOf(lower(vals(w, 'conjunction')[0])) && refs(w, 'conjunct').every(c => looksOperand(ctx, c, depth + 1))
  if (w.type !== 'syntax.nominal') return false
  const head = val(w, 'head') ?? '', deps = vals(w, 'dependent'), rels = ctx.relsFrom.get(w.id) ?? []
  if (!deps.length && inlineExpression(head)) return true
  if (operationOf(head) && deps.length === 1 && isNumberWord(deps[0])) return rels.some(r => !vals(r, 'marker').length && looksOperand(ctx, refs(r, 'to')[0], depth + 1))
  if (!isNumberWord(head) || deps.length) return false
  return rels.some(r => {
    if (operationOf(vals(r, 'marker').join(' '))) return looksOperand(ctx, refs(r, 'to')[0], depth + 1)
    const c = !vals(r, 'marker').length && ctx.byId.get(refs(r, 'to')[0])
    const by = c?.type === 'syntax.clause' && (ctx.relsFrom.get(c.id) ?? []).find(x => lower(vals(x, 'marker').join(' ')) === 'by')
    return !!by && !!operationOf(lower(val(c, 'verb') ?? '') + ' by') && looksOperand(ctx, refs(by, 'to')[0], depth + 1)
  })
}
const looksOperand = (ctx, id, depth = 0) => {
  const w = ctx.byId.get(id)
  return !!w && (w.type === 'syntax.nominal' && isNumberWord(val(w, 'head')) && !vals(w, 'dependent').length || looksOperation(ctx, id, depth))
}
/** An operation said in one nominal: "1 + 1" written as one head; a number with an operator relation to another
 * ("92" minus "13"); an operator word read as the head with its first operand before it ("22 times" … "7"). */
/**
 * dates (meaning conservation B12, 2026-12-11; dates.mjs, settled case 38): a nominal that is a calendar date: an ISO
 * 8601 token ("2020-01-01"), or a month name with a day number before it and/or a year joined to it with no linking word
 * ("January 2020", "1 Jan 2020"). The year joined so is taken in (its relation becomes nothing). A month name alone
 * ("in January") is left as it was. -> the date wire or null.
 */
function nominalDate(ctx, wire, headWords, deps, position) {
  const part = {part: ctx.part.index, position}
  if (headWords.length === 1 && !deps.length) {
    const iso = isoDate(headWords[0])
    if (iso) { count(ctx.memory, 'datesRead'); return dateNode(iso, headWords[0], part) }
  }
  const month = headWords.length === 1 && monthOf(headWords[0])
  if (!month) return null
  const dayDep = deps.length === 1 && /^\d{1,2}(?:st|nd|rd|th)?$/u.test(deps[0].text) ? Number(deps[0].text.replace(/\D/gu, '')) : null
  if (deps.length && dayDep === null) return null
  const rels = ctx.relsFrom.get(wire.id) ?? []
  const yearRel = rels.length === 1 && !vals(rels[0], 'marker').length ? rels[0] : null
  const yearWire = yearRel && ctx.byId.get(refs(yearRel, 'to')[0])
  const year = yearWire?.type === 'syntax.nominal' && !vals(yearWire, 'dependent').length && /^\d{4}$/u.test(val(yearWire, 'head') ?? '') ? Number(val(yearWire, 'head')) : null
  if (rels.length && year === null) return null
  if (dayDep === null && year === null) return null
  if (yearRel) (ctx.absorbed ??= new Set()).add(yearRel.id)
  const parts = {...(year !== null ? {year} : {}), month, ...(dayDep !== null ? {day: dayDep} : {})}
  count(ctx.memory, 'datesRead')
  return dateNode(parts, [dayDep, headWords[0], year].filter(x => x !== null).join(' '), part)
}

function nominalOperation(ctx, wire, headWords, deps, role, owner, info) {
  const head = val(wire, 'head') ?? '', rels = ctx.relsFrom.get(wire.id) ?? []
  const inline = !vals(wire, 'dependent').length && inlineExpression(head)
  if (inline) return operationNode(ctx, inline.operation, inline.operands.map(num => ({num})), wire.id)
  const operandsOf = r => looksOperand(ctx, refs(r, 'to')[0]) ? convertArg(ctx, refs(r, 'to')[0], role, owner, info) : []
  const number = headWords.length === 1 && numberOf(head)
  if (number && ['numeral', 'cardinal'].includes(number.kind) && !deps.length) {
    for (const r of rels) {
      const operation = operationOf(vals(r, 'marker').join(' '))
      if (!operation) continue
      const right = operandsOf(r)
      if (right.length && right.every(isOperand)) return operationNode(ctx, operation, [{num: number.value}, ...right], wire.id)
    }
    // "8 divided by 2", "6 multiplied by 3": a participle clause with "by" + the second operand
    for (const r of rels.filter(x => !vals(x, 'marker').length)) {
      const c = ctx.byId.get(refs(r, 'to')[0])
      if (c?.type !== 'syntax.clause') continue
      const by = (ctx.relsFrom.get(c.id) ?? []).find(x => lower(vals(x, 'marker').join(' ')) === 'by')
      const operation = by && operationOf(lower(val(c, 'verb') ?? '') + ' by')
      const right = operation ? operandsOf(by) : []
      if (right.length && right.every(isOperand)) return operationNode(ctx, operation, [{num: number.value}, ...right], wire.id)
    }
  }
  const operation = headWords.length === 1 && operationOf(head)
  const left = deps.length === 1 && numberOf(deps[0].text)
  if (operation && left && ['numeral', 'cardinal'].includes(left.kind)) {
    const r = rels.find(x => !vals(x, 'marker').length)
    const right = r ? operandsOf(r) : []
    if (right.length && right.every(isOperand)) return operationNode(ctx, operation, [{num: left.value}, ...right], wire.id)
  }
  return null
}
const verbAtOf = (ctx, clause) => (ctx.pos.get(clause.id) ?? []).find(p => p.key === 'verb')?.first ?? -1
// ---- "is", "are": the description is the concept, or the question is the thing itself
/** An object pronoun that is never a possessive ("us", "me", "him", "them"; not "her", which is both, nor "you"). */
const OBJECT_AND_POSSESSIVE = new Set(['her'])
const notPossessive = w => { const rows = wordRows(w).filter(r => one(r, 'class') === 'pronoun'); return rows.length > 0 && !OBJECT_AND_POSSESSIVE.has(lower(w)) && rows.every(r => one(r, 'case') === 'object') }

function copula(info) {
  const {ctx, clause, mood} = info
  const subject = info.subjectId && ctx.byId.get(info.subjectId)
  const questionHead = w => w?.type === 'syntax.nominal' && isClass(val(w, 'head'), 'question')
  // 2026-12-10 (switch strandedask): "What is it a school of?": a question word that a linking word left at the end
  // points back to ("of" from "school" to "What") is asked in that place, not the thing the subject is: "it is a
  // school of [asked]" (before: the subject alone was the goal and the description was lost).
  if (stackOn('strandedask')) {
    const stranded = info.complements.filter(id => questionHead(ctx.byId.get(id)) && info.complements.some(o => o !== id && (ctx.relsFrom.get(o) ?? []).some(r => refs(r, 'to')[0] === id)))
    if (stranded.length) { info.complements = info.complements.filter(id => !stranded.includes(id)); count(ctx.memory, 'strandedQuestionWords') }
  }
  const comps = info.complements.map(id => ctx.byId.get(id))
  const questionDependent = w => w?.type === 'syntax.nominal' && vals(w, 'dependent').some(d => isClass(d, 'question'))
  // What the clause says besides the thing (its modifiers and linking words), read once and put on each thing asked.
  let hostSlots = null
  const moveOnto = target => {
    if (!hostSlots) {
      const host = node('event', {concept: null})
      modifiersOf({...info, mood: 'question'}, host)
      for (const r of [...info.relations, ...info.repaired.map(x => ({repaired: x}))]) relation(info, host, r)
      hostSlots = host.slots
    }
    const bare = !target.slots.length
    for (const [k, v] of hostSlots) if (k !== 'manner' || bare) put(target, k, v)
    return target
  }
  const asThing = values => values.find(v => v.node)?.node ?? (values[0]?.word ? node('thing', {concept: values[0].word, sign: 'known', part: ctx.part.index}) : null)
  // blank: "the capital of france is ____": the gap is the description asked; the thing itself is the question, as in
  // "What is the capital of France?"
  const blank = stackOn('blank') && subject && !comps.length && vals(clause, 'modifier').some(m => /^_{2,}$/u.test(m.trim()))
  if (blank) {
    const t = asThing(convertArg(ctx, subject.id, 'subject', null, info))
    if (t) { count(ctx.memory, 'blankAsked'); return {node: moveOnto(t), mood: 'question', form: formOf(clause), flags: info.facts, collapsed: true} }
  }
  // 2026-12-08: "What is the tone and intent of this response?": each thing joined by "and" is asked, one goal each
  // (before, only the first was kept). Only for a clause of its own, not one inside another.
  const others = values => {
    const rest = info.nested ? [] : values.filter(v => v.node).map(v => v.node).slice(1)
    return rest.length && segDecide(ctx.memory, 'coord-copula', segFeats(ctx, info, 'and', null), coordinationOn()) ? rest : []
  }
  const askEach = (things, result) => {
    if (!things.length) return result
    const coordinated = {}
    things.forEach((t, i) => ctx.units.push({kind: 'clause', node: moveOnto(t), mood, form: formOf(clause), flags: info.facts, collapsed: true,
      part: ctx.part, position: (ctx.first.get(clause.id) ?? 0) + (i + 1) * 1e-3, coordinated}))
    count(ctx.memory, 'coordinatedThingsAsGoals', things.length)
    return {...result, coordinated}
  }
  // "How long is the drive?": the thing, with `asked` in the role of the question run.
  if (subject && !questionHead(subject) && info.modifiers.some((m, i) => askedRun(lower(m.text), lower(info.modifiers[i + 1]?.text)))) {
    const t = asThing(convertArg(ctx, subject.id, 'subject', null, info))
    if (t) return {node: moveOnto(t), mood, form: formOf(clause), flags: info.facts, collapsed: true}
  }
  // "How much is it?", "How much is the ticket?": the amount asked of the thing (form.md, "Unresolved things"); the
  // dimension (a price, a weight, a time) is left open unless a noun says it.
  const much = info.modifiers.findIndex((m, i) => lower(m.text) === 'how' && lower(info.modifiers[i + 1]?.text) === 'much')
  if (much >= 0 && subject && !questionHead(subject) && !comps.length) {
    const t = asThing(convertArg(ctx, subject.id, 'subject', null, info))
    // arithop: "how much is 1 + 1": the operation itself is asked
    if (t?.operation) return {node: moveOnto(t), mood, form: formOf(clause), flags: info.facts, collapsed: true}
    if (t) {
      const amount = node('thing', {sign: 'new', concept: AMOUNT, part: ctx.part.index, position: ctx.first.get(clause.id) ?? 0})
      put(amount, 'quantity', {atom: 'asked'})
      put(amount, 'possessor', {node: t})
      info.modifiers = info.modifiers.filter((m, i) => i !== much && i !== much + 1)
      return {node: moveOnto(amount), mood, form: formOf(clause), flags: info.facts, collapsed: true}
    }
  }
  // "What show is on tomorrow night?": the thing asked, with what is said of it.
  if (subject && questionDependent(subject) && !comps.some(c => questionHead(c) || questionDependent(c))) {
    const t = asThing(convertArg(ctx, subject.id, 'subject', null, info))
    if (t) {
      comps.forEach((c, i) => {
        for (const v of convertArg(ctx, c.id, 'complement', null, info)) {
          const degree = v.node && !v.node.slots.length && v.node.concept && degreeOf(v.node.concept)
          if (degree) put(t, degree.degree, {word: degree.lemma})
          else put(t, timeLike(ctx, c.id, i + 1, info) ? 'time' : 'property', v)
        }
      })
      // Lost words (switch copulamod, 2026-12-09): "Which statement about Agile is true?": a describing word said of the
      // asked thing is its property (before: a manner of the clause, dropped from a thing that had other slots).
      if (stackOn('copulamod')) {
        const said = info.modifiers.filter(m => describingWord(m.text) && !ctx.scope.has(m.first))
        for (const m of said) { const d = degreeOf(m.text); if (d) put(t, d.degree, {word: d.lemma}); else put(t, 'property', {word: lower(m.text)}) }
        if (said.length) { info.modifiers = info.modifiers.filter(m => !said.includes(m)); count(ctx.memory, 'copulaDescribingOnAsked') }
      }
      return {node: moveOnto(t), mood, form: formOf(clause), flags: info.facts, collapsed: true}
    }
  }
  // "there is/are X": X is the thing.
  // Bug batch B5 (switch copulaall): several things ("there are pros and cons") go on to "be" with each as theme
  // (settled case 27).
  const thereValues = info.subjectHead === 'there' && comps.length && stackOn('copulaall') ? comps.flatMap(w => convertArg(ctx, w.id, 'complement', null, info)) : null
  // existbe (settled case 27): "there is/are X" says that X exists: concept="be" with X as theme, for one thing too
  // (before: X itself was the goal unless several things were said).
  // A thing asked ("How many days are there in February?", "which …") stays the goal (form.md, Questions).
  if (stackOn('existbe') && info.subjectHead === 'there' && comps.length && !info.facts.quantity_asked && !comps.some(c => questionHead(c) || questionDependent(c))) {
    const e = node('event', {concept: null, copula: true, mood, form: formOf(clause), part: ctx.part.index, position: ctx.first.get(clause.id) ?? 0, finite: !!info.nested && /^(?:declarative|interrogative)$/u.test(formOf(clause) ?? ''),
      tense: info.tense, aspect: info.aspect, modality: info.modality, polarity: info.polarity, flags: info.facts})
    ctx.memory.events.set(e.uid, e)
    // without copulaall only the first thing, as before B5
    for (const v of thereValues ?? convertArg(ctx, comps[0].id, 'complement', null, info).slice(0, 1)) put(e, 'theme', v)
    modifiersOf(info, e)
    for (const r of [...info.relations, ...info.repaired.map(x => ({repaired: x}))]) relation(info, e, r)
    count(ctx.memory, 'existentialBe')
    return {node: e, mood, form: formOf(clause), flags: info.facts}
  }
  if (info.subjectHead === 'there' && comps.length && !(thereValues?.length > 1)) {
    const t = asThing(convertArg(ctx, comps[0].id, 'complement', null, info))
    if (t) return {node: moveOnto(t), mood, form: formOf(clause), flags: info.facts, collapsed: true}
  }
  // "What is X?", "what time X is": X is the thing; a question noun that names a role gets asked there.
  const q = comps.find(c => questionHead(c) || questionDependent(c))
  if (q && subject && !questionHead(subject)) {
    const subjectValues = convertArg(ctx, subject.id, 'subject', null, info)
    const t = asThing(subjectValues)
    if (t && stackOn('whatis') && definitionAsked(ctx, info, q, subject, t)) {
      // whatis (settled case 1): "What is a language model?" asks what the thing is: a query with no head word and the
      // thing in `topic`; each thing joined by "and" is asked the same way.
      const asking = thing => {
        const w = node('event', {concept: null, mood, form: formOf(clause), part: ctx.part.index, position: thing.position ?? ctx.first.get(clause.id) ?? 0, flags: info.facts})
        ctx.memory.events.set(w.uid, w)
        moveOnto(w); put(w, 'topic', {node: thing})
        return w
      }
      count(ctx.memory, 'definitionQuestions')
      const rest = others(subjectValues), coordinated = rest.length ? {} : undefined
      rest.forEach((o, i) => ctx.units.push({kind: 'clause', node: asking(o), mood, form: formOf(clause), flags: info.facts, collapsed: true,
        part: ctx.part, position: (ctx.first.get(clause.id) ?? 0) + (i + 1) * 1e-3, coordinated}))
      return {node: asking(t), mood, form: formOf(clause), flags: info.facts, collapsed: true, coordinated}
    }
    if (t) {
      if (questionDependent(q)) {
        const noun = nounBase(val(q, 'head')).lemma
        if (goalSchema.slots[noun] && !['concept', 'name', 'text'].includes(noun)) put(t, noun, {atom: 'asked'})
        else { const what = asThing(convertArg(ctx, q.id, 'complement', null, info)); if (what) put(t, 'property', {node: what}); count(ctx.memory, 'questionNounNotARole') }
      }
      const result = {node: moveOnto(t), mood, form: formOf(clause), flags: info.facts, collapsed: true}
      return questionDependent(q) ? result : askEach(others(subjectValues), result)
    }
  }
  // "Who is X?": X is the thing.
  if (subject && questionHead(subject) && comps.length) {
    const compValues = convertArg(ctx, comps[0].id, 'complement', null, info)
    const t = asThing(compValues)
    if (t) return askEach(others(compValues), {node: moveOnto(t), mood, form: formOf(clause), flags: info.facts, collapsed: true})
  }
  // "My laptop is slow", "Anna is a teacher": the description is the concept, the subject its theme.
  // 2026-12-08: an article and a degree run ("is a little tired") are no description; the run is the degree of the
  // description after it.
  const runWords = new Set(), runBefore = new Map()
  info.modifiers.forEach((m, i) => {
    const run = degreeRunAt(info.modifiers, i)
    if (!run) return
    for (let k = 0; k < run.words.length; k++) runWords.add(info.modifiers[i + k])
    const after = info.modifiers[i + run.words.length]
    if (after) runBefore.set(after, {run, words: info.modifiers.slice(i, i + run.words.length)})
  })
  const describing = info.modifiers.filter(m => !isClass(m.text, 'question') && !isClass(m.text, 'negation') && !isClass(m.text, 'adverb', 'silent', 'yes') &&
    !isClass(m.text, 'time_adverb') && !tables.linking.has(lower(m.text)) && !ctx.scope.has(m.first) && !runWords.has(m) && !(grammarOn() && rowOf(lower(m.text), 'article')))
  if (!describing.length && !comps.length && info.modifiers.length === 1 && isClass(info.modifiers[0].text, 'adverb', 'silent', 'yes') && !nuanceRow(info.modifiers[0].text)) describing.push(info.modifiers[0])
  if (!describing.length && !comps.length) return null
  const e = node('event', {concept: null, copula: true, mood, form: formOf(clause), part: ctx.part.index, position: ctx.first.get(clause.id) ?? 0, finite: !!info.nested && /^(?:declarative|interrogative)$/u.test(formOf(clause) ?? ''),
    tense: info.tense, aspect: info.aspect, modality: info.modality, polarity: info.polarity, flags: info.facts})
  ctx.memory.events.set(e.uid, e)
  if (describing.length) {
    const degree = degreeOf(describing[0].text)
    e.concept = degree ? degree.lemma : lower(describing[0].text)
    if (degree) put(e, degree.degree, {word: degree.lemma})
    // Round 3, fix 3b (settled case 22): a degree word right before it ("is very stressful", "is too technical").
    const before = info.modifiers.find(m => m.first === describing[0].first - 1 && degreeValue(lower(m.text)))
    if (before) put(e, 'degree', {atom: degreeValue(lower(before.text))})
    const run = runBefore.get(describing[0])
    if (run && !before) put(e, 'degree', {atom: one(run.run, 'degree')})
    info.modifiers = info.modifiers.filter(m => m !== describing[0] && m !== before && !run?.words.includes(m))
  } else if (timeWords(comps[0])) {
    // "where I was yesterday night": the complement says when.
    for (const v of convertArg(ctx, comps[0].id, 'complement', null, info)) put(e, 'time', v)
  } else {
    const values = stackOn('copulaall') ? comps.flatMap(w => convertArg(ctx, w.id, 'complement', null, info)) : convertArg(ctx, comps[0].id, 'complement', null, info)
    const c = values.find(v => v.node)?.node
    // Bug batch B5 (switch copulaall): several things said ("There are pros and cons", "Anna is a teacher and a
    // writer"): the verb "be" with each as theme and the subject as agent (settled case 27), none dropped.
    if (stackOn('copulaall') && values.length > 1) { e.several = true; for (const v of values) put(e, 'theme', v); count(ctx.memory, 'copulaSeveral') }
    else
    // relgapfix: the description thing is merged into the copula's wire; what pointed at it (the gap of its relative
    // clause: "a teacher who loves chess") now points at that wire, not at a copy written as a second wire
    if (c && c.kind === 'thing' && c.concept) { e.concept = c.concept; e.names = c.names; e.slots.push(...c.slots); if (stackOn('relgapfix')) c.target = {node: e} }
    else if (c && c.kind === 'thing' && !c.names.length) e.slots.push(...c.slots)   // "That's all I need": what is said of all
    else if (values[0]?.word) e.concept = values[0].word
    else if (values[0]) put(e, 'theme', values[0])
  }
  // "it" before a clause it announces ("it is time to go", "it's good that…") refers to nothing.
  const clauseAfter = [...info.relations, ...info.complements.flatMap(id => ctx.relsFrom.get(id) ?? [])].some(r => ctx.byId.get(refs(r, 'to')[0])?.type === 'syntax.clause')
  const expletive = info.subjectHead === 'it' && clauseAfter
  if (expletive) count(ctx.memory, 'expletiveIt')
  for (const v of (info.subjectId && !expletive ? convertArg(ctx, info.subjectId, 'subject', e, info) : info.inheritedSubject ?? info.nested?.controller ?? [])) put(e, e.several ? 'agent' : 'theme', v)
  modifiersOf(info, e)
  for (const r of [...info.relations, ...info.repaired.map(x => ({repaired: x}))]) relation(info, e, r)
  return {node: e, mood, form: formOf(clause), flags: info.facts}
}

/** whatis (settled case 1): whether "what" + "be" + the subject asks what the thing is (a definition), not which thing
 * a description finds. The question word alone is the description; the subject is a thing said with no definite word
 * ("the", a possessive, a pointing word, "'s") and no other question word; a question of its own in the present. */
function definitionAsked(ctx, info, q, subject, t) {
  if (info.nested || info.mood !== 'question' || info.tense && info.tense !== 'present' || info.modality) return false
  if (q.type !== 'syntax.nominal' || lower(val(q, 'head')) !== 'what' || vals(q, 'dependent').length) return false
  if ([...info.relations, ...(ctx.relsFrom.get(q.id) ?? [])].some(r => refs(r, 'to')[0] === q.id || lower(vals(r, 'marker').join(' ')) === 'like')) return false
  if (t.operation || t.asked) return false
  const nominals = subject.type === 'syntax.coordination' ? refs(subject, 'conjunct').map(id => ctx.byId.get(id)) : [subject]
  return nominals.every(w => {
    if (w?.type !== 'syntax.nominal') return false
    const head = lower(val(w, 'head') ?? ''), deps = vals(w, 'dependent').flatMap(splitWords).map(lower)
    if (!head || isClass(head, 'pronoun') || isClass(head, 'demonstrative') || isClass(head, 'question') || isClass(head, 'quantity') || rowOf(head, 'article')) return false
    if (deps.some(d => one(rowOf(d, 'article') ?? {attrs: {}}, 'sign') === 'known' || isClass(d, 'demonstrative') || isClass(d, 'question') ||
      isClass(d, 'pronoun', 'case', 'possessive'))) return false
    // Words that pick instances out of the kind ask for those instances, not for what the kind is: a quantifier or a
    // number ("What are some good X?"), a superlative or "-est" word ("what is latest X", "most"), a relative clause
    // ("What are X that I can cook?").
    if (deps.some(d => one(rowOf(d, 'article') ?? {attrs: {}}, 'value') || isClass(d, 'quantity') || numberOf(d) != null || /^\d/u.test(d) ||
      degreeOf(d)?.degree === 'most' || d === 'most')) return false
    // A describing word ("good ideas", "a cheap laptop") asks for instances that fit it; the rules cannot tell a
    // classifying adjective ("renewable energy") from an evaluating one without a list, so either keeps the thing.
    if (deps.some(d => describingWord(d))) return false
    return !(ctx.relsFrom.get(w.id) ?? []).some(r => ["'s", '’s'].includes(lower(vals(r, 'marker').join(' '))) || ctx.byId.get(refs(r, 'to')[0])?.type === 'syntax.clause')
  })
}

// ---- a fragment: its pieces, for pass 2 to complete from the earlier clause
function fragment(ctx, clause, {relations, modifiers, complements, subjectId, facts}) {
  const host = node('event', {concept: null, fragment: true, part: ctx.part.index, position: ctx.first.get(clause.id) ?? 0})
  const info = {ctx, clause, mood: 'fragment', facts, relations, repaired: [], modifiers, complements, subjectId, passive: false}
  // arithop: a fragment that is only an operation ("but one plus two?") asks for it; it is complete by itself and takes
  // nothing from the earlier clause
  if (stackOn('arithop') && !relations.length && [subjectId, ...complements].filter(Boolean).length === 1 && looksOperation(ctx, [subjectId, ...complements].find(Boolean))) {
    const values = convertArg(ctx, [subjectId, ...complements].find(Boolean), 'complement', null, info)
    if (values.length === 1 && values[0].node?.operation) { count(ctx.memory, 'operationFragments'); return {node: values[0].node, mood: 'question', form: 'fragment', flags: facts, collapsed: true} }
  }
  modifiersOf(info, host)
  for (const r of relations) relation(info, host, r)
  for (const id of [subjectId, ...complements].filter(Boolean)) for (const v of convertArg(ctx, id, 'complement', host, info)) put(host, 'theme', v)
  // not a fragment with discourse words ("Thanks for the answer": an expression, its own goal)
  if (stackOn('fragsearch') && !vals(clause, 'discourse').length && wholePiece(ctx, clause)) { const found = searchFragment(ctx, host, modifiers, facts); if (found) return found }
  return {node: host, mood: 'fragment', form: 'fragment', flags: facts, question: asksPiece(ctx.part.text)}
}

/** Whether every clause of the piece's syntax hangs, through its slots and its relations, under this clause, and the
 * clause itself hangs on nothing (not a conjunct, not the rest of an earlier clause: "… and on policy in RL"). */
function wholePiece(ctx, clause) {
  if (refs(clause, 'ellipsis').length || ctx.wires.some(w => w !== clause && w.slots.some(([k, raw]) => raw === '$' + clause.id && !(w.type === 'syntax.relation' && k === 'from')))) return false
  const seen = new Set([clause.id])
  for (let grew = true; grew;) {
    grew = false
    for (const w of ctx.wires) {
      const from = w.type === 'syntax.relation' ? refs(w, 'from')[0] : null
      if (!seen.has(w.id) && from && seen.has(from)) { seen.add(w.id); grew = true }
      if (!seen.has(w.id)) continue
      for (const id of refs(w)) if (!seen.has(id)) { seen.add(id); grew = true }
    }
  }
  return ctx.wires.every(w => w.type !== 'syntax.clause' || seen.has(w.id))
}

/**
 * fragsearch (2026-12-11): a search-style fragment ("how much for a passport in the philippines", "when boy meets girl
 * waiting for a star to fall") that holds no thing as its theme or topic, is the whole piece (every clause of the piece
 * hangs under it), opens its turn, and has no earlier goal it could continue (the session would drop it:
 * continueFragment) gives a goal of what it holds:
 *   - a clause held by a linking word (time, concession; not a condition): that clause, asked when the piece asks;
 *   - a fragment held inside it ("how many episodes in game if …"), in a piece that asks: the thing it asks for, or
 *     its first thing, as a query;
 *   - "how much"/"how many" with no noun: the amount asked (concept="amount" quantity=asked, form.md) with the roles;
 *   - things held by linking words only, in a piece that asks: the first of them, as a query (like a thing said
 *     alone, "And the museum?").
 * Not in a piece with "what if" (a supposition, written otherwise) and not with discourse words ("Thanks for the
 * answer"). Returns the unit, or null.
 */
function searchFragment(ctx, host, modifiers, facts) {
  if (host.slots.some(([k, v]) => (k === 'theme' || k === 'topic') && v.node) || !host.slots.length) return null
  const {part, memory} = ctx
  if (part.indexInTurn || /\bwhat\s+if\b/iu.test(part.text)) return null
  const asks = asksPiece(part.text)
  const earlier = (memory.goals ?? []).filter(g => g.node.kind !== 'attachment' && g.kind !== 'expressive' && g.kind !== 'attachment' && (g.node.concept || g.node.names?.length) &&
    (g.turn === part.turn || asks))
  if (earlier.length) return null
  // the goal keeps no relation to the fragment it came from ("While on vacation …": not relation=during)
  const done = (node, mood, what) => { count(memory, what); delete node.nestedRole; drop(node, 'relation'); return {node, mood, form: 'fragment', flags: facts, collapsed: true} }
  const held = host.slots.map(([, v]) => v.node).filter(Boolean)
  // a clause held as a condition ("If I had two disks …") is a supposition (mood=hypothetical in the gold): not taken
  const clause = host.slots.find(([k, v]) => k !== 'condition' && v.node?.kind === 'event' && v.node.concept)?.[1].node
  if (clause) return done(clause, asks ? 'question' : 'statement', 'searchFragmentClauses')
  // the things of a fragment held inside: the one whose amount is asked ("how many episodes"), else the first said
  const innerThings = held.filter(n => n.kind === 'event' && !n.concept).flatMap(n => n.slots.filter(([, v]) => v.node?.kind === 'thing' && (v.node.concept || v.node.names?.length)).map(([, v]) => v.node))
  const innerThing = innerThings.find(n => get(n, 'quantity')?.atom === 'asked') ?? innerThings.sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0]
  if (innerThing && asks) return done(innerThing, 'question', 'searchFragmentInnerThings')
  const mods = modifiers.map(m => lower(m.text))
  if (mods.includes('how') && (mods.includes('much') || mods.includes('many'))) {
    const amount = node('thing', {sign: 'new', concept: AMOUNT, part: part.index, position: host.position})
    put(amount, 'quantity', {atom: 'asked'})
    for (const [k, v] of host.slots) put(amount, k, v)
    return done(amount, 'question', 'searchFragmentAmounts')
  }
  // things only: when the piece asks (a question word or "?"); a piece that only sets a scene or a role ("While in
  // Pokémon Company, …", "as a fellow data scientist") gives no goal, as before
  const thing = asks && held.find(n => n.kind === 'thing' && (n.concept || n.names?.length))
  if (thing) return done(thing, 'question', 'searchFragmentThings')
  return null
}

// ---- arguments: nominals, coordinations, clauses
/** The values a syntax wire stands for in a role: [{atom}|{num}|{word}|{node}]. Registers the mentions. */
export function convertArg(ctx, id, role, owner, info) {
  // a wire that holds itself through a relation is a real cycle: no values (enterWire)
  return enterWire(ctx, id, [], () => convertArgOnce(ctx, id, role, owner, info))
}
function convertArgOnce(ctx, id, role, owner, info) {
  const wire = ctx.byId.get(id)
  if (!wire) return []
  if (wire.type === 'syntax.coordination') {
    const conjunction = lower(vals(wire, 'conjunction')[0])
    const parts = refs(wire, 'conjunct').filter(c => !trailerConjunct(ctx.byId.get(c))).flatMap(c => convertArg(ctx, c, role, owner, info))
    // arithop: "12 plus 37" read as a coordination: the operation
    const operation = stackOn('arithop') && operationOf(conjunction)
    if (operation && parts.length >= 2 && parts.every(isOperand)) return [{node: operationNode(ctx, operation, parts, id)}]
    if (stackOn('coordrel')) coordinationRelations(ctx, wire, parts, info, conjunction === 'or' || conjunction === 'nor')
    if (conjunction === 'or' || conjunction === 'nor') {
      const choice = node('thing', {sign: 'new', part: ctx.part.index, position: ctx.first.get(id) ?? 0})
      for (const v of parts) put(choice, 'either', v)
      return [{node: choice}]
    }
    if (parts.length > 1) ctx.memory.mentions.push({group: parts, part: ctx.part.index, turn: ctx.part.turn, position: ctx.first.get(id) ?? 0,
      role, number: 'plural', personLike: parts.every(isPerson), clause: owner?.uid})
    if (coordinationOn()) shareAcrossConjuncts(ctx, wire, parts, info)
    return parts
  }
  if (wire.type === 'syntax.clause') {
    // inside the guard of convertArg already (B1): the clause itself, not convertClause
    const inner = convertClauseOnce(ctx, wire, {nested: {mood: info?.mood ?? 'statement', controller: null}})
    return inner?.node ? [{node: inner.node}] : []
  }
  if (wire.type === 'syntax.relation') return []
  return nominal(ctx, wire, role, owner, info)
}

/** A linking word that joins a thing (n) to other things (values, read from the syntax wire target): the role by
 * linking.sop, put on n. hosts: more things that get the same values ("the tone and intent of this response"). */
function thingRelation(ctx, n, marker, values, target, hosts = [n], rel = null) {
  const facts = {person: values.length > 0 && values.every(isPerson), name: values.length > 0 && values.every(isName), plain: !has(n, 'quantity'), quantity: has(n, 'quantity'),
    time_word: values.some(v => v.word && isClass(v.word, 'time_adverb')), thing_host: !n.names.length, partitive: !n.concept && !n.names.length && has(n, 'quantity'),
    ...kindFacts(ctx, target, values)}
  // Rules stack (timekind): a thing the time class reads as a time ("this weekend", "a year", "2-3 years") is a time point
  // and a time value for the linking table (linking.sop: "for" + a time is the duration, "in"/"on" + a time the time).
  // physical: the time class reads it as a place or a physical thing ("on the cheek": a place, not the topic).
  // Only a common noun or a number read so (not a question word, a pronoun, the user or the assistant: "what is it about").
  const commonThing = values.some(v => v.node && v.node.kind === 'thing' && (v.node.concept || get(v.node, 'quantity')?.num !== undefined) || v.word && !isClass(v.word, 'question') && !isClass(v.word, 'pronoun'))
  const timeByKind = commonThing && !facts.person && !facts.name && timeKind(ctx, target)
  if (timeByKind) count(ctx.memory, 'timeKindLinked')
  facts.physical = commonThing && !facts.person && !facts.living && !timeByKind && physicalAt(ctx.part, headWordIndex(ctx, target))
  // Rules stack (forpurpose): "for" + a thing is the purpose only when the thing is an action word (a gerund or a word
  // used mostly as a verb: "for editing"); otherwise the row's first candidate (linking.sop condition thing_action).
  facts.thing_action = !stackOn('forpurpose') || actionWord(ctx, target)
  facts.time_point = facts.time_word || timeWords(target) || timeByKind
  // Bug batch B3 (switch timevalue): a counted thing ("for 3 people", "within 2 miles") is a time value only when it is
  // a time point (with the noun kind head on, the time class reads "2 days" as a time), not any number with a noun.
  facts.time_value = facts.time_point || !(stackOn('timevalue') && timeRead(ctx, target)) && values.some(v => v.node && v.node.concept && get(v.node, 'quantity')?.num !== undefined)
  // "one of the cookies": the whole the one is taken from (partitive).
  const out = {}
  ctx.site = {rel, target, host: n}
  let roleKey = n.refKind === 'one' && lower(marker) === 'of' ? 'whole' : linkRole(ctx, marker, facts, out, 'topic')
  if (n.refKind === 'one' && roleKey === 'whole') n.partitive = values.find(v => v.node)?.node
  // numargs (2026-12-10): "the average of 7, 11 and 24", "the sum of 3 and 4": bare numbers after "of" are the
  // arguments of the thing (its themes, in order), not its possessors; one number alone ("mid of 2024", "a population
  // of 5000") is left as it was
  if (stackOn('numargs') && lower(marker) === 'of' && (values.length > 1 || values[0]?.node?.operation) && values.every(isOperand) && n.kind === 'thing' && n.concept && !numberOf(n.concept)) {
    roleKey = 'theme'; delete out.relation; count(ctx.memory, 'numberArguments')
  }
  // linkroles (form.md, settled case 23): "8 ounces of milk" is concept="milk" quantity=8 unit="ounce": the measured
  // thing takes the place of the host, and the host's word becomes its unit
  if (roleKey === 'unit' && hosts.length === 1 && n.kind === 'thing' && n.concept && !n.names.length) {
    const t = values.length === 1 ? values[0].node : null
    if (t && t.kind === 'thing' && t.concept && !t.target && !t.names.length) {
      const unitWord = n.concept
      n.concept = t.concept
      n.slots.push(...t.slots)
      t.target = {node: n}
      put(n, 'unit', {word: unitWord})
      count(ctx.memory, 'unitsTurned')
      return
    }
  }
  if (values.some(v => v.word && isClass(v.word, 'time_adverb'))) { roleKey = 'time'; delete out.relation; const relation = relationOf(linkWordOf(marker), 'time'); if (relation) out.relation = relation }
  if (!roleKey) return
  negatedLink(ctx, rel, out)
  const decorated = decorate(insituValues(ctx, values), out)
  for (const h of hosts) for (const v of decorated) put(h, roleKey, v)
}
/** insitu (2026-12-10): a thing asked by "which"/"what" and tied by a linking word ("sponsor of which country's team",
 * "fixed to what molecule", "in what year did …", "defected to which country") is the answer slot: `asked` in the role
 * the linking word gives (the noun is a type constraint the schema cannot hold yet; recorded as a limit). Before: the
 * noun as a plain value, and the question lost. ctx.insitu makes a statement around it a question. */
function insituValues(ctx, values) {
  if (!stackOn('insitu') || values.length !== 1 || values[0].node?.kind !== 'thing' || !values[0].node.asked || !['which', 'what'].includes(values[0].node.asked)) return values
  // "what if" is a supposition, not a question word ("the implications of a 'what if' scenario")
  if (/\bwhat\s+if\b/iu.test(ctx.part.text ?? '')) return values
  ctx.insitu = true; count(ctx.memory, 'insituAsked')
  const thing = values[0].node
  if (stackOn('askedwire') && thing.concept && !NAMES_ROLE.has(thing.concept)) return [{node: askedThing(thing)}]
  return [{atom: 'asked'}]
}
/** askedwire (2026-12-11): a noun that only names the standard role ("what time", "which place") keeps the bare `asked`. */
const NAMES_ROLE = new Set([...ROLES, 'time', 'place', 'moment'])
/** The thing a question word asks about, as a query wire that keeps its noun: `identity=asked` (form.md, case 31). */
function askedThing(thing) {
  thing.asked = null; thing.type = 'query'
  if (!thing.slots.some(([k]) => k === 'identity')) put(thing, 'identity', {atom: 'asked'})
  return thing
}
/** The value of a role a question noun fills ("what year", "which city"): the bare `asked` for a noun that names the role
 * itself, else (switch askedwire) the query wire of the noun. */
function askedValue(ctx, wire, noun) {
  if (!stackOn('askedwire') || NAMES_ROLE.has(noun)) return {atom: 'asked'}
  const thing = node('thing', {sign: 'new', concept: noun, part: ctx.part.index, position: ctx.first.get(wire) ?? 0})
  return {node: askedThing(thing)}
}

/**
 * 2026-12-08: what is said once for things joined by "and" holds for each of them.
 * - A linking word hanging on the whole coordination ("the tone and intent of this response"): each thing gets the role.
 * - A later thing said with no word of its own before its head ("my opinions and post", "the tone and intent") takes the
 *   possessor and the known sign of the first ("post" is the user's; "intent" is a known thing).
 */
function shareAcrossConjuncts(ctx, wire, parts, info) {
  const things = parts.filter(v => v.node?.kind === 'thing').map(v => v.node)
  if (!things.length) return
  const conjuncts = refs(wire, 'conjunct').map(id => ctx.byId.get(id))
  const first = things[0]
  conjuncts.slice(1).forEach(c => {
    if (c?.type !== 'syntax.nominal' || vals(c, 'dependent').length || (ctx.relsFrom.get(c.id) ?? []).length) return
    const t = things.find(x => x !== first && x.position === (ctx.first.get(c.id) ?? -1))
    if (!t || t.names.length || !t.concept) return
    const owners = first.slots.filter(([k]) => k === 'possessor')
    if (owners.length && !has(t, 'possessor')) { t.slots.push(...owners); t.sign = 'known'; count(ctx.memory, 'sharedPossessors') }
    if (first.definite && !t.definite && t.sign !== 'new') { t.definite = true; t.sign = 'known' }
  })
  if (things.length < 2) return
  for (const r of ctx.relsFrom.get(wire.id) ?? []) {
    const marker = vals(r, 'marker').join(' '), target = ctx.byId.get(refs(r, 'to')[0])
    if (!marker || target?.type !== 'syntax.nominal' || /^['’]s$/u.test(marker)) continue
    const values = convertArg(ctx, target.id, 'relation', first, info)
    thingRelation(ctx, first, marker, values, target, things, r)
    count(ctx.memory, 'sharedRelations')
  }
}

/** Lost words (switch coordrel, 2026-12-09): a clause hanging on things joined by "and"/"or" ("courses or books which
 * can help me", "theories and speculations surrounding his death") holds for each thing; before, it was lost. With
 * "or" also a linking word + a thing ("books or films about Rome"), which shareAcrossConjuncts does for "and" only. */
/**
 * relgapfix (meaning conservation, 2026-12-11; settled case 2): the thing a clause hanging on it may point back to, as
 * the clause's gap: only for a relative clause, said with no linking word ("a skeleton wearing a jacket") or with a
 * relative or question word ("that", "which", "who", "where"). A clause after a linking word ("the effect of using
 * X", "your advice to do X", "a sandwich to eat", "if you get criticized") has no gap that is the thing: null. Before,
 * relgap gave every such clause the thing as its doer.
 */
function relativeHost(marker, thing) {
  if (!stackOn('relgapfix')) return thing
  return !marker || splitWords(marker).every(w => isClass(w, 'relative') || isClass(w, 'question')) ? thing : null
}

function coordinationRelations(ctx, wire, parts, info, either) {
  const things = parts.filter(v => v.node?.kind === 'thing').map(v => v.node)
  if (!things.length) return
  for (const r of ctx.relsFrom.get(wire.id) ?? []) {
    const marker = vals(r, 'marker').join(' '), target = ctx.byId.get(refs(r, 'to')[0])
    if (!target || /^['’]s$/u.test(marker)) continue
    const clauses = target.type === 'syntax.clause' ? [target]
      : target.type === 'syntax.coordination' && refs(target, 'conjunct').every(id => ctx.byId.get(id)?.type === 'syntax.clause') ? refs(target, 'conjunct').map(id => ctx.byId.get(id)) : null
    if (clauses) {
      for (const clause of clauses) {
        const inner = convertClause(ctx, clause, {nested: {mood: info?.mood ?? 'statement', controller: null, relative: relativeHost(marker, things[0])}})
        if (!inner?.node) continue
        if (!marker || splitWords(marker).every(w => isClass(w, 'relative') || isClass(w, 'question'))) for (const t of things) put(t, 'property', {node: inner.node})
        else {
          ctx.site = {rel: r, target: clause, host: things[0]}
          const out = {}, role = linkRole(ctx, marker, {clause: true, clause_theme: false, thing_host: true}, out)
          if (role) for (const v of decorate([{node: inner.node}], out)) for (const t of things) put(t, role, v)
        }
      }
      count(ctx.memory, 'coordinationClauseRelations')
      continue
    }
    if (either && marker && target.type === 'syntax.nominal') {
      const values = convertArg(ctx, target.id, 'relation', things[0], info)
      thingRelation(ctx, things[0], marker, values, target, things, r)
      count(ctx.memory, 'coordinationEitherRelations')
    }
  }
}

/**
 * titleowner (2026-12-11): "How many People's Choice Awards did …": a name of several capitalised words owned by one
 * capitalised word said right before "'s" is one name ("People's Choice Awards"), when every word of both is
 * capitalised, the owner is a common word (known to the lemma list) and has nothing but articles or a question run
 * ("how many", "which") before it; those move to the name. Not in a text written in title case or in capitals
 * (capitals say nothing of names there).
 */
function titleOwner(ctx, wires, r, X, Y, drop) {
  if (ctx.part.shoutedText) return
  if (X.slots.some(([k]) => k !== 'dependent' && k !== 'head') || Y.slots.some(([k]) => k !== 'dependent' && k !== 'head')) return
  // the words before the owner that ask or count ("how many", "which", "the"), wherever the reader put them
  const lead = d => rowOf(lower(d), 'article') || isClass(lower(d), 'question') || ['many', 'much'].includes(lower(d))
  const xDeps = positioned(ctx, X, 'dependent')
  const xLead = xDeps.filter(d => lead(d.text)), xRest = xDeps.filter(d => !lead(d.text))
  const yh = val(Y, 'head') ?? '', yd = vals(Y, 'dependent')
  const xWords = [...xRest.map(d => d.text), val(X, 'head') ?? ''].flatMap(splitWords)
  // the owner is a common word written with a capital ("People's", "Academy's"): a name of a person or a firm owning
  // a capitalised thing ("Tolkien's New Book") stays a possessor
  if (xWords.length < 2 || !xWords.every(w => capitalised(w) && !wordRows(lower(w)).length) || !capitalised(yh) || /\s/u.test(yh) || wordRows(lower(yh)).length ||
    !nounBase(lower(yh)).verified || !yd.every(lead)) return
  // said next to each other: the owner's head, "'s", then the owned words; the leading words before the owner
  const yHead = (ctx.pos.get(Y.id) ?? []).find(p => p.key === 'head')?.first
  const xFirst = Math.min(...[...xRest.map(d => d.first), ...(ctx.pos.get(X.id) ?? []).filter(p => p.key === 'head').map(p => p.first)])
  if (yHead === undefined || !Number.isFinite(xFirst) || xFirst - yHead > 2 || xFirst <= yHead || xLead.some(d => d.first > yHead)) return
  if (wires.some(w => w !== r && w.type === 'syntax.relation' && refs(w, 'from')[0] === Y.id)) return
  X.slots = [...Y.slots.filter(([k]) => k === 'dependent'), ...xLead.map(d => ['dependent', JSON.stringify(d.text)]), ['head', JSON.stringify(`${yh}${val(r, 'marker')} ${xWords.join(' ')}`)]]
  ctx.pos.set(X.id, [...(ctx.pos.get(Y.id) ?? []).filter(p => p.key === 'dependent'), ...xLead.map(d => ({key: 'dependent', first: d.first})), {key: 'head', first: yHead}])
  for (const w of wires) w.slots = w.slots.map(([k, raw]) => raw === '$' + Y.id && w !== r ? [k, '$' + X.id] : [k, raw])
  drop(new Set([r.id, Y.id]))
  count(ctx.memory, 'titleOwnersJoined')
}

/** Whether a relation joins two nominals whose words are all capitalised (function words aside) and stand next to
 * each other in the text. */
function titleSpan(ctx, from, to) {
  const words = w => [...vals(w, 'dependent'), val(w, 'head') ?? ''].flatMap(splitWords)
  const content = [...words(from), ...words(to)].filter(x => !wordRows(x).length && !/^['’]s$/u.test(x))
  return content.length > 0 && content.every(capitalised)
}

/** A quantity run of sequences.sop ("a lot of") made by the words of a nominal and the marker of one of its relations. */
function quantityRun(words, relations) {
  for (const row of tables.sequences) {
    if (!one(row, 'quantity')) continue
    const last = row.words.at(-1), lead = row.words.slice(0, -1)
    if (lead.length !== words.length || !lead.every((w, k) => words[k] === w)) continue
    const relation = relations.find(r => lower(vals(r, 'marker').join(' ')) === last)
    if (relation) return {value: one(row, 'quantity'), relation}
  }
  return null
}

function nominal(ctx, wire, role, owner, info) {
  const {memory, part} = ctx
  const headWords = splitWords(val(wire, 'head') ?? '')
  const position = ctx.first.get(wire.id) ?? 0
  const deps = positioned(ctx, wire, 'dependent')
  // A head of several words: a name when every word is capitalised; otherwise its last word, the others described.
  // In a text written in capitals, an article joined to the head ("THE BEHAVIOURS") is a describing word, not a name.
  if (ctx.titleCase && headWords.length > 1 && rowOf(lower(headWords[0]), 'article')) {
    deps.push({text: headWords.shift(), first: position})
  }
  let head = headWords.at(-1) ?? ''
  const multiName = headWords.length > 1 && headWords.every(capitalised)
  if (headWords.length > 1 && !multiName) { deps.push(...headWords.slice(0, -1).map((text, k) => ({text, first: position + k}))); count(memory, 'headsOfSeveralWords') }
  // 2026-12-08: a verb and its particle read as a noun ("write a follow up", "after the set up"): one head word, as the
  // phrasal verb is one (settled case 3: "follow-up", not "up" described by "follow").
  const headAt = positioned(ctx, wire, 'head').at(-1)?.first
  if (grammarOn() && headWords.length === 1 && rowOf(lower(head), 'particle') && deps.length && headAt !== undefined && deps.at(-1).first === headAt - 1 &&
    !wordRows(deps.at(-1).text).length && isVerbLemma(verbBase(lower(deps.at(-1).text)).lemma)) {
    head = verbBase(lower(deps.pop().text)).lemma + '-' + lower(head)
    count(memory, 'particleNouns')
  }
  const h = lower(head)
  const mention = (n, extra = {}) => memory.mentions.push({node: n, part: part.index, turn: part.turn, position, role, clause: owner?.uid,
    subjectOf: role === 'subject' ? owner?.uid : null, ...extra})
  // blank (2026-12-10): a gap to fill ("the first line of an http request is called ____") is the answer slot; the
  // statement around it asks
  if (stackOn('blank') && /^_{2,}$/u.test(val(wire, 'head') ?? '') && !deps.length) { ctx.insitu = true; count(memory, 'blankAsked'); return [{atom: 'asked'}] }
  // dates (B12): a calendar date is one wire with its said parts, before arithop could read "2020-01-01" as a subtraction
  if (stackOn('dates')) { const d = nominalDate(ctx, wire, headWords, deps, position); if (d) return [{node: d}] }
  if (stackOn('arithop')) { const op = nominalOperation(ctx, wire, headWords, deps, role, owner, info); if (op) return [{node: op}] }
  // The relative pronoun of a relative clause is its gap: the thing that holds the clause (settled case 2).
  if (info?.nested?.relative && isClass(h, 'relative') && !deps.length) {
    // "the builder who …": the thing that holds a clause opened by "who" is a person (a hint of the entity registry).
    if (['who', 'whom', 'whose'].includes(h)) info.nested.relative.personEvidence ??= 'who'
    count(memory, 'relativeGaps')
    // relgap (owner rule 2026-12-07 on complete wires, 2026-12-11): the gap role points back to the thing that holds the clause
    // ("a consultancy that has supported X": agent=$q1), a cycle thing -> clause -> thing; the role comes from the position of
    // the pronoun (subject, object, a linking word). "whose" is a possessor, not the thing itself.
    if (stackOn('relgap') && h !== 'whose') { info.nested.gapFilled = true; return [{node: info.nested.relative}] }
    return []
  }
  // "a lot of X": X with the amount.
  const amount = !multiName && quantityRun([...deps.map(d => lower(d.text)), h], ctx.relsFrom.get(wire.id) ?? [])
  if (amount) {
    const values = convertArg(ctx, refs(amount.relation, 'to')[0], role, owner, info)
    for (const v of values) if (v.node) { drop(v.node, 'quantity'); put(v.node, 'quantity', {atom: amount.value}) }
    return values
  }
  // Pronouns.
  const pronoun = rowOf(h, 'pronoun')
  // 2026-12-10 (switch pronounword): a pronoun with no possessive form that a relation with no linking word joins to a
  // thing before it ("mercy mercy me", "beam me up") is a word of that thing's name, not the user or a reference.
  if (pronoun && !deps.length && stackOn('pronounword') && notPossessive(h) && ctx.wires.some(r => r.type === 'syntax.relation' && !vals(r, 'marker').length &&
    refs(r, 'to')[0] === wire.id && ctx.byId.get(refs(r, 'from')[0])?.type === 'syntax.nominal')) { count(memory, 'pronounsAsWords'); return [{word: h}] }
  if (pronoun && !deps.length) {
    const person = one(pronoun, 'person')
    // "Remind me of what…": what hangs on the pronoun hangs on the action.
    if ((person === 'user' || person === 'assistant') && owner?.kind === 'event' && info) for (const r of ctx.relsFrom.get(wire.id) ?? []) relation(info, owner, r)
    if (person === 'user') return [{atom: 'user'}]
    if (person === 'assistant') return [{atom: 'assistant'}]
    const ref = node('ref', {refKind: one(pronoun, 'case') === 'reflexive' ? 'reflexive' : 'pronoun', word: h, number: one(pronoun, 'number') ?? 'plural',
      referent: one(pronoun, 'referent'), gender: one(pronoun, 'gender') ?? null, case: one(pronoun, 'case'), part: part.index, turn: part.turn, position, clause: owner?.uid, role})
    mention(ref, {number: ref.number, personLike: ref.referent === 'person'})
    // 2026-12-08: a thing said with the pronoun with no linking word (apposition or a thing put before the clause:
    // "Abraham Lincoln, he served as our 16th president"): the pronoun's first candidate (references.mjs).
    for (const r of ctx.relsFrom.get(wire.id) ?? []) {
      const target = ctx.byId.get(refs(r, 'to')[0])
      if (vals(r, 'marker').length || target?.type !== 'syntax.nominal') continue
      const t = convertArg(ctx, target.id, role, owner, info).find(v => v.node?.kind === 'thing')?.node
      if (t) { ref.apposition = t; break }
    }
    return [{node: ref}]
  }
  if (isClass(h, 'demonstrative') && !deps.length) {
    const row = rowOf(h, 'demonstrative')
    const ref = node('ref', {refKind: 'pronoun', word: h, number: one(row, 'number'), referent: 'thing', part: part.index, turn: part.turn, position, clause: owner?.uid, role})
    mention(ref, {number: ref.number, personLike: false})
    return [{node: ref}]
  }
  if (isClass(h, 'question') && !deps.length) return [{atom: 'asked'}]
  if (h === 'there' || h === 'here') return h === 'here' ? [{word: 'here'}] : []
  const indefinite = rowOf(h, 'indefinite')
  // A number said alone ("turning seven").
  const number = numberOf(head)
  if (number && (number.kind === 'cardinal' || number.kind === 'numeral') && !deps.length && !(ctx.relsFrom.get(wire.id) ?? []).length) return [{num: number.value}]
  // A thing.
  const n = node('thing', {sign: null, part: part.index, position, role, plural: false, span: [position, ctx.last.get(wire.id) ?? position],
    head: (ctx.pos.get(wire.id) ?? []).find(p => p.key === 'head')?.first})
  const substitute = rowOf(h, 'substitute')
  const quantityHead = rowOf(h, 'quantity') ?? (rowOf(h, 'article')?.attrs.value ? rowOf(h, 'article') : null)
  if (substitute) { n.refKind = 'one'; n.number = one(substitute, 'number') }
  else if (quantityHead && !multiName) { put(n, 'quantity', {atom: one(quantityHead, 'value')}); n.sign = 'new' }
  else if (indefinite) {
    put(n, 'quantity', {atom: one(indefinite, 'value')})
    // indefhead (2026-12-11): "everything", "someone" say the kind of thing themselves (lexicon head=V): the wire holds a head word
    if (stackOn('indefhead') && one(indefinite, 'head')) n.concept = one(indefinite, 'head')
  }
  else if (number && number.kind === 'ordinal') n.concept = h
  else {
    const atStart = position === 0
    // 2026-12-08: in a piece written in title case, or in a word written in capitals ("My Kids Knew", "BEHAVIOURS"), a
    // known noun with an article or a possessive before it, or in the plural, is a common noun, not a name.
    const shouted = headWords.length === 1 && ctx.titleCase
    const common = shouted && (knownLemma(nounBase(h).lemma) || nounBase(h).verified) &&
      (deps.some(d => isClass(d.text, 'article') || isClass(d.text, 'pronoun') || isClass(d.text, 'demonstrative')) || nounBase(h).plural)
    if (common) count(memory, 'capitalisedCommonNouns')
    const nameLike = !common && (multiName || capitalised(head) && !rowOf(h, 'article') && (!atStart || !knownLemma(h) || !deps.some(d => isClass(d.text, 'article') || isClass(d.text, 'pronoun')) && !nounBase(head).plural))
    if (nameLike) { n.names.push(...(multiName ? headWords : [head])); n.sign = 'known' }
    else {
      let base = nounBase(common ? h : head)
      // singular (2026-12-10): "an atlas" is one atlas, not several "atla": a word whose only dependent is "a"/"an"
      // keeps its form and is one (only when the shortened form is no known word)
      if (stackOn('singular') && base.plural && !base.verified && deps.length === 1 && ['a', 'an'].includes(lower(deps[0].text))) { base = {lemma: h, plural: false, verified: base.verified}; count(memory, 'singularByArticle') }
      let lemma = base.lemma
      // Bug batch B16 (switch dotted): a word joined by "." with no space ("p5.js", "node.js") is one name as written,
      // never a plural ("p5.j" quantity=several).
      if (stackOn('dotted') && /[\p{L}\p{N}]\.[\p{L}\p{N}]/u.test(head)) { n.concept = h; n.plural = false; count(memory, 'dottedWords') }
      else {
      if (/ing$/u.test(h) && !((usageOf(h).noun ?? 0) > 0)) { const v = verbBase(h); if (v.verified) lemma = v.lemma }
      if (!base.verified && /s$/u.test(h)) count(memory, 'unverifiedNounForms')
      n.concept = lemma
      n.plural = base.plural
      }
    }
  }
  // Dependents, in order.
  let titleArticle = null
  for (let i = 0; i < deps.length; i++) {
    const d = deps[i], w = lower(d.text)
    const seq = sequencesIn(deps.slice(i).map(x => lower(x.text))).find(s => s.at === 0)
    if (seq && one(seq.row, 'key')) {
      const next = deps[i + seq.row.words.length], value = next && (numberOf(next.text) ?? decimalOf(next.text))
      // a decimal is a measure: "exactly 2.5" is measure=2.5, never a count (B8)
      if (value) { put(n, value.kind === 'decimal' && one(seq.row, 'key') === 'quantity' ? 'measure' : one(seq.row, 'key'), {num: value.value}); i += seq.row.words.length; n.sign ??= 'new'; continue }
    }
    if (seq && one(seq.row, 'mark')) { i += seq.row.words.length - 1; continue }
    if (seq && one(seq.row, 'switch') === 'fillerwords' && one(seq.row, 'emphasis') && stackOn('fillerwords')) { putNuance(n, seq.row); i += seq.row.words.length - 1; continue }
    const article = rowOf(w, 'article')
    // "the saga The Quantum Thief": a capitalised article inside the text opens the name.
    if (article && capitalised(d.text) && d.first > 0 && i === 0 && (multiName || n.names.length || capitalised(head)) && deps.slice(1).every(x => capitalised(x.text))) { titleArticle = d.text; continue }
    if (article) { n.sign = one(article, 'sign'); if (n.sign === 'known') n.definite = true; continue }
    const demonstrative = rowOf(w, 'demonstrative')
    if (demonstrative) { n.sign = 'known'; n.demonstrative = w; if (one(demonstrative, 'number') === 'plural') n.plural = true; continue }
    const pronoun = rowOf(w, 'pronoun')
    // 2026-12-10 (switch pronounword): a personal pronoun with no possessive form ("us", "me", "them") before the head
    // of a thing does not stand for anyone: it is a word of the thing ("what us state": the US state, not the user's).
    if (pronoun && stackOn('pronounword') && notPossessive(w) && d.first < (headAt ?? Infinity)) { put(n, 'property', {word: w}); count(memory, 'pronounsAsWords'); continue }
    if (pronoun) {
      n.sign = 'known'
      const person = one(pronoun, 'person')
      if (person === 'user' || person === 'assistant') { put(n, 'possessor', {atom: person}); n.personLike ||= true; continue }
      const ref = node('ref', {refKind: 'possessive', word: w, number: one(pronoun, 'number') ?? 'plural', referent: one(pronoun, 'referent'), gender: one(pronoun, 'gender') ?? null, case: 'possessive',
        part: part.index, turn: part.turn, position: d.first, clause: owner?.uid, role: 'possessor', host: n})
      memory.mentions.push({node: ref, part: part.index, turn: part.turn, position: d.first, role: 'other', number: ref.number, personLike: ref.referent === 'person', clause: owner?.uid})
      put(n, 'possessor', {node: ref})
      continue
    }
    // "Five Guys", "The First Bite": a capitalised word inside the text before a name is a word of the name.
    if (capitalised(d.text) && d.first > 0 && n.names.length && !n.concept && !isClass(w, 'question')) { n.names.splice(n.names.length - 1, 0, d.text); continue }
    if (isClass(w, 'question')) {
      if ((w === 'how') && ['many', 'much'].includes(lower(deps[i + 1]?.text))) { put(n, 'quantity', {atom: 'asked'}); i++; n.sign ??= 'new'; continue }
      n.asked = w; continue
    }
    if (isClass(w, 'pointing')) { n.pointing = w; continue }
    // quantneg (meaning conservation B5, 2026-12-11; form.md, settled case 35): "not" before a quantifier or a number
    // ("not every student", "not all", "not many", "not 5") negates that quantifier: the quantity stays and the thing's wire
    // gets polarity=negative ("not all students"). Before, "not" gave quantity=none and the writer dropped the
    // quantifier, so "Not every student passed" read as "No student passed". "no", "not" alone stay none.
    const nextWord = lower(deps[i + 1]?.text ?? '')
    if (isClass(w, 'negation') && stackOn('quantneg') && nextWord && (rowOf(nextWord, 'quantity') || numberOf(nextWord))) { n.polarity = 'negative'; count(memory, 'negatedQuantifiers'); continue }
    if (isClass(w, 'negation')) { put(n, 'quantity', {atom: 'none'}); continue }
    const quantity = rowOf(w, 'quantity')
    if (quantity) { put(n, 'quantity', {atom: one(quantity, 'value')}); continue }
    const degree = rowOf(w, 'degree')
    if (degree && deps[i + 1]) { put(n, one(degree, 'key'), {word: lower(deps[i + 1].text)}); i++; continue }
    const value = numberOf(d.text)
    // 2026-12-08: a number followed by a noun, before a head noun in its singular form, counts that noun, not the
    // thing ("my 100 year old grandma", "a 5 year wedding anniversary", "the 2003 show program"; not "one big apple"):
    // a describing word, no quantity, so the thing stays one (and "for my 100 year old grandma" is no duration). A noun:
    // the word's main use in the lemma counts of lexicon/en.valency/pos.sop.
    const nextUse = i < deps.length - 1 ? usageOf(lower(deps[i + 1].text)) : null
    if (value && (value.kind === 'cardinal' || value.kind === 'numeral') && n.concept && !n.plural && nextUse &&
      (nextUse.noun ?? 0) > 0 && (nextUse.noun ?? 0) >= (nextUse.adjective ?? 0) && !numberOf(deps[i + 1].text)) { put(n, 'property', {word: w}); continue }
    if (value && (value.kind === 'cardinal' || value.kind === 'numeral')) {
      const nextValue = deps[i + 1] && numberOf(deps[i + 1].text)
      if (['hundred', 'thousand', 'million', 'billion'].includes(lower(deps[i + 1]?.text))) { put(n, 'quantity', {num: value.value * nextValue.value}); i++ }
      else if (has(n, 'quantity') && get(n, 'quantity').num !== undefined) { const low = get(n, 'quantity').num; n.slots = n.slots.filter(([k]) => k !== 'quantity'); put(n, 'minimum', {num: low}); put(n, 'maximum', {num: value.value}) }
      else if (!has(n, 'quantity')) put(n, 'quantity', {num: value.value})
      n.sign ??= 'new'
      continue
    }
    if (value?.kind === 'group') { if (has(n, 'quantity')) put(n, 'property', {word: w}); else put(n, 'quantity', {num: value.value}); n.sign ??= 'new'; continue }
    if (value?.kind === 'ordinal') { put(n, 'property', {word: w}); continue }
    // A code of letters and digits ("HO347 flight"): the thing's name (settled case 13).
    if ((w.match(/\p{L}/gu) ?? []).length >= 2 && /\d/u.test(w) && !/^\d+(?:st|nd|rd|th|am|pm|s)$/u.test(w) && n.concept) { n.names.push(d.text); continue }
    // measure (meaning conservation B8, 2026-12-11; settled case 36): a number with a fractional part is a measured
    // amount, not a count: "Use 2.5 liters" is concept="liter" measure=2.5. Before, it was a describing word "2.5" and the
    // plural gave quantity=several. Two of them are a range ("between 1.5 and 2.5"): minimum and maximum.
    const decimal = decimalOf(w)
    if (decimal && stackOn('measure')) {
      if (has(n, 'measure')) { const low = get(n, 'measure').num; drop(n, 'measure'); put(n, 'minimum', {num: low}); put(n, 'maximum', {num: decimal.value}) }
      else put(n, 'measure', {num: decimal.value})
      n.sign ??= 'new'; count(memory, 'measures'); continue
    }
    if (/^\d/u.test(w)) { put(n, 'property', {word: w}); count(memory, 'numbersNotWhole'); continue }
    if (capitalised(d.text) && n.names.length && !n.concept) { n.names.splice(n.names.length - 1, 0, d.text); continue }
    // Two or more capitalised words before a common noun: a name ("a George Chisholm tune").
    if (capitalised(d.text) && d.first > 0 && n.concept && !wordRows(w).length) {
      let j = i
      while (j + 1 < deps.length && capitalised(deps[j + 1].text) && !wordRows(deps[j + 1].text).length) j++
      if (j > i) {
        const name = node('thing', {sign: 'known', part: part.index, position: d.first, names: deps.slice(i, j + 1).map(x => x.text)})
        put(n, 'property', {node: name}); i = j; continue
      }
      // One capitalised word that is not a describing word ("Diva hotel", "Lyft ride"): the thing's name.
      const use = usageOf(w)
      if (!(use.adjective > 0) && !degreeOf(w) && !numberOf(w) && d.text !== d.text.toUpperCase()) { n.names.push(d.text); n.sign ??= 'known'; continue }
    }
    if (w === '\'s' || w === '’s') { n.possessed = true; continue }
    const degreeWord = degreeOf(w)
    if (degreeWord) { put(n, degreeWord.degree, {word: degreeWord.lemma}); continue }
    // Round 3, fix 3b (settled case 22): a degree word before a describing word gives that property its own wire with
    // the degree ("a very short poem": property=$p1, @p1 concept="short" degree=high); before "much" or "many" it is
    // the degree of the thing counted ("too much fat").
    const deg = degreeValue(w), nextDep = deps[i + 1]
    if (deg && nextDep && nextDep.text !== head && rowOf(lower(nextDep.text), 'quantity')) { if (!has(n, 'degree')) put(n, 'degree', {atom: deg}); continue }
    if (deg && nextDep && describingWord(nextDep.text)) {
      const p = node('thing', {concept: lower(nextDep.text), sign: 'new', part: part.index, position: nextDep.first})
      put(p, 'degree', {atom: deg}); put(n, 'property', {node: p}); i++; continue
    }
    const nuance = nuanceRow(w)
    if (nuance && !(one(nuance, 'focus') === 'addition' && deps[i + 1] && describingWord(deps[i + 1].text))) { putNuance(n, nuance); continue }
    if (isClass(w, 'adverb', 'silent', 'yes') || isClass(w, 'conjunction') || isClass(w, 'auxiliary') || isClass(w, 'relative') || tables.linking.has(w)) { count(memory, 'grammarWordsInNominalDropped'); continue }
    put(n, 'property', {word: capitalised(d.text) && d.first > 0 ? d.text : w})
  }
  if (titleArticle && n.names.length) { n.names.unshift(titleArticle); n.sign = 'known' }
  // Relations hanging on the thing.
  for (const r of ctx.relsFrom.get(wire.id) ?? []) {
    const marker = vals(r, 'marker').join(' ')
    const target = ctx.byId.get(refs(r, 'to')[0])
    if (!target) continue
    // A title: "American Journal of Play", "Tom Swift and His Motor Cycle": a linking word between capitalised
    // names, said next to them, is part of the name.
    if (n.names.length && !n.concept && target.type === 'syntax.nominal' && /^(?:of|and|&|for|in|on|the|to)$/iu.test(marker) && titleSpan(ctx, wire, target)) {
      const inner = convertArg(ctx, target.id, 'relation', n, info).find(v => v.node)?.node
      if (inner && inner.names.length && !inner.concept && !inner.slots.length) { n.names.push(marker, ...inner.names); inner.target = {node: n}; count(memory, 'titlesJoined'); continue }
    }
    // Lost words (switch relcoord, 2026-12-09): a relative or linked clause made of coordinated clauses ("a program
    // that takes points and returns the path", "a lady who is in her 60s and wants to start up"): each clause hangs on
    // the thing (before: the coordination was read as a thing and every word of both clauses was lost).
    const clauseList = target.type === 'syntax.clause' ? [target]
      : stackOn('relcoord') && target.type === 'syntax.coordination' && refs(target, 'conjunct').length && refs(target, 'conjunct').every(id => ctx.byId.get(id)?.type === 'syntax.clause')
        ? refs(target, 'conjunct').map(id => ctx.byId.get(id)) : null
    if (clauseList) {
      if (clauseList.length === 1 && commaRelative(ctx, info, n, r, target, marker)) continue
      if (clauseList.length > 1) count(memory, 'coordinatedClausesOnThing')
      for (const clause of clauseList) {
        const inner = convertClause(ctx, clause, {nested: {mood: info?.mood ?? 'statement', controller: null, relative: relativeHost(marker, n)}})
        if (!inner?.node) continue
        if (!marker || splitWords(marker).every(w => isClass(w, 'relative') || isClass(w, 'question'))) { put(n, 'property', {node: inner.node}); count(memory, 'relativeClauses') }
        else {
          ctx.site = {rel: r, target: clause, host: n}
          const out = {}, role = linkRole(ctx, marker, {clause: true, clause_theme: false, thing_host: true}, out)
          if (role) for (const v of decorate([{node: inner.node}], out)) put(n, role, v)
        }
      }
      continue
    }
    const values = convertArg(ctx, target.id, 'relation', n, info)
    if (/^['’]s$/u.test(marker)) n.possessed = true
    if (!marker) {
      // "My sister Anna": a name in apposition is the thing's name.
      for (const v of values) {
        if (v.node && v.node.names.length && !v.node.concept && !v.node.slots.length) { n.names.push(...v.node.names); v.node.target = {node: n} }
        else put(n, 'property', v)
      }
      continue
    }
    thingRelation(ctx, n, marker, values, target, [n], r)
  }
  // A thing with a possessor and no article should already exist ("the catcher's mitt", "John's party").
  if (!n.sign && (has(n, 'possessor') || n.possessed)) n.sign = 'known'
  // No article, number or quantity word: a bare noun (decisions.sop, thing table).
  n.sign ??= has(n, 'quantity') || n.plural ? 'new' : 'bare'
  if (n.plural && !has(n, 'quantity') && !has(n, 'minimum') && !has(n, 'maximum') && !has(n, 'measure')) n.pluralOnly = true
  // A name is person-like. A thing is not person-like because a third person owns it ("her condition": "her" later
  // is not the condition); a thing of the speaker or the one addressed ("my daughter", "your friend") is a weak hint
  // for "he"/"she" only, never a reason to refuse it to "it" ("my laptop … it").
  const personLike = n.names.length > 0
  n.personLike = personLike
  const personHint = !personLike && n.slots.some(([k, v]) => k === 'possessor' && v.atom)
  // Round 3, fix 1c: a name with no common noun is one thing when its number stands before other words ("Two-year-old
  // Carisha" ... "her": the number counts the years, not Carisha).
  // Only when the number does not stand right before the name ("310 MB" stays a count).
  const counted = !(n.names.length && !n.concept && deps.length && !numberOf(deps.at(-1).text))
  // headAt: the head word's index in the piece (the noun kind head is read there; nounkind.mjs)
  mention(n, {number: n.plural || counted && (get(n, 'quantity')?.num ?? 1) > 1 ? 'plural' : 'singular', personLike, personHint,
    headAt: positioned(ctx, wire, 'head').at(-1)?.first ?? null})
  // A deictic time word stays a word.
  if (!n.names.length && n.concept && isClass(n.concept, 'time_adverb') && !n.slots.length) return [{word: n.concept, node: n, timeWord: true}].map(v => ({word: v.word}))
  return [{node: n}]
}
