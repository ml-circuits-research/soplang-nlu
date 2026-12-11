// Paired comparison of two rule versions on the same rows, judging ONLY the goal circuits that differ, through pworker's
// virtual model `judge` as one `pworker job batch` (many goals of several rows in one call), with the official rules of
// complete wires (judge-rules.mjs, as run-official.mjs judge). Verdicts go to the store of judged circuits
// (judged-store.mjs; set SEMANTIC_GOAL_JUDGED to a store of the experiment's own).
//   node tests/benchmark/semantic-goal/judge-differing.mjs prepare <A baseline.jsonl> <B baseline.jsonl> <dir> [--per 10] [--chars 24000]  [--rules <judge-rules file>]
//        -> <dir>/items.jsonl (the differing goals not judged yet), <dir>/requests.jsonl (one chat request per call)
//   pworker job batch --model judge --kind goal-judge --in <dir>/requests.jsonl --out <dir>/answers.jsonl --purpose semantic-goal-judge
//   node tests/benchmark/semantic-goal/judge-differing.mjs store <dir> <run name>     (answers -> verdict store)
//   node tests/benchmark/semantic-goal/judge-differing.mjs compare <A baseline.jsonl> <B baseline.jsonl> [--show 5] [--level flexible]
// A goal differs when its core (goalCore) is in one version of a row and not in the other. compare: goals accepted only
// in A's differing goals and only in B's; per row the net change (accepted in B's minus in A's); a two-sided exact sign
// test over the rows whose net change is not zero.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {checkComplete, goalCore, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {messagesOf} from '../../../lib/goal-session.mjs'
import {LOCAL_JUDGE, appendJudged, finalGoals, goalKey, goalRecord, readJudged} from './judged-store.mjs'
import {judgeRules} from './judge-rules.mjs'
import {levelOf} from './levels.mjs'
import {engineLabel, mergeEngines} from '../llm-engine.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode] = files
const {text: RULES, name: RULES_NAME, answer: ANSWER} = judgeRules(named.rules, {complete: true})
const jsonl = f => readFileSync(resolve(f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const core = s => { try { return goalCore(s) } catch { return null } }
const rowKey = r => JSON.stringify([r.context ?? '', r.input])

// --links ignore (compare only; 2026-12-09, goal segmentation): a goal differs only when its own wires differ, not when
// only its given/depends links changed (a new statement before a request adds a given link to the request; judging
// that request again measured the judge's variance, not the change)
const ownCore = sop => {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return core(sop) }
  const own = new Set(ownIds(wires))
  return JSON.stringify(wires.filter(w => own.has(w.id)).map(w => [w.id, w.type, w.slots.filter(([k]) => k !== 'given' && k !== 'depends')]))
}
/** Per row of A: the goals of A not in B and of B not in A (by core). */
function differing(aFile, bFile) {
  const b = new Map(jsonl(bFile).map(r => [rowKey(r), r])), out = []
  const key = named.links === 'ignore' ? ownCore : core
  for (const ra of jsonl(aFile)) {
    const rb = b.get(rowKey(ra))
    if (!rb) continue
    const ca = new Map(ra.goals.map(s => [key(s) ?? s, s])), cb = new Map(rb.goals.map(s => [key(s) ?? s, s]))
    const onlyA = [...ca].filter(([c]) => !cb.has(c)).map(([, s]) => s), onlyB = [...cb].filter(([c]) => !ca.has(c)).map(([, s]) => s)
    if (onlyA.length || onlyB.length) out.push({context: ra.context ?? '', input: ra.input, onlyA, onlyB})
  }
  return out
}

// ---- the prompt: the same rules and answer format as local-wire-judge.mjs wires, with several items (a session and
// an input each) in one call; goals are numbered across the call.
const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' […] ' + t.slice(-n * 0.4) : t
const contextBlock = context => {
  const ms = messagesOf(context)
  return ms.length ? ms.map((m, k) => `[message ${k + 1}, ${m.role === 'request' ? 'user' : m.role}] ${clip(m.text, 3000)}`).join('\n') : '(none: the input is the first message)'
}
const GAP_TEXT = {fragment: 'holds no content word (a fragment)', 'no-verb': 'a statement or question with no verb', 'no-content': 'holds no content word',
  'missing-doer': 'its verb needs a doer and has none', 'missing-object': 'its verb needs an object and has none',
  'dangling-reference': 'refers to no wire', 'undecided-reference': 'a pronoun or pointing word left as the content word'}
const checkerLines = (goal, ids) => [...new Map(checkComplete(goal).filter(f => ids.includes(f.wire)).map(f => [f.wire + f.gap, f])).values()].map(f => `checker: ${f.wire} ${GAP_TEXT[f.gap] ?? f.gap}`).join('\n')
function ownIds(wires) {
  const byId = new Map(wires.map(w => [w.id, w])), seen = new Set(), queue = [wires[0]?.id]
  while (queue.length) {
    const id = queue.shift()
    if (!id || seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    for (const [k, raw] of byId.get(id).slots) if (raw.startsWith('$') && k !== 'given' && k !== 'depends') queue.push(raw.slice(1))
  }
  return wires.filter(w => seen.has(w.id)).map(w => w.id)
}
const shortText = sop => sop.replace(/text=("(?:[^"\\]|\\.)*")/gu, (all, raw) => {
  let t; try { t = JSON.parse(raw) } catch { return all }
  return t.length < 120 ? all : `text=«${t.slice(0, 50).replace(/\n/gu, ' ')}…${t.slice(-40).replace(/\n/gu, ' ')}» (${t.length} characters)`
})
// The paragraph on how to judge of rules v2 and older; a complete rules file (judge-rules.mjs, v3) brings its own.
const HOW_V2 = "HOW TO ANSWER. Judge each goal only against its own item (its session and input). Judge each wire of each goal by itself: is this wire a plausible part of what the user meant, under the RULES? Check its type, its concept, each key and value, and every reference: a $id, or a value that stands for a pronoun or \"the X\". A reference must be the thing the user meant; a thing the shown text does not hold must stay an undecided query, not be bound to something else. A linking word written as a key (for=, in=, of=, with=, …) is cause form. A reasonable reading is acceptable even if you would write it differently. Judge only what the wire itself says; a problem of another wire is reported on that wire. In a goal, the wires after its own wires are copies of linked goals: do not judge them, but judge on @g1 whether its given/depends links are right (cause link). Goals are judged each by itself."
const CAUSES = ['type', 'role', 'reference', 'missing', 'invented', 'grammar', 'form', 'link']
function prompt(groups) {
  let k = 0
  const items = groups.map((g, i) => `=== ITEM ${i + 1}
SESSION. Earlier messages (context):
${contextBlock(g.context)}

INPUT (the user's new message):
${clip(g.input, 6000)}

GOAL CIRCUITS of item ${i + 1}:
${g.goals.map(b => { k++; const c = checkerLines(b.goal, b.ids); return `--- goal ${k} (wires to judge: ${b.ids.join(' ')})\n${shortText(b.goal)}${c ? '\n' + c : ''}` }).join('\n')}`)
  return `You check goal circuits of the semantic-goal layer, WIRE BY WIRE. The RULES of the form come first (the same in every call), then several ITEMS: each item is a session and an input of its own, with goal circuits written for that input.

RULES:
${RULES}
${ANSWER ? 'HOW TO ANSWER. Judge each goal only against its own item (its session and input). ' + ANSWER.replace(/^HOW TO ANSWER\.\s*/u, '') : HOW_V2}
Answer with lines only, nothing else: no headings, and do not copy the wire, write only its id. Goals are numbered across the items. For goal <k>, one line per wire listed for it, in that order:
<k> <wire> ok
<k> <wire> wrong <cause> «<the words of the input concerned>» <at most 12 words why>
cause is one of: ${CAUSES.join(', ')}
Example of the start of an answer: "1 g1 ok", "1 q1 wrong reference «it» the thing meant is the report", "1 GOAL ok", "2 g1 ok".
Then one line for goal <k> as a whole:
<k> GOAL ok                       (it is one goal of the input: not several merged, not a piece of one)
<k> GOAL wrong merged|split|none  <at most 12 words why>   (none: the input states or asks no such thing)

${items.join('\n\n')}
`
}

