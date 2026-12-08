// The words of the semantic-goal layer (docs/semantic-goal/form.md, "What grammar becomes").
//   1. The table of English grammar (function) words: what each word may become in a goal circuit. The checker
//      (lib/semantic-goal.mjs) uses it to see that every grammar word was accounted for; the rules baseline
//      (strategies/goal-rules) uses the same lists to remove grammar.
//   2. Base forms. Verbs: the lemma list of lexicon/en.valency (WordNet 3.1 verb frames) and regular endings.
//      Other words: regular endings, checked against the lemma list of lexicon/en.valency/pos.sop when it knows the word.
//      Irregular forms and number words: lexicon/en.forms (copied from sop-knowledge-worlds). A form that none of these
//      explains is taken by the plain regular ending and marked unverified, so that a measure can count it.
// Only function words, auxiliaries and number words are named here: no noun, adjective or particular thing.
import {readLexicon} from './lexicon.mjs'

const set = text => new Set(text.split(/\s+/u).filter(Boolean))

// The tables are those of the installed lexicon (lib/lexicon.mjs: SOP_NLU_LOCAL_DATA/lexicon, a copy of
// webmeet-dataset/lexicon); below, lexicon/<file> names a file of it.
// ---- 1. The tables (lexicon/en.goal/*.sop), read by one generic reader: [{id, type, attrs: {key: [value]}}]
/** Read the wires of a table file: values unquoted, every key a list. */
export function readTable(source) {
  const rows = []
  for (const line of source.split('\n')) {
    const head = /^@(\S+)\s+(\S+)/u.exec(line)
    if (!head) continue
    const attrs = {}
    for (const m of line.slice(head[0].length).matchAll(/\s([a-z_.]+)=("(?:[^"\\]|\\.)*"|\S+)/gu)) {
      (attrs[m[1]] ??= []).push(m[2].startsWith('"') ? JSON.parse(m[2]) : m[2])
    }
    rows.push({id: head[1], type: head[2], attrs})
  }
  return rows
}
const table = name => readTable(readLexicon('en.goal', name + '.sop'))
const one = (row, key) => row.attrs[key]?.[0]
const byWord = rows => rows.reduce((map, row) => (map.get(one(row, 'word')) ?? map.set(one(row, 'word'), []).get(one(row, 'word'))).push(row) && map, new Map())

/** The tables. Each row: {id, type, attrs}; one(row, key) gives the first value of a key. */
export const tables = {
  words: byWord(table('words')), classes: new Map(table('classes').map(row => [one(row, 'name'), row])),
  auxiliaries: new Map(table('auxiliaries').map(row => [one(row, 'word'), row])), linking: byWord(table('linking')),
  sequences: table('sequences').map(row => ({...row, words: one(row, 'words').split(' ')})),
  verbs: new Map(table('verbs').map(row => [one(row, 'lemma'), row])), wrappers: table('wrappers'),
  ...Object.fromEntries(['mood', 'kind', 'thing', 'hint'].map(type => [type + 's', table('decisions').filter(row => row.type === 'en.goal.' + type)]))
}
export {one}

/** The rows of words.sop for a word (lower case), or []. */
export const wordRows = word => tables.words.get(word.toLowerCase()) ?? []
/** Whether a word has a row of the given class (and, optionally, the given key=value). */
export const isClass = (word, cls, key, value) => wordRows(word).some(row => one(row, 'class') === cls && (!key || one(row, key) === value))
/** The first row of a word in a class, or undefined. */
export const rowOf = (word, cls) => wordRows(word).find(row => one(row, 'class') === cls)

/**
 * What a grammar word may become in the goals of its text (lexicon/en.goal/classes.sop): {kind, outcomes} or null for a
 * content word. A word whose row (in words.sop, auxiliaries.sop or linking.sop) lists outcome= has those outcomes
 * instead of its class's. A linking word may become its sure roles or the roles it may have, with its relation or polarity.
 */
