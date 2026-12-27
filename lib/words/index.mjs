// Words beside the syntax: what kind of word a word is, and which words it may be a form of.
// A syntax circuit places every word and does not say what it is: "every", "the", "three" and "red" are each a
// dependent of their nominal, and a verb stands as it is written ("stays", "removed"). An application that must
// tell them apart asks here, and keeps no lists of English grammar of its own.
// The library stands alone. It reads no circuit schema, no model and no file: its tables are the two modules beside
// it, english.mjs (function words, written by hand) and english-forms.mjs (irregular forms and number words,
// generated from the lexicon). It imports nothing else, so it runs in a browser and can be copied as it is.
// It has no part in the semantic-goal layer and shares no code or table with it.
import {classes, auxiliaries, modals} from './english.mjs'
import {irregular, numbers} from './english-forms.mjs'

const fold = word => String(word ?? '').normalize('NFKC').toLowerCase().replace(/[’‘]/gu, "'").trim()
const byWord = new Map()
for (const [name, words] of Object.entries(classes)) for (const w of words) byWord.set(w, [...(byWord.get(w) ?? []), name])
const verbOf = new Map(Object.entries(auxiliaries).flatMap(([verb, forms]) => forms.map(f => [f, verb])))
for (const m of modals) verbOf.set(m, m)

/**
 * The classes of a function word, in the order of english.mjs, with `auxiliary` last: `[]` for any other word.
 * article, demonstrative, possessive, quantifier, pronoun, indefinite, negation, interrogative, auxiliary.
 */
export function classesOf(word) {
  const w = fold(word)
  return [...(byWord.get(w) ?? []), ...(verbOf.has(w) ? ['auxiliary'] : [])]
}
/** Whether a word is of a class. */
export const isOf = (word, name) => classesOf(word).includes(name)

/** An auxiliary as written: {verb, modal}. verb is be, have or do, or the modal itself. null for any other word. */
export function auxiliaryOf(word) {
  const w = fold(word)
  return verbOf.has(w) ? {verb: verbOf.get(w), modal: modals.includes(w)} : null
}

/**
 * A number word or a numeral: {value, kind}. kind is cardinal, ordinal, times, multiple, group, fraction or numeral.
 * A word that is two numbers ("third") is given as the first of the lexicon, the ordinal. null for any other word.
 */
export function numberOf(word) {
  const w = fold(word).replace(/,/gu, '')
  if (/^\d+$/u.test(w)) return {value: Number(w), kind: 'numeral'}
  if (/^\d+(?:st|nd|rd|th)$/u.test(w)) return {value: Number(w.replace(/\D/gu, '')), kind: 'ordinal'}
  const known = numbers[w]
  return known ? {value: known[0][0], kind: known[0][1]} : null
}

// A doubled consonant before an ending: "dropped", "dropping".
// English adds "es" only after a hiss or an o, and a short word that ends in one consonant doubles it before "ed" and "ing". So "rides" and
// "riding" are forms of "ride" and not of "rid", whose forms are "rids" and "ridding".
const whole = stem => /^[^aeiou]*[aeiou][^aeiouwxy]$/u.test(stem) ? [] : [stem]
const single = stem => /([b-df-hj-np-tv-z])\1$/u.test(stem) ? [stem.slice(0, -1)] : []
/**
 * The words that a written word may be a form of, the word itself first. Irregular forms come from the lexicon
 * ("went" is go, "children" is child). Regular endings are taken off in every way English allows, so the list may
 * hold a string that is no word ("remov" beside "remove" for "removed"): the caller compares it with the words it
 * knows, which is what isFormOf does. No dictionary of all English words is needed that way.
 */
export function baseForms(word) {
  const w = fold(word), out = [w]
  const add = (...c) => { for (const x of c) if (x && x.length > 1 && !out.includes(x)) out.push(x) }
  for (const [lemma] of irregular[w] ?? []) add(lemma)
  if (verbOf.has(w)) add(verbOf.get(w))
  let m
  if ((m = /^(.+)ies$/u.exec(w))) add(m[1] + 'y')
  if ((m = /^(.+)es$/u.exec(w))) add(...(/(?:[sxzo]|[cs]h)$/u.test(m[1]) ? [m[1]] : []), m[1] + 'e')
  if ((m = /^(.+[^s])s$/u.exec(w))) add(m[1])
  if ((m = /^(.+)ied$/u.exec(w))) add(m[1] + 'y')
  if ((m = /^(.+)ed$/u.exec(w))) add(...whole(m[1]), m[1] + 'e', ...single(m[1]))
  if ((m = /^(.+)ying$/u.exec(w))) add(m[1] + 'ie')
  if ((m = /^(.+)ing$/u.exec(w))) add(...whole(m[1]), m[1] + 'e', ...single(m[1]))
  return out
}
/** Whether a written word is a form of a given word: isFormOf('circles', 'circle'), isFormOf('went', 'go'). */
export const isFormOf = (word, base) => baseForms(word).includes(fold(base))
/** The first of the given words that the written word is a form of, or undefined: formAmong('stays', ['keep', 'stay']). */
export const formAmong = (word, bases) => { const forms = baseForms(word); return bases.find(b => forms.includes(fold(b))) }

/** Whether a written word is a plural, as far as its form shows: an irregular plural, or an ending in s that is no "ss", "us" or "is". */
export function looksPlural(word) {
  const w = fold(word)
  return (irregular[w] ?? []).some(e => e[1] === 'plural') || /[^s]s$/u.test(w) && !/(?:us|is)$/u.test(w)
}

/**
 * All of the above for one word: {word, classes, auxiliary, number, forms, plural}, each field only where it says
 * something. `forms` is baseForms without the word itself.
 */
export function wordDetail(word) {
  const detail = {word}, cls = classesOf(word), aux = auxiliaryOf(word), number = numberOf(word), forms = baseForms(word).slice(1)
  if (cls.length) detail.classes = cls
  if (aux) detail.auxiliary = aux
  if (number) detail.number = number
  if (forms.length) detail.forms = forms
  if (looksPlural(word)) detail.plural = true
  return detail
}

/**
 * The detail of every word of a circuit, in its order: [{wire, key, slot, at, ...wordDetail}]. `slot` is the place of
 * the slot in the wire, `at` the place of the word in a value of several words. The circuit is a list of wires
 * {id, type, slots}; a slot is [key, raw] with a quoted raw value, as parseCircuit gives it, or [key, kind, value]
 * with kind `str`, as an application may hold it. The circuit is only read.
 */
export function detailOf(wires) {
  const out = []
  for (const wire of wires) wire.slots.forEach((s, slot) => {
    const text = s.length > 2 ? (s[1] === 'str' ? String(s[2]) : null) : typeof s[1] === 'string' && s[1][0] === '"' ? JSON.parse(s[1]) : null
    if (text === null) return
    text.split(/\s+/u).filter(Boolean).forEach((word, at) => out.push({wire: wire.id, key: s[0], slot, at, ...wordDetail(word)}))
  })
  return out
}
