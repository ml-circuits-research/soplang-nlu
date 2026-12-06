import {analyseLong, SHORT_CUTS} from './long-piece-cut.mjs'
import {coreOf, parseCircuit, readerInput, validateSyntax, wordsOf} from './syntax.mjs'

// For an engine that declares cutLongPieces (brainvss, measured 2026-12-06), a piece of more than 20 words is cut
// further at quoted and bracketed passages, colons and line breaks (lib/long-piece-cut.mjs).
// SOP_NLU_LONG_CUTS=0 reads such a piece whole.
const longCuts = engine => engine.cutLongPieces === true && process.env.SOP_NLU_LONG_CUTS !== '0'
// An engine that declares cutShortPieces (true = every cut of SHORT_CUTS, or a list of them) has a piece of 20 words or
// fewer cut too: at a bracketed passage, a colon, and a line break before a line wholly in square brackets
// (eval-results/2026-12-06-short-cuts-abbr/). SOP_NLU_SHORT_CUTS=0 turns it off; a list ("paren,colon") overrides.
function cutOptions(engine) {
  const env = process.env.SOP_NLU_SHORT_CUTS
  const declared = engine.cutShortPieces === true ? SHORT_CUTS : Array.isArray(engine.cutShortPieces) ? engine.cutShortPieces : []
  const short = env === '0' ? [] : env ? env.split(',').map(s => s.trim()).filter(k => SHORT_CUTS.includes(k)) : declared
  return {short}
}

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

// A part that is only a list label: one or two digits, or one letter, then "." or ")".
const LABEL_PART = /^\s*\(?(?:\d{1,2}|\p{L})[.)]\s*$/u

// Engines retain their own ordering within a segment. Read every first choice,
// then vary one segment at a time in source order within the whole-turn budget.
export async function analyseSegments(engine, text, budget) {
  const {segments: cut} = readerInput(text, {segments: true})
  // A label the cutter left as a part of its own ("1.", "A.", "b)") before the text of its item on the same line is
  // that item's label: it joins the next part as its prefix, and markItem ties it to the item.
  const segments = []
  for (let i = 0; i < cut.length; i++) {
    const s = cut[i], next = cut[i + 1]
    if (next && !s.literal && !next.literal && LABEL_PART.test(text.slice(s.start, s.end)) && !/[\r\n]/u.test(text.slice(s.end, next.body)))
      { segments.push({...next, start: s.start}); i++ }
    else segments.push(s)
  }
  if (!segments.length || (segments.length === 1 && segments[0].body === segments[0].start && !segments[0].literal)) {
    const sop = longCuts(engine) ? await analyseLong(engine, text, cutOptions(engine)) : null
    return sop ? {analyses: [{sop}], longCut: true} : engine.analyse(text)
  }
  const options = []
  let longCut = false
  for (const {start, body, end, literal} of segments) {
    const content = text.slice(body, end).trim(), prefix = text.slice(start, body)
    const long = !literal && longCuts(engine) ? await analyseLong(engine, content, cutOptions(engine)) : null
    if (long) longCut = true
    const candidates = literal ? [{sop: literalCircuit(content)}] : long ? [{sop: long}] : (await engine.analyse(content)).analyses ?? []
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
  return analyses.length ? {analyses, ...(longCut ? {longCut} : {})} : engine.analyse(text)
}