export function grammarWord(word) {
  const w = word.toLowerCase()
  const rows = wordRows(w)
  const link = tables.linking.get(w)
  if (!rows.length && !link) return null
  const outcomes = new Set()
  for (const row of rows) {
    const own = [...(row.attrs.outcome ?? []), ...(tables.auxiliaries.get(w)?.attrs.outcome ?? [])]
    const cls = one(row, 'class')
    for (const outcome of own.length ? own : tables.classes.get(cls)?.attrs.outcome ?? ['nothing']) outcomes.add(outcome === 'key:word' ? 'key:' + w : outcome)
  }
  if (link) {
    // No linking word is a key (form.md, settled case 23): it becomes one of its roles, maybe with a relation or a
    // polarity on the thing.
    for (const row of link) {
      for (const role of [...(row.attrs.sure ?? []), ...(row.attrs.role ?? []), ...(row.attrs.may ?? [])]) outcomes.add('key:' + role)
      for (const relation of row.attrs.relation ?? []) outcomes.add('value:relation=' + relation)
      for (const polarity of row.attrs.polarity ?? []) outcomes.add('value:polarity=' + polarity)
    }
    if (w === 'to') outcomes.add('nothing')
  }
  return {kind: rows.length ? one(rows[0], 'class') : 'linking', outcomes: [...outcomes]}
}

/** Words that must not stand as a value (the "no vague word" check): pronouns, articles, auxiliaries, question words,
 * demonstratives. */
export function vagueWord(word) {
  const w = word.toLowerCase()
  return wordRows(w).some(row => ['article', 'pronoun', 'question', 'demonstrative'].includes(one(row, 'class')) ||
    one(row, 'class') === 'auxiliary' && ['be', 'modal'].includes(one(tables.auxiliaries.get(w) ?? {attrs: {}}, 'chain')))
}

/** The runs of sequences.sop found in a list of lower-case words: [{row, at}]. */
export function sequencesIn(words) {
  const found = []
  for (const row of tables.sequences) for (let i = 0; i + row.words.length <= words.length; i++) {
    if (row.words.every((w, k) => words[i + k] === w)) found.push({row, at: i})
  }
  return found
}

// ---- 2. Base forms
const valency = name => readLexicon('en.valency', name)
const VERBS = new Set(), FRAMES = new Map()
for (const file of ['verbs.sop', 'additions.sop']) for (const line of valency(file).split('\n')) {
  const lemma = /lemma="([^"]+)"/u.exec(line)?.[1]
  if (!lemma) continue
  VERBS.add(lemma)
  const frames = FRAMES.get(lemma) ?? FRAMES.set(lemma, new Set()).get(lemma)
  for (const m of line.matchAll(/\bframe=([a-z_]+)/gu)) frames.add(m[1])
}
const POS = new Map()
for (const line of valency('pos.sop').split('\n')) {
  const lemma = /lemma="([^"]+)"/u.exec(line)?.[1]
  if (!lemma) continue
  const counts = {}
  for (const m of line.matchAll(/\b(noun|verb|adjective|adverb)=(\d+)/gu)) counts[m[1]] = Number(m[2])
  POS.set(lemma, counts)
}
const forms = readLexicon('en.forms', 'forms.sop')
const IRREGULAR = new Map(), NUMBER = new Map()
for (const line of forms.split('\n')) {
  const attr = key => new RegExp(`\\s${key}=("[^"]*"|\\S+)`, 'u').exec(line)?.[1]
  if (line.includes(' en.forms.irregular ')) {
    const form = JSON.parse(attr('form')), entry = {lemma: JSON.parse(attr('lemma')), num: attr('num'), vform: attr('vform'), degree: attr('degree')}
    ;(IRREGULAR.get(form) ?? IRREGULAR.set(form, []).get(form)).push(entry)
  } else if (line.includes(' en.forms.number ')) {
    const text = JSON.parse(attr('text'))
    if (!NUMBER.has(text)) NUMBER.set(text, {value: Number(attr('value')), kind: attr('kind')})
  }
}
export const isVerbLemma = word => VERBS.has(word)
/** The frames of a verb lemma in lexicon/en.valency (WordNet 3.1 frame families, senses merged), or an empty set. */
export const framesOf = word => FRAMES.get(word) ?? new Set()
export const knownLemma = word => VERBS.has(word) || POS.has(word)
export const usageOf = word => POS.get(word) ?? {}