/** The answer lines of a call (as local-wire-judge.mjs readWires), for the goals of the call in order. */
function readWires(answer, batch) {
  const found = batch.map(() => ({wires: new Map(), goalOk: null, goalCause: null}))
  let current = batch.length === 1 ? 1 : null
  for (const raw of (answer ?? '').split('\n')) {
    const line = raw.trim().replace(/^[-*]\s*/u, '').replace(/\*\*/gu, '').replace(/^<g?(\d+)>\s*/u, '$1 ').replace(/^goal\s+(\d+)[:.]?\s+(?=\S+\s.*\b(?:ok|wrong)\b)/iu, '$1 ')
    const head = /^(?:-+\s*)?goal\s+(\d+)\b[^@]*$/iu.exec(line)
    if (head) { current = Number(head[1]); continue }
    const g = /^(?:(\d+)[.:)]?\s+)?GOAL\s+(ok|wrong)\b\s*(\w+)?/iu.exec(line)
    if (g) { const f = found[Number(g[1] ?? current) - 1]; if (f) { f.goalOk = g[2].toLowerCase() === 'ok'; f.goalCause = f.goalOk ? null : (g[3] ?? 'other').toLowerCase() } continue }
    const m = /^(?:(\d+)[.:)]?\s+)?@?([A-Za-z][A-Za-z0-9_-]*)\b(.*?)\s(ok|wrong)\b\s*(\w+)?\s*(?:«([^»]*)»)?\s*(.*)$/iu.exec(line)
    if (!m) continue
    const k = Number(m[1] ?? current), f = found[k - 1], b = batch[k - 1]
    if (!f || !b.ids.includes(m[2]) || f.wires.has(m[2])) continue
    const ok = m[4].toLowerCase() === 'ok', cause = ok ? null : (CAUSES.includes((m[5] ?? '').toLowerCase()) ? m[5].toLowerCase() : 'other')
    f.wires.set(m[2], {id: m[2], ok, cause, words: m[6] ?? null, why: ok ? null : m[7]?.trim() ?? null})
  }
  return found.map((f, k) => ({wires: batch[k].ids.map(id => f.wires.get(id) ?? {id, ok: null, cause: null}), goalOk: f.goalOk, goalCause: f.goalCause}))
}

