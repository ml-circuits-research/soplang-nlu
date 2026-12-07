// Run the goal-rules strategy (draft 1) on the fixed sample of real sessions and count what it does, without judging
// meaning. It reads NO text with a syntax reader: every part comes from the syntax cache written by the draft-0 run
// (<out>/syntax-cache.jsonl, spaCy en_core_web_trf on the CPU); a part that is not in the cache is counted as unread.
//   node tests/benchmark/semantic-goal/real-sample.mjs [label] [--out $SOP_NLU_LOCAL_DATA/semantic-goal/real-sample-1]
// Sample (<out>/sample.jsonl, written by the draft-0 run): 300 rows of webmeet-dataset/semantic-goal/train,
// 100 GSM8K, 100 WildChat, 50 + 50 OpenAssistant (empty and non-empty context); real-pending-eval is never read.
// Writes <out>/goals.<label>.jsonl, <out>/counts.<label>.json and <out>/reading.<label>.md (30 goals for reading).
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {goalSchema, parseGoalCircuit, validateGoals, valuesOf} from '../../../lib/semantic-goal.mjs'
import {createGoalSession, messagesOf} from '../../../lib/goal-session.mjs'
import {vagueWord} from '../../../lib/goal-words.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const packageRoot = join(here, '../../..')
const args = process.argv.slice(2)
const label = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--out') ?? 'draft1'
const out = resolve(packageRoot, args.includes('--out') ? args[args.indexOf('--out') + 1] : LOCAL_DATA + '/semantic-goal/real-sample-1')
const sha = text => createHash('sha256').update(text, 'utf8').digest('hex')
const clip = (text, n) => text.length > n ? text.slice(0, n - 1) + '…' : text
const tally = (list, key = x => x) => list.reduce((m, x) => (m[key(x)] = (m[key(x)] ?? 0) + 1, m), {})
const sorted = object => Object.fromEntries(Object.entries(object).sort((a, b) => b[1] - a[1]))

