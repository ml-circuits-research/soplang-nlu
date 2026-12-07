// The `links` column of the syntactic CSVs: for every linking word of a row's circuit (the `marker` of a
// `syntax.relation` wire, the `conjunction` of a `syntax.coordination` wire) its semantic role, chosen from the role
// list of docs/semantic-goal/form.md (settled case 23). This file holds the closed value lists, the linking words of a
// circuit, the question (one narrow question, a batch of rows), the reading and checking of an answer, and the
// column format. See docs/results/2026-12-06-links-column/README.md.
//
// Column format: entries `<wire id>=<value>` joined by "; ", in the order the wires are written in the circuit, one
// entry per linking word; empty when the row has no linking word (or no complete answer yet).
// Value: `unclear`, or `<role>[:<relation>][+negative]`:
//   role      one of ROLES (form.md standard roles and the keys `unit`, `rate`, `property`), or, on a coordination
//             only, one of COORDINATION (addition, contrast: provisional; either: the form.md key for "or");
//   relation  one of RELATIONS (form.md `relation` values, settled case 23): order or position;
//   +negative polarity=negative (form.md: "without", "unless" give polarity=negative).
import {createHash} from 'node:crypto'
import {parseCircuit, validateSyntax, wordsOf} from '../../lib/syntax.mjs'
import {join} from 'node:path'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'

export const ROLES = ['agent', 'theme', 'recipient', 'possessor', 'location', 'time', 'source', 'destination', 'beneficiary',
  'instrument', 'manner', 'cause', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier', 'whole',
  'concession', 'standard', 'exception', 'unit', 'rate', 'property']
export const COORDINATION = ['addition', 'either', 'contrast']
export const PROVISIONAL = ['addition', 'contrast']
export const RELATIONS = ['before', 'after', 'until', 'since', 'during', 'within', 'between', 'around', 'near', 'inside',
  'outside', 'above', 'below', 'behind', 'across', 'along', 'against', 'beyond', 'toward', 'through']

/** The key of a row in the answers file: the text and its circuit (a changed circuit is a new row). */
export const rowKey = (text, sop) => createHash('sha256').update(text + '\n' + sop).digest('hex').slice(0, 24)

/** A value is valid for a wire kind ('relation' or 'coordination'). */
export function validValue(value, kind) {
  if (value === 'unclear') return true
  const m = /^([a-z]+)(?::([a-z]+))?(\+negative)?$/u.exec(value)
  if (!m) return false
  if (!(ROLES.includes(m[1]) || (kind === 'coordination' && COORDINATION.includes(m[1])))) return false
  if (COORDINATION.includes(m[1])) return !m[2]
  return !m[2] || RELATIONS.includes(m[2])
}

const unquote = v => v.startsWith('"') ? v.slice(1, -1).replace(/\\(.)/gu, '$1') : v

/**
 * The linking words of a circuit, in the order written: [{id, kind, word, from, to}] where `from` and `to` are short
 * phrases of the text (for a coordination: `to` lists the conjuncts). [] when the circuit has none or does not parse.
 */
export function linksOf(text, sop) {
  let wires
  try { wires = parseCircuit(sop) } catch { return [] }
  const linking = wires.filter(w => (w.type === 'syntax.relation' && w.slots.some(([k]) => k === 'marker')) ||
    (w.type === 'syntax.coordination' && w.slots.some(([k]) => k === 'conjunction')))
  if (!linking.length) return []
  const words = wordsOf(text), byId = new Map(wires.map(w => [w.id, w]))
  let placements = []
  try { placements = validateSyntax(text, sop).placements ?? [] } catch {}
  const own = new Map()
  for (const p of placements) { const l = own.get(p.wire) ?? own.set(p.wire, []).get(p.wire); for (let i = p.first; i <= p.last; i++) l.push(i) }
  // the word positions of a wire and the wires it points at (relations are not followed: they point up as well)
  const span = (id, seen = new Set()) => {
    if (seen.has(id)) return []; seen.add(id)
    const w = byId.get(id); if (!w) return []
    const out = [...own.get(id) ?? []]
    for (const [, v] of w.slots) if (v.startsWith('$')) { const r = byId.get(v.slice(1)); if (r && r.type !== 'syntax.relation') out.push(...span(r.id, seen)) }
    return out
  }
  const phrase = (ns, max = 10) => {
    const s = [...new Set(ns)].sort((a, b) => a - b); if (!s.length) return '?'
    const all = words.slice(s[0], s.at(-1) + 1).map(w => w.text)
    return all.length > max ? all.slice(0, max - 3).join(' ') + ' … ' + all.slice(-2).join(' ') : all.join(' ')
  }
  const head = id => {
    const w = byId.get(id); if (!w) return '?'
    if (w.type === 'syntax.clause') { const v = (own.get(id) ?? []); return v.length ? phrase(v, 6) : phrase(span(id), 6) }
    if (w.type === 'syntax.coordination') return phrase(span(id), 8)
    return phrase(span(id), 8)
  }
  return linking.map(w => {
    const get = k => w.slots.filter(([key]) => key === k).map(([, v]) => v)
    if (w.type === 'syntax.relation') {
      const from = get('from')[0]?.slice(1), to = get('to')[0]?.slice(1)
      return {id: w.id, kind: 'relation', word: unquote(get('marker')[0]), from: from ? head(from) : '?', to: to ? phrase(span(to)) : '?'}
    }
    return {id: w.id, kind: 'coordination', word: unquote(get('conjunction')[0]), from: '', to: get('conjunct').map(c => phrase(span(c.slice(1)), 6)).join(' | ')}
  })
}

