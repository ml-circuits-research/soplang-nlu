// Development set of goal segmentation (how many goals a turn holds and where they start; 2026-12-09,
// docs/results/2026-12-09-goal-segmentation). TRAINING rows only: never the gold, eval/ or legacy/.
//   node tests/benchmark/semantic-goal/goal-seg-dev.mjs select <out-dir>
//        judged training rows whose goals were written by another writer than the rules (Codex, the local Qwen with
//        complete=1), from webmeet-dataset/semantic-goal/train/{oasst2,wildchat,gsm8k}; split by hash into two halves:
//        <out>/dev-a.csv (analysis, rule development) and <out>/dev-b.csv (check); columns as the gold (gold-metrics.mjs)
//        and `annotation` (full | partial, as goalscore-rows.mjs). Since 2026-12-11 (evaluation audit D2) a goal is
//        taken only when lib/train-filter.mjs usableGoals allows it (before: every goal column of a row with
//        accepted_by); the counts of goals left out are printed
//   node tests/benchmark/semantic-goal/goal-seg-dev.mjs score <dev.csv> <baseline.jsonl> [--json out]
//        the gold metrics (segmentation, act type, ...) of a rules reading against the accepted goals of the dev rows
//   node tests/benchmark/semantic-goal/goal-seg-dev.mjs classify <dev.csv> <baseline.jsonl> [--show 3] [--out errors.jsonl]
//        every segmentation error classed by the layout and function words around it (merged by "and", by a new sentence,
//        a question plus a request, list items, discourse pieces as extra goals, ...), with counts and examples
import {createHash} from 'node:crypto'
import {mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readCsv, writeCsv} from '../syntax/lib.mjs'
import {SG_ROOT} from '../../../lib/dataset-paths.mjs'
import {describe, flexSame, loadGold, score} from './gold-metrics.mjs'
import {goldKeys, kindOf} from './gold-set.mjs'
import {rowKey} from './sample.mjs'
import {parseGoalCircuit, validateGoals, valuesOf} from '../../../lib/semantic-goal.mjs'
import {dsVerdicts, filtered, goalColumns, sopHash, usableGoals} from '../../../lib/train-filter.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode] = files
const jsonl = f => readFileSync(resolve(f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const csvFiles = dir => readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })

function select(out) {
  const skip = goldKeys(), rows = [], seen = new Set(), dropped = {rows: 0, goals: 0, blocked: 0, rejected: 0}
  for (const source of ['oasst2', 'wildchat', 'gsm8k']) for (const file of csvFiles(join(SG_ROOT, 'train', source))) {
    const [header, ...body] = readCsv(readFileSync(file, 'utf8'))
    for (const cells of body) {
      const r = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']))
      if (!r.accepted_by || !r.input?.trim()) continue
      const writer = r.written_by ?? ''
      if (!(writer.startsWith('codex') || (writer === 'qwen-write' && r.complete === '1'))) continue
      const key = rowKey(r.context, r.input)
      if (skip.has(key) || seen.has(key)) continue
      seen.add(key)
      const use = usableGoals(r), all = goalColumns(r), v = dsVerdicts(r)
      const goals = all.filter(g => use.cols.has(g.col)).map(g => g.sop)
      const blocked = all.filter(g => !use.cols.has(g.col))
      const rejected = blocked.filter(g => v[g.col]?.verdict === 'rejected' && v[g.col]?.sop === sopHash(g.sop)).length
      if (!goals.length) { dropped.rows++; dropped.goals += all.length; dropped.blocked += blocked.length; dropped.rejected += rejected; continue }
      let missing = 1
      try { missing = validateGoals({context: r.context ?? '', input: r.input, goals}).coverage.missing } catch {}
      const annotation = use.judged && use.all && filtered(r) && missing === 0 ? 'full' : 'partial'
      const id = createHash('sha256').update(key).digest('hex').slice(0, 12)
      rows.push({id, kind: kindOf(r.context, r.input), source, source_id: r.source_id, origin: writer, context: r.context, input: r.input, goals, annotation, all: all.length, blocked: blocked.length, rejected})
    }
  }
  mkdirSync(out, {recursive: true})
  const width = Math.max(...rows.map(r => r.goals.length))
  const header = ['id', 'kind', 'source', 'source_id', 'origin', 'context', 'input', ...Array.from({length: width}, (_, i) => `goal${i + 1}`), 'variants', 'annotation']
  const counts = {}
  for (const [name, part] of [['dev-a', rows.filter(r => parseInt(r.id[0], 16) < 8)], ['dev-b', rows.filter(r => parseInt(r.id[0], 16) >= 8)]]) {
    writeFileSync(join(out, name + '.csv'), writeCsv(header, part.map(r => [r.id, r.kind, r.source, r.source_id, r.origin, r.context, r.input, ...Array.from({length: width}, (_, i) => r.goals[i] ?? ''), '', r.annotation])))
    counts[name] = {rows: part.length, goalsInRows: part.reduce((n, r) => n + r.all, 0), goalsKept: part.reduce((n, r) => n + r.goals.length, 0),
      blocked: part.reduce((n, r) => n + r.blocked, 0), rejected: part.reduce((n, r) => n + r.rejected, 0),
      full: part.filter(r => r.annotation === 'full').length, partial: part.filter(r => r.annotation === 'partial').length}
    writeFileSync(join(out, name + '.rows.jsonl'), part.map(r => JSON.stringify({context: r.context, input: r.input})).join('\n') + '\n')
    console.log(`${name}: ${part.length} rows, ${part.reduce((n, r) => n + r.goals.length, 0)} goals; ` + Object.entries(Object.groupBy(part, r => r.kind)).map(([k, v]) => `${k} ${v.length}`).join(', '))
  }
  writeFileSync(join(out, 'select.stats.json'), JSON.stringify({...counts, rowsWithNoUsableGoal: dropped}, null, 1) + '\n')
  console.log('usableGoals: ' + JSON.stringify({...counts, rowsWithNoUsableGoal: dropped}))
}

