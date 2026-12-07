// Convert stored semantic-goal rows to the form without linking-word keys (owner, 2026-12-04 21:45;
// docs/semantic-goal/form.md, settled case 23): every `for=`, `of=`, `until=`, … becomes a standard role, and order or
// position becomes `relation=` on the thing's wire.
//   node tests/benchmark/semantic-goal/relations.mjs collect <run folder>
//       Reads webmeet-dataset/semantic-goal/{train,examples,eval}; writes <run>/occurrences.jsonl (every linking-word
//       key, with its decision when the rule below decides it) and <run>/items.jsonl (the ones a classifier must decide).
//   node tests/benchmark/semantic-goal/relations.mjs apply <run folder> <answers.jsonl> …
//       Rewrites the CSV files in place with the decisions (rule, or the classifier's answer for an item) and adds the
//       column `converted` (how the row was converted: relation, rule-role, deepseek-role, joined by "|"). Writes
//       <run>/converted.jsonl (each converted row with its old and new goals) and <run>/failures.jsonl (rows whose
//       goals fail the form check after conversion, or that have an occurrence without a decision).
//
// The mechanical rule (documented in <run>/README.md):
//   relation words: after, before, until, till, during, throughout, since (the classifier decides since: time or
//     cause) -> time; within, between, around, near, beside, inside, outside, above, below, under, beneath, behind,
//     across, along, against, beyond, past -> time when the value says a time by the tables of
//     lexicon/en.goal (a deictic time adverb, a time determiner on the thing, a clock value, an ordinal date, a year) or
//     is a clause; otherwise (also a number with a unit: "within 2 days", "within five miles") the
//     classifier gives the role (mostly location; "the difference between A and B" is theme) and the relation stays
//     whatever the role; toward(s) -> destination. The
//     relation value is the word's `relation=` in lexicon/en.goal/linking.sop. "around N" / "about N" with a number:
//     an approximate number, quantity=N relation=around on the wire.
//   one-role words (a `sure=` row of linking.sop with no condition): about -> topic, into/onto -> destination,
//     out/off -> source, because -> cause, although/though/despite -> concession, except -> exception,
//     than -> standard, per -> rate, unless -> condition with polarity=negative, whether -> theme with polarity=asked.
//   every other linking word (of, for, in, with, as, like, on, by, at, from, over, through, while, without, among, …):
//     one role chosen by the classifier from a closed list (classify-roles.mjs), by meaning; through, while, among get
//     their relation when the role is time or location; without gives polarity=negative to the thing; the role
//     `unit` of "of" ("8 ounces of milk") makes the thing the concept and the unit word its `unit`; of another word
//     ("the volume in cubic feet") makes the value the `unit`.
// Occurrences are found by text: the id of one is a hash of the row's text, the wire's normal form with its things,
// the key and the value, so that a goal and its copy in another goal get the same decision.
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join, relative, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readCsv} from '../syntax/lib.mjs'
import {datasetRoot} from './sample.mjs'
import {checkForm, goalCore, goalSchema, isLinkingWord, parseGoalCircuit, reachable, valueKind} from '../../../lib/semantic-goal.mjs'
import {isClass, numberOf, one, tables} from '../../../lib/goal-words.mjs'
import {RUNS} from '../../../lib/local-paths.mjs'

export const PARTS = ['train', 'examples', 'eval']   // folders of webmeet-dataset/semantic-goal
export const ROLES = ['agent', 'theme', 'recipient', 'possessor', 'whole', 'location', 'time', 'source', 'destination', 'beneficiary',
  'instrument', 'manner', 'cause', 'concession', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier', 'standard',
  'exception', 'property', 'unit']
const TIME_FIRST = new Set(['after', 'before', 'until', 'till', 'during', 'throughout'])
const SPATIAL = new Set(['within', 'between', 'around', 'near', 'beside', 'inside', 'outside', 'above', 'below', 'under', 'beneath',
  'behind', 'across', 'along', 'against', 'beyond', 'past'])