export const INSTRUCTIONS = `You label linking words. For each text below, every linking word is listed with an id: a preposition or
subordinating word (it links one part, shown before "->", to another part, shown after "->"), or a conjunction (it
joins the parts shown, separated by "|"). Give each linking word the semantic role its MEANING has in this text,
chosen ONLY from this closed list:

agent        who does it (passive "by": "written by Tolkien")
theme        what it is done to or what it is about, as the object of a verb or noun ("the list of meetings",
             "I think that ...", "want to go", "ask if ...", "afraid of dogs")
recipient    who receives it or is told ("send it to Ana", "explain to me")
possessor    whose it is, or what a part or feature belongs to ("'s", "the roof of the house", "the width of the box")
location     where ("in Paris", "at the station", "on the table", "next to the door")
time         when ("on Friday", "at 5", "in May", "in the evening", "after lunch", "when it rains", "while ...")
source       from where or from whom ("from Rome", "out of the box")
destination  to where or into what ("to Rome", "into the folder", "convert to PDF")
beneficiary  for whose benefit ("a gift for Ana", "book a table for me")
instrument   with what means ("with a knife", "by train", "via email", "using")
manner       in what way ("in Romanian", "with care", "like a pro", "as a list")
cause        because of what ("because ...", "due to", "since" meaning because, "so" meaning therefore)
purpose      what for ("to" or "in order to" meaning in order to, "for" meaning for the purpose of, "so that")
condition    under what condition ("if", "in case", "unless", "as long as")
topic        about what ("a book about whales", "talk about it", "regarding", "on" meaning about)
duration     for how long ("for 3 hours", "over the weekend" meaning for its length)
frequency    how often ("every day", "twice a week" when a word links it)
accompanier  together with whom or what ("with Maria", "coffee with milk", "without sugar")
whole        the whole a part or member is taken from ("one of the actors", "some of them")
concession   in spite of what ("although", "though", "despite", "even if")
standard     what a comparison is made against ("than", "as ... as")
exception    what is left out ("except", "apart from", "other than", "instead of")
unit         the unit a quantity is measured in ("8 ounces of milk", "volume in cubic feet")
rate         the unit each quantity is counted against ("per", "a" in "12 euros an hour")
property     a relative clause or describing phrase: the linked part describes the first part ("who", "which", "that", "where"
             opening a relative clause; "of" or "with" giving a feature: "a man of courage", "a room with a view")
For conjunctions only, also:
addition     "and", "plus", "as well as", "both ... and", "nor"
either       "or", "either ... or"
contrast     "but", "yet", "whereas"
A conjunction may also take a role above when that is its meaning: "then" is time:after, "so" is cause.

Order or position: when the word says order or position, add ":" and one of: before, after, until, since, during,
within, between, around, near, inside, outside, above, below, behind, across, along, against, beyond, toward, through.
Before, after, until, since, during are time ("until Friday" = time:until, "after lunch" = time:after); a position word is
location ("near the park" = location:near, "under the bed" = location:below, "into the box" = destination:inside), or time
when it says a time ("within 2 days" = time:within); "about 5" or "around 5" for an approximate amount = theme:around only
if nothing better fits. "on Friday", "at the station" need no relation.
Negation: add "+negative" when the word says the thing does NOT hold: "without sugar" = accompanier+negative, "unless it
rains" = condition+negative.

Write "unclear" when the role cannot be decided from the text, or the listed word is not really a linking word here.
Never guess. Do not explain.

Answer format: one line per linking word, exactly "T<number> <id>=<value>", for every listed id of every text, nothing else.
Examples: "T1 r1=time:until", "T1 k1=either", "T2 r3=accompanier+negative", "T2 r4=unclear".
`

