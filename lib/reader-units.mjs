// Reader units (2026-12-06, docs/results/2026-12-06-short-cuts-abbr/): words of readerInput that a reader may take as
// one input word. Two kinds, decided by punctuation and function words only:
//   - an abbreviation with inner periods: two or more single letters, each followed by "." with no space ("i.e.",
//     "e.g.", "a.m.");
//   - the linking words "such as" (two words, nothing but space between them).
// The circuit keeps the words of lib/syntax.mjs wordsOf: a unit of n words is one input word for the reader, and its
// one "place" move is written back as n "place" moves with the same key, so the join rule of the replay makes them one
// value ("i.e.", "such as").
// Opt-in: the reader is trained on the split words (the training records use readerInput), so joining at read time
// is a train/read mismatch unless the records are exported the same way.
import {wordsOf} from './syntax.mjs'

const LETTER = /^\p{L}$/u, AFTER = /[\p{L}\p{N}]/u
const LINKING = [['such', 'as']]

export const UNIT_KINDS = ['abbr', 'such']
/**
 * The units of a text: [{first, last, text}] over the indexes of wordsOf(text) (= readerInput words), in order.
 * kinds: 'abbr' (abbreviations with inner periods), 'such' ("such as").
 */
export function unitGroups(text, kinds = UNIT_KINDS) {
  const ws = wordsOf(text), groups = []
  for (let i = 0; i < ws.length; i++) {
    if (kinds.includes('abbr') && LETTER.test(ws[i].text) && text[ws[i].end] === '.' && !(i > 0 && LETTER.test(ws[i - 1].text) && text.slice(ws[i - 1].end, ws[i].start) === '.')) {
      let j = i
      while (j + 1 < ws.length && LETTER.test(ws[j + 1].text) && text.slice(ws[j].end, ws[j + 1].start) === '.' && text[ws[j + 1].end] === '.') j++
      if (j > i && !AFTER.test(text[ws[j].end + 1] ?? '')) { groups.push({first: i, last: j, text: text.slice(ws[i].start, ws[j].end + 1)}); i = j; continue }
    }
    const pair = kinds.includes('such') && LINKING.find(p => i + p.length <= ws.length && p.every((w, k) => ws[i + k].text.toLowerCase() === w) &&
      p.slice(1).every((_, k) => !text.slice(ws[i + k].end, ws[i + k + 1].start).trim()))
    if (pair) { groups.push({first: i, last: i + pair.length - 1, text: ws.slice(i, i + pair.length).map(w => w.text).join(' ')}); i += pair.length - 1 }
  }
  return groups
}

/**
 * The reader input with each unit as one word: {words, gaps, stations?}. The gaps inside a unit are left out; the gap
 * before it and after it are kept. A unit's stations are those of its last word.
 */
export function joinInput({words, gaps}, groups, stations = null) {
  const out = {words: [], gaps: [gaps[0]]}
  const post = stations ? [] : null
  let g = 0
  for (let i = 0; i < words.length; i++) {
    const unit = groups[g]?.first === i ? groups[g++] : null
    const last = unit ? unit.last : i
    out.words.push(unit ? unit.text : words[i])
    out.gaps.push(gaps[last + 1])
    if (post) post.push(stations[last])
    i = last
  }
  if (post) out.stations = post
  return out
}

/** Moves read over the joined input, written over the words: a unit's "place" move is repeated once per word. */
export function expandMoves(moves, groups) {
  const size = new Map(groups.map((u, k) => [u.first - groups.slice(0, k).reduce((s, v) => s + v.last - v.first, 0), u.last - u.first + 1]))
  const out = []
  let p = 0
  for (const m of moves) {
    if (m.op !== 'place') { out.push(m); continue }
    for (let r = 0; r < (size.get(p) ?? 1); r++) out.push(m)
    p++
  }
  return out
}

/**
 * A brainVSS worker (strategies/brainvss/index.mjs openWorker) that reads units as one word. A reading request that
 * carries `units` (the groups of unitGroups for its words) is sent joined, and the moves of its answer are expanded.
 * Other requests pass unchanged.
 */
export function unitWorker(worker) {
  return {...worker, ask(request) {
    const {units, ...rest} = request
    if (!units?.length || !rest.words || rest.force) return worker.ask(rest)   // forced moves are over the words
    const joined = joinInput(rest, units, rest.stations ?? null)
    return worker.ask({...rest, ...joined}).then(res => {
      const fix = path => path?.moves ? {...path, moves: expandMoves(path.moves, units)} : path
      return {...res, greedy: fix(res.greedy), nbest: Array.isArray(res.nbest) ? res.nbest.map(fix) : res.nbest}
    })
  }}
}

/**
 * The unit kinds a reader uses: SOP_NLU_READER_UNITS=1 every kind, 0 none, or a list ("abbr"); else the engine's
 * default (a list, true = every kind).
 */
export function readerUnitKinds(fallback = []) {
  const env = process.env.SOP_NLU_READER_UNITS
  if (env === '1') return UNIT_KINDS
  if (env === '0') return []
  if (env) return env.split(',').map(s => s.trim()).filter(k => UNIT_KINDS.includes(k))
  return fallback === true ? UNIT_KINDS : Array.isArray(fallback) ? fallback : []
}
