// The fixed gold set of the semantic-goal layer (2026-12-08; review semantic-goal-agy-proposal.md 4.1).
//   node tests/benchmark/semantic-goal/gold-set.mjs draw [--short 150 --long 75 --context 75]
//   node tests/benchmark/semantic-goal/gold-set.mjs rows <out.jsonl>          the gold rows as {id, kind, context, input}
//   node tests/benchmark/semantic-goal/gold-set.mjs write-rows <out.jsonl>    the rows of the writers' pworker job (sg-gold-write.md):
//        batches of at most 10 turns and about 24,000 characters, each {id, ns, turns, prompt} (prompt: write-goals.mjs head())
//   node tests/benchmark/semantic-goal/gold-set.mjs writers <job results.jsonl> <write rows.jsonl> <out.jsonl>
//        the writers' circuits per turn: {id, a: [sop], b: [sop]} (a: writer, b: writer-strong)
//   node tests/benchmark/semantic-goal/gold-set.mjs candidates <writers.jsonl> <out.jsonl>
//        adds the current rules' reading (r) from the cached syntax of the gold (gold-metrics.mjs rulesOnGold) and the
//        program's form findings of every candidate: {id, kind, context, input, a, b, r, invalid: {label: findings}}
//   node tests/benchmark/semantic-goal/gold-set.mjs judge-rows <candidates.jsonl> <out.jsonl>
//        the rows of the adjudication job (sg-gold-judge.md) for the turns whose candidates do not all agree;
//        turns where A, B and R, or A and B, write the same set of goals (goalCore) are decided by that agreement
//   node tests/benchmark/semantic-goal/gold-set.mjs assemble <candidates.jsonl> <judge results.jsonl> <judge-rows.jsonl> [<decisions.jsonl>] [--write yes]
//        the gold goals of every turn: agreement, else judge-strong's choice (main = its first accepted circuit,
//        variants = the other accepted ones; a "fix" when it accepted none, taken when the judge is sure and it passes
//        the form check, a fix holding several goals split by splitLoose), else the hand decisions of
//        <decisions.jsonl> ({id, goal (1-based, of the judge's list), sop | drop, unsure, note}; {id, add: sop, at} adds
//        a goal). Writes <candidates>.open.jsonl: the goals still open (judge unsure, no valid answer, a fix or a
//        choice failing the form check), each with the turn and its options, for the hand reading. --write yes: writes
//        the goal columns into rows.csv (goal1 … goalN, variants, decided_by, owner_review) and owner-review.md.
// draw: takes 300 rows of the fresh pool (webmeet-dataset/semantic-goal/eval/fresh/<source>/*.csv), stratified by kind
//       (short: no context, under 100 words; long: no context, 100 words or more; context: a non-empty context), and
//       MOVES them to webmeet-dataset/semantic-goal/eval/gold/rows.csv: they leave the fresh CSVs, so no 10% draw of
//       run-official.mjs can take them again (run-official.mjs also skips any text of the gold explicitly). Left out of
//       the draw: texts with credentials or contact details (sample.mjs unsafe), and every row any earlier fresh run drew
//       (draw.jsonl of $SOP_NLU_RUNS/*-semantic-goal-official-fresh-*): those were read while rules were fixed. Order: the
//       SHA-256 of a fixed seed and the row key, so the draw is reproducible. Refuses to run when the gold exists.
// The gold is evaluation only (its path has a folder named eval) and is never trained on.
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, relative} from 'node:path'
import {readCsv, writeCsv} from '../syntax/lib.mjs'
import {checkForm, goalCore, goalSchemaChecked, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {rowKey, unsafe, wordCount} from './sample.mjs'
import {SG_EVAL} from '../../../lib/dataset-paths.mjs'
import {RUNS} from '../../../lib/local-paths.mjs'

export const FRESH = join(SG_EVAL, 'fresh')
export const GOLD = join(SG_EVAL, 'gold')
export const GOLD_ROWS = join(GOLD, 'rows.csv')
/** The gold in the current form: rows.csv converted by gold-convert.mjs to form.md as of the date in its name (settled
 * cases of 2026-12-11), with its own columns form_version and conversion. rows.csv stays as the gold of the older form.
 * The metrics read this one when it exists (CURRENT_GOLD). */
export const GOLD_ROWS_FORM = join(GOLD, 'rows.form-2026-12-11.csv')
export const CURRENT_GOLD = () => existsSync(GOLD_ROWS_FORM) ? GOLD_ROWS_FORM : GOLD_ROWS
export const GOLD_SEED = 'semantic-goal-gold-2026-12-08'
export const GOLD_HEADER = ['id', 'kind', 'source', 'source_id', 'origin', 'context', 'input']
export const kindOf = (context, input) => String(context ?? '').trim() ? 'context' : wordCount(input) >= 100 ? 'long' : 'short'

const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
function readTable(file) {
  const text = readFileSync(file, 'utf8'), [header, ...rows] = readCsv(text)
  return {file, header, rows: rows.filter(r => r.length > 1), newline: text.includes('\r\n') ? '\r\n' : '\n'}
}
/** The gold rows: [{id, kind, source, source_id, origin, context, input, ...goal columns}] */
export function goldRows(file = GOLD_ROWS) {
  if (!existsSync(file)) return []
  const t = readTable(file)
  return t.rows.map(r => Object.fromEntries(t.header.map((h, i) => [h, r[i] ?? ''])))
}
/** The (context, input) keys of the gold (rowKey), for the draws that must skip them. */
export const goldKeys = () => new Set(goldRows().map(r => rowKey(r.context, r.input)))

function draw(named) {
  if (existsSync(GOLD_ROWS)) throw Error(`draw: ${GOLD_ROWS} exists; the gold is fixed`)
  const want = {short: Number(named.short ?? 150), long: Number(named.long ?? 75), context: Number(named.context ?? 75)}
  const drawnBefore = new Set()
  for (const d of existsSync(RUNS) ? readdirSync(RUNS) : []) {
    const f = join(RUNS, d, 'draw.jsonl')
    if (!/semantic-goal-official-fresh/u.test(d) || !existsSync(f)) continue
    for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) drawnBefore.add(JSON.parse(l).key)
  }
  const tables = csvFiles(FRESH).map(readTable), cands = [], left = {unsafe: 0, drawnBefore: 0}
  for (const t of tables) {
    const at = n => t.header.indexOf(n)
    for (const row of t.rows) {
      const context = row[at('context')] ?? '', input = row[at('input')] ?? '', key = rowKey(context, input)
      if (unsafe(input) || unsafe(context)) { left.unsafe++; continue }
      if (drawnBefore.has(key)) { left.drawnBefore++; continue }
      cands.push({t, row, key, context, input, kind: kindOf(context, input), source: basename(dirname(t.file)), source_id: row[at('source_id')] ?? '', origin: row[at('origin')] ?? '',
        order: createHash('sha256').update(GOLD_SEED + '\0' + key).digest('hex')})
    }
  }
  cands.sort((a, b) => a.order < b.order ? -1 : 1)
  const picked = [], seen = new Set()
  for (const kind of ['short', 'long', 'context']) {
    let n = 0
    for (const c of cands) if (c.kind === kind && n < want[kind] && !seen.has(c.key)) { picked.push(c); seen.add(c.key); n++ }
  }
  const take = new Set(picked.map(c => c.row))
  // the gold file first, then the fresh CSVs without the picked rows
  mkdirSync(GOLD, {recursive: true})
  const order = {short: 0, long: 1, context: 2}
  picked.sort((a, b) => order[a.kind] - order[b.kind] || (a.order < b.order ? -1 : 1))
  const out = picked.map((c, i) => [`gold-${String(i + 1).padStart(3, '0')}`, c.kind, c.source, c.source_id, c.origin, c.context, c.input])
  writeFileSync(GOLD_ROWS, writeCsv(GOLD_HEADER, out))
  let removed = 0
  for (const t of tables) {
    const keep = t.rows.filter(r => !take.has(r))
    if (keep.length === t.rows.length) continue
    removed += t.rows.length - keep.length
    writeFileSync(t.file, writeCsv(t.header, keep, t.newline))
  }
  const count = (rows, f) => rows.reduce((o, r) => (o[f(r)] = (o[f(r)] ?? 0) + 1, o), {})
  const build = {seed: GOLD_SEED, date: '2026-12-08', rows: picked.length, byKind: count(picked, c => c.kind), bySource: count(picked, c => c.source),
    candidates: cands.length, leftOut: left, removedFromFresh: removed, freshFilesChanged: tables.filter(t => t.rows.some(r => take.has(r))).map(t => relative(SG_EVAL, t.file))}
  writeFileSync(join(GOLD, 'draw.json'), JSON.stringify(build, null, 1) + '\n')
  console.log(JSON.stringify(build))
}