/** The prompt for a batch of rows [{text, links}]: the texts are numbered T1, T2, ... */
export function prompt(batch) {
  const body = batch.map((r, i) => [`T${i + 1}: ${r.text.replace(/\s+/gu, ' ')}`,
    ...r.links.map(l => l.kind === 'relation' ? `  ${l.id} "${l.word}": ${l.from} -> ${l.to}` : `  ${l.id} "${l.word}" joins: ${l.to}`)].join('\n'))
  return INSTRUCTIONS + '\n' + body.join('\n\n') + '\n'
}

/**
 * Reads an answer for a batch: [{values: {id: value}, complete, bad: [lines]}] per row. A value outside the lists, an
 * id the row does not have, or a missing id makes the row incomplete (values keeps the valid ones).
 */
export function readAnswer(answer, batch) {
  const out = batch.map(() => ({values: {}, complete: false, bad: []}))
  for (const raw of answer.split('\n')) {
    const line = raw.trim().replace(/^[-*`\s]+|[`\s]+$/gu, '')
    const m = /^T(\d+)[\s:.]+([A-Za-z0-9_.-]+)\s*=\s*([A-Za-z:+]+)$/u.exec(line)
    if (!m) continue
    const i = +m[1] - 1, r = batch[i]
    if (!r) continue
    const link = r.links.find(l => l.id === m[2]), value = m[3].toLowerCase()
    if (!link || !validValue(value, link.kind)) { out[i].bad.push(line); continue }
    out[i].values[m[2]] = value
  }
  batch.forEach((r, i) => { out[i].complete = r.links.every(l => out[i].values[l.id]) })
  return out
}

/** The column value from the answer values of a row, in the circuit's order; '' when any linking word lacks a value. */
export function formatLinks(links, values) {
  if (!links.length || !links.every(l => values?.[l.id])) return ''
  return links.map(l => `${l.id}=${values[l.id]}`).join('; ')
}

/** Checks a column value against a row: every key names a linking-word wire of the row's circuit, each one once, with a
 *  valid value, and every linking word has an entry. Returns a list of problems ([] when good). */
export function checkColumn(text, sop, column) {
  const links = linksOf(text, sop), problems = []
  if (!column) return links.length ? ['empty while the row has linking words'] : []
  const seen = new Set()
  for (const entry of column.split('; ')) {
    const m = /^([A-Za-z0-9_.-]+)=(.+)$/u.exec(entry)
    if (!m) { problems.push(`bad entry "${entry}"`); continue }
    const link = links.find(l => l.id === m[1])
    if (!link) problems.push(`"${m[1]}" is no linking-word wire of the row`)
    else if (!validValue(m[2], link.kind)) problems.push(`bad value "${m[2]}" for ${m[1]}`)
    if (seen.has(m[1])) problems.push(`"${m[1]}" twice`)
    seen.add(m[1])
  }
  for (const l of links) if (!seen.has(l.id)) problems.push(`no entry for ${l.id}`)
  return problems
}

/** Loads an answers file (JSON lines {key, links: {id: value}, model}) into a Map key -> values; later lines win. */
export function loadAnswers(lines) {
  const map = new Map()
  for (const line of lines) { if (!line) continue; try { const a = JSON.parse(line); if (a.key && a.links) map.set(a.key, a.links) } catch {} }
  return map
}

/** The default answers file (outside git: the CSV column is the durable copy). */
export const ANSWERS_FILE = join(LOCAL_DATA, 'links-column/answers.jsonl')

/**
 * The `links` cell of a row: from the answers (by row key) when they cover every linking word, else the cell the row
 * already has when it still fits the circuit (checkColumn), else ''. Returns {cell, from: 'answers'|'kept'|'none'}.
 */
export function linksCell(text, sop, answers, existing = '') {
  if (!sop || !/ (marker|conjunction)=/u.test(sop)) return {cell: '', from: 'none'}
  const values = answers.get(rowKey(text, sop))
  if (values) { const links = linksOf(text, sop), cell = formatLinks(links, values); if (cell) return {cell, from: 'answers'} }
  if (existing && !checkColumn(text, sop, existing).length) return {cell: existing, from: 'kept'}
  return {cell: '', from: 'none'}
}
