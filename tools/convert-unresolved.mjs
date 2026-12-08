// Convert the evaluation labels of the semantic-goal layer to the forms of unresolved things (owner, 2026-12-07;
// docs/semantic-goal/form.md, "Unresolved things"). It reads every circuit of webmeet-dataset/semantic-goal/eval/ and
// of semantic-goal/examples/ (the hand-written rows that fix the form):
// the label columns goal1 … goalN, their `typed` form and `accepted_goals`, and finds four old forms:
//   pronoun   a pronoun or pointing word kept as the content word (`@q1 semantic-goal.query concept="it"`);
//   reply     the unseen reply with no head word (`@q1 semantic-goal.query possessor=assistant`, settled case 24);
//   be        a statement or question with no head word whose verb is "be" ("The keys are on the table");
//   amount    "how much" with no noun: a wire that holds `quantity=asked` and no head word.
// A conversion is certain when the old form says everything the new one needs:
//   pronoun   the word is a pronoun, pointing word or "one"/"ones" of lexicon/en.goal: its row gives the criteria
//             (number: quantity=1 or several; referent: animacy=human or nonhuman; gender); a pointing word with
//             possessor=assistant is the unseen reply;
//   reply     always: concept="reply" possessor=assistant inferred=concept inferred=possessor;
//   be        the input holds a form of "be" and the wire holds no modality: concept="be";
//   amount    the wire holds no other content and no verbal key: concept="amount" (the dimension left open).
// A pronoun in `accepted_goals` is uncertain too (the old judge did not ask whether the text names the thing).
// Anything else is uncertain: its proposed conversion goes to the local Qwen judge (judge-rules with COMPLETENESS)
// for a fresh verdict; accepted, it replaces the old circuit; rejected, the old circuit STAYS where it is and the row
// is queued for a rewrite by a stronger LLM ($SOP_NLU_RUNS/<run>/rewrite-queue.jsonl; note `queued: "stronger
// rewrite"`). Rule (owner, 2026-12-08): a rejected conversion is never removed: hard examples are kept and rewritten.
// (On 2026-12-07 the first run removed 37 rejected circuits from `accepted_goals`; Claude Opus 5.5 rewrote them on
// 2026-12-08, note keys `rewritten`, `written_by`, `accepted_by`.) Every change is recorded in the column `unresolved`
// of its row: JSON {"<cell>": {"rules": [...], "old": "<old circuit>", "by": "certain" | "qwen"}}.
//   node tools/convert-unresolved.mjs scan                      counts and examples, nothing written
//   node tools/convert-unresolved.mjs convert [--write]         certain conversions (written with --write); the
//                                                               uncertain proposals to $SOP_NLU_RUNS/<run>/uncertain.jsonl
//   node tools/convert-unresolved.mjs apply <run> [--write]     the Qwen verdicts of the uncertain proposals
// <run> defaults to 2026-12-07-unresolved-conversion. Qwen: run local-wire-judge.mjs wires on uncertain.jsonl first.
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {readCsv, writeCsv} from '../tests/benchmark/syntax/lib.mjs'
import {checkComplete, goalCore, parseGoalCircuit} from '../lib/semantic-goal.mjs'
import {grammarWord, isClass, one, rowOf} from '../lib/goal-words.mjs'
import {SG_EVAL, SG_EXAMPLES} from '../lib/dataset-paths.mjs'
import {RUNS} from '../lib/local-paths.mjs'
import {finalGoals} from '../tests/benchmark/semantic-goal/judged-store.mjs'
import {judgeRules} from '../tests/benchmark/semantic-goal/judge-rules.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i] === '--write') named.write = true; else if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode, runArg] = files
const RUN = runArg ?? '2026-12-07-unresolved-conversion'
const runDir = join(RUNS, RUN)