const CLASSIFIED_RELATION = new Set(['since', 'through', 'while', 'among'])
const sha = text => createHash('sha256').update(text).digest('hex').slice(0, 16)
const jsonl = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const quote = v => /[",\n\r]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v

/** Whether a key is a linking word that must not stay a key. */
export const linkingKey = key => !goalSchema.slots[key] && isLinkingWord(key)
/** The relation a linking word gives (linking.sop), or null. */
export function relationWord(word) {
  return (tables.linking.get(word) ?? []).map(r => one(r, 'relation')).find(Boolean) ?? null
}
/** The single role of a linking word, when linking.sop gives one with no condition. */
function sureRole(word) {
  const rows = tables.linking.get(word) ?? []
  const sure = rows.filter(r => !r.attrs.when).map(r => one(r, 'sure')).filter(Boolean)
  const open = rows.some(r => !r.attrs.when && (r.attrs.may ?? []).length)
  return sure.length && !open && !rows.some(r => r.attrs.when) ? sure[0] : null
}
const polarityOf = word => (tables.linking.get(word) ?? []).filter(r => !r.attrs.when).map(r => one(r, 'polarity')).find(Boolean) ?? null

// ---- circuits as editable wires
const serialize = wires => wires.map(w => ['@' + w.id + ' ' + w.type, ...w.slots.map(([k, v]) => k + '=' + v)].join(' ')).join('\n')
const rank = key => { const i = goalSchema.order.indexOf(key); return i < 0 ? 1e6 : i }
const sortSlots = wire => { wire.slots = wire.slots.map((s, i) => [...s, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[2] - b[2]).map(([k, v]) => [k, v]) }
const sub = (wires, id) => { const keep = reachable(wires, id, {links: false}); return serialize(wires.filter(w => keep.has(w.id))) }
const canon = (wires, id) => { try { const text = sub(wires.filter(w => w.id === id).concat(wires.filter(w => w.id !== id)), id); return goalCore(text) } catch { return id } }
const valueCanon = (wires, raw) => raw.startsWith('$') ? canon(wires, raw.slice(1)) : raw

/** A value says a time by the tables (no noun is listed): a deictic time adverb, a time determiner, a clock value,
 * an ordinal date, a year, or a number with a unit. */
function timeValue(wires, raw) {
  const byId = new Map(wires.map(w => [w.id, w]))
  const word = w => w.toLowerCase()
  const timeWord = text => isClass(word(text), 'time_adverb') || /^\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)$|^\d{1,2}:\d{2}$/iu.test(text) ||
    numberOf(text)?.kind === 'ordinal' || /^(?:1[5-9]|20)\d\d$/u.test(text)
  if (raw.startsWith('"')) return timeWord(JSON.parse(raw))
  if (/^\d+$/u.test(raw)) return /^(?:1[5-9]|20)\d\d$/u.test(raw)
  if (!raw.startsWith('$')) return false
  const t = byId.get(raw.slice(1))
  if (!t) return false
  const values = t.slots.filter(([, v]) => v.startsWith('"')).map(([k, v]) => [k, JSON.parse(v)])
  if (values.some(([k, v]) => (k === 'concept' || k === 'name') && timeWord(v))) return true
  // A number with a unit ("within 2 days", "within five miles") is left to the classifier: the Codex judge rejected
  // distances made time by the number-and-unit pattern (README of the run).
  return values.some(([k, v]) => k === 'property' && (isClass(word(v), 'time_determiner') || isClass(word(v), 'time_adverb')))
}
const isEvent = (wires, raw) => { const t = raw.startsWith('$') && wires.find(w => w.id === raw.slice(1)); return !!t && t.slots.some(([k]) => k === 'tense' || k === 'agent') }

/** The decision of the rule for an occurrence, or null when the classifier must decide. {role, relation?, polarity?, approximate?, method} */
export function ruleDecision(wires, wire, key, raw) {
  const word = key
  if ((word === 'around' || word === 'about') && /^\d+$/u.test(raw)) return {role: 'quantity', approximate: true, method: 'relation'}
  if (TIME_FIRST.has(word)) return {role: 'time', relation: relationWord(word), method: 'relation'}
  // A position word: time when the value says a time; otherwise the classifier gives the role ("the difference
  // between A and B" is not a place) and the relation stays.
  if (SPATIAL.has(word) && (timeValue(wires, raw) || isEvent(wires, raw))) return {role: 'time', relation: word === 'past' ? 'after' : relationWord(word), method: 'relation'}
  if (SPATIAL.has(word)) return null
  if (word === 'toward' || word === 'towards') return {role: 'destination', relation: 'toward', method: 'relation'}
  if (CLASSIFIED_RELATION.has(word)) return null
  const sure = sureRole(word)
  if (sure) {
    const polarity = word === 'whether' ? 'asked' : polarityOf(word)
    return {role: sure, polarity, method: 'rule-role'}
  }
  if (word === 'whether') return {role: 'theme', polarity: 'asked', method: 'rule-role'}
  return null
}

// ---- the dataset files
function csvFiles(folder) {
  return !existsSync(folder) ? [] : readdirSync(folder, {withFileTypes: true}).flatMap(e => e.isDirectory() ? csvFiles(join(folder, e.name)) : e.name.endsWith('.csv') ? [join(folder, e.name)] : []).sort()
}
/** Every row of the three parts: {file, index, header, cells, context, input, goals: [{column, sop}]}. */
export function datasetRows() {
  const out = []
  for (const part of PARTS) for (const file of csvFiles(join(datasetRoot, part))) {
    const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
    rows.forEach((cells, index) => {
      if (cells.length < 2) return
      const at = name => header.indexOf(name)
      const goals = header.map((h, i) => [h, i]).filter(([h, i]) => /^goal\d+$/u.test(h) && cells[i]).map(([, i]) => ({column: i, sop: cells[i]}))
      out.push({part, file, index, header, cells, context: cells[at('context')] ?? '', input: cells[at('input')] ?? '', goals})
    })
  }
  return out
}

/** The linking-word occurrences of a circuit: [{id, wire, slot, key, raw}]. */
export function occurrencesOf(context, input, sop) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return [] }
  const found = []
  for (const wire of wires) wire.slots.forEach(([key, raw], slot) => {
    if (!linkingKey(key)) return
    const id = sha(JSON.stringify([context, input, canon(wires, wire.id), key, valueCanon(wires, raw)]))
    found.push({id, wire: wire.id, slot, key, raw, wires})
  })
  return found
}

