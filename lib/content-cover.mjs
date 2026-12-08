// Content words a goal circuit dropped (owner direction 2026-12-08, the rewrite loop): every content word of the piece of
// the input a goal covers (nouns, verbs, adjectives, adverbs, names and numbers; not function words) must appear in the
// row's goals as a value (concept, property, name, ...), in base form, or be marked by the writer as intentionally
// absorbed. A cheap program check run before a judge call: a rewrite that drops a word goes back to the writer naming it.
//
// How it decides:
//   content word  a word of the input that is not a grammar word of the lexicon (lexicon/en.goal: articles, pronouns,
//                 auxiliaries, linking words, discourse words ...; function words only) and whose part of speech is a
//                 content one: one of its base forms has a noun, verb, adjective or adverb use in the part-of-speech table
//                 lexicon/en.valency/pos.sop, or the word is unknown to the lexicon (a name, a term, a number). No word
//                 list of nouns or adjectives.
//   accounted     validateGoals' content check of lib/semantic-goal.mjs (base forms, numbers, attachments' copied text,
//                 sequences such as "at most", nuance wrappers such as "I think" given by their value).
//   piece         per sentence of the input, the words from the first to the last content word the goal names there
//                 (a goal that names none is not checked). Words of the piece accounted by another goal of the row are
//                 fine. Words before the first or after the last named word are not checked: the goal may end there.
//   absorbed      words the writer lists as left out on purpose (said by the goal's type or an atom value).
import {wordsOf} from './syntax.mjs'
import {parseGoalCircuit, validateGoals, valuesOf} from './semantic-goal.mjs'
import {baseForms, grammarWord, knownLemma, usageOf} from './goal-words.mjs'

const lower = s => String(s).toLowerCase()
/** True when a word's part of speech is a content one (noun, verb, adjective, adverb; or unknown to the lexicon). */
export function contentPos(word) {
  if (grammarWord(word)) return false
  if (!/\p{L}|\p{N}/u.test(word)) return false
  const forms = [...baseForms(word)].map(lower)
  if (forms.some(f => { const u = usageOf(f); return (u.noun ?? 0) + (u.verb ?? 0) + (u.adjective ?? 0) + (u.adverb ?? 0) > 0 })) return true
  return !forms.some(f => knownLemma(f))
}
/** The sentence index of every word of a text (a sentence ends at . ! ? or a blank line). */
function sentenceOf(text, words) {
  const ends = [...text.matchAll(/[.!?]+(?=\s|$)|\n\s*\n/gu)].map(m => m.index)
  return words.map(w => ends.filter(e => e < w.start).length)
}
/** The lower-case base forms of the values of one circuit. */
function valueForms(sop) {
  let wires; try { wires = parseGoalCircuit(sop) } catch { return new Set() }
  const out = new Set()
  for (const w of wires) for (const [key, v] of valuesOf(w)) if (key !== 'text') for (const part of [v, ...v.split('-')]) out.add(lower(part))
  for (const w of wires) for (const [, raw] of w.slots) if (/^\d+$/u.test(raw)) out.add(raw)
  return out
}

/**
 * The content words of the goal's piece that no goal of the row accounts for.
 * goals: every goal circuit of the row (the checked one as it is now); goal: the index of the checked one;
 * absorbed: words the writer left out on purpose. -> [{word, at}] (at: the word's index in wordsOf(input)).
 */
export function droppedWords({context = '', input, goals, goal, absorbed = []}) {
  const words = wordsOf(input), sentence = sentenceOf(input, words)
  const mine = valueForms(goals[goal])
  const span = new Map()   // sentence -> [first, last] named word
  words.forEach((w, at) => {
    if (!contentPos(w.text) || ![...baseForms(w.text)].some(f => mine.has(lower(f)))) return
    const s = span.get(sentence[at]); span.set(sentence[at], s ? [s[0], at] : [at, at])
  })
  if (!span.size) return []
  const inPiece = at => { const s = span.get(sentence[at]); return !!s && at > s[0] && at < s[1] }
  const kept = new Set(absorbed.flatMap(a => [...baseForms(String(a))].map(lower)))
  const {findings} = validateGoals({context, input, goals: goals.filter(g => g?.trim())})
  return findings.filter(f => f.code === 'content-word-missing' && inPiece(f.at) && contentPos(f.word) && ![...baseForms(f.word)].some(b => kept.has(lower(b))))
    .map(f => ({word: f.word, at: f.at}))
}
/** The finding line for a writer, or null: "content words dropped: «turnover», «obvious» (program check) ...". */
export function droppedFinding(args) {
  const d = droppedWords(args)
  return d.length ? `content words dropped: ${[...new Set(d.map(x => `«${x.word}»`))].join(', ')} (program check: every content word of the piece must be a value of some goal, in base form, or be listed in "absorbed" when left out on purpose)` : null
}
