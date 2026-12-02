export const slot = (wire, key) => wire.slots.find(s => s.key === key)
export const ref = (wire, key) => slot(wire, key)?.ref
export const form = wire => slot(wire, 'form')?.value
export function indexGraph({words, wires}) {
  const tokens = []
  for (const wire of wires)
    for (const s of wire.slots)
      if (s.span) {
        for (let i = s.span[0]; i <= s.span[1]; i++) tokens[i] = {wire, s, key: s.key}
      }
  const byId = new Map(wires.map(wire => [wire.id, wire]))
  const incoming = new Map(wires.map(wire => [wire.id, []]))
  for (const wire of wires) for (const s of wire.slots) if (s.ref) incoming.get(s.ref).push({wire, s})
  return {words, wires, tokens, byId, incoming}
}
const role = token => token.wire.type.slice(7) + '.' + token.key
const same = (a, b) => a.wire === b.wire
const incomingOf = (g, wire) => g.incoming.get(wire.id)
const endpoint = (a, b) => ref(a.wire, 'to') === b.wire.id
function pair(g, a, b) {
  if (same(a, b)) return a.s === b.s ? 'one ' + role(a) + ' span' : a.key + ' + ' + b.key + ' on one ' + a.wire.type.slice(7)
  const tied = incomingOf(g, b.wire).some(
    ({wire, s}) => s.key === 'to' && ref(wire, 'from') === a.wire.id && !slot(wire, 'marker')
  )
  return role(a) + ' + ' + role(b) + (tied ? ' (unmarked tie)' : ' (separate wires)')
}
// A copula alone in its message with a preceding nominal subject and a wh complement.
// Exclude fronted/embedded wh, free relatives, quoted words, and other written clauses.
export function directWh(g, i) {
  const {tokens: t, wires, words} = g,
    c = t[i].wire
  return (
    t[i].key === 'verb' &&
    wires.filter(w => w.type === 'syntax.clause').length === 1 &&
    words.slice(0, i).every(w => !/^(?:what|which|that|if|whether|when|where|who|whose|how|why|whatever)$/iu.test(w.text)) &&
    t.slice(0, i).some(a => a.wire.id === ref(c, 'subject')) &&
    c.slots.some(s => s.key === 'complement' && s.ref === t[i + 1].wire.id)
  )
}
export function representation(g, hit, text) {
  const {i, j, name} = hit,
    {tokens: t, wires} = g,
    a = t[i],
    b = t[j]
  switch (name) {
    case 'in-place wh after be':
      if (!directWh(g, i) || /["“”]/u.test(text)) return null
      return 'clause.' + form(a.wire)
    case 'later sentence opening with I + predicate': {
      if (a.key !== 'head' || !['auxiliary', 'verb'].includes(b.key) || ref(b.wire, 'subject') !== a.wire.id) return null
      let prev
      for (let k = i - 1; k >= 0; k--) {
        if (k < i - 1 && /[.!?]/u.test(text.slice(g.words[k].end, g.words[k + 1].start))) break
        if (t[k].key === 'verb' && ['imperative', 'interrogative', 'declarative'].includes(form(t[k].wire))) {
          prev = t[k].wire
          break
        }
      }
      if (!prev || prev === b.wire) return null
      const links = wires.filter(
        w =>
          (ref(w, 'from') === prev.id && ref(w, 'to') === b.wire.id) ||
          (ref(w, 'from') === b.wire.id && ref(w, 'to') === prev.id) ||
          (w.type === 'syntax.coordination' &&
            [prev, b.wire].every(c => w.slots.some(s => s.key === 'conjunct' && s.ref === c.id)))
      )
      if (!links.length) return 'no direct tie between the two finite clauses'
      return links
        .map(w =>
          w.type === 'syntax.coordination'
            ? 'coordination'
            : (slot(w, 'marker') ? 'marked' : 'unmarked') +
              ' relation ' +
              (ref(w, 'from') === prev.id ? 'forward' : 'backward')
        )
        .sort()
        .join(' + ')
    }
    case 'later sentence opening with and/then/so': {
      if (a.key !== 'conjunction') return role(a)
      const verbs = a.wire.slots.filter(s => s.key === 'conjunct').map(s => slot(g.byId.get(s.ref), 'verb')?.span[0])
      return verbs.some(v => v < i) && verbs.some(v => v > i)
        ? 'coordination crossing boundary with verbs on both sides'
        : 'coordination with other conjuncts'
    }
    case 'opening detached nominal': {
      if (a.wire.type !== 'syntax.nominal') return null
      const parents = incomingOf(g, a.wire)
      if (parents.length !== 1 || parents[0].s.key !== 'complement') return null
      const c = parents[0].wire
      if (form(c) !== 'fragment' || c.slots.length !== 2 || incomingOf(g, c).length) return null
      const next = t.findIndex(v => !same(a, v))
      if (
        next <= 0 ||
        !/[,!.?]/u.test(text.slice(g.words[next - 1].end, g.words[next].start)) ||
        !wires.some(w => w !== c && slot(w, 'verb'))
      )
        return null
      if (wires.indexOf(c) === wires.indexOf(a.wire) + 1) return 'fragment follows nominal'
      return wires.at(-1) === c ? 'fragment last' : 'fragment elsewhere'
    }
    case 'from number to number':
    case 'from opposite grades to grade + noun': {
      const to = t[i + 2],
        end = t[i + 3]
      if (a.key === 'marker' && to.key === 'marker' && endpoint(a, t[i + 1]) && endpoint(to, end)) {
        if (name === 'from opposite grades to grade + noun') return 'two marked ends; ' + pair(g, end, b)
        if (ref(a.wire, 'from') === ref(to.wire, 'from')) return 'two marked ends, shared start'
        return ref(to.wire, 'from') === t[i + 1].wire.id ? 'two marked ends, chained' : 'two marked ends, distinct starts'
      }
      return 'other endpoints: ' + [a, t[i + 1], to, end].map(role).join(' / ')
    }
    case 'bare clock + zone nominal':
    case 'bare hour + am/pm nominal':
      if (!same(a, b) || a.wire.type !== 'syntax.nominal' || a.wire.slots.some(s => s.span[0] < i || s.span[1] > j))
        return null
      return pair(g, a, b)
    case 'at clock + zone':
    case 'at hour + am/pm':
      return (
        (a.key === 'marker' && endpoint(a, t[i + 1]) ? 'at → hour; ' : role(a) + ' without hour endpoint; ') +
        pair(g, t[i + 1], b)
      )
    case 'at clock time':
      return a.key === 'marker' && endpoint(a, b) ? 'at → ' + role(b) : pair(g, a, b)
    case 'who(m) + auxiliary + subject pronoun, final preposition':
    case 'fronted wh with final preposition':
      if (b.key !== 'marker') return role(b)
      return endpoint(b, a) ? 'marker → wh nominal' : 'marker → other wire'
    case 'particle after it at clause end':
    case 'verb + it + particle':
      if (a.key !== 'verb') return null
      return same(a, b) ? role(b) + ' of preceding verb' : role(b) + ' on separate wire'
    case 'modal + have + participle shape':
      return [a, t[i + 1], b].map(role).join(' / ') + (same(a, b) && same(a, t[i + 1]) ? ' (one wire)' : ' (separate wires)')
    case 'let’s go ahead and verb': {
      const go = t[i + 2],
        and = t[i + 4]
      const tied = [go, b].every(v => and.wire.slots.some(s => s.key === 'conjunct' && s.ref === v.wire.id))
      return (
        [a, go, b].map(v => (v.key === 'verb' ? form(v.wire) : role(v))).join(' / ') +
        (tied ? ' (coordinated)' : ' (no matching coordination)')
      )
    }
    case 'noun + hyphenated numeric pair after determiner':
      return role(a) + '; ' + (same(a, t[i + 1]) ? 'same nominal; ' : 'different wires; ') + pair(g, t[i + 1], b)
    case 'more/less than + number + unit':
      return pair(g, a, t[i + 1]) + '; ' + pair(g, t[i + 2], b)
    case 'something + postpositive adjective':
    case 'something + following word':
    case 'indefinite pronoun + else':
    case 'hyphenated numeric pair':
    case 'row + number':
    case 'row + letter':
    case 'number + plural unit':
    case 'do + pronoun + do':
    case 'as much as':
    case 'neither … nor':
    case 'auxiliary + contracted negation':
      return pair(g, a, b)
    case 'one of + determiner':
      return a.key === 'head' && ref(t[i + 1].wire, 'from') === a.wire.id && endpoint(t[i + 1], b)
        ? 'quantity head → of → following nominal'
        : pair(g, a, t[i + 1])
    case 'comparative + than':
      return b.key === 'marker' ? 'relation.marker → ' + g.byId.get(ref(b.wire, 'to')).type.slice(7) : role(b)
    default:
      return role(a)
  }
}