if (mode === 'prepare') {
  const [, aFile, bFile, dir] = files
  const per = Number(named.per ?? 10), maxChars = Number(named.chars ?? 24000)
  const stored = new Set(readJudged({kind: 'goal'}).map(goalKey))
  const items = []
  for (const d of differing(aFile, bFile)) for (const goal of new Set([...d.onlyA, ...d.onlyB])) {
    if (stored.has(goalKey({context: d.context, input: d.input, sop: goal, rules: RULES_NAME}))) continue
    let wires
    try { wires = parseGoalCircuit(goal) } catch { wires = [] }
    const ids = ownIds(wires)
    if (ids.length) items.push({context: d.context, input: d.input, goal, ids})
  }
  // Calls: whole rows in order, at most `per` goals and about `chars` characters of items each.
  const calls = []
  let cur = null
  const size = it => (it.context?.length ?? 0) + Math.min(it.input.length, 6000) + it.goal.length
  for (const it of items) {
    const key = rowKey(it)
    if (!cur || cur.goals >= per || cur.chars + size(it) > maxChars && cur.goals) cur = calls[calls.push({groups: [], goals: 0, chars: 0}) - 1]
    let g = cur.groups.at(-1)
    if (!g || rowKey(g) !== key) { g = {context: it.context, input: it.input, goals: []}; cur.groups.push(g); cur.chars += (it.context?.length ?? 0) + Math.min(it.input.length, 6000) }
    g.goals.push({goal: it.goal, ids: it.ids}); cur.goals++; cur.chars += it.goal.length
  }
  mkdirSync(dir, {recursive: true})
  writeFileSync(join(dir, 'items.jsonl'), calls.map((c, i) => JSON.stringify({id: 'c' + i, groups: c.groups})).join('\n') + '\n')
  writeFileSync(join(dir, 'requests.jsonl'), calls.map((c, i) => JSON.stringify({id: 'c' + i, messages: [{role: 'user', content: prompt(c.groups)}],
    temperature: 0, reasoning_effort: 'none', max_tokens: 600 + 60 * c.groups.reduce((s, g) => s + g.goals.reduce((t, b) => t + b.ids.length + 1, 0), 0)})).join('\n') + '\n')
  console.log(JSON.stringify({goals: items.length, calls: calls.length, rules: RULES_NAME}))
}