const VERBAL = new Set(['tense', 'aspect', 'modality', 'mood'])
const CONTENT = new Set(['concept', 'name', 'text', 'either', 'topic', 'whole'])
const BE_FORMS = /\b(?:am|is|are|was|were|be|been|being|isn't|aren't|wasn't|weren't|ain't)\b|\w'(?:s|re|m)\b/iu
const unq = raw => raw.startsWith('"') ? JSON.parse(raw) : raw

/** The criteria of a pronoun, pointing word or "one"/"ones" from its row of lexicon/en.goal; null for another word. */
function criteriaOfWord(word) {
  const w = word.toLowerCase()
  const row = rowOf(w, 'pronoun') ?? rowOf(w, 'demonstrative') ?? rowOf(w, 'substitute')
  if (!row) return null
  const person = one(row, 'person')
  if (person === 'user' || person === 'assistant') return null
  const number = one(row, 'number') ?? 'plural', referent = one(row, 'referent'), gender = one(row, 'gender')
  return [['quantity', number === 'singular' ? '1' : 'several'], ...(referent === 'person' ? [['animacy', 'human']] : referent === 'thing' ? [['animacy', 'nonhuman']] : []),
    ...(gender ? [['gender', gender]] : [])]
}
const pointing = w => /^(?:this|that|these|those)$/iu.test(w)

/** The old forms of one wire: [{rule, certain, slots (the new slots)}] (at most one change per wire). */
function changeOf(wire, input) {
  const keys = new Set(wire.slots.map(([k]) => k))
  const concept = wire.slots.find(([k]) => k === 'concept')?.[1]
  const word = concept && concept.startsWith('"') ? unq(concept) : null
  const isQuery = wire.type === 'semantic-goal.query'
  // pronoun kept as the content word
  if (word && (grammarWord(word)?.outcomes.includes('reference') || isClass(word, 'pronoun') || isClass(word, 'demonstrative') || rowOf(word.toLowerCase(), 'substitute'))) {
    const rest = wire.slots.filter(([k]) => k !== 'concept')
    if (pointing(word) && rest.some(([k, v]) => k === 'possessor' && v === 'assistant'))
      return {rule: 'reply', certain: true, slots: replySlots(rest)}
    const criteria = criteriaOfWord(word)
    if (!criteria) return {rule: 'pronoun', certain: false, slots: [...rest.filter(([k]) => !k.startsWith('inferred')), ['quantity', '1']]}
    const own = criteria.filter(([k]) => !rest.some(([r]) => r === k))
    return {rule: 'pronoun', certain: true, slots: [...own, ...rest], type: 'semantic-goal.query'}
  }
  if ([...keys].some(k => CONTENT.has(k))) return null
  // the unseen reply with no head word
  if (isQuery && wire.slots.length && wire.slots.every(([k, v]) => k === 'possessor' && v === 'assistant'))
    return {rule: 'reply', certain: true, slots: replySlots(wire.slots)}
  // "how much" with no noun
  if (wire.slots.some(([k, v]) => k === 'quantity' && v === 'asked') && ![...keys].some(k => VERBAL.has(k)))
    return {rule: 'amount', certain: !['more', 'less', 'most', 'least'].some(k => keys.has(k)), slots: [['concept', '"amount"'], ...wire.slots]}
  // a statement or question with no head word: "be"
  if ([...keys].some(k => VERBAL.has(k)) || wire.slots.some(([k, v]) => k === 'polarity' && v === 'asked'))
    return {rule: 'be', certain: BE_FORMS.test(input) && !keys.has('modality'), slots: [['concept', '"be"'], ...wire.slots]}
  return null
}
const replySlots = rest => [['concept', '"reply"'], ['possessor', 'assistant'], ...rest.filter(([k, v]) => !(k === 'possessor' && v === 'assistant') && k !== 'inferred'),
  ['inferred', 'concept'], ['inferred', 'possessor']]

/** Convert one circuit: {sop, rules, certain} or null when nothing changes. Wires keep their order and ids. */
export function convertCircuit(sop, input) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return null }
  const rules = [], lines = []
  let certain = true
  for (const w of wires) {
    const c = changeOf(w, input)
    if (!c) { lines.push(['@' + w.id + ' ' + w.type, ...w.slots.map(([k, v]) => k + '=' + v)].join(' ')); continue }
    rules.push(c.rule); certain &&= c.certain
    // inferred last, as the writer does
    const slots = [...c.slots.filter(([k]) => k !== 'inferred'), ...c.slots.filter(([k]) => k === 'inferred')]
    lines.push(['@' + w.id + ' ' + (c.type ?? w.type), ...slots.map(([k, v]) => k + '=' + v)].join(' '))
  }
  return rules.length ? {sop: lines.join('\n'), rules: [...new Set(rules)], certain} : null
}