const predsOf = file => { const m = new Map(); for (const r of jsonl(file)) m.set(rowKey(r.context ?? '', r.input), r.goals ?? []); return m }

function runScore(devFile, predFile) {
  const gold = loadGold(resolve(devFile)), preds = predsOf(predFile)
  const res = score(gold, r => preds.get(rowKey(r.context, r.input)))
  const a = res.all, s = a.segmentation
  console.log(`${devFile}: ${a.turns} turns, ${a.goldGoals} accepted goals, ${a.predGoals} predicted`)
  console.log(`segmentation P ${s.precision} R ${s.recall} F1 ${s.f1} (missing ${s.missing}, spurious ${s.spurious}, merged ${s.merged}, split ${s.split}); act type ${a.actType.accuracy}%; frame F1 ${a.frameRoles.f1}; exact ${a.exact.goals}%`)
  for (const [k, v] of Object.entries(res.byKind)) console.log(`  ${k.padEnd(8)} seg P ${v.segmentation.precision} R ${v.segmentation.recall} F1 ${v.segmentation.f1}, goals ${v.goldGoals} -> ${v.predGoals}`)
  if (named.json) writeFileSync(resolve(named.json), JSON.stringify({dev: devFile, pred: predFile, ...a, byKind: res.byKind}, null, 1) + '\n')
}

// ---- classify: where a turn's goal count differs, what the text shows at the boundaries
const AND = /\b(and|also|then|plus|as well)\b/iu
const QUESTION = /\?/u
const LIST = /(^|\n)\s*([-*•]|\d+[.)])\s+/u
const DISCOURSE = /^(hi|hello|hey|thanks|thank you|please|ok|okay|so|well|yes|no|sure|great|cool|wow|oh|hmm|sorry|dear|greetings|good (morning|evening|afternoon))\b/iu
const sentencesOf = text => text.split(/(?<=[.!?])\s+|\n+/u).map(s => s.trim()).filter(Boolean)

