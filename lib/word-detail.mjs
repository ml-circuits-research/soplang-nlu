// Word detail beside the syntax (known-failures.md, proposal of 25 December 2026).
// A syntax circuit places every word and says nothing of what kind of word it is: "every", "the", "three" and
// "red" are all a dependent of their nominal, and a verb stands as it is written. An application that needs to
// tell them apart asks here instead of keeping lists of English grammar of its own.
// This module reads a circuit and never writes one: the circuit, the readers and their models stay as they are.
// Everything it says comes from the installed lexicon. It names no word itself.
// lib/goal-words.mjs is the library of the semantic-goal layer, which is unfinished. Only its dictionary part is
// used here: the class of a grammar word, number words and base forms. What a word may become in a goal circuit,
// the part that belongs to that layer and its rules, is not passed on.
import {grammarWord, numberOf, verbBase, nounBase} from './goal-words.mjs'
import {parseCircuit} from './syntax.mjs'

// The slots of the syntax schema whose word is a verb form, and the one whose word may be a noun.
const VERB = new Set(['verb', 'auxiliary']), NOUN = new Set(['head'])

/**
 * What the lexicon says of one written word. `slot` is the key of the syntax slot it stands in, if known.
 *   kind      the class of a grammar word (article, quantity, demonstrative, pronoun, indefinite, negation,
 *             auxiliary, linking, …), absent for a content word: the lexicon does not choose between the uses
 *             of a content word;
 *   number    {value, kind} for a number word or a numeral (kind cardinal, ordinal, numeral, …);
 *   base      the base form of a verb in a verb slot, the singular of a noun at the head of a nominal;
 *   form      of a verb: base, third, past, participle, past-or-participle, ing;
 *   plural    of a noun: whether the written word is a plural;
 *   verified  whether the lexicon knows the base form; false when only the regular ending was taken off.
 * With no slot, a word gets kind and number only: a base form depends on what the word is used as.
 */
export function wordDetail(word, slot) {
  const detail = {word}
  const grammar = grammarWord(word), number = numberOf(word)
  if (grammar) detail.kind = grammar.kind
  if (number) detail.number = number
  if (VERB.has(slot)) {
    const {lemma, form, verified} = verbBase(word)
    Object.assign(detail, {base: lemma, form, verified})
  } else if (NOUN.has(slot) && !grammar && !number) {
    const {lemma, plural, verified} = nounBase(word)
    Object.assign(detail, {base: lemma, plural, verified})
  }
  return detail
}

/**
 * The detail of every word of a circuit, in the order of the circuit: [{wire, key, slot, at, ...wordDetail}].
 * `slot` is the place of the slot in the wire's list of slots, `at` the place of the word in a value of several
 * words. The circuit is given as text or as parseCircuit gives it; it is read and returned to nobody.
 */
export function detailOf(circuit) {
  const wires = typeof circuit === 'string' ? parseCircuit(circuit) : circuit
  const out = []
  for (const wire of wires) wire.slots.forEach(([key, raw], slot) => {
    if (typeof raw !== 'string' || raw[0] !== '"') return
    JSON.parse(raw).split(/\s+/u).filter(Boolean).forEach((word, at) => out.push({wire: wire.id, key, slot, at, ...wordDetail(word, key)}))
  })
  return out
}
