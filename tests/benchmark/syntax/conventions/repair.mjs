import {parseCircuit, validateSyntax} from '../../../../lib/syntax.mjs'
import {alignedWires, normalForm} from '../lib.mjs'
import {indexGraph, representation, form, ref, slot} from './representations.mjs'

export const majority = group => Object.entries(group?.forms ?? {}).find(([, f]) => 2 * f.votes > group.votes)?.[0]
const simple = (token, i) => token.s.span[0] === i && token.s.span[1] === i
const bareWords = wire => wire.slots.filter(s => s.span)
const target = 'head + dependent on one nominal'
const tiedHeads = 'nominal.head + nominal.head (unmarked tie)'
const sharedStart = 'two marked ends, shared start'
const letTarget = 'imperative / nonfinite / nonfinite (coordinated)'
function fresh(g, prefix, type, slots) {
  let n = 1
  while (g.wires.some(w => w.id === prefix + n)) n++
  return {id: prefix + n, type: 'syntax.' + type, slots}
}
function detach(wire, s) {
  wire.slots.splice(wire.slots.indexOf(s), 1)
}
function tie(g, from, to) {
  return fresh(g, 'r', 'relation', [
    {key: 'from', ref: from.id},
    {key: 'to', ref: to.id}
  ])
}
function replaceTimePair(g, h, major) {
  const {j} = h,
    hourIndex = j - 1,
    a = g.tokens[hourIndex],
    b = g.tokens[j],
    n = a.wire
  if (h.name.startsWith('at ')) {
    if (ref(g.tokens[h.i].wire, 'to') !== n.id || !major.startsWith('at → hour; ')) return false
    major = major.slice('at → hour; '.length)
  }
  if (n.type !== 'syntax.nominal') return false
  const hourHead = major === target
  if (!hourHead && major !== 'dependent + head on one nominal') return false
  // Keep the recorded clock and suffix as written. A longer name or another
  // relation to either half needs a separate reading.
  if (n !== b.wire) {
    if (
      a.key !== 'head' ||
      b.key !== 'head' ||
      !simple(a, hourIndex) ||
      !simple(b, j) ||
      b.wire.slots.length !== 1 ||
      g.incoming.get(b.wire.id).length !== 1
    )
      return false
    const [{wire: r, s}] = g.incoming.get(b.wire.id)
    if (s.key !== 'to' || ref(r, 'from') !== n.id || r.slots.length !== 2 || g.incoming.get(r.id).length) return false
    g.wires = g.wires.filter(w => w !== r && w !== b.wire)
    n.slots.push(b.s)
  } else if (a.s === b.s) {
    if (a.key !== 'head' || a.s.span[0] !== hourIndex || a.s.span[1] !== j) return false
    const at = n.slots.indexOf(a.s)
    n.slots.splice(
      at,
      1,
      {key: hourHead ? 'head' : 'dependent', span: [hourIndex, hourIndex]},
      {key: hourHead ? 'dependent' : 'head', span: [j, j]}
    )
    return true
  } else if (![a.key, b.key].includes('head') || !simple(a, hourIndex) || !simple(b, j)) return false
  a.s.key = hourHead ? 'head' : 'dependent'
  b.s.key = hourHead ? 'dependent' : 'head'
  return true
}
function letCoordination(g, {i, j}) {
  const [opening, clitic, go, ahead, and, last] = g.tokens.slice(i, j + 1)
  const k = and.wire,
    c = go.wire
  // The contiguous, subjectless pair can also have been attached one level
  // too high: and(let, V) plus let → go. Only move that precise local pair.
  if (
    opening.key === 'verb' &&
    form(opening.wire) === 'imperative' &&
    clitic.key === 'head' &&
    ref(opening.wire, 'complement') === clitic.wire.id &&
    go.key === 'verb' &&
    form(c) === 'nonfinite' &&
    ahead.wire === c &&
    ahead.key === 'modifier' &&
    bareWords(c).length === 2 &&
    last.key === 'verb' &&
    form(last.wire) === 'imperative' &&
    !slot(last.wire, 'subject') &&
    !slot(last.wire, 'auxiliary') &&
    and.key === 'conjunction' &&
    k.slots.filter(s => s.key === 'conjunct').length === 2 &&
    k.slots.some(s => s.key === 'conjunct' && s.ref === last.wire.id)
  ) {
    const outer = k.slots.find(s => s.key === 'conjunct' && s.ref === opening.wire.id)
    const links = g.incoming
      .get(c.id)
      .filter(({wire, s}) => s.key === 'to' && wire.slots.length === 2 && ref(wire, 'from') === opening.wire.id)
    if (outer && links.length === 1 && g.incoming.get(k.id).length === 0) {
      outer.ref = c.id
      links[0].s.ref = k.id
      slot(last.wire, 'form').value = 'nonfinite'
      return true
    }
  }
  if (
    go.key !== 'verb' ||
    ahead.wire !== c ||
    ahead.key !== 'modifier' ||
    last.key !== 'verb' ||
    and.key !== 'conjunction' ||
    k.slots.filter(s => s.key === 'conjunct').length !== 2 ||
    ![c, last.wire].every(w => k.slots.some(s => s.key === 'conjunct' && s.ref === w.id)) ||
    [c, last.wire].some(w => slot(w, 'subject') || slot(w, 'auxiliary')) ||
    ![c, last.wire].every(w => form(w) === 'imperative') ||
    g.incoming.get(k.id).length ||
    ![c, last.wire].every(w => g.incoming.get(w.id).every(({wire, s}) => wire === k || s.key === 'from'))
  )
    return false
  if (![opening, clitic].every(v => v.wire === c && v.key === 'discourse' && v.s.span[0] >= i && v.s.span[1] <= i + 1))
    return false
  const n = fresh(g, 'n', 'nominal', [{key: 'head', span: [i + 1, i + 1]}])
  const letClause = fresh(g, 'c', 'clause', [
    {key: 'form', value: 'imperative'},
    {key: 'verb', span: [i, i]},
    {key: 'complement', ref: n.id}
  ])
  c.slots = c.slots.filter(s => s !== opening.s && s !== clitic.s)
  for (const w of [c, last.wire]) slot(w, 'form').value = 'nonfinite'
  g.wires.splice(g.wires.indexOf(c), 0, letClause, n)
  g.wires.push(tie(g, letClause, k))
  return true
}
function edit(g, h, major) {
  const {name, i, j} = h,
    a = g.tokens[i],
    b = g.tokens[j]
  switch (name) {
    case 'in-place wh after be':
      if (major !== 'clause.interrogative' || form(a.wire) !== 'declarative') return false
      slot(a.wire, 'form').value = 'interrogative'
      return true
    case 'auxiliary + contracted negation': {
      if (
        major !== 'auxiliary + negation on one clause' ||
        h.form !== 'one clause.auxiliary span' ||
        a.s.span[0] !== i ||
        a.s.span[1] !== j ||
        !slot(a.wire, 'verb')
      )
        return false
      a.s.span = [i, i]
      a.wire.slots.splice(a.wire.slots.indexOf(a.s) + 1, 0, {key: 'negation', span: [j, j]})
      return true
    }
    case 'bare hour + am/pm nominal':
    case 'bare clock + zone nominal':
    case 'at hour + am/pm':
    case 'at clock + zone':
      return replaceTimePair(g, h, major)
    case 'opening detached nominal': {
      if (major !== 'fragment last') return false
      const c = g.incoming.get(a.wire.id)[0].wire
      if (g.wires.find(w => bareWords(w).length) !== a.wire) return false
      const end = g.tokens.findIndex(v => v.wire !== a.wire)
      if (g.tokens.slice(end).some(v => v.wire === a.wire)) return false
      g.wires.splice(g.wires.indexOf(c), 1)
      g.wires.push(c)
      return true
    }
    case 'from number to number': {
      if (major !== sharedStart || h.form !== 'two marked ends, chained') return false
      const first = g.tokens[i + 1],
        to = g.tokens[i + 2]
      if (
        first.wire.slots.length !== 1 ||
        !simple(first, i + 1) ||
        !simple(a, i) ||
        !simple(to, i + 2) ||
        g.incoming.get(first.wire.id).length !== 2
      )
        return false
      slot(to.wire, 'from').ref = ref(a.wire, 'from')
      return true
    }
    case 'one of + determiner': {
      const of = g.tokens[i + 1],
        n = a.wire
      if (
        major !== 'quantity head → of → following nominal' ||
        a.key !== 'dependent' ||
        of.key !== 'dependent' ||
        n !== of.wire ||
        n !== b.wire ||
        !simple(a, i) ||
        !simple(of, i + 1) ||
        slot(n, 'head').span[0] <= j ||
        bareWords(n).some(s => s.span[0] < i)
      )
        return false
      const parents = g.incoming.get(n.id)
      if (parents.length !== 1 || !['subject', 'complement', 'to'].includes(parents[0].s.key)) return false
      const quantity = fresh(g, 'n', 'nominal', [a.s]),
        r = tie(g, quantity, n)
      detach(n, a.s)
      a.s.key = 'head'
      detach(n, of.s)
      of.s.key = 'marker'
      r.slots.push(of.s)
      parents[0].s.ref = quantity.id
      g.wires.splice(g.wires.indexOf(n), 0, quantity, r)
      return true
    }
    case 'number + plural unit': {
      if (
        major !== 'dependent + head on one nominal' ||
        h.form !== 'one nominal.head span' ||
        a.s.span[0] !== i ||
        a.s.span[1] !== j ||
        a.wire.slots.length !== 1 ||
        g.words[j].text !== g.words[j].text.toLowerCase()
      )
        return false
      // Only a bare measure introduced by an overt measure preposition.
      const parents = g.incoming.get(a.wire.id)
      if (parents.length !== 1 || parents[0].s.key !== 'to') return false
      const mark = slot(parents[0].wire, 'marker')
      if (
        !mark ||
        mark.span[0] !== i - 1 ||
        mark.span[1] !== i - 1 ||
        !/^(?:for|after|before|within|in|by)$/iu.test(g.words[i - 1].text)
      )
        return false
      a.wire.slots = [
        {key: 'dependent', span: [i, i]},
        {key: 'head', span: [j, j]}
      ]
      return true
    }
    case 'more/less than + number + unit': {
      const than = g.tokens[i + 1],
        r = a.wire,
        c = g.byId.get(ref(r, 'from'))
      if (
        major !== 'clause.modifier + relation.marker (separate wires); dependent + head on one nominal' ||
        h.form !== 'one relation.marker span; dependent + head on one nominal' ||
        a.s !== than.s ||
        a.s.span[0] !== i ||
        a.s.span[1] !== i + 1 ||
        ref(r, 'to') !== b.wire.id ||
        c?.type !== 'syntax.clause' ||
        slot(r, 'negation') ||
        slot(r, 'attachment') ||
        !slot(c, 'verb') ||
        g.words[i - 1]?.text.toLowerCase() === 'no'
      )
        return false
      a.s.span = [i + 1, i + 1]
      c.slots.push({key: 'modifier', span: [i, i]})
      return true
    }
    case 'row + number': {
      if (
        major !== tiedHeads ||
        h.form !== target ||
        !simple(a, i) ||
        !simple(b, j) ||
        bareWords(a.wire).some(s => s.span[1] > j)
      )
        return false
      detach(a.wire, b.s)
      b.s.key = 'head'
      const n = fresh(g, 'n', 'nominal', [b.s])
      g.wires.splice(g.wires.indexOf(a.wire) + 1, 0, n, tie(g, a.wire, n))
      return true
    }
    case 'row + letter': {
      if (major !== 'dependent + head on one nominal') return false
      if (h.form === 'one nominal.head span' && a.wire.slots.length === 1 && a.s.span[0] === i && a.s.span[1] === j) {
        a.wire.slots = [
          {key: 'dependent', span: [i, i]},
          {key: 'head', span: [j, j]}
        ]
        return true
      }
      if (h.form !== target || a.wire.slots.length !== 2 || !simple(a, i) || !simple(b, j)) return false
      a.s.key = 'dependent'
      b.s.key = 'head'
      return true
    }
    case 'something + postpositive adjective': {
      if (major !== target || a.key !== 'head' || b.key !== 'modifier' || !simple(a, i) || !simple(b, j)) return false
      const v = slot(b.wire, 'verb')
      if (!v) return false
      const selecting =
        b.wire.slots.some(s => s.key === 'complement' && s.ref === a.wire.id) &&
        /^(?:want|like|prefer|recommend|play|read|watch|see|choose)$/iu.test(g.words[v.span[0]].text)
      const lookingFor =
        /^(?:look|looking|looked)$/iu.test(g.words[v.span[0]].text) &&
        g.incoming
          .get(a.wire.id)
          .some(
            ({wire: r, s}) =>
              s.key === 'to' &&
              ref(r, 'from') === b.wire.id &&
              g.words[slot(r, 'marker')?.span?.[0]]?.text.toLowerCase() === 'for'
          )
      if (!selecting && !lookingFor) return false
      // Restrict the transfer to a positive description in an object-selection
      // frame. Comparatives, particles, adjuncts and resultative frames can select
      // a different reading. The POS/dependency tag alone cannot decide those.
      if (
        !h.positive ||
        (g.tokens[j + 1]?.wire === b.wire && g.tokens[j + 1]?.key === 'modifier') ||
        /^(?:and|or|than|enough)$/iu.test(g.words[j + 1]?.text ?? '')
      )
        return false
      detach(b.wire, b.s)
      b.s.key = 'dependent'
      a.wire.slots.push(b.s)
      return true
    }
    case 'let’s go ahead and verb':
      return major === letTarget && letCoordination(g, h)
    default:
      return false
  }
}
// Preserve original wire order, raw quoted values and IDs except where a repair expressly
// moves them. validateSyntax alone would accept swapping two occurrences of a repeated word.
export function serialize(text, g, original) {
  const proposed = g.wires
    .map(w =>
      [
        '@' + w.id,
        w.type,
        ...w.slots.map(s => {
          const span = s.span
          const raw = span
            ? (original.get(span.join(':')) ?? JSON.stringify(text.slice(g.words[span[0]].start, g.words[span[1]].end)))
            : s.ref === undefined
              ? s.value
              : '$' + s.ref
          return s.key + '=' + raw
        })
      ].join(' ')
    )
    .join('\n')
  const check = validateSyntax(text, proposed)
  if (!check.valid) return null
  let n = 0
  for (const w of g.wires)
    for (const s of w.slots)
      if (s.span) {
        const p = check.placements[n++]
        if (p.first !== s.span[0] || p.last !== s.span[1]) return null
      }
  return proposed
}
const editable = new Set([
  'auxiliary + contracted negation',
  'bare hour + am/pm nominal',
  'bare clock + zone nominal',
  'in-place wh after be',
  'at hour + am/pm',
  'at clock + zone',
  'opening detached nominal',
  'from number to number',
  'one of + determiner',
  'number + plural unit',
  'more/less than + number + unit',
  'row + number',
  'row + letter',
  'something + postpositive adjective',
  'let’s go ahead and verb'
])
export function repair(text, sop, g, hits, training) {
  const edits = []
  for (const hit of hits) {
    if (!editable.has(hit.name)) continue
    const major = majority(training[hit.name])
    if (!major || major === hit.form || representation(g, hit, text) !== hit.form) continue
    const originals = new Map()
    const parsed = parseCircuit(sop)
    for (const [index, w] of g.wires.entries())
      w.slots.forEach((s, k) => {
        if (s.span) originals.set(s.span.join(':'), parsed[index].slots[k][1])
      })
    if (!edit(g, hit, major)) continue
    const next = serialize(text, g, originals)
    const nextGraph = next && indexGraph(alignedWires(text, next))
    if (!nextGraph || representation(nextGraph, hit, text) !== major) {
      g = indexGraph(alignedWires(text, sop))
      continue
    }
    edits.push({...hit, to: major})
    sop = next
    g = nextGraph
  }
  if (!edits.length) return null
  if (!normalForm(text, sop)?.core) throw Error('Invalid revised circuit for ' + text)
  return {sop, edits}
}
