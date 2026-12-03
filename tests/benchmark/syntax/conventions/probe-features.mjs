// Features use a word index for identity across readings. A graph-conditioned feature
// is compared only if the same construction is present on both sides.
import {form, ref, slot} from './representations.mjs'

const closed = new Set(
  (
    'a an the this that these those some any all both either neither each every what which whose who whom whoever whatever ' +
    'i me my mine myself we us our ours ourselves you your yours yourself he him his she her hers it its they them their theirs there here ' +
    'on at by before after of off over under from to in into out through with without for about around across between as than ' +
    'and or nor but then so if because since while whether when where how why until once though ' +
    "is am are was were be been being do did does have has had can could would should will shall may might must not no n't 's 'll 'd 'm 've 're " +
    'up down back away now just also too very more most less only please yes okay ok hey hi hello thanks well'
  ).split(' ')
)
const months = new Set('january february march april may june july august september october november december'.split(' '))
const days = new Set('monday tuesday wednesday thursday friday saturday sunday'.split(' '))
const greetings = new Set(['hey', 'hi', 'hello'])
const alnum = /^[\p{Lu}][\p{L}]+$/u
const dayNumber = /^(?:[1-9]|[12]\d|3[01])(?:st|nd|rd|th)?$/u
const locations = new Set(
  (
    'san francisco|san jose|san diego|san antonio|los angeles|las vegas|new york|new jersey|new orleans|' +
    'rhode island|north carolina|south carolina|north dakota|south dakota|new hampshire|new mexico|west virginia|hong kong|' +
    'palo alto|mountain view|santa clara|santa cruz|santa monica|long beach|kansas city|salt lake|fort worth|el paso'
  ).split('|')
)
const kind = (w) => w.type.slice(7)
const role = (t) => kind(t.wire) + '.' + t.key
export const lower = (s) => s.toLowerCase().replaceAll('’', "'")
export const abstract = (word, token) => (closed.has(lower(word)) ? lower(word) : '<' + role(token) + '>')
const isNumber = (w) => /^\d+$/u.test(w)
function shape(w) {
  if (!w) return 'start'
  const x = lower(w)
  if (months.has(x)) return 'month'
  if (days.has(x)) return 'weekday'
  if (isNumber(w)) return 'number'
  if (closed.has(x)) return x
  if (alnum.test(w)) return 'capitalized word'
  return 'content word'
}
function nominalPair(a, b) {
  if (a.wire !== b.wire) return role(a) + ' / ' + role(b) + ' on separate wires'
  if (a.s === b.s) return 'one ' + role(a) + ' span'
  return a.key + ' + ' + b.key + ' on one ' + kind(a.wire)
}
const flatSpans = (w) => w.slots.filter((s) => s.span).flatMap((s) => [s.span[0], s.span[1]])
export function features(text, g, emit) {
  const {words, tokens, wires, byId} = g
  const lastOf = new Map(wires.map((w) => [w, Math.max(-1, ...flatSpans(w))]))
  const firstOf = new Map(wires.map((w) => [w, Math.min(Infinity, ...flatSpans(w))]))
  const occupied = (w, i, j) => firstOf.get(w) === i && lastOf.get(w) === j
  const nearest = new Map()
  let previousVerb
  for (let i = 0; i < words.length; i++) {
    const word = words[i].text,
      x = lower(word),
      t = tokens[i],
      w = t.wire
    const prev = words[i - 1],
      p = prev && lower(prev.text),
      next = words[i + 1]
    const gap = prev ? text.slice(prev.end, words[i].start) : ''
    const following = next ? text.slice(words[i].end, next.start) : text.slice(words[i].end)
    const start = !i || /[.!?]/u.test(gap)
    const left = start ? 'sentence start' : shape(prev.text)
    const key = (name, value) => emit(name, i, value)
    const pair = () => nominalPair(tokens[i - 1], t)
    if (closed.has(x)) key('Word role | ' + x, role(t))
    else key('Content role | ' + left + ' + ' + shape(word), role(t))
    if (i && !gap.trim()) {
      if (months.has(p) && dayNumber.test(x)) {
        key('Month + numeric day', pair())
        if (w === tokens[i - 1].wire && kind(w) === 'nominal' && occupied(w, i - 1, i))
          key('Two-word month/day nominal', pair())
      }
      if (alnum.test(prev.text) && alnum.test(word) && !closed.has(p) && !closed.has(x)) {
        key('Adjacent capitalized content words', pair())
        if (w === tokens[i - 1].wire && kind(w) === 'nominal' && occupied(w, i - 1, i))
          key('Two-word capitalized nominal', pair())
      }
      if (locations.has(p + ' ' + x) && w === tokens[i - 1].wire && kind(w) === 'nominal' && occupied(w, i - 1, i))
        key('Two-word geographical name in one nominal', pair())
      if (isNumber(word) && !closed.has(p) && !isNumber(prev.text))
        key('Content word + identifying or counting numeral', pair())
      if (x === 'assistant' && i === 1 && greetings.has(p) && (!next || /^[\s,!.?:;-]/u.test(following))) {
        key('Opening greeting + assistant', pair())
        if (
          (!next || /[,!.?:;—–-]/u.test(following)) &&
          !/["“”]/u.test(text.slice(0, words[i].end)) &&
          t.wire === tokens[0].wire &&
          tokens[0].key === 'discourse' &&
          ['discourse', 'modifier'].includes(t.key)
        )
          key('Detached greeting + assistant on the greeting clause', role(t))
      }
      if (x === 'you' && p === 'thank') key('Thank + you', pair())
    }
    if (t.key === 'marker' && i === t.s.span[0]) {
      const marker = words
        .slice(i, t.s.span[1] + 1)
        .map((w) => lower(w.text))
        .join(' ')
      const label = marker.split(' ').every((v) => closed.has(v)) ? marker : '<lexical marker>'
      for (const edge of ['from', 'to']) {
        const target = byId.get(ref(w, edge))
        let endpoint = target ? kind(target) : 'open'
        if (target && firstOf.get(target) < i && ['nominal', 'clause'].includes(endpoint))
          endpoint += nearest.get(endpoint) === target ? ' (nearest preceding)' : ' (earlier)'
        key('Marked relation ' + edge + ' | ' + label, endpoint)
      }
      key('Attachment flag | ' + label, slot(w, 'attachment')?.value ?? 'absent')
    }
    if (t.key === 'conjunction' && i === t.s.span[0]) {
      const conjuncts = w.slots.filter((s) => s.key === 'conjunct').map((s) => kind(byId.get(s.ref)))
      key('Conjunct kinds | ' + (closed.has(x) ? x : '<conjunction>'), conjuncts.join(' + '))
    }
    if (t.key === 'verb' && i === t.s.span[0]) {
      const frame = ' | ' + left + ' + verb'
      key('Clause form' + frame, form(w))
      key('Verb subject' + frame, kindOrOpen(byId.get(ref(w, 'subject'))))
      if (previousVerb) {
        const [at, prior] = previousVerb
        const boundary = /[.!?]/u.test(text.slice(words[at].end, words[i].start))
        const entry = 'Consecutive predicates | ' + (boundary ? 'across sentence punctuation' : 'within sentence')
        const links = []
        for (const wire of wires) {
          if (
            kind(wire) === 'relation' &&
            [
              [prior, w],
              [w, prior]
            ].some(([a, b]) => ref(wire, 'from') === a.id && ref(wire, 'to') === b.id)
          )
            links.push(
              (slot(wire, 'marker') ? 'marked' : 'unmarked') + (ref(wire, 'from') === prior.id ? ' forward' : ' backward')
            )
          if (
            kind(wire) === 'coordination' &&
            [prior, w].every((v) => wire.slots.some((s) => s.key === 'conjunct' && s.ref === v.id))
          )
            links.push('coordinated')
        }
        key(entry, links.sort().join(' + ') || 'no direct tie')
      }
      previousVerb = [i, w]
    }
    if (t.key === 'head' && i === t.s.span[0]) {
      // Marked relation endpoints have their own probes. Include them as a single
      // category here so changes between an argument and a PP are observable.
      const links = g.incoming
        .get(w.id)
        .map(({wire, s}) =>
          s.key === 'to' || s.key === 'from' ? (slot(wire, 'marker') ? 'marked ' : 'unmarked ') + s.key : s.key
        )
      key('Nominal links | ' + shape(word), [...new Set(links)].sort().join(' + ') || 'none')
    }
    nearest.set(kind(w), w)
  }
}
const kindOrOpen = (w) => (w ? kind(w) : 'open')
