// Keep the learned readers' token indices intact. A quotation or a compound can
// straddle adjacent slots. The output spelling comes from the source, never a
// normalized concatenation of the decoded words.
import {parseCircuit, validateSyntax, wordsOf} from './syntax.mjs'

const quotes = /“[^”\n]+”|«[^»\n]+»|"(?:\\.|[^"\\\n])+"|‘(?:[^’\n]|’(?=[\p{L}\p{N}]))+’|(?<![\p{L}\p{N}])'(?:[^'\n]|'(?=[\p{L}\p{N}]))+'(?![\p{L}\p{N}])/gu
const compound = /[\p{L}\p{M}\p{N}_]+(?:[-‐‑][\p{L}\p{M}\p{N}_]+)+/gu

// UTF-16 source offsets, as in wordsOf. Literal delimiters are excluded.
// A balanced quotation takes priority over a compound inside the quotation.
export function literalSpans(text, words = wordsOf(text)) {
  const spans = []
  function add(kind, start, end) {
    const first = words.findIndex(w => w.start >= start)
    if (first < 0 || words[first].end > end || (first && words[first-1].end > start)) return
    let last = first
    while (last+1 < words.length && words[last+1].end <= end) last++
    if (words[last+1]?.start < end) return
    if (kind === 'compound' && (words[first].start !== start || words[last].end !== end)) return
    spans.push({kind, start, end, first, last, text: text.slice(start, end)})
  }
  for (const match of text.matchAll(quotes)) add('quote', match.index+1, match.index+match[0].length-1)
  const quoted = spans.slice()
  for (const match of text.matchAll(compound)) {
    const start = match.index, end = start+match[0].length
    if (!quoted.some(q => q.start < end && start < q.end)) add('compound', start, end)
  }
  return spans.sort((a,b) => a.start-b.start)
}

export function preserveLiterals(text, candidate) {
  if (!candidate.check.valid) return candidate
  const words = wordsOf(text)
  const spans = literalSpans(text, words)
  if (!spans.length) return candidate
  const wires = parseCircuit(candidate.sop)
  const owners = []
  let i = 0
  for (const wire of wires) for (const slot of wire.slots) {
    if (!slot[1].startsWith('"')) continue
    const placement = candidate.check.placements[i++]
    const owner = {wire, slot, first: placement.first, last: placement.last}
    for (let p = owner.first; p <= owner.last; p++) owners[p] = owner
  }
  // An earlier wire may claim an identical word inside a compound. Resolve
  // only a unique one-word exchange enclosed by two slots of the same nominal.
  // The exchanged slots must spell exactly the same word.
  for (const {first, last} of spans) {
    const wire = owners[first].wire
    if (wire.type !== 'syntax.nominal' || owners[last].wire !== wire) continue
    for (let j=first+1; j<last; j++) {
      const a = owners[j]
      if (a.wire === wire || a.first !== a.last) continue
      const matches = owners.filter((b, k) => (k < first || k > last) && b.wire === wire &&
        b.first === b.last && b.slot[1] === a.slot[1] && words[k].text === words[j].text &&
        !spans.some(s => s.first <= k && k <= s.last))
      if (matches.length !== 1) continue
      const b = matches[0]
      owners[b.first] = {...a, first: b.first, last: b.last}
      owners[j] = {...b, first: j, last: j}
    }
  }
  const literals = []
  let changed = false
  for (const span of spans) {
    const pieces = [...new Set(owners.slice(span.first, span.last+1))]
    const ids = [...new Set(pieces.map(p => p.wire.id))]
    literals.push({...span, wires: ids})
    // A quoted passage can contain complete clauses. Preserve their structure.
    // Do not join across a role boundary or take only part of a learned slot.
    if (ids.length !== 1 || pieces[0].first !== span.first || pieces.at(-1).last !== span.last) continue
    const {wire} = pieces[0]
    if (wire.type !== 'syntax.nominal') continue
    const keep = pieces.find(p => p.slot[0] === 'head') ?? pieces[0]
    if (pieces.length === 1 && JSON.parse(keep.slot[1]) === span.text) continue
    const remove = new Set(pieces.filter(p => p !== keep).map(p => p.slot))
    wire.slots = wire.slots.filter(s => !remove.has(s))
    keep.slot[1] = JSON.stringify(span.text)
    changed = true
  }
  if (changed) {
    const sop = wires.map(w => ['@'+w.id, w.type, ...w.slots.map(([k,v]) => k+'='+v)].join(' ')).join('\n')
    const check = validateSyntax(text, sop)
    // Repeated words can have multiple placements. Never publish an invalid
    // reading or attach a literal to another instance of the same word.
    const aligned = check.valid && check.placements.every(p => {
      for (let j=p.first; j<=p.last; j++) if (owners[j].wire.id !== p.wire) return false
      return true
    })
    if (aligned) return {...candidate, sop, check, literals}
  }
  return {...candidate, literals}
}