/** What a classifier is shown for one occurrence. */
function itemOf(row, sop, occ) {
  const wires = occ.wires, byId = new Map(wires.map(w => [w.id, w]))
  const line = w => serialize([w])
  const wire = byId.get(occ.wire)
  const target = occ.raw.startsWith('$') ? sub(wires, occ.raw.slice(1)) : null
  const goal = sop.length > 1600 ? sop.slice(0, 1600) + ' …' : sop
  let text = row.input
  if (text.length > 1400) {
    const at = Math.max(0, text.toLowerCase().indexOf(' ' + occ.key + ' '))
    text = (at > 700 ? '… ' : '') + text.slice(Math.max(0, at - 700), at + 700) + ' …'
  }
  return {id: occ.id, input: text, goal, wire: line(wire), key: occ.key, value: occ.raw.startsWith('$') ? target : occ.raw}
}

// ---- applying a decision
function freshId(wires, letter = 'i') {
  const used = new Set(wires.map(w => w.id))
  for (let n = 1; ; n++) if (!used.has(letter + n)) return letter + n
}
const refCount = (wires, id) => wires.reduce((s, w) => s + w.slots.filter(([, v]) => v === '$' + id).length, 0)

/** Apply the decisions of one circuit. decisions: Map(occurrence id -> {role, relation?, polarity?, approximate?}). */
export function convertCircuit(context, input, sop, decisionOf) {
  const occs = occurrencesOf(context, input, sop)
  if (!occs.length) return {sop, methods: [], missing: []}
  const wires = occs[0].wires, byId = new Map(wires.map(w => [w.id, w]))
  const methods = new Set(), missing = [], notes = []
  const insertAfter = (wire, added) => { wires.splice(wires.indexOf(wire) + 1, 0, added); byId.set(added.id, added) }
  const newWire = (after, slots) => { const w = {id: freshId(wires), type: 'semantic-goal.info', slots}; insertAfter(after, w); return w }
  // The relation or polarity of a value: on the thing's own wire when it is held only here, else on a new wire.
  const decorate = (wire, raw, {relation, polarity}) => {
    if (!relation && !polarity) return raw
    const extra = [...(relation ? [['relation', relation]] : []), ...(polarity ? [['polarity', polarity]] : [])]
    if (raw.startsWith('$')) {
      const t = byId.get(raw.slice(1))
      // Already there (a clause that is already a yes-or-no question): nothing to add.
      if (t && extra.every(([k, v]) => t.slots.some(([kk, vv]) => kk === k && vv === v))) return raw
      if (t && t !== wires[0] && refCount(wires, t.id) === 1 && !t.slots.some(([k]) => extra.some(([e]) => e === k)) && !/^@g/u.test('@' + t.id)) {
        t.slots.push(...extra); sortSlots(t); return raw
      }
      return '$' + newWire(wire, [...extra, ['theme', raw]]).id
    }
    if (raw.startsWith('"')) return '$' + newWire(wire, [['concept', raw], ...extra]).id
    return '$' + newWire(wire, [...extra, ['theme', raw]]).id
  }
  // Process the occurrences in order; "between" joins all values of the key on one wire.
  for (const occ of occs) {
    const wire = byId.get(occ.wire)
    const decision = decisionOf(occ.id)
    if (!decision || !decision.role) { missing.push({key: occ.key, id: occ.id}); continue }
    const slotIndex = wire ? wire.slots.findIndex(([k, v]) => k === occ.key && v === occ.raw) : -1
    if (slotIndex < 0) continue
    methods.add(decision.method)
    if (decision.relation || decision.approximate) methods.add('relation')
    let {role} = decision
    // A number or an atom the chosen role cannot hold ("a sum of -147", "by how much"): an amount.
    const kind = valueKind(occ.raw), slot = goalSchema.slots[role]
    if (slot && !slot.kinds.includes(kind)) {
      role = (kind === 'integer' || occ.raw === 'asked') && !wire.slots.some(([k]) => k === 'quantity') ? 'quantity' : 'theme'
      notes.push('kind-fallback')
    }
    if (decision.approximate) {
      if (!wire.slots.some(([k]) => k === 'quantity' || k === 'relation')) { wire.slots.splice(slotIndex, 1, ['quantity', occ.raw], ['relation', 'around']) }
      else wire.slots.splice(slotIndex, 1, ['theme', '$' + newWire(wire, [['quantity', occ.raw], ['relation', 'around']]).id])
      sortSlots(wire); continue
    }
    // "the volume in cubic feet": the value is the unit of this wire.
    if (role === 'unit' && occ.key !== 'of') {
      wire.slots[slotIndex] = [wire.slots.some(([k]) => k === 'unit') ? 'manner' : 'unit', occ.raw]
      sortSlots(wire); continue
    }
    if (role === 'unit') {
      const unitWord = wire.slots.find(([k]) => k === 'concept')?.[1]
      const t = occ.raw.startsWith('$') ? byId.get(occ.raw.slice(1)) : null
      const conflict = t && t.slots.some(([k]) => wire.slots.some(([kk], i) => i !== slotIndex && kk === k && !goalSchema.slots[k]?.many))
      const hasUnit = wire.slots.some(([k]) => k === 'unit') || t?.slots.some(([k]) => k === 'unit')
      if (unitWord && !hasUnit && (occ.raw.startsWith('"') || t && t.slots.some(([k]) => k === 'concept') && !conflict && t !== wires[0])) {
        wire.slots.splice(slotIndex, 1)
        const conceptAt = wire.slots.findIndex(([k]) => k === 'concept')
        if (occ.raw.startsWith('"')) wire.slots[conceptAt] = ['concept', occ.raw]
        else {
          // The thing named after "of" becomes this wire: its keys join it, and what referred to it refers here.
          wire.slots.splice(conceptAt, 1, ...t.slots)
          for (const w of wires) w.slots = w.slots.map(([k, v]) => [k, v === '$' + t.id ? '$' + wire.id : v])
          wires.splice(wires.indexOf(t), 1); byId.delete(t.id)
        }
        wire.slots.push(['unit', unitWord]); sortSlots(wire); continue
      }
      notes.push('unit-as-theme'); wire.slots[slotIndex] = ['theme', occ.raw]; sortSlots(wire); continue
    }
    if (decision.relation === 'between') {
      const values = wire.slots.filter(([k]) => k === occ.key).map(([, v]) => ['theme', v])
      const holder = {id: freshId(wires), type: 'semantic-goal.info', slots: [['relation', 'between'], ...values]}
      if (decision.polarity) holder.slots.push(['polarity', decision.polarity])
      sortSlots(holder); insertAfter(wire, holder)
      wire.slots = wire.slots.filter(([k], i) => i === slotIndex || k !== occ.key)
      wire.slots[wire.slots.findIndex(([k]) => k === occ.key)] = [role, '$' + holder.id]
      sortSlots(wire); continue
    }
    wire.slots[slotIndex] = [role, decorate(wire, occ.raw, decision)]
    sortSlots(wire)
  }
  return {sop: serialize(wires), methods: [...methods], missing, notes}
}