/** A number word or numeral: {value, kind} (kind cardinal, ordinal, times, multiple, group, fraction, numeral) or null. */
export function numberOf(word) {
  const w = word.toLowerCase().replace(/,/gu, '')
  if (/^\d+$/u.test(w)) return {value: Number(w), kind: 'numeral'}
  if (/^\d+(?:st|nd|rd|th)$/u.test(w)) return {value: Number(w.replace(/\D/gu, '')), kind: 'ordinal'}
  return NUMBER.get(w) ?? null
}

const undouble = stem => /([b-df-hj-np-tv-z])\1$/u.test(stem) ? stem.slice(0, -1) : null
const first = (candidates, known) => candidates.find(c => c && known(c))
// A stem that ends in consonant, one vowel, consonant would double its consonant before -ed/-ing ("rat" -> "ratted"),
// so "rated" is "rate" + "d" before it is "rat" + "ed"; other stems try the bare stem first.
const silentE = s => /(?:^|[^aeiou])[aeiou][b-df-hj-np-tvz]$/u.test(s) ? [s + 'e', s] : [s, s + 'e']

/** The base form of a verb form: {lemma, form: base|third|past|participle|ing, irregular, verified}. */
export function verbBase(word) {
  const w = word.toLowerCase()
  const irregular = (IRREGULAR.get(w) ?? []).filter(e => e.vform)
  if (irregular.length && !VERBS.has(w)) {
    const e = irregular.find(x => x.vform === 'past') ?? irregular[0]
    const forms = new Set(irregular.map(x => x.vform))
    return {lemma: e.lemma, form: forms.has('past_participle') && !forms.has('past') ? 'participle' : forms.has('past') && forms.has('past_participle') ? 'past-or-participle' : e.vform === 'ing' ? 'ing' : e.vform === 'third' ? 'third' : 'past', irregular: true, verified: true}
  }
  if (VERBS.has(w)) {
    if (irregular.some(x => x.vform === 'past')) return {lemma: irregular[0].lemma, form: 'past-or-participle', irregular: true, verified: true}
    return {lemma: w, form: 'base', irregular: false, verified: true}
  }
  let m
  if ((m = /^(.+)ing$/u.exec(w))) {
    const s = m[1], lemma = first([...silentE(s), undouble(s), s.endsWith('y') ? s.slice(0, -1) + 'ie' : null], c => VERBS.has(c))
    return {lemma: lemma ?? s, form: 'ing', irregular: false, verified: !!lemma}
  }
  if ((m = /^(.+)ed$/u.exec(w))) {
    const s = m[1], lemma = first([s.endsWith('i') ? s.slice(0, -1) + 'y' : null, ...silentE(s), undouble(s)], c => VERBS.has(c))
    return {lemma: lemma ?? (s.endsWith('i') ? s.slice(0, -1) + 'y' : s), form: 'past-or-participle', irregular: false, verified: !!lemma}
  }
  if ((m = /^(.+?)(ies|es|s)$/u.exec(w)) && !/ss$/u.test(w)) {
    const lemma = first([m[2] === 'ies' ? m[1] + 'y' : null, m[2] === 'es' ? m[1] : null, m[2] === 'es' ? m[1] + 'e' : null, m[2] === 's' ? m[1] : null, w.slice(0, -1)], c => VERBS.has(c))
    return {lemma: lemma ?? w.slice(0, -1), form: 'third', irregular: false, verified: !!lemma}
  }
  return {lemma: w, form: 'base', irregular: false, verified: false}
}

