// Mine the roles that written labels give to the things after linking words, beside the role the rules give them, on
// TRAINING-side rows read by brainVSS (never an evaluation draw). For every syntax.relation with a marker in a piece of
// the input: the host (a clause: its verb in base form; a nominal: "thing"), the thing's head word, and the key that
// holds that head word in the label goals and in the rules' goals (an automatic alignment by base form; "not found"
// when the word is not on any role). Used to order the candidate roles of linking.sop and to find the conditions
// that decide them (strategies/goal-rules/clauses.mjs, linkRole).
//   node tests/benchmark/semantic-goal/mine-linking.mjs <rows.csv> <dir with syntax.brainvss.*.jsonl> <baseline.<tag>.jsonl> > <out.jsonl>
import {readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {readCsv} from '../syntax/lib.mjs'
import {parseCircuit} from '../../../lib/syntax.mjs'
import {parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {nounBase, verbBase} from '../../../lib/goal-words.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'

const [rowsFile, dir, baselineFile] = process.argv.slice(2)
const lower = s => (s ?? '').toLowerCase()
const syntax = new Map()
for (const f of readdirSync(dir).filter(f => /^syntax\.brainvss\.\d+\.jsonl$/u.test(f)))
  for (const line of readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); if (r.sop) syntax.set(r.text, r.sop) }
const [header, ...body] = readCsv(readFileSync(rowsFile, 'utf8'))
const rules = new Map(readFileSync(baselineFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => [JSON.stringify([r.context ?? '', r.input]), r.goals]))
const ROLE_KEYS = new Set(['agent', 'theme', 'recipient', 'possessor', 'whole', 'location', 'time', 'source', 'destination', 'beneficiary', 'instrument',
  'manner', 'cause', 'concession', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier', 'standard', 'exception', 'property', 'unit',
  'rate', 'either', 'given', 'depends'])
const stem = w => lower(w).replace(/[^\p{L}\p{N}]/gu, '')
const forms = w => new Set([stem(w), stem(nounBase(lower(w)).lemma), stem(verbBase(lower(w)).lemma)])
/** The key holding a word in a list of goal circuits: a value equal to it, or a reference to a wire whose concept or
 * name is it (followed through a holder wire with no head word, as relation=until or between make). */
function keyOf(goals, word) {
  const want = forms(word)
  for (const sop of goals) {
    let wires
    try { wires = parseGoalCircuit(sop) } catch { continue }
    const byId = new Map(wires.map(w => [w.id, w]))
    const heads = w => w.slots.filter(([k]) => k === 'concept' || k === 'name').map(([, raw]) => stem(JSON.parse(raw)))
    const holds = (id, depth = 0) => {
      const w = byId.get(id)
      if (!w || depth > 2) return false
      if (heads(w).some(h => want.has(h) || [...want].some(x => x && h.split(/\s+/u).includes(x)))) return true
      return !w.slots.some(([k]) => k === 'concept' || k === 'name') && w.slots.some(([k, raw]) => raw.startsWith('$') && holds(raw.slice(1), depth + 1))
    }
    for (const w of wires) for (const [k, raw] of w.slots) {
      if (!ROLE_KEYS.has(k)) continue
      if (raw.startsWith('"') && want.has(stem(JSON.parse(raw)))) return k
      if (raw.startsWith('$') && holds(raw.slice(1))) return k
    }
  }
  return 'not found'
}
for (const row of body) {
  if (row.length < 2) continue
  const context = row[header.indexOf('context')], input = row[header.indexOf('input')]
  const labels = row.filter((c, k) => header[k].startsWith('goal') && c.trim())
  const out = rules.get(JSON.stringify([context ?? '', input])) ?? []
  for (const piece of goalRules.piecesOf(input)) {
    const sop = syntax.get(piece.text)
    if (!sop) continue
    let wires
    try { wires = parseCircuit(sop) } catch { continue }
    const byId = new Map(wires.map(w => [w.id, w]))
    const val = (w, key) => { const s = w?.slots.find(([k]) => k === key); return s ? (s[1].startsWith("\"") ? JSON.parse(s[1]) : s[1]) : null }
    const vals = (w, key) => (w?.slots ?? []).filter(([k]) => k === key).map(([, raw]) => JSON.parse(raw))
    const ref = (w, key) => w?.slots.find(([k]) => k === key)?.[1]?.slice(1)
    for (const r of wires.filter(w => w.type === 'syntax.relation')) {
      const marker = vals(r, 'marker').join(' ')
      if (!marker) continue
      const from = byId.get(ref(r, 'from')), to = byId.get(ref(r, 'to'))
      if (!from || !to) continue
      const host = from.type === 'syntax.clause' ? 'event' : from.type === 'syntax.nominal' ? 'thing' : from.type
      const verb = from.type === 'syntax.clause' ? verbBase(lower((val(from, 'verb') ?? '').split(/\s+/u)[0])).lemma : null
      const hostHead = from.type === 'syntax.nominal' ? lower(val(from, 'head')) : null
      const target = to.type === 'syntax.nominal' ? 'nominal' : to.type === 'syntax.clause' ? 'clause:' + (val(to, 'form') ?? '') : to.type.replace('syntax.', '')
      let head = to.type === 'syntax.nominal' ? val(to, 'head') : to.type === 'syntax.clause' ? (val(to, 'verb') ?? '').split(/\s+/u).at(-1) : null
      if (to.type === 'syntax.coordination') { const c = byId.get(ref(to, 'conjunct')); head = val(c, 'head') ?? (val(c, 'verb') ?? '').split(/\s+/u).at(-1) }
      if (!head) continue
      head = head.split(/\s+/u).at(-1)
      console.log(JSON.stringify({marker: lower(marker), host, verb, hostHead, target, head, deps: vals(to, 'dependent'),
        label: keyOf(labels, head), rules: keyOf(out, head), piece: piece.text.slice(0, 160)}))
    }
  }
}