// ---- commands
const main = import.meta.url === pathToFileURL(process.argv[1] ?? '').href
const [command, runArg, ...rest] = main ? process.argv.slice(2) : []
if (command === 'collect') {
  const run = resolve(runArg)
  mkdirSync(run, {recursive: true})
  const occurrences = [], items = new Map()
  for (const row of datasetRows()) for (const g of row.goals) for (const occ of occurrencesOf(row.context, row.input, g.sop)) {
    const wire = occ.wires.find(w => w.id === occ.wire)
    const decision = ruleDecision(occ.wires, wire, occ.key, occ.raw)
    occurrences.push({id: occ.id, part: row.part, file: relative(datasetRoot, row.file), key: occ.key, raw: occ.raw, decision})
    if (!decision && !items.has(occ.id)) items.set(occ.id, itemOf(row, g.sop, occ))
  }
  writeFileSync(join(run, 'occurrences.jsonl'), occurrences.map(o => JSON.stringify(o)).join('\n') + '\n')
  writeFileSync(join(run, 'items.jsonl'), [...items.values()].map(o => JSON.stringify(o)).join('\n') + '\n')
  const by = {}
  for (const o of occurrences) { const m = o.decision ? o.decision.method : 'classifier'; by[o.part + ' ' + m] = (by[o.part + ' ' + m] ?? 0) + 1 }
  console.log(`${occurrences.length} occurrences, ${items.size} distinct items for the classifier`, by)
} else if (command === 'apply') {
  const run = resolve(runArg)
  const answers = new Map()
  for (const f of rest) for (const a of jsonl(f)) if (ROLES.includes(a.role)) answers.set(a.id, a.role)
  const ruled = new Map(jsonl(join(run, 'occurrences.jsonl')).filter(o => o.decision).map(o => [o.id, o.decision]))
  const decisionOf = id => {
    if (ruled.has(id)) return ruled.get(id)
    const role = answers.get(id)
    if (!role) return null
    return {role, method: 'deepseek-role', ...classifiedExtras(id, role)}
  }
  const keyOf = new Map(jsonl(join(run, 'occurrences.jsonl')).map(o => [o.id, o.key]))
  function classifiedExtras(id, role) {
    const key = keyOf.get(id)
    const relation = SPATIAL.has(key) ? (key === 'past' ? (role === 'time' ? 'after' : 'beyond') : relationWord(key))
      : ['time', 'location'].includes(role) && CLASSIFIED_RELATION.has(key) ? relationWord(key) : null
    return {relation: key === 'while' && role === 'time' ? 'during' : relation, polarity: key === 'without' ? 'negative' : null}
  }
  const byFile = new Map()
  for (const row of datasetRows()) (byFile.get(row.file) ?? byFile.set(row.file, []).get(row.file)).push(row)
  const converted = [], failures = []
  const counts = {rows: 0, convertedRows: 0, methods: {}, failedRows: 0}
  for (const [file, rows] of byFile) {
    const header = [...rows[0].header]
    let col = header.indexOf('converted')
    if (col < 0) { header.push('converted'); col = header.length - 1 }
    const [, ...raw] = readCsv(readFileSync(file, 'utf8'))
    const out = raw.map(cells => cells.length < 2 ? null : [...cells, ...Array(Math.max(0, header.length - cells.length)).fill('')])
    for (const row of rows) {
      counts.rows++
      const cells = out[row.index]
      const methods = new Set(cells[col] ? cells[col].split('|') : []), missing = []
      const before = row.goals.map(g => g.sop), after = []
      for (const g of row.goals) {
        const r = convertCircuit(row.context, row.input, g.sop, decisionOf)
        cells[g.column] = r.sop; after.push(r.sop)
        r.methods.forEach(m => methods.add(m)); missing.push(...r.missing)
      }
      if (before.every((s, i) => s === after[i])) continue
      counts.convertedRows++
      cells[col] = [...methods].sort().join('|')
      for (const m of methods) counts.methods[m] = (counts.methods[m] ?? 0) + 1
      const form = after.map((sop, goal) => checkForm(sop).map(f => ({goal, ...f}))).flat()
      converted.push({part: row.part, file: relative(datasetRoot, file), context: row.context, input: row.input, before, goals: after, converted: cells[col]})
      if (form.length || missing.length) { counts.failedRows++; failures.push({part: row.part, file: relative(datasetRoot, file), context: row.context, input: row.input, goals: after, form, missing}) }
    }
    writeFileSync(file, [header.join(','), ...out.filter(Boolean).map(cells => cells.map(quote).join(','))].join('\n') + '\n')
  }
  writeFileSync(join(run, 'converted.jsonl'), converted.map(o => JSON.stringify(o)).join('\n') + '\n')
  writeFileSync(join(run, 'failures.jsonl'), failures.map(o => JSON.stringify(o)).join('\n') + (failures.length ? '\n' : ''))
  console.log(JSON.stringify(counts))
} else if (command === 'calibration') {
  // Items for calibrating the classifier: linking words whose role the Codex writer decided in the sentence stream of
  // docs/results/2026-12-04-semantic-goal-train (the alignment of linking-roles.mjs), in rows whose goals the Codex
  // judge accepted. The decided key is put back to the linking word; the gold answer is the writer's role.
  const run = resolve(runArg), train = resolve(rest[0] ?? RUNS + '/2026-12-04-semantic-goal-train')
  const {readVerdicts, goalKey} = await import('./judge.mjs')
  const names = readdirSync(train)
  const linkingOf = new Map(names.filter(n => /^(?:sentences-\d+|pilot-sentences)\.jsonl$/u.test(n)).flatMap(n => jsonl(join(train, n))).map(r => [r.key, r.linking]))
  const verdicts = readVerdicts(...names.filter(n => /verdicts.*\.jsonl$/u.test(n)).map(n => join(train, n)))
  // "while", "since" open clauses there: the next word is the subject of the clause, not the thing of the role.
  const WORDS = new Set(['of', 'for', 'in', 'with', 'as', 'like', 'on', 'by', 'at', 'from', 'over', 'through', 'via', 'among',
    'upon', 'between', 'within', 'around', 'without'])
  const stem = w => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 4)
  const items = []
  for (const r of names.filter(n => /sentences.*written.*\.jsonl$/u.test(n)).flatMap(n => jsonl(join(train, n)))) {
    const linking = r.linking ?? linkingOf.get(r.key)
    if (!linking || !r.goals?.length) continue
    if (!r.goals.every(g => verdicts.goals.get(goalKey(r.context ?? '', r.input, g))?.verdict === 'accept')) continue
    const words = r.input.split(/\s+/u)
    for (const w of new Set(linking)) {
      if (!WORDS.has(w)) continue
      const at = words.findIndex(t => t.toLowerCase().replace(/[^\p{L}']/gu, '') === w)
      const next = words.slice(at + 1).find(t => !/^(the|a|an|my|your|his|her|its|our|their|this|that|these|those)$/iu.test(t))
      if (at < 0 || !next) continue
      const st = stem(next)
      for (const [goal, sop] of r.goals.entries()) {
        let wires
        try { wires = parseGoalCircuit(sop) } catch { continue }
        if (wires.some(x => x.slots.some(([k]) => k === w))) break
        const byId = new Map(wires.map(x => [x.id, x]))
        // First a role whose wire holds the word (as concept, name or a describing word: "in a large city" is the
        // role of the city), then a role whose value is the word itself.
        let hit = null
        for (const x of wires) x.slots.forEach(([k, raw], i) => {
          if (hit || !ROLES.includes(k) || !raw.startsWith('$')) return
          if (byId.get(raw.slice(1))?.slots.some(([kk, v]) => ['concept', 'name', 'property'].includes(kk) && v.startsWith('"') && stem(JSON.parse(v)) === st)) hit = {wire: x, i, role: k}
        })
        for (const x of wires) x.slots.forEach(([k, raw], i) => {
          if (hit || !ROLES.includes(k) || !raw.startsWith('"')) return
          if (stem(JSON.parse(raw)) === st && !(k === 'property' && wires.some(y => y.slots.some(([kk, v]) => ROLES.includes(kk) && v === '$' + x.id)))) hit = {wire: x, i, role: k}
        })
        if (!hit) continue
        hit.wire.slots[hit.i] = [w, hit.wire.slots[hit.i][1]]
        const text = serialize(wires), raw = hit.wire.slots[hit.i][1]
        items.push({id: sha(JSON.stringify([r.input, goal, w, raw])), gold: hit.role, input: r.input, goal: text, wire: serialize([hit.wire]), key: w,
          value: raw.startsWith('$') ? sub(wires, raw.slice(1)) : raw})
        break
      }
    }
  }
  const unique = [...new Map(items.map(i => [i.id, i])).values()]
  writeFileSync(join(run, 'calibration-items.jsonl'), unique.map(i => JSON.stringify(i)).join('\n') + '\n')
  const by = {}
  for (const i of unique) by[i.gold] = (by[i.gold] ?? 0) + 1
  console.log(`${unique.length} calibration items`, by)
} else if (command === 'agreement') {
  const run = resolve(runArg)
  const gold = new Map(jsonl(join(run, 'calibration-items.jsonl')).map(i => [i.id, i]))
  const answers = new Map(rest.flatMap(f => jsonl(f)).map(a => [a.id, a.role]))
  let same = 0, total = 0
  const byWord = {}, confusion = {}
  for (const [id, item] of gold) {
    if (!answers.has(id)) continue
    total++
    const ok = answers.get(id) === item.gold
    if (ok) same++
    const w = (byWord[item.key] ??= {n: 0, same: 0}); w.n++; if (ok) w.same++
    if (!ok) { const k = item.gold + ' -> ' + answers.get(id); confusion[k] = (confusion[k] ?? 0) + 1 }
  }
  console.log(`agreement ${same}/${total} = ${(100 * same / Math.max(1, total)).toFixed(1)}%`)
  console.log('by word:', Object.entries(byWord).sort((a, b) => b[1].n - a[1].n).map(([w, v]) => `${w} ${v.same}/${v.n}`).join(', '))
  console.log('most frequent differences (Codex -> classifier):', Object.entries(confusion).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => `${k} ${n}`).join(', '))
} else if (command === 'sample') {
  // A random sample (fixed seed) of converted train rows that pass the form check, for the Codex judge:
  // <run>/sample-rows.jsonl {context, input, goals, before}.
  const run = resolve(runArg), n = Number(rest[0] ?? 200)
  const failed = new Set(jsonl(join(run, 'failures.jsonl')).map(r => JSON.stringify([r.context, r.input])))
  const rows = jsonl(join(run, 'converted.jsonl')).filter(r => r.part === 'train' && !failed.has(JSON.stringify([r.context, r.input])))
  let seed = 20261204
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const picked = rows.map(r => [random(), r]).sort((a, b) => a[0] - b[0]).slice(0, n).map(([, r]) => r)
  writeFileSync(join(run, 'sample-rows.jsonl'), picked.map(r => JSON.stringify({context: r.context, input: r.input, goals: r.goals, before: r.before, converted: r.converted})).join('\n') + '\n')
  console.log(`${picked.length} of ${rows.length} converted train rows sampled`)
} else if (command === 'compare') {
  // The share of complete rows in the sample now, against the earlier verdicts of the same rows (before conversion).
  const run = resolve(runArg), train = resolve(rest[0] ?? RUNS + '/2026-12-04-semantic-goal-train')
  const {readVerdicts, goalKey, rowKey} = await import('./judge.mjs')
  const now = readVerdicts(...readdirSync(run).filter(n => /^sample-verdicts.*\.jsonl$/u.test(n)).map(n => join(run, n)))
  const earlier = readVerdicts(...readdirSync(train).filter(n => /verdicts.*\.jsonl$/u.test(n)).map(n => join(train, n)))
  const tally = {rows: 0, judged: 0, complete: 0, earlierJudged: 0, earlierComplete: 0, goals: 0, accepted: 0, causes: {}, byMethod: {}}
  for (const r of jsonl(join(run, 'sample-rows.jsonl'))) {
    tally.rows++
    const v = now.rows.get(rowKey(r.context, r.input, r.goals)), e = earlier.rows.get(rowKey(r.context, r.input, r.before))
    if (v) { tally.judged++; if (v.verdict === 'complete') tally.complete++ }
    if (e) { tally.earlierJudged++; if (e.verdict === 'complete') tally.earlierComplete++ }
    for (const g of r.goals) {
      const gv = now.goals.get(goalKey(r.context, r.input, g))
      if (!gv) continue
      tally.goals++; if (gv.verdict === 'accept') tally.accepted++
      else tally.causes[gv.cause] = (tally.causes[gv.cause] ?? 0) + 1
    }
    if (v) for (const m of r.converted.split('|')) { const b = (tally.byMethod[m] ??= {rows: 0, complete: 0}); b.rows++; if (v.verdict === 'complete') b.complete++ }
  }
  console.log(JSON.stringify(tally, null, 1))
} else if (command) {
  console.error('Usage: node relations.mjs collect <run> | apply <run> <answers.jsonl> …'); process.exit(2)
}
