// The hints of syntacticSegmenter for the rules (owner decision 2026-12-06/07; strategies/syntactic-segmenter/hints.py).
// The syntax reader gives them with each piece it reads, from the same segmenter pass that gives brainVSS its word-role
// channel (lib/reader.mjs `hints`). Per word of the piece:
//   act     [type, p]: the wire type of the goal wire the word stands for (the 20 types);
//   ref     [target, p]: at a pronoun or a pointing word, a word index of the piece, 'none' (no referent) or 'outside'
//           (not in this piece: an earlier sentence or turn, or outside the text);
//   person  [class, p]: speaker, addressee, third, group.
// How the rules use them (SOP_GOAL_HINTS):
//   unset or 'off'  not at all (the rules alone);
//   'with'          as hints: a goal the rules type info, query or task takes the hint's other type when it is sure
//                   (ACT_MIN) and the type is one of the table lexicon/en.goal/decisions.sop en.goal.hint (act=, from=:
//                   constraint and commitment since 2026-12-08), but the only request of a text is never retyped; a
//                   pronoun's candidate at the hinted word is preferred, candidates of the same sentence weigh less when
//                   the hint says 'outside' unless they agree with the pronoun (number, and person or thing), "it" with
//                   no referent ('none', NONE_MIN) is left out; the hinted single referent ('third') adds a little weight
//                   (the +15 for a 'group' hint was removed on 2026-12-08: it chose wrong plural candidates);
//   'alone'         the hints decide what they cover: every goal type from the act hint at its head word, every pronoun
//                   from the ref hint (the candidate at the word; for 'outside' the latest earlier candidate that agrees,
//                   else outside the text; 'none' left out). The circuits themselves are still the rules' (the hints
//                   build no circuit), so this measures the hints' decisions alone.
// The thresholds are fixed numbers, not fitted on the benchmark.
import {wordsOf} from '../../lib/syntax.mjs'
import {one, tables} from '../../lib/goal-words.mjs'

export const ACT_MIN = 0.6, REF_MIN = 0.5, OUTSIDE_MIN = 0.6, NONE_MIN = 0.8, PERSON_MIN = 0.6
const DEFAULT_KINDS = new Set(['info', 'query', 'task'])
const REQUEST_KINDS = new Set(['query', 'task'])
// The types the act hint may give, with the rule types each may replace (lexicon/en.goal/decisions.sop en.goal.hint).
const HINT_TYPES = new Map(tables.hints.map(row => [one(row, 'act'), new Set(row.attrs.from ?? [])]))
export const hintMode = () => ['with', 'alone'].includes(process.env.SOP_GOAL_HINTS) ? process.env.SOP_GOAL_HINTS : null
// SOP_GOAL_HINT_PARTS: which hints are used (comma-separated: act, ref; default both), to measure each part alone
const partOn = part => (process.env.SOP_GOAL_HINT_PARTS ?? 'act,ref').split(',').includes(part)

/**
 * The hints of a piece, one entry per word of the piece (wordsOf): {act, person, ref} or null. records: the reader's
 * hints of the parts it read ([{words, act, person, ref}]); a part's words are found in the piece in order (a long piece
 * read in parts: a quoted passage stands as "X" in its host, which matches nothing and is skipped).
 */
export function alignHints(text, records) {
  const words = wordsOf(text).map(w => w.text), out = new Array(words.length).fill(null)
  if (!records?.length) return out
  const used = new Array(words.length).fill(false)
  for (const r of records) {
    const map = new Array(r.words.length).fill(-1)
    let at = 0
    r.words.forEach((w, k) => {
      for (let i = at; i < words.length; i++) if (!used[i] && words[i] === w) { map[k] = i; used[i] = true; at = i + 1; return }
    })
    r.words.forEach((w, k) => {
      const i = map[k]; if (i < 0) return
      // a record may leave a word without a hint (null), e.g. the oracle hints of an evaluation
      const [t, p] = r.ref[k] ?? []
      out[i] = {act: r.act[k] ?? null, person: r.person[k] ?? null, ref: r.ref[k] ? [typeof t === 'number' ? map[t] ?? -1 : t, p] : null}
    })
  }
  return out
}

export const hintAt = (memory, part, i) => i === undefined || i === null ? null : memory.parts[part]?.hints?.[Math.round(i)] ?? null

const tally = (memory, name) => { const s = memory.stats.hints ??= {}; s[name] = (s[name] ?? 0) + 1 }