/** Batches of gold turns for the writers' job. */
async function writeRows(out) {
  const {head} = await import('./write-goals.mjs'), fixed = head(), batches = []
  for (const r of goldRows()) {
    const chars = r.context.length + 2 * r.input.length, last = batches.at(-1)
    if (last && last.turns.length < 10 && last.chars + chars < 24000) { last.turns.push(r); last.chars += chars } else batches.push({turns: [r], chars})
  }
  const rows = batches.map((b, k) => {
    const turns = b.turns.map((r, i) => ({n: i + 1, id: r.id, context: r.context, input: r.input}))
    return {id: `batch-${String(k + 1).padStart(2, '0')}`, ns: turns.map(t => t.n), turns: turns.map(t => ({n: t.n, id: t.id})),
      prompt: fixed + turns.map(t => JSON.stringify({n: t.n, context: t.context, input: t.input})).join('\n') + '\n'}
  })
  writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
  console.log(`${rows.length} batches of ${rows.reduce((s, r) => s + r.ns.length, 0)} turns -> ${out}`)
}
/** JSON lines {n, goals} of a writer's answer: Map n -> [sop]. */
export function parseWritten(text) {
  const got = new Map()
  for (const line of String(text ?? '').split('\n')) {
    const s = line.trim(); if (!s.startsWith('{')) continue
    try { const v = JSON.parse(s); if (Array.isArray(v.goals) && v.goals.every(g => typeof g === 'string')) got.set(Number(v.n), v.goals.map(g => g.replace(/\r/gu, '').trim()).filter(Boolean)) } catch {}
  }
  return got
}
function writers(resultsFile, rowsFile, out) {
  const rows = new Map(readFileSync(rowsFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => [r.id, r]))
  const res = readFileSync(resultsFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  const lines = [], missing = []
  for (const x of res) {
    const v = x.value ?? x.result ?? x, batch = rows.get(v?.id)
    if (!batch) { missing.push(x.row ?? '?'); continue }
    const A = parseWritten(v.a), Bw = parseWritten(v.b)
    for (const t of batch.turns) lines.push({id: t.id, a: A.get(t.n) ?? [], b: Bw.get(t.n) ?? []})
  }
  lines.sort((p, q) => p.id < q.id ? -1 : 1)
  writeFileSync(out, lines.map(l => JSON.stringify(l)).join('\n') + '\n')
  console.log(`${lines.length} turns; writer empty ${lines.filter(l => !l.a.length).length}, writer-strong empty ${lines.filter(l => !l.b.length).length}; results without a batch ${missing.length}`)
}

/** Mechanical repairs of a written circuit, nothing else: a line break inside a quoted value (an attachment text)
 * becomes the \\n escape, and the keys of each wire go in the order of the schema (stable). */
export function normalize(sop) {
  let out = '', q = false
  for (let i = 0; i < sop.length; i++) {
    const ch = sop[i]
    if (q && ch === '\\') { out += ch + (sop[i + 1] ?? ''); i++; continue }
    if (ch === '"') q = !q
    out += q && ch === '\n' ? '\\n' : q && ch === '\r' ? '' : ch
  }
  let wires; try { wires = parseGoalCircuit(out.trim()) } catch { return out.trim() }
  return wires.map(w => {
    const order = goalSchemaChecked.types[w.type]?.order ?? []
    const rank = k => { const i = order.indexOf(k); return i < 0 ? 1e6 : i }
    const slots = w.slots.map((x, i) => [x, i]).sort((a, b) => rank(a[0][0]) - rank(b[0][0]) || a[1] - b[1]).map(x => x[0])
    return ['@' + w.id + ' ' + w.type, ...slots.map(([k, r]) => k + '=' + r)].join(' ')
  }).join('\n')
}
/** A judge's corrected circuit that holds several goals (wires no path reaches from the first): one circuit per root,
 * each with the wires it reaches (a shared thing copied into each). Returns [sop] (one item when nothing to split). */
export function splitLoose(sop) {
  let wires; try { wires = parseGoalCircuit(sop) } catch { return [sop] }
  const byId = new Map(wires.map(w => [w.id, w])), reach = id => { const seen = new Set(), q = [id]; while (q.length) { const x = q.shift(); if (seen.has(x) || !byId.has(x)) continue; seen.add(x); for (const [, r] of byId.get(x).slots) if (r.startsWith('$')) q.push(r.slice(1)) } return seen }
  const first = reach(wires[0].id); if (first.size === wires.length) return [sop]
  const referred = new Set(wires.flatMap(w => w.slots.filter(([, r]) => r.startsWith('$')).map(([, r]) => r.slice(1))))
  const roots = [wires[0].id, ...wires.slice(1).filter(w => !first.has(w.id) && !referred.has(w.id)).map(w => w.id)]
  const line = w => ['@' + w.id + ' ' + w.type, ...w.slots.map(([k, r]) => k + '=' + r)].join(' ')
  const parts = roots.map(r => { const keep = reach(r); return wires.filter(w => keep.has(w.id)).sort((a, b) => (a.id === r ? -1 : b.id === r ? 1 : 0)).map(line).join('\n') })
  const covered = new Set(roots.flatMap(r => [...reach(r)]))
  return covered.size === wires.length ? parts : [sop]
}
const coreOf = sop => { try { return goalCore(sop) } catch { return null } }
const formOf = sop => { try { return checkForm(sop).map(f => f.code) } catch (e) { return ['parse: ' + e.message] } }
const jl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
async function candidates(writersFile, out) {
  const w = new Map(jl(writersFile).map(r => [r.id, r])), gold = goldRows()
  const {rulesOnGold} = await import('./gold-rules-read.mjs'), {preds, notRead, model} = rulesOnGold(gold)
  const lines = gold.map(g => {
    const x0 = w.get(g.id) ?? {a: [], b: []}, x = {a: x0.a.map(normalize), b: x0.b.map(normalize)}, r = preds.get(rowKey(g.context, g.input)) ?? [], invalid = {}
    for (const [L, list] of [['A', x.a], ['B', x.b], ['R', r]]) list.forEach((sop, k) => { const f = formOf(sop); if (f.length) invalid[L + (k + 1)] = f })
    return {id: g.id, kind: g.kind, context: g.context, input: g.input, a: x.a, b: x.b, r, invalid}
  })
  writeFileSync(out, lines.map(l => JSON.stringify(l)).join('\n') + '\n')
  console.log(`${lines.length} turns; rules: brainVSS ${model}, ${notRead} pieces not read; candidates failing the form check: ${lines.reduce((s, l) => s + Object.keys(l.invalid).length, 0)}`)
}
/** The candidate options of a turn: [{labels: ['A1', 'B2'], sop, core}] (one per distinct goalCore; form-invalid ones left out). */
export function optionsOf(c) {
  const byCore = new Map(), opts = []
  for (const [L, list] of [['A', c.a], ['B', c.b], ['R', c.r]]) list.forEach((sop, k) => {
    const label = L + (k + 1); if (c.invalid?.[label]) return
    const core = coreOf(sop) ?? sop
    if (byCore.has(core)) byCore.get(core).labels.push(label); else { const o = {labels: [label], sop, core}; byCore.set(core, o); opts.push(o) }
  })
  return opts
}
const coreSet = list => list.map(coreOf).filter(Boolean).sort().join('\n\u0000')
/** How a turn is decided before any judge: 'agree-3' (A = B = R), 'agree-ab' (A = B), else null. */
export function agreement(c) {
  if (!c.a.length || !c.b.length || Object.keys(c.invalid ?? {}).some(l => !l.startsWith('R'))) return null
  const A = coreSet(c.a), Bs = coreSet(c.b)
  if (A !== Bs) return null
  return A === coreSet(c.r) ? 'agree-3' : 'agree-ab'
}
const shortText = sop => sop.replace(/text=("(?:[^"\\]|\\.)*")/gu, (all, raw) => {
  let t; try { t = JSON.parse(raw) } catch { return all }
  return t.length < 120 ? all : `text=«${t.slice(0, 50).replace(/\n/gu, ' ')}…${t.slice(-40).replace(/\n/gu, ' ')}» (${t.length} characters)`
})
async function judgeRows(candFile, out, named = {}) {
  const {judgeRules} = await import('./judge-rules.mjs')
  const rules = judgeRules(undefined, {complete: true}).text
  const form = readFileSync(join(dirname(new URL(import.meta.url).pathname), '../../../docs/semantic-goal/form.md'), 'utf8')
  const settled = form.slice(form.indexOf('## Settled cases'), form.indexOf('## Questions')).trim()
  const fixed = `You build a GOLD STANDARD of the semantic-goal layer. For each user turn below (its input, read with the earlier messages of the session as context) you see candidate goal circuits from three independent writers (labels A1, A2, … ; B1, … ; R1, …; a circuit two writers wrote the same is shown once with all its labels). Decide, by the RULES and SETTLED CASES below, which goals the turn has and which candidate circuits are fully right.

For each turn answer the list of the turn's goals, in the order of the input. For each goal:
- "accept": every candidate label whose circuit is fully right for that goal by the rules (a wire wrong in type, role, reference, a missing or invented part, a wrong link, makes it wrong). Give several labels when several circuits are right (the rules allow query or task for a request; a reasonable choice between two plausible roles; an attachment as its own goal or not). Give the labels of one goal only once.
- "sure": false when you cannot decide (the rules do not settle it, or the text is unclear); true otherwise.
- "fix": only when no candidate is fully right: the corrected circuit (wires one per line joined by \\n, in the form of the rules), made from the closest candidate with the fewest changes.
- "note": a few words on what is wrong in the rejected candidates of this goal, or why you are unsure.
Candidate goals that are no goal of the turn (a heading, a non-goal, a duplicate, a part that belongs inside another goal) go in "drop" with the reason.
Answer with one JSON object only, nothing else: {"results": {"<turn id>": {"goals": [{"accept": ["A1", "R1"], "sure": true, "note": ""}, {"accept": [], "sure": true, "fix": "@g1 semantic-goal.task concept=\\"write\\" agent=assistant theme=$t1\\n@t1 semantic-goal.task concept=\\"poem\\"", "note": "B2 misses the theme"}], "drop": {"B3": "heading"}}, …}}
An attachment text shown as «start…end» stands for the exact text of the input. Do not run commands; just answer.

RULES:
${rules}
SETTLED CASES:
${settled}

TURNS:
`
  // --skip <results.jsonl>[,<results.jsonl>]: turns an earlier job answered validly are left out; --turns, --chars: batch size
  const answered = new Set()
  for (const f of (named.skip ?? '').split(',').filter(Boolean)) for (const x of jl(f)) { const r = parseJudgeAnswer(x.value?.answer); if (r) for (const t of Object.keys(r)) answered.add(t) }
  const maxTurns = Number(named.turns ?? 10), maxChars = Number(named.chars ?? 45000), prefix = named.prefix ?? 'judge'
  const cands = jl(candFile), pending = cands.filter(c => !agreement(c) && !answered.has(c.id)), batches = []
  for (const c of pending) {
    const opts = optionsOf(c)
    const text = `=== TURN ${c.id} ===\nCONTEXT (earlier messages; "response:" = the assistant, "system:" = a system text, else the user):\n${c.context.trim() || '(none)'}\nINPUT:\n${c.input}\nCANDIDATES:\n` +
      opts.map(o => `[${o.labels.join(' = ')}]\n${shortText(o.sop)}`).join('\n') + '\n'
    const last = batches.at(-1)
    if (last && last.tids.length < maxTurns && last.chars + text.length < maxChars) { last.tids.push(c.id); last.texts.push(text); last.chars += text.length; last.labels[c.id] = opts.flatMap(o => o.labels) }
    else batches.push({tids: [c.id], texts: [text], chars: text.length, labels: {[c.id]: opts.flatMap(o => o.labels)}})
  }
  const rows = batches.map((b, k) => ({id: `${prefix}-${String(k + 1).padStart(2, '0')}`, tids: b.tids, labels: b.labels, prompt: fixed + b.texts.join('\n')}))
  writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
  const agreed = cands.filter(c => agreement(c))
  console.log(`${cands.length} turns: agree-3 ${agreed.filter(c => agreement(c) === 'agree-3').length}, agree-ab ${agreed.filter(c => agreement(c) === 'agree-ab').length}; ${pending.length} to the judge in ${rows.length} calls (${Math.round(rows.reduce((s, r) => s + r.prompt.length, 0) / rows.length)} characters a call)`)
}

