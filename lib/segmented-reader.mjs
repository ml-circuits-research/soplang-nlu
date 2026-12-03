import {coreOf, parseCircuit, readerInput, validateSyntax, wordsOf} from './syntax.mjs'

/**
 * Concatenate the circuits of consecutive parts of a text, in order, with wire ids renamed (`w1`, `w2`, ... in the
 * order the wires are written; the order of the wires is kept).
 * @param parts [{sop}]  @returns sop
 */
export function concatCircuits(parts) {
  let next = 0
  const lines = []
  for (const part of parts) {
    if (!part.sop) continue
    const wires = parseCircuit(part.sop)
    const name = new Map(wires.map(w => [w.id, 'w' + (++next)]))
    for (const w of wires) {
      const slots = w.slots.map(([k, raw]) => `${k}=${raw.startsWith('$') ? '$' + (name.get(raw.slice(1)) ?? raw.slice(1)) : raw}`)
      lines.push([`@${name.get(w.id)} ${w.type}`, ...slots].join(' '))
    }
  }
  return lines.join('\n')
}

function literalCircuit(text) {
  return '@f syntax.clause form=fragment complement=$n\n@n syntax.nominal head=' + JSON.stringify(text.trim())
}

function markItem(prefix, sop) {
  const tokens = wordsOf(prefix)
  if (!tokens.length) return sop
  const wires = parseCircuit(sop)
  const ids = new Set(wires.map(w => w.id))
  const fresh = base => { while (ids.has(base)) base += '_'; return base }
  const label = fresh('label'), relation = fresh('layout')
  // An embedded clause can precede the item's governing clause.
  const embedded = new Set(wires.filter(w => w.type === 'syntax.relation').flatMap(w => w.slots.filter(([k]) => k === 'to').map(([, v]) => v.slice(1))))
  const clauses = wires.filter(w => w.type === 'syntax.clause')
  const first = clauses.find(w => !embedded.has(w.id)) ?? clauses[0]
  const surface = prefix.slice(tokens[0].start, tokens.at(-1).end)
  return '@' + label + ' syntax.nominal head=' + JSON.stringify(surface) + '\n' + sop +
    '\n@' + relation + ' syntax.relation from=$' + first.id + ' to=$' + label
}

// Engines retain their own ordering within a segment. Read every first choice,
// then vary one segment at a time in source order within the whole-turn budget.
export async function analyseSegments(engine, text, budget) {
  const {segments} = readerInput(text, {segments: true})
  if (!segments.length || (segments.length === 1 && segments[0].body === segments[0].start && !segments[0].literal)) return engine.analyse(text)
  const options = []
  for (const {start, body, end, literal} of segments) {
    const content = text.slice(body, end).trim(), prefix = text.slice(start, body)
    const candidates = literal ? [{sop: literalCircuit(content)}] : (await engine.analyse(content)).analyses ?? []
    const readings = candidates.filter(c => validateSyntax(content, c.sop).valid).map(c => ({sop: markItem(prefix, c.sop)}))
    if (!readings.length) return engine.analyse(text)
    options.push(readings)
  }
  const first = options.map(o => o[0]), analyses = [], seen = new Set()
  const add = parts => {
    const sop = concatCircuits(parts), core = coreOf(text, sop)
    if (core !== null && !seen.has(core)) { analyses.push({sop}); seen.add(core) }
  }
  add(first)
  for (let rank = 1; rank < budget && analyses.length < budget; rank++) {
    for (let i = 0; i < options.length && analyses.length < budget; i++) {
      if (options[i][rank]) add(first.with(i, options[i][rank]))
    }
  }
  return analyses.length ? {analyses} : engine.analyse(text)
}