/** The goal type after the act hint at the goal's head word. otherRequest: the text holds another request (an earlier
 * goal typed query or task, or a later clause said as a request or a question); without one, a request keeps its type. */
export function actHint(memory, unit, root, kind, otherRequest = true) {
  const mode = partOn('act') ? hintMode() : null
  if (!mode || unit.kind === 'attachment' || kind === 'attachment' || !root) return kind
  const h = hintAt(memory, root.part, root.head ?? root.span?.[0] ?? root.position)?.act
  if (!h) { tally(memory, 'act: no hint'); return kind }
  const [type, p] = h
  if (type === 'attachment') return kind
  if (mode === 'alone') { tally(memory, type === kind ? 'act: same' : 'act: changed'); return type }
  if (DEFAULT_KINDS.has(kind) && !DEFAULT_KINDS.has(type) && p >= ACT_MIN) {
    if (!HINT_TYPES.get(type)?.has(kind)) { tally(memory, 'act: type not taken'); return kind }
    if (REQUEST_KINDS.has(kind) && !otherRequest) { tally(memory, 'act: only request kept'); return kind }
    tally(memory, 'act: changed'); return type
  }
  tally(memory, 'act: kept')
  return kind
}

const covers = (c, part, j) => {
  const n = c.value.node
  if (!n || c.value.part !== part) return false
  const t = n.target?.node ?? n
  const span = t.span ?? n.span
  return span ? span[0] <= j && j <= span[1] : (n.position === j || t.position === j)
}
const plural = c => c.value.group || c.value.number === 'plural'
/** A candidate that agrees with the pronoun: the same number, and a person for "he"/"she", no person for "it". */
const agrees = (c, ref) => !c.value.clause && (!ref.number || (ref.number === 'plural') === !!plural(c)) &&
  (ref.referent === 'person' ? !!c.person : ref.referent === 'thing' ? !c.person : true)

/**
 * The ref hint applied to a pronoun's candidates. Returns null (go on with the rules), or {chosen} / {none: true} /
 * {outside: true} when the hint decides.
 */
export function refHint(memory, ref, candidates) {
  const mode = partOn('ref') ? hintMode() : null
  if (!mode) return null
  const h = hintAt(memory, ref.part, ref.position)
  if (!h?.ref) { tally(memory, 'ref: no hint'); return null }
  const [target, p] = h.ref, person = h.person
  if (mode === 'alone') {
    if (target === 'none') { tally(memory, 'ref: none'); return {none: true} }
    if (typeof target === 'number' && target >= 0) {
      const c = candidates.filter(c => covers(c, ref.part, target)).at(-1)
      tally(memory, c ? 'ref: word' : 'ref: word not a candidate')
      return c ? {chosen: c} : {outside: true}
    }
    const earlier = candidates.filter(c => c.value.part < ref.part)
    const fit = person?.[0] === 'group' ? earlier.filter(plural) : person?.[0] === 'third' ? earlier.filter(c => !plural(c)) : earlier
    const c = (fit.length ? fit : earlier).at(-1)
    tally(memory, c ? 'ref: earlier' : 'ref: outside')
    return c ? {chosen: c} : {outside: true}
  }
  // with: weights
  if (target === 'none' && p >= NONE_MIN && ref.word === 'it') { tally(memory, 'ref: none'); return {none: true} }
  if (typeof target === 'number' && target >= 0 && p >= REF_MIN) {
    const hit = candidates.filter(c => covers(c, ref.part, target))
    for (const c of hit) c.weight = (c.weight ?? 0) + 1000
    tally(memory, hit.length ? 'ref: word preferred' : 'ref: word not a candidate')
  } else if (target === 'outside' && p >= OUTSIDE_MIN && candidates.some(c => c.value.part !== ref.part)) {
    // a candidate of the same sentence that agrees with the pronoun keeps its weight (h4 diagnosis, 2026-12-08: "Pam
    // rode the roller coaster 2 times while Fred rode it 4 times": "outside" was wrong, the coaster is right)
    let less = 0
    for (const c of candidates) if (c.value.part === ref.part && !agrees(c, ref)) { c.weight = (c.weight ?? 0) * 0.1; less++ }
    tally(memory, less ? 'ref: same sentence weighed less' : 'ref: outside, same-sentence candidates agree')
  }
  if (person && person[1] >= PERSON_MIN && person[0] === 'third')
    for (const c of candidates) if (!plural(c)) c.weight = (c.weight ?? 0) + 15
  return null
}