// ---- the eval tables
const csvFiles = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] }).sort()
function readTable(file) {
  const text = readFileSync(file, 'utf8'), [header, ...rows] = readCsv(text)
  return {file, header, rows: rows.filter(r => r.length > 1), newline: text.includes('\r\n') ? '\r\n' : '\n'}
}
/** Every circuit cell of a row: [{cell, sop, set(newSop)}]. */
function cellsOf(t, row) {
  const at = n => t.header.indexOf(n), out = []
  const typedAt = at('typed'), typed = typedAt >= 0 && row[typedAt] ? JSON.parse(row[typedAt]) : null
  t.header.forEach((h, i) => {
    if (!/^goal\d+$/u.test(h) || !row[i]?.trim()) return
    out.push({cell: h, sop: row[i], set: s => { row[i] = s }})
    if (typed?.[h]) out.push({cell: 'typed.' + h, sop: typed[h], set: s => { typed[h] = s; row[typedAt] = JSON.stringify(typed) }})
  })
  const ai = at('accepted_goals')
  if (ai >= 0 && row[ai]?.trim()) {
    const list = JSON.parse(row[ai])
    list.forEach((sop, k) => out.push({cell: `accepted_goals[${k}]`, sop, accepted: true,
      set: s => { list[k] = s; row[ai] = JSON.stringify(list.filter(x => x !== null)) }}))
  }
  return out
}
function noteOf(t, row) {
  let ui = t.header.indexOf('unresolved')
  if (ui < 0) { t.header.push('unresolved'); ui = t.header.length - 1; for (const r of t.rows) while (r.length < t.header.length) r.push('') }
  while (row.length < t.header.length) row.push('')
  const note = row[ui] ? JSON.parse(row[ui]) : {}
  return {note, save: () => { row[ui] = Object.keys(note).length ? JSON.stringify(note) : '' }}
}
const save = t => { for (const r of t.rows) while (r.length < t.header.length) r.push(''); writeFileSync(t.file, writeCsv(t.header, t.rows, t.newline)) }

// The evaluation pool, and the hand-written examples that fix the form (semantic-goal/examples: prompts, unit tests).
const tables = [...csvFiles(SG_EVAL), ...csvFiles(SG_EXAMPLES)].map(readTable)
const field = (t, row, n) => row[t.header.indexOf(n)] ?? ''

