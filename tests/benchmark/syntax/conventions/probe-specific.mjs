import {slot, ref, form} from './representations.mjs'
import {lower} from './probe-features.mjs'

const months = /^(?:january|february|march|april|may|june|july|august|september|october|november|december)$/u
const days = /^(?:[1-9]|[12]\d|3[01])(?:st|nd|rd|th)?$/u
const desire = new Set([
  'want',
  'wants',
  'wanted',
  'need',
  'needs',
  'needed',
  'ask',
  'asked',
  'asks',
  'tell',
  'tells',
  'told'
])
const pronoun = new Set('you me him her them us it'.split(' '))
const greetings = new Set(['hi', 'hello', 'hey'])
const single = (w, i) =>
  w.type === 'syntax.nominal' && w.slots.length === 1 && w.slots[0].span?.[0] === i && w.slots[0].span[1] === i
export const placeNames = new Set(
  (
    'san francisco|san jose|san diego|san antonio|los angeles|las vegas|new york|new jersey|new orleans|' +
    'rhode island|north carolina|south carolina|north dakota|south dakota|new hampshire|new mexico|west virginia|hong kong|' +
    'palo alto|santa clara|santa cruz|santa monica|kansas city|fort worth|el paso'
  ).split('|')
)
export const specificNames = {
  date: 'Isolated calendar month and day, flat or with a private unmarked tie',
  city: 'Two-word place name, excluding ordinary noun homographs',
  named: 'Explicitly quoted or named two-word capitalized nominal',
  room: 'Named meeting room in a booking command',
  greeting: 'Detached assistant vocative on the greeting clause',
  fullGreeting: 'Comma-delimited greeting to assistant before a finite clause',
  control: 'Want/need/ask/tell + object pronoun + to-infinitive',
  outer: 'Outer complement in want/need/ask/tell + pronoun + to-infinitive',
  infinitive: 'Attachment flag on to after want/need with no intervening object'
}
export function specifics(text, g, emit) {
  const {words, tokens, byId, incoming} = g
  const ws = words.map((w) => lower(w.text))
  const firstVerb = tokens.find((t) => t.key === 'verb')?.wire
  for (let i = 1; i < ws.length; i++) {
    const a = tokens[i - 1],
      b = tokens[i],
      x = ws[i],
      p = ws[i - 1],
      y = ws[i + 1]
    if (text.slice(words[i - 1].end, words[i].start).trim()) continue
    const end = text.slice(words[i].end, words[i + 1]?.start)
    const put = (n, value) => emit(specificNames[n], i, value)
    if (
      i === 1 &&
      x === 'assistant' &&
      greetings.has(p) &&
      !text.slice(0, words[0].start).trim() &&
      a.key === 'discourse' &&
      (!y || /^\s*[,!.?:;—–-]/u.test(end))
    ) {
      if (a.wire === b.wire && ['discourse', 'modifier'].includes(b.key)) put('greeting', b.key)
      if (
        y &&
        /^\s*,\s*$/u.test(end) &&
        firstVerb &&
        ['imperative', 'interrogative', 'declarative'].includes(form(firstVerb))
      ) {
        // Report every form; only a private greeting fragment may be folded.
        const position = a.wire === firstVerb ? 'first verb' : form(a.wire) === 'fragment' ? 'fragment' : 'other verb'
        put('fullGreeting', position + ' / ' + (a.wire === b.wire ? b.key : b.wire.type.slice(7) + '.' + b.key))
      }
    }
    const same = a.wire === b.wire
    const enclosed =
      same && a.wire.type === 'syntax.nominal' && a.wire.slots.every((s) => s.span && s.span[0] >= i - 1 && s.span[1] <= i)
    const layout = a.s === b.s ? 'one head span' : a.key + ' + ' + b.key
    if (months.test(p) && days.test(x)) {
      if (enclosed) put('date', layout)
      else if (single(a.wire, i - 1) && single(b.wire, i)) {
        const edges = incoming.get(b.wire.id)
        if (
          edges.length === 1 &&
          edges[0].s.key === 'to' &&
          ref(edges[0].wire, 'from') === a.wire.id &&
          edges[0].wire.slots.length === 2 &&
          !incoming.get(edges[0].wire.id).length
        )
          put('date', 'private unmarked tie')
      }
    }
    if (enclosed) {
      if (placeNames.has(p + ' ' + x)) put('city', layout)
      if (/^\p{Lu}\p{L}+$/u.test(words[i - 1].text) && /^\p{Lu}\p{L}+$/u.test(words[i].text)) {
        const opening = text.slice(words[i - 2]?.end ?? 0, words[i - 1].start)
        if (
          (/["“]\s*$/u.test(opening) && /^\s*["”]/u.test(end)) ||
          (['called', 'named', 'titled'].includes(ws[i - 2]) && !opening.trim())
        )
          put('named', layout)
        if (
          x === 'room' &&
          ['book', 'reserve'].includes(ws[i - 2]) &&
          y === 'for' &&
          !opening.trim() &&
          !end.trim() &&
          tokens[i - 2].key === 'verb' &&
          tokens[i - 2].wire.slots.some((s) => s.key === 'complement' && s.ref === b.wire.id)
        )
          put('room', layout)
      }
    }
    if (x !== 'to' || b.key !== 'marker' || b.s.span[1] !== i || tokens[i + 1]?.key !== 'verb' || end.trim()) continue
    const inner = tokens[i + 1].wire,
      outer = byId.get(ref(b.wire, 'from'))
    if (!outer || ref(b.wire, 'to') !== inner.id || form(inner) !== 'nonfinite') continue
    if (desire.has(p) && !/^(ask|tell|told)/u.test(p) && a.key === 'verb' && a.wire === outer)
      put('infinitive', slot(b.wire, 'attachment')?.value ?? 'absent')
    if (
      i < 2 ||
      !desire.has(ws[i - 2]) ||
      tokens[i - 2].wire !== outer ||
      tokens[i - 2].key !== 'verb' ||
      !pronoun.has(p) ||
      !single(a.wire, i - 1) ||
      text.slice(words[i - 2].end, words[i - 1].start).trim()
    )
      continue
    const object = outer.slots.some((s) => s.key === 'complement' && s.ref === a.wire.id)
    const subject = ref(inner, 'subject')
    if (object) put('control', subject === a.wire.id ? 'same pronoun' : subject ? 'another subject' : 'open')
    if (subject === a.wire.id) put('outer', object ? 'same pronoun' : 'open')
  }
}
