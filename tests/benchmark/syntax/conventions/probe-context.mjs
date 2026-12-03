// Resolve recurrent broad differences into frames in which the text gives more
// evidence about whether the competing circuits express the same construction.
import {slot, form, ref} from './representations.mjs'
import {abstract, lower} from './probe-features.mjs'

const greetings = new Set(['hi', 'hey', 'hello'])
const acknowledgment = new Set([
  'yes',
  'yeah',
  'yep',
  'no',
  'nope',
  'ok',
  'okay',
  'sure',
  'right',
  'great',
  'thanks',
  'well',
  'oh'
])
const identifier = new Set([
  'block',
  'box',
  'gate',
  'room',
  'slide',
  'page',
  'figure',
  'node',
  'step',
  'line',
  'column',
  'layer',
  'desk',
  'table',
  'group',
  'section'
])
const month = /^(january|february|march|april|may|june|july|august|september|october|november|december)$/u
const day = /^(?:[1-9]|[12]\d|3[01])(?:st|nd|rd|th)?$/u
const ordinal = /(?:st|nd|rd|th)$/u
const type = (t) => t.wire.type.slice(7) + '.' + t.key
const preps = new Set(['in', 'from', 'to', 'near', 'around', 'at', 'via', 'within', 'towards', 'toward', 'outside'])
const proper = (w) => /^\p{Lu}[\p{L}]+$/u.test(w)
const bareNominal = (g, i, j) => {
  const w = g.tokens[i].wire
  return (
    w.type === 'syntax.nominal' && g.tokens[j].wire === w && w.slots.every((s) => s.span && s.span[0] >= i && s.span[1] <= j)
  )
}
function dateOrName(a, b) {
  if (a.wire !== b.wire) return 'separate wires'
  return a.s === b.s ? 'one ' + type(a) + ' span' : a.key + ' + ' + b.key + ' on one ' + a.wire.type.slice(7)
}
export function contexts(text, g, emit) {
  const {words, tokens} = g
  const lowerWords = words.map((w) => lower(w.text))
  for (let i = 0; i < words.length; i++) {
    const t = tokens[i],
      a = tokens[i - 1],
      b = tokens[i + 1],
      x = lowerWords[i],
      p = lowerWords[i - 1]
    const prev = words[i - 1],
      next = words[i + 1]
    const gap = prev ? text.slice(prev.end, words[i].start) : text.slice(0, words[i].start)
    const after = text.slice(words[i].end, next?.start)
    const put = (name, value) => emit(name, i, value)
    if (t.key === 'discourse') {
      const position = !i ? 'opening' : !next ? 'final' : 'internal'
      const v = slot(t.wire, 'verb')
      const owner = v ? (v.span[0] > i ? 'following verb' : 'preceding verb') : 'fragment'
      put('Discourse owner | ' + position, owner)
      if (!i && next && /[.!?,;]/u.test(after) && (greetings.has(x) || acknowledgment.has(x)))
        put(
          'Detached opening listener word | ' + (/[.!?]/u.test(after) ? 'sentence punctuation' : 'comma or semicolon'),
          owner
        )
    }
    if (t.key === 'head') {
      for (const key of ['subject', 'complement']) {
        const parents = g.incoming.get(t.wire.id).filter((e) => e.s.key === key)
        if (!parents.length) continue
        const parentKinds = parents.map(({wire}) => form(wire)).sort()
        put('Nominal ' + key + ' | governing clause form', parentKinds.join(' + '))
      }
    }
    if (
      i === 1 &&
      greetings.has(p) &&
      x === 'assistant' &&
      next &&
      !gap.trim() &&
      !text.slice(0, words[0].start).trim() &&
      /^\s*,\s*$/u.test(after)
    ) {
      const v = slot(t.wire, 'verb'),
        firstVerb = tokens.find((z) => z.key === 'verb')
      const owner =
        t.wire === a.wire ? (v ? (t.wire === firstVerb?.wire ? 'first verb' : 'other verb') : 'fragment') : 'separate wire'
      put('Comma-delimited opening greeting to assistant', type(a) + ' + ' + type(t) + ' / ' + owner)
    }
    if (!a || gap.trim()) continue
    if (
      identifier.has(p) &&
      /^\d+$/u.test(x) &&
      !/^\s*[-/]/u.test(after) &&
      a.wire.type === 'syntax.nominal' &&
      t.wire.type === 'syntax.nominal'
    ) {
      let result
      if (a.wire === t.wire) {
        if (a.key === 'head' && t.key === 'dependent') result = 'identifier dependent'
        if (a.s === t.s && a.key === 'head') result = 'one head span'
        if (a.key === 'dependent' && t.key === 'head') result = 'number head'
      } else if (a.key === 'head' && t.key === 'head' && t.wire.slots.length === 1) {
        const parents = g.incoming.get(t.wire.id)
        if (
          parents.length === 1 &&
          parents[0].s.key === 'to' &&
          ref(parents[0].wire, 'from') === a.wire.id &&
          parents[0].wire.slots.length === 2 &&
          !g.incoming.get(parents[0].wire.id).length
        )
          result = 'identifier on unmarked tie'
      }
      if (result) put('Object noun + numeric identifier', result)
    }
    if (month.test(p) && day.test(x) && bareNominal(g, i - 1, i))
      put('Two-word date | ' + (ordinal.test(x) ? 'ordinal' : 'cardinal') + ' day', dateOrName(a, t))
    if (proper(prev.text) && proper(words[i].text) && bareNominal(g, i - 1, i)) {
      const pp = lowerWords[i - 2],
        quotes = /^\s*["“]/u.test(text.slice(words[i - 2]?.end ?? 0, prev.start)) && /^\s*["”]/u.test(after)
      if (quotes || ['called', 'named', 'titled'].includes(pp))
        put('Two-word capitalized name after naming cue or in quotation marks', dateOrName(a, t))
      if (preps.has(pp) && tokens[i - 2].key === 'marker' && ref(tokens[i - 2].wire, 'to') === t.wire.id)
        put('Two-word capitalized nominal after a place preposition', dateOrName(a, t))
    }
  }
}