if (mode === 'scan' || mode === 'convert') {
  const counts = {}, examples = {}, uncertain = []
  let circuits = 0, changedCells = 0, changedRows = 0
  for (const t of tables) {
    let dirty = false
    for (const row of t.rows) {
      const input = field(t, row, 'input'), context = field(t, row, 'context')
      let rowChanged = false
      for (const c of cellsOf(t, row)) {
        circuits++
        const conv = convertCircuit(c.sop, input)
        if (!conv) continue
        // An accepted goal that kept a pronoun was accepted when the old judge did not ask whether the text names the
        // thing; under the new rules an unresolved query is wrong when it does: a fresh verdict decides.
        if (c.accepted && conv.rules.includes('pronoun')) conv.certain = false
        const kind = (c.accepted ? 'accepted_goals' : 'label') + ' ' + conv.rules.join('+') + ' ' + (conv.certain ? 'certain' : 'uncertain')
        counts[kind] = (counts[kind] ?? 0) + 1
        ;(examples[kind] ??= []).length < 3 && examples[kind].push(input.slice(0, 90).replace(/\n/gu, ' ') + '\n      ' + c.sop.replace(/\n/gu, '\n      ') + '\n   -> ' + conv.sop.replace(/\n/gu, '\n      '))
        if (!conv.certain) { uncertain.push({context, input, goals: [conv.sop], cell: c.cell, file: t.file, old: c.sop, rules: conv.rules}); continue }
        if (mode === 'convert') {
          const {note, save: keep} = noteOf(t, row)
          note[c.cell] = {rules: conv.rules, old: c.sop, by: 'certain'}
          c.set(conv.sop); keep(); dirty = rowChanged = true; changedCells++
        }
      }
      if (rowChanged) changedRows++
    }
    if (dirty && named.write) save(t)
  }
  console.log(`${tables.length} tables, ${circuits} circuits`)
  for (const [k, n] of Object.entries(counts).sort()) {
    console.log(String(n).padStart(5) + '  ' + k)
    if (named.examples) for (const e of examples[k]) console.log('   ' + e)
  }
  if (mode === 'convert') {
    mkdirSync(runDir, {recursive: true})
    writeFileSync(join(runDir, 'uncertain.jsonl'), uncertain.map(r => JSON.stringify(r)).join('\n') + (uncertain.length ? '\n' : ''))
    console.log(`certain: ${changedCells} cells in ${changedRows} rows ${named.write ? 'written' : '(not written: --write)'}; uncertain: ${uncertain.length} -> ${join(runDir, 'uncertain.jsonl')}`)
  }
} else if (mode === 'apply') {
  const finals = finalGoals(judgeRules(undefined, {complete: true}).name)
  const byText = new Map()
  for (const u of readFileSync(join(runDir, 'uncertain.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))) byText.set(JSON.stringify([u.file, u.input, u.cell, u.old]), u)
  const tally = {accepted: 0, rejected: 0, open: 0}, queue = []
  for (const t of tables) {
    let dirty = false
    for (const row of t.rows) {
      const input = field(t, row, 'input'), context = field(t, row, 'context')
      for (const c of cellsOf(t, row)) {
        const u = byText.get(JSON.stringify([t.file, input, c.cell, c.sop]))
        if (!u) continue
        const v = finals.get(JSON.stringify([context, input, goalCore(u.goals[0])]))
        const verdict = (v?.first ?? v?.final)?.verdict
        if (!verdict) { tally.open++; continue }
        const {note, save: keep} = noteOf(t, row)
        if (verdict === 'accepted') { tally.accepted++; note[c.cell] = {rules: u.rules, old: c.sop, by: 'qwen'}; c.set(u.goals[0]) }
        // never removed (owner, 2026-12-08): the old circuit stays, the proposal is queued for a stronger rewrite
        else if (c.accepted) { tally.rejected++; note[c.cell] = {rules: u.rules, old: c.sop, by: 'qwen', queued: 'stronger rewrite', proposal: u.goals[0]}; queue.push({...u, context}) }
        else { tally.rejected++; note[c.cell] = {rules: u.rules, old: c.sop, by: 'qwen', kept: 'proposal rejected: ' + u.goals[0]} }
        keep(); dirty = true
      }
    }
    if (dirty && named.write) save(t)
  }
  if (named.write && queue.length) writeFileSync(join(runDir, 'rewrite-queue.jsonl'), queue.map(r => JSON.stringify(r)).join('\n') + '\n')
  console.log(JSON.stringify(tally) + (named.write ? ' (written)' : ' (not written: --write)') + (queue.length ? `; ${queue.length} queued for a stronger rewrite` : ''))
} else {
  console.error('Usage: convert-unresolved.mjs scan | convert [--write] | apply [run] [--write]  (--examples 1 with scan)')
  process.exit(2)
}