function parseJudgeAnswer(a) {
  if (!a) return null
  let v = a; if (typeof v === 'string') { const i = v.indexOf('{'), j = v.lastIndexOf('}'); try { v = JSON.parse(v.slice(i, j + 1)) } catch { return null } }
  return v?.results ?? null
}
const pickSeeded = (ids, share, seed) => new Set(ids.map(id => [id, createHash('sha256').update(seed + '\0' + id).digest('hex')]).sort((a, b) => a[1] < b[1] ? -1 : 1).slice(0, Math.round(ids.length * share)).map(x => x[0]))
async function assemble(candFile, resultsFile, judgeRowsFile, decisionsFile, write) {
  const cands = jl(candFile), byTurn = new Map()
  // results: the job's rows; `engine` (added from pworker's request log) names the engine that answered
  for (const x of jl(resultsFile)) { const v = x.value ?? {}; const res = parseJudgeAnswer(v.answer); if (res) for (const [tid, r] of Object.entries(res)) byTurn.set(tid, {...r, engine: v.engine ?? null}) }
  const decisions = decisionsFile && existsSync(decisionsFile) ? jl(decisionsFile) : []
  const decided = new Map(decisions.filter(d => d.goal).map(d => [d.id + '#' + d.goal, d])), added = decisions.filter(d => d.add)
  const out = [], open = [], stats = {turns: 0, goals: 0, by: {}, open: 0, unsureByClaude: 0, variants: 0}
  const bump = k => { stats.by[k] = (stats.by[k] ?? 0) + 1 }
  for (const c of cands) {
    const opts = optionsOf(c), byLabel = new Map(opts.flatMap(o => o.labels.map(l => [l, o]))), goals = []
    const ag = agreement(c), j = byTurn.get(c.id)
    if (ag) for (const sop of c.a) goals.push({main: sop, variants: [], by: ag === 'agree-3' ? 'writers and rules agree' : 'both writers agree'})
    else if (j) j.goals.forEach((g, k) => {
      const key = c.id + '#' + (k + 1), d = decided.get(key)
      const acc = [...new Set((g.accept ?? []).map(l => byLabel.get(l)).filter(Boolean))]
      const src = o => o.labels.map(l => l[0]).filter((x, i, a) => a.indexOf(x) === i).join('')
      let goal
      const jn = 'judge-strong' + (j.engine ? '/' + j.engine : '')
      if (acc.length) goal = {main: acc[0].sop, variants: acc.slice(1).map(o => o.sop), by: jn + ' (chose ' + acc.map(o => o.labels.join('=')).join(', ') + ')', from: acc.map(src)}
      else if (g.fix) goal = {main: normalize(g.fix), variants: [], by: jn + ' (corrected)'}
      else goal = {main: null, variants: [], by: 'none'}
      if (goal.main && formOf(goal.main).length) {
        const parts = splitLoose(goal.main)
        if (parts.length > 1 && parts.every(x => !formOf(x).length)) { goal.main = parts[0]; goal.extra = parts.slice(1); goal.by += ', split into ' + parts.length }
      }
      const formBad = goal.main ? formOf(goal.main) : ['none']
      if (d) {
        if (d.drop) { bump('dropped by hand'); return }
        if (d.sop) goal = {main: normalize(d.sop), variants: (d.variants ?? []).map(normalize), by: 'claude (read by hand' + (d.unsure ? ', unsure' : '') + ')'}
        else goal.by += '; checked by claude' + (d.unsure ? ', unsure' : '')
        if (d.unsure) { goal.unsure = d.note ?? 'unsure'; stats.unsureByClaude++ }
      } else if (g.sure === false || formBad.length) {
        open.push({id: c.id, goal: k + 1, why: g.sure === false ? 'judge unsure' : 'form', note: g.note ?? '', judgeChoice: goal.main, form: formBad, context: c.context, input: c.input, options: opts.map(o => ({labels: o.labels, sop: o.sop})), invalid: c.invalid, drop: j.drop ?? {}})
      }
      goals.push(goal)
      for (const x of goal.extra ?? []) goals.push({...goal, main: x, variants: [], extra: undefined})
    })
    else if (!added.some(a => a.id === c.id)) open.push({id: c.id, goal: 0, why: 'no judge answer', context: c.context, input: c.input, options: opts.map(o => ({labels: o.labels, sop: o.sop})), invalid: c.invalid})
    for (const a of added.filter(a => a.id === c.id)) goals.splice((a.at ?? goals.length + 1) - 1, 0, {main: normalize(a.add), variants: (a.variants ?? []).map(normalize), by: 'claude (read by hand' + (a.unsure ? ', unsure' : '') + ')', ...(a.unsure ? {unsure: a.note ?? 'unsure'} : {})})
    const kept = goals.filter(g => g.main)
    for (const g of kept) { bump(g.by.replace(/ \(chose .*\)$/u, '').replace(/; checked by claude.*$/u, '')); stats.variants += g.variants.length }
    stats.turns++; stats.goals += kept.length
    out.push({c, goals: kept})
  }
  stats.open = open.length
  writeFileSync(candFile.replace(/\.jsonl$/u, '') + '.open.jsonl', open.map(o => JSON.stringify(o)).join('\n') + (open.length ? '\n' : ''))
  console.log(JSON.stringify(stats))
  if (write !== 'yes') return
  if (open.length) throw Error(`assemble: ${open.length} goals are still open; decide them first`)
  const random = pickSeeded(out.map(o => o.c.id), 0.1, GOLD_SEED + '-review')
  const rows = goldRows(), max = Math.max(...out.map(o => o.goals.length)), byId = new Map(out.map(o => [o.c.id, o]))
  const header = [...GOLD_HEADER, ...Array.from({length: max}, (_, i) => 'goal' + (i + 1)), 'variants', 'decided_by', 'owner_review']
  const review = []
  const table = rows.map(r => {
    const o = byId.get(r.id), goals = o?.goals ?? [], variants = {}, by = {}
    goals.forEach((g, i) => { if (g.variants.length) variants['goal' + (i + 1)] = g.variants; by['goal' + (i + 1)] = g.by })
    const unsure = goals.map((g, i) => g.unsure ? `goal${i + 1}: ${g.unsure}` : null).filter(Boolean)
    const why = [...(unsure.length ? ['unsure: ' + unsure.join('; ')] : []), ...(random.has(r.id) ? ['random 10%'] : [])].join(' | ')
    if (why) review.push({id: r.id, why})
    return [...GOLD_HEADER.map(h => r[h] ?? ''), ...Array.from({length: max}, (_, i) => goals[i]?.main ?? ''), Object.keys(variants).length ? JSON.stringify(variants) : '', JSON.stringify(by), why]
  })
  writeFileSync(GOLD_ROWS, writeCsv(header, table))
  writeFileSync(join(GOLD, 'owner-review.md'), `# Gold set: turns for the owner's review\n\nThe goals Claude was unsure about, and a seeded random 10% of the turns (seed \`${GOLD_SEED}-review\`). The circuits are in \`rows.csv\` (columns goal1 … goalN, \`variants\`, \`decided_by\`; this list is its column \`owner_review\`).\n\n| Turn | Why |\n| --- | --- |\n` + review.map(x => `| ${x.id} | ${x.why.replace(/\|/gu, '/')} |`).join('\n') + '\n')
  console.log(`rows.csv written: ${table.length} turns, ${stats.goals} goals; owner review ${review.length} turns (${review.filter(x => x.why.includes('unsure')).length} with an unsure goal)`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), named = {}, words = []
  for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else words.push(args[i]) }
  if (words[0] === 'draw') draw(named)
  else if (words[0] === 'rows' && words[1]) writeFileSync(words[1], goldRows().map(r => JSON.stringify({id: r.id, kind: r.kind, key: rowKey(r.context, r.input), context: r.context, input: r.input})).join('\n') + '\n')
  else if (words[0] === 'write-rows' && words[1]) await writeRows(words[1])
  else if (words[0] === 'writers' && words[3]) writers(words[1], words[2], words[3])
  else if (words[0] === 'candidates' && words[2]) await candidates(words[1], words[2])
  else if (words[0] === 'judge-rows' && words[2]) await judgeRows(words[1], words[2], named)
  else if (words[0] === 'assemble' && words[3]) await assemble(words[1], words[2], words[3], words[4], named.write)
  else { console.error('Usage: gold-set.mjs draw | rows <out.jsonl> | write-rows <out.jsonl> | writers <results.jsonl> <write-rows.jsonl> <out.jsonl>'); process.exit(2) }
}