const rows = readFileSync(join(out, 'sample.jsonl'), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
const cache = new Map()
for (const line of readFileSync(join(out, 'syntax-cache.jsonl'), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); cache.set(r.text, r) }
const misses = []
const reader = {
  async propose(text) {
    const hit = cache.get(text)
    if (!hit) { misses.push(text); return {candidates: [], error: 'not in the syntax cache'} }
    return hit.sop ? {candidates: [{sop: hit.sop}], error: null} : {candidates: [], error: hit.error}
  }
}

// The linking words the schema declares as keys (the undecided ones), and the role keys.
const LINKING = new Set(goalSchema.order.slice(goalSchema.order.indexOf('depends') + 1))
const ROLES = new Set(['agent', 'theme', 'recipient', 'possessor', 'location', 'time', 'source', 'destination', 'beneficiary', 'instrument', 'manner',
  'cause', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier'])

const results = [], decisions = [], stats = {}
for (const row of rows) {
  const session = await createGoalSession({strategy: goalRules, reader})
  const missesBefore = misses.length
  let goals = [], error = null
  try {
    for (const message of messagesOf(row.context)) await session.send(message)
    const turn = session.memory.turns?.length ?? 0
    ;({goals, error} = await session.send({role: 'request', text: row.input}))
    for (const d of session.memory.decisions ?? []) decisions.push({...d, source: row.source, inInput: d.part !== null && session.memory.parts[d.part]?.turn === turn})
    for (const [k, v] of Object.entries(session.memory.stats ?? {})) {
      if (typeof v === 'number') stats[k] = (stats[k] ?? 0) + v
      else for (const [w, n] of Object.entries(v)) { stats[k] ??= {}; stats[k][w] = (stats[k][w] ?? 0) + n }
    }
  } catch (e) { error = 'strategy failed: ' + e.message }
  await session.close()
  const check = validateGoals({context: row.context, input: row.input, goals: goals.map(g => g.sop)})
  results.push({source_id: row.source_id, stratum: row.stratum, source: row.source, unread: misses.length - missesBefore, error, goals: goals.map(g => g.sop),
    kinds: goals.map(g => g.kind), valid: check.valid, findings: check.findings.map(f => ({check: f.check, code: f.code, word: f.word ?? f.value}))})
}
writeFileSync(join(out, `goals.${label}.jsonl`), results.map(r => JSON.stringify(r)).join('\n') + '\n')

// ---- counts
const goalWires = results.flatMap(r => r.goals.map(sop => ({source: r.source, wires: (() => { try { return parseGoalCircuit(sop) } catch { return [] } })()})))
// Own wires of a goal: the goal and its things, not the copies of linked goals (those are counted where they were said).
const ownWires = ({wires}) => {
  if (!wires.length) return []
  const byId = new Map(wires.map(w => [w.id, w])), seen = new Set(), queue = [wires[0].id]
  while (queue.length) {
    const id = queue.shift()
    if (seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    for (const [k, raw] of byId.get(id).slots) if (raw.startsWith('$') && k !== 'given' && k !== 'depends') queue.push(raw.slice(1))
  }
  return wires.filter(w => seen.has(w.id))
}
const own = goalWires.flatMap(g => ownWires(g).map(w => ({...w, source: g.source})))
const slots = own.flatMap(w => w.slots.map(([key, raw]) => ({key, raw, w})))
const roleSlots = slots.filter(s => ROLES.has(s.key) || LINKING.has(s.key))
const linkingSlots = roleSlots.filter(s => LINKING.has(s.key))
const undecidedRefs = own.filter(w => w.type === 'semantic-goal.query' && valuesOf(w).some(([k, v]) => k === 'concept' && vagueWord(v)) && w.slots.length === 1)
const allGoals = results.flatMap(r => r.goals.map((sop, i) => ({r, sop, kind: r.kinds[i]})))
const bucket = n => n >= 6 ? '6+' : String(n)
const givensOf = sop => { try { return parseGoalCircuit(sop)[0].slots.filter(([k]) => k === 'given').length } catch { return 0 } }
const dependsOf = sop => { try { return parseGoalCircuit(sop)[0].slots.filter(([k]) => k === 'depends').length } catch { return 0 } }
const inputDecisions = decisions.filter(d => d.inInput)
const decisionSummary = Object.fromEntries(Object.entries(tally(inputDecisions, d => d.kind)).map(([kind, n]) => {
  const list = inputDecisions.filter(d => d.kind === kind)
  return [kind, {decisions: n, candidates: tally(list, d => bucket(d.count)), noCandidate: list.filter(d => d.count === 0).length,
    moreThanOne: list.filter(d => d.count > 1).length, chosen: Object.fromEntries(Object.entries(sorted(tally(list, d => d.chosen ?? '(none)'))).slice(0, 12))}]
}))
const counts = {
  rows: results.length,
  rowsWithUnreadParts: results.filter(r => r.unread).length, unreadParts: misses.length,
  strategyFailures: results.filter(r => r.error?.startsWith('strategy failed')).length,
  rowsWithoutGoal: results.filter(r => !r.goals.length).length,
  goals: allGoals.length,
  goalsPerRow: tally(results, r => bucket(r.goals.length)),
  kinds: sorted(tally(allGoals, g => g.kind)),
  kindsBySource: Object.fromEntries(['gsm8k', 'wildchat', 'oasst2'].map(s => [s, sorted(tally(allGoals.filter(g => g.r.source === s), g => g.kind))])),
  checkerAccepted: results.filter(r => r.valid).length,
  findingsRows: sorted(tally(results.flatMap(r => [...new Set(r.findings.map(f => f.check + '/' + f.code))]))),
  findingsTotal: sorted(tally(results.flatMap(r => r.findings.map(f => f.check + '/' + f.code)))),
  findingWords: Object.fromEntries(['content/content-word-missing', 'grammar/grammar-word-unaccounted', 'invented/invented-word', 'vague/vague-word', 'form/several-words'].map(code =>
    [code, Object.fromEntries(Object.entries(sorted(tally(results.flatMap(r => r.findings.filter(f => f.check + '/' + f.code === code).map(f => String(f.word).toLowerCase()))))).slice(0, 15))])),
  ownWires: own.length, wiresByType: sorted(tally(own, w => w.type.split('.').at(-1))),
  roleKeys: roleSlots.length, linkingKeys: linkingSlots.length,
  linkingShare: +(linkingSlots.length / Math.max(1, roleSlots.length)).toFixed(3),
  linkingByWord: sorted(tally(linkingSlots, s => s.key)),
  roleKeysByKey: sorted(tally(roleSlots.filter(s => ROLES.has(s.key)), s => s.key)),
  undecidedReferenceQueries: undecidedRefs.length, undecidedByWord: sorted(tally(undecidedRefs, w => valuesOf(w)[0][1].toLowerCase())),
  attachments: own.filter(w => w.type === 'semantic-goal.attachment').length,
  attachmentGoals: allGoals.filter(g => g.kind === 'attachment').length,
  attachmentConcepts: sorted(tally(own.filter(w => w.type === 'semantic-goal.attachment'), w => valuesOf(w).find(([k]) => k === 'concept')?.[1] ?? '-')),
  givensPerRequest: tally(allGoals.filter(g => g.kind === 'query' || g.kind === 'task'), g => bucket(givensOf(g.sop))),
  goalsWithDepends: allGoals.filter(g => dependsOf(g.sop) > 0).length,
  decisionsInInput: decisionSummary,
  strategyStats: stats
}
writeFileSync(join(out, `counts.${label}.json`), JSON.stringify(counts, null, 1) + '\n')
console.log(JSON.stringify(counts, null, 1))

// ---- 30 goals for reading: 10 per source, ranked by SHA-256 of source_id and goal number
const byRow = new Map(rows.map(r => [r.source_id, r]))
const lines = [`# Goals for reading (${label})`, '']
for (const source of ['gsm8k', 'wildchat', 'oasst2']) {
  const pick = results.filter(r => r.source === source).flatMap(r => r.goals.map((sop, i) => ({r, sop, i})))
    .sort((a, b) => sha('reading-2\0' + a.r.source_id + '\0' + a.i) < sha('reading-2\0' + b.r.source_id + '\0' + b.i) ? -1 : 1).slice(0, 10)
  for (const {r, sop, i} of pick) {
    const row = byRow.get(r.source_id)
    lines.push(`## ${source} ${r.source_id} goal ${i + 1}/${r.goals.length}`, '',
      row.context ? 'CONTEXT: ' + clip(row.context, 400).replace(/\n+/gu, ' / ') : 'CONTEXT: (none)',
      'INPUT: ' + clip(row.input, 700).replace(/\n+/gu, ' / '), '', '```', sop.split('\n').slice(0, 30).join('\n'), '```', '')
  }
}
writeFileSync(join(out, `reading.${label}.md`), lines.join('\n'))