function classify(devFile, predFile) {
  const gold = loadGold(resolve(devFile)), preds = predsOf(predFile), classes = new Map(), out = []
  const add = (cls, row, note) => { if (!classes.has(cls)) classes.set(cls, {n: 0, rows: new Set(), ex: []}); const c = classes.get(cls); c.n++; c.rows.add(row.id); if (c.ex.length < Number(named.show ?? 3)) c.ex.push({input: row.input.slice(0, 300), note}); out.push({id: row.id, cls, note}) }
  let fewer = 0, more = 0, same = 0
  for (const row of gold) {
    const g = row.goals.map(x => describe(x.main)).filter(Boolean), p = (preds.get(rowKey(row.context, row.input)) ?? []).map(describe).filter(Boolean)
    const sents = sentencesOf(row.input), list = LIST.test(row.input), q = QUESTION.test(row.input)
    const gFam = g.map(x => x.family + ':' + x.type + ':' + x.head), pFam = p.map(x => x.family + ':' + x.type + ':' + x.head)
    const note = `gold [${gFam.join(', ')}] pred [${pFam.join(', ')}]`
    if (p.length === g.length) { same++; continue }
    if (p.length < g.length) {
      fewer++
      const gHeads = new Set(g.map(x => x.head)), lost = g.filter(x => !p.some(y => y.head === x.head))
      const inside = lost.filter(x => p.some(y => y.concepts.has(x.head)))
      if (!p.length) add('merge: nothing predicted', row, note)
      else if (list) add('merge: list items read as one goal', row, note)
      else if (inside.length && sents.length === 1 && AND.test(row.input)) add('merge: two goals joined by and/also/then in one sentence', row, note)
      else if (inside.length && sents.length === 1) add('merge: second goal kept as a part of the first (one sentence, no and)', row, note)
      else if (sents.length > p.length) add('merge: a sentence gives no goal (several sentences)', row, note)
      else if (inside.length) add('merge: other', row, note)
      else add('fewer goals: head words differ', row, note)
      void gHeads
    } else {
      more++
      const extra = p.filter(x => !g.some(y => y.head === x.head))
      const insideGold = extra.filter(x => g.some(y => y.concepts.has(x.head)))
      if (extra.some(x => x.family === 'social') && sents.some(s => DISCOURSE.test(s))) add('split: discourse or politeness piece as an extra goal', row, note)
      else if (extra.some(x => x.family === 'attachment') || /```|"/u.test(row.input) && extra.length) add('split: quoted or attached text split off', row, note)
      else if (list) add('split: list items as separate goals where one goal', row, note)
      else if (q && p.some(x => x.family === 'request') && insideGold.length && sents.length === 1) add('split: a part of one goal read as its own goal (one sentence)', row, note)
      else if (insideGold.length && sents.length > 1) add('split: a sentence that is a part of another goal (several sentences)', row, note)
      else if (insideGold.length) add('split: other part of a gold goal', row, note)
      else add('more goals: head words differ', row, note)
    }
  }
  console.log(`${gold.length} turns: same count ${same}, fewer predicted ${fewer}, more predicted ${more}`)
  for (const [cls, c] of [...classes].sort((a, b) => b[1].n - a[1].n)) {
    console.log(`\n${c.n}  ${cls}`)
    for (const e of c.ex) console.log(`   - ${JSON.stringify(e.input)}\n     ${e.note}`)
  }
  if (named.out) writeFileSync(resolve(named.out), out.map(o => JSON.stringify(o)).join('\n') + '\n')
}

// ---- types: goal-type confusion and goals with no counterpart
const wiresOf = sop => { try { return parseGoalCircuit(sop) } catch { return [] } }
const tname = w => w.type.replace('semantic-goal.', '')
const sameT = t => t === 'task' ? 'query' : t
// the same type, query = task, or a flexible pair (owner 2026-12-09, gold-metrics.mjs FLEX_TYPES); flexT: only the pair
const exactT = (a, b) => sameT(a) === sameT(b)
const flexT = (a, b) => !exactT(a, b) && flexSame(a, b)
const agreeT = (a, b) => exactT(a, b) || flexSame(a, b)
const content = w => new Set(valuesOf(w).filter(([k]) => k === 'concept' || k === 'name').map(([, v]) => v.toLowerCase()))
function unpairedKind(sop, input) {
  const ws = wiresOf(sop), g = ws[0]
  if (!g) return 'invalid'
  const c = content(g), vals = valuesOf(g)
  const names = vals.filter(([k]) => k === 'name').map(([, v]) => v)
  if (names.length && names.every(n => n === n.toUpperCase() && /\p{L}/u.test(n)) && !c.has('be')) return 'a marker or label in capitals'
  if (!c.size) return 'no content word on the goal wire'
  if (ws.length === 1 && vals.length <= 1) return 'one word alone'
  return 'other: ' + tname(g)
}
function types(devFile, predFile) {
  const gold = loadGold(resolve(devFile)), preds = predsOf(predFile), show = Number(named.show ?? 2)
  const goal = {}, inner = {}, unp = {}, ex = {}
  let paired = 0, agree = 0, flex = 0, accepted = 0, predicted = 0, innerPairs = 0, innerAgree = 0
  const bump = (m, k, row, note) => { m[k] = (m[k] ?? 0) + 1; (ex[k] ??= []).length < show && ex[k].push(row.input.replace(/\s+/gu, ' ').slice(0, 140) + (note ? '  ||  ' + note : '')) }
  for (const row of gold) {
    const p = (preds.get(rowKey(row.context, row.input)) ?? []).map(sop => ({sop, ws: wiresOf(sop), used: false}))
    p.forEach(x => { x.words = x.ws[0] ? content(x.ws[0]) : new Set(); x.type = x.ws[0] ? tname(x.ws[0]) : null })
    predicted += p.length
    for (const g of row.goals) {
      const gw = wiresOf(g.main); if (!gw[0]) continue
      accepted++
      const mine = content(gw[0]), type = tname(gw[0])
      if (!mine.size) continue
      const match = p.filter(x => !x.used && [...mine].every(w => x.words.has(w)))
      const pick = match.find(x => exactT(x.type, type)) ?? match.find(x => agreeT(x.type, type)) ?? match[0]
      if (!pick) continue
      pick.used = true; paired++
      if (agreeT(pick.type, type)) { agree++; if (flexT(pick.type, type)) flex++ }
      else bump(goal, `goal: rules ${pick.type} -> accepted ${type}`, row, pick.sop.split('\n')[0].slice(0, 90))
      // inner wires that share a concept (or name) in both goals
      const byWord = ws => { const m = new Map(); for (const w of ws.slice(1)) for (const v of content(w)) if (!m.has(v)) m.set(v, tname(w)); return m }
      const a = byWord(gw), b = byWord(pick.ws)
      for (const [v, t] of a) if (b.has(v)) {
        innerPairs++
        if (agreeT(b.get(v), t)) innerAgree++
        else bump(inner, `inner: rules ${b.get(v)} -> accepted ${t}`, row, v)
      }
    }
    for (const x of p.filter(x => !x.used)) bump(unp, 'unpaired: ' + unpairedKind(x.sop, row.input), row, x.sop.split('\n')[0].slice(0, 90))
  }
  const pc = (a, b) => b ? +(100 * a / b).toFixed(1) : null
  const res = {dev: devFile, pred: predFile, accepted, predicted, paired, goalTypeAgree: pc(agree, paired), goalTypeWrong: paired - agree, goalTypeFlexible: flex,
    innerPairs, innerTypeAgree: pc(innerAgree, innerPairs), innerTypeWrong: innerPairs - innerAgree, unpaired: Object.values(unp).reduce((s, n) => s + n, 0),
    goal: Object.fromEntries(Object.entries(goal).sort((x, y) => y[1] - x[1])), inner: Object.fromEntries(Object.entries(inner).sort((x, y) => y[1] - x[1])),
    unpairedKinds: Object.fromEntries(Object.entries(unp).sort((x, y) => y[1] - x[1]))}
  console.log(`${devFile}: ${accepted} accepted goals, ${predicted} predicted, ${paired} paired; goal type right ${res.goalTypeAgree}% (${res.goalTypeWrong} wrong, ${flex} through a flexible type pair); inner wires ${innerPairs}, type right ${res.innerTypeAgree}% (${res.innerTypeWrong} wrong); unpaired predicted ${res.unpaired}`)
  for (const m of [goal, inner, unp]) for (const [k, v] of Object.entries(m).sort((x, y) => y[1] - x[1])) { console.log(`  ${v}  ${k}`); if (show) for (const e of ex[k]) console.log(`       - ${e}`) }
  if (named.json) writeFileSync(resolve(named.json), JSON.stringify(res, null, 1) + '\n')
}

if (mode === 'select') select(resolve(files[1]))
else if (mode === 'score') runScore(files[1], files[2])
else if (mode === 'classify') classify(files[1], files[2])
else if (mode === 'types') types(files[1], files[2])
else { console.error('usage: goal-seg-dev.mjs select <out> | score <dev.csv> <baseline.jsonl> | classify <dev.csv> <baseline.jsonl>'); process.exit(2) }