if (mode === 'store') {
  const [, dir, run] = files
  const calls = new Map(jsonl(join(dir, 'items.jsonl')).map(c => [c.id, c]))
  const stored = new Set(readJudged({kind: 'goal'}).map(goalKey))
  const date = new Date().toISOString().slice(0, 10)
  let n = 0, failed = 0, records = 0
  for (const a of jsonl(join(dir, 'answers.jsonl'))) {
    const c = calls.get(a.id)
    if (!c) continue
    if (!a.ok) { failed++; continue }
    const batch = c.groups.flatMap(g => g.goals.map(b => ({...b, context: g.context, input: g.input})))
    const split = new Set((a.split_items ?? []).map(Number))
    const judge = engineLabel(LOCAL_JUDGE, mergeEngines(a.upstream ?? null))
    const recs = readWires(a.content, batch).map((v, k) => {
      const rec = goalRecord({context: batch[k].context, input: batch[k].input, goal: batch[k].goal, ...v}, {rules: RULES_NAME, date, run, source: 'judge-differing', judge})
      return split.has(k + 1) ? {...rec, verdict: 'rejected', grade: rec.verdict === 'rejected' ? rec.grade : 'split', note: `split between engines${rec.note ? ': ' + rec.note : ''}`, split: true} : rec
    })
    records += appendJudged(run, recs, stored); n++
  }
  console.log(JSON.stringify({calls: n, failed, records}))
}

if (mode === 'compare') {
  const [, aFile, bFile] = files
  const finals = finalGoals(RULES_NAME)
  // --level flexible|normal (2026-12-09, goal types): a goal counts as accepted when the judge's per-wire verdicts put it
  // at that level or above (levels.mjs), rejected otherwise; default: the judge's whole verdict (perfect)
  const ORDER = {perfect: 3, normal: 2, flexible: 1, below: 0}
  const verdict = (d, sop) => {
    const e = finals.get(JSON.stringify([d.context, d.input, core(sop)]))
    if (!e) return 'unjudged'
    if (!named.level || named.level === 'perfect' || !['accepted', 'rejected'].includes(e.final.verdict)) return e.final.verdict
    return ORDER[levelOf(e.final).level] >= ORDER[named.level] ? 'accepted' : 'rejected'
  }
  // rejectedA/B and betterNet/worseNet/pNet (2026-12-09, goal segmentation): a row's score is its accepted minus its
  // rejected differing goals, so a version that drops wrong goals (a pasted text read as statements) is not counted
  // only by what it adds
  const t = {rows: 0, goalsA: 0, goalsB: 0, acceptedA: 0, acceptedB: 0, rejectedA: 0, rejectedB: 0, open: 0, better: 0, worse: 0, betterNet: 0, worseNet: 0}
  const examples = []
  for (const d of differing(aFile, bFile)) {
    t.rows++
    const va = d.onlyA.map(s => verdict(d, s)), vb = d.onlyB.map(s => verdict(d, s))
    t.goalsA += va.length; t.goalsB += vb.length
    t.open += [...va, ...vb].filter(v => v !== 'accepted' && v !== 'rejected').length
    const a = va.filter(v => v === 'accepted').length, b = vb.filter(v => v === 'accepted').length
    t.acceptedA += a; t.acceptedB += b
    if (b > a) t.better++; if (a > b) t.worse++
    const ra = va.filter(v => v === 'rejected').length, rb = vb.filter(v => v === 'rejected').length
    t.rejectedA += ra; t.rejectedB += rb
    if (b - rb > a - ra) t.betterNet++; if (a - ra > b - rb) t.worseNet++
    examples.push({input: d.input.slice(0, 200), A: d.onlyA.map((s, i) => `[${va[i]}] ${s}`), B: d.onlyB.map((s, i) => `[${vb[i]}] ${s}`), net: b - a})
  }
  // two-sided exact sign test over the rows that changed
  const sign = (up, down) => {
    const n = up + down, k = Math.min(up, down)
    let p = 0
    for (let i = 0; i <= k; i++) { let c = 1; for (let j = 0; j < i; j++) c = c * (n - j) / (j + 1); p += c / 2 ** n }
    return n ? Math.min(1, 2 * p) : 1
  }
  t.p = sign(t.better, t.worse)
  t.pNet = sign(t.betterNet, t.worseNet)
  console.log(JSON.stringify(t))
  const show = Number(named.show ?? 0)
  for (const e of examples.filter(e => e.net || named.all === 'yes').slice(0, show)) console.log('\n' + JSON.stringify(e, null, 1))
}