/** The singular of a noun: {lemma, plural, verified}. A capitalised word other than at the start is kept as written. */
export function nounBase(word) {
  const w = word.toLowerCase()
  const irregular = (IRREGULAR.get(w) ?? []).find(e => e.num === 'pl')
  if (irregular) return {lemma: irregular.lemma, plural: true, verified: true}
  // A compound whose last part is an irregular plural ("gentlemen", "grandchildren", "firemen"): the first part is a
  // known word of three letters or more ("abdomen", "specimen" are not compounds: "abdo", "speci" are no words). Only
  // a plural not ending in s ("parties" is "party", not "par" + "ties").
  for (let i = 3; i <= w.length - 3; i++) {
    const tail = !/s$/u.test(w) && (IRREGULAR.get(w.slice(i)) ?? []).find(e => e.num === 'pl')
    if (tail && (VERBS.has(w.slice(0, i)) || POS.has(w.slice(0, i)))) return {lemma: w.slice(0, i) + tail.lemma, plural: true, verified: true}
  }
  if (!/s$/u.test(w) || /(?:ss|us|is)$/u.test(w) && knownLemma(w)) return {lemma: w, plural: false, verified: knownLemma(w)}
  const noun = c => (POS.get(c)?.noun ?? 0) > 0 || VERBS.has(c) && !POS.has(c)
  const candidates = [/ies$/u.test(w) ? w.slice(0, -3) + 'y' : null, /ves$/u.test(w) ? w.slice(0, -3) + 'f' : null,
    /ves$/u.test(w) ? w.slice(0, -3) + 'fe' : null, /(?:ches|shes|xes|ses|zes|oes)$/u.test(w) ? w.slice(0, -2) : null, w.slice(0, -1)]
  const lemma = first(candidates, noun)
  if (lemma) return {lemma, plural: true, verified: true}
  if (knownLemma(w)) return {lemma: w, plural: false, verified: true}
  if (/(?:ss|us|is)$/u.test(w)) return {lemma: w, plural: false, verified: false}
  return {lemma: /(?:ches|shes|xes|sses|zes)$/u.test(w) ? w.slice(0, -2) : /ies$/u.test(w) ? w.slice(0, -3) + 'y' : w.slice(0, -1), plural: true, verified: false}
}

/** A describing word in a higher or lower degree: {lemma, degree: most|more} or null ("cheapest" -> cheap, most). */
export function degreeOf(word) {
  const w = word.toLowerCase()
  const irregular = (IRREGULAR.get(w) ?? []).find(e => e.degree === 'superlative' || e.degree === 'comparative')
  if (irregular) return {lemma: irregular.lemma, degree: irregular.degree === 'superlative' ? 'most' : 'more'}
  if ((POS.get(w)?.noun ?? 0) > 0 || VERBS.has(w)) return null
  const adjective = c => (POS.get(c)?.adjective ?? 0) > 0
  let m
  if ((m = /^(.+?)(iest|est)$/u.exec(w))) {
    const s = m[1], lemma = first([m[2] === 'iest' ? s + 'y' : null, s, s + 'e', undouble(s)], adjective)
    if (lemma) return {lemma, degree: 'most'}
  }
  if ((m = /^(.+?)(ier|er)$/u.exec(w))) {
    const s = m[1], lemma = first([m[2] === 'ier' ? s + 'y' : null, s, s + 'e', undouble(s)], adjective)
    if (lemma) return {lemma, degree: 'more'}
  }
  return null
}

/** Every base form a word could have, generously (the checker's "nothing invented" and "content words" checks). */
export function baseForms(word) {
  const w = word.toLowerCase(), out = new Set([word, w])
  out.add(verbBase(w).lemma); out.add(nounBase(w).lemma)
  const degree = degreeOf(w)
  if (degree) out.add(degree.lemma)
  for (const e of IRREGULAR.get(w) ?? []) out.add(e.lemma)
  const strip = [[/ing$/u, ''], [/ing$/u, 'e'], [/ed$/u, ''], [/ed$/u, 'e'], [/d$/u, ''], [/ied$/u, 'y'], [/ies$/u, 'y'], [/es$/u, ''],
    [/s$/u, ''], [/est$/u, ''], [/est$/u, 'e'], [/er$/u, ''], [/iest$/u, 'y'], [/ier$/u, 'y'], [/ves$/u, 'f'], [/ves$/u, 'fe']]
  for (const [pattern, add] of strip) if (pattern.test(w)) {
    const stem = w.replace(pattern, add)
    out.add(stem)
    const single = undouble(stem)
    if (single) out.add(single)
  }
  const number = numberOf(w)
  if (number) out.add(String(number.value))
  return out
}