const frequent = new Set(['on', 'in', 'to', 'for', 'at', 'with', 'by', 'from', 'of', 'about', 'after', 'before'])
export function grammaticalFrames(text, g, emit) {
  for (let i = 1; i < g.words.length; i++) {
    const a = g.tokens[i - 1],
      b = g.tokens[i],
      word = g.words[i].text,
      p = g.words[i - 1]
    if (text.slice(p.end, g.words[i].start).trim()) continue
    const x = lower(word),
      open = abstract(word, b).startsWith('<')
    // Keep the neighbouring word's grammatical class stable across readings.
    // The tested word is classified independently of its own gold placement.
    if (open) emit('Content word following ' + abstract(p.text, a), i, b.wire.type.slice(7) + '.' + b.key)
    if (b.key !== 'marker' || !frequent.has(x) || b.s.span[0] !== i || b.s.span[1] !== i || a.wire.type !== 'syntax.nominal')
      continue
    const parent = g.incoming.get(a.wire.id).filter((e) => e.s.key === 'complement')
    if (parent.length !== 1) continue
    const endpoint = g.byId.get(ref(b.wire, 'to'))
    if (endpoint?.type !== 'syntax.nominal') continue
    const from = ref(b.wire, 'from')
    const anchor = 'Object nominal + ' + x + ' + nominal'
    emit(
      anchor + ' | governor',
      i,
      from === a.wire.id ? 'object nominal' : from === parent[0].wire.id ? 'its clause' : 'other wire'
    )
    if (from === a.wire.id || from === parent[0].wire.id)
      emit(
        anchor + ' | flag at ' + (from === a.wire.id ? 'object' : 'clause'),
        i,
        slot(b.wire, 'attachment')?.value ?? 'absent'
      )
  }
}

// Isolate a punctuation-delimited salutation followed immediately by the
// subject, auxiliary, discourse word or verb of a finite clause.

const openingGreeting = 'Independent comma greeting immediately before its finite clause'
function greetingOwner(text, g) {
  const {words, tokens, incoming} = g
  const [first, second] = words
  if (
    !second ||
    !['hello', 'hey', 'hi'].includes(lower(first.text)) ||
    text.slice(0, first.start).trim() ||
    !/^\s*,\s*$/u.test(text.slice(first.end, second.start))
  )
    return
  const firstToken = tokens[0]
  if (firstToken.key !== 'discourse' || firstToken.s.span[1] !== 0) return
  const finite = tokens.find((t) => t.key === 'verb')?.wire
  if (!finite || !['imperative', 'interrogative', 'declarative'].includes(form(finite))) return
  const next = tokens[1].wire
  if (next !== finite && next.id !== ref(finite, 'subject')) return
  if (firstToken.wire === finite) return {form: 'on following clause', finite}
  const w = firstToken.wire
  if (form(w) === 'fragment' && w.slots.length === 2 && !incoming.get(w.id).length)
    return {form: 'separate discourse-only fragment', finite}
}
export function salutation(text, g, emit) {
  const site = greetingOwner(text, g)
  if (site) emit(openingGreeting, 0, site.form)
}
