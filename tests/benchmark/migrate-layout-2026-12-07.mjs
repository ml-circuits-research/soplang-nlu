// One-off migration of webmeet-dataset to the layout of 2026-12-07 (the map: webmeet-dataset/README.md). Kept in git
// history only: it reads the old layout, which no longer exists after it ran.
//   node tests/benchmark/migrate-layout-2026-12-07.mjs sg-folders        semantic-goal: benchmark-1/ + real-pending-eval/ +
//        official-eval/ -> eval/<source>/ (one pool, column `origin`); real-pending/ -> train/<source>/ (rows not yet
//        judged: empty `accepted_by`)
//   node --max-old-space-size=20000 tests/benchmark/migrate-layout-2026-12-07.mjs syntax-verdicts [--leftovers plan.json]
//        annotations/syntax/v1/judged/*.jsonl -> syntax/verdicts/00.jsonl … ff.jsonl
//   node tests/benchmark/migrate-layout-2026-12-07.mjs sg-verdicts      annotations/semantic-goal/judged -> semantic-goal/verdicts
// Nothing is lost: every row and every judgment is carried over; the checks are printed.
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, relative, resolve} from 'node:path'
import {readCsv, writeCsv, readRegistry, normalForm} from './syntax/lib.mjs'
import {SHARDS, judgeId, splitRun, fileOf, writeLines} from '../../lib/verdict-cache.mjs'

const packageRoot = resolve(import.meta.dirname, '../..'), data = resolve(packageRoot, '../webmeet-dataset'), sg = join(data, 'semantic-goal')
const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
const table = f => { const [header, ...rows] = readCsv(readFileSync(f, 'utf8')); return {header, rows: rows.filter(r => r.length > 1)} }
const records = f => { const t = table(f); return t.rows.map(r => Object.fromEntries(t.header.map((h, k) => [h, r[k] ?? '']))) }
const key = r => JSON.stringify([r.context ?? '', r.input])
const [cmd, ...rest] = process.argv.slice(2)
const named = {}; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) named[rest[i].slice(2)] = rest[++i]

function writeRows(dir, rows, fixed, tail) {   // rows of records -> NNNN.csv of at most 100 rows, the goal columns as wide as the widest row of the file
  mkdirSync(dir, {recursive: true})
  const files = []
  for (let at = 0, n = existingCount(dir); at < rows.length; at += 100) {
    const part = rows.slice(at, at + 100)
    const width = Math.max(1, ...part.map(r => Math.max(0, ...Object.keys(r).filter(k => /^goal\d+$/u.test(k) && r[k]).map(k => Number(k.slice(4))))))
    const header = [...fixed, ...Array.from({length: width}, (_, k) => 'goal' + (k + 1)), ...tail]
    const file = join(dir, String(++n).padStart(4, '0') + '.csv')
    writeFileSync(file, writeCsv(header, part.map(r => header.map(h => r[h] ?? ''))))
    files.push(file)
  }
  return files
}
const existingCount = dir => existsSync(dir) ? readdirSync(dir).filter(f => /^\d{4}\.csv$/u.test(f)).length : 0

if (cmd === 'sg-folders') {
  const turns = readFileSync(join(data, 'syntax/eval/real-turns/sample.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  const turnOf = new Map(turns.map(t => [t.text, t]))
  // --- eval: one pool; per source, benchmark-1 rows first, then real-pending-eval, then official-eval (the order of the
  // pool of run-official.mjs, so a draw with the same seed gives the same rows)
  const rpe = csvFiles(join(sg, 'real-pending-eval')).flatMap(f => records(f).map(r => ({...r, source: basename(dirname(f)), origin: 'real-pending-eval'})))
  const rpeBy = new Map(rpe.map(r => [key(r), r]))
  const b1 = records(join(sg, 'benchmark-1/0001.csv')).map(r => {
    const m = r.context.trim() ? rpeBy.get(key(r)) : null, t = m ? null : turnOf.get(r.input)
    if (!m && !t) throw Error('benchmark-1 row with no source: ' + r.input.slice(0, 80))
    return {...r, source: m ? m.source : t.source, source_id: m ? m.source_id : t.source_id, origin: 'benchmark-1'}
  })
  const b1Keys = new Set(b1.map(key))
  const dropped = rpe.filter(r => b1Keys.has(key(r)))
  for (const r of dropped) if (r.accepted_goals) throw Error('a real-pending-eval row that repeats benchmark-1 has accepted_goals: ' + r.input.slice(0, 80))
  const oe = csvFiles(join(sg, 'official-eval')).flatMap(f => records(f).map(r => ({...r, source: basename(dirname(f)), origin: 'official-eval'})))
  const pool = [...b1, ...rpe.filter(r => !b1Keys.has(key(r))), ...oe]
  if (new Set(pool.map(key)).size !== pool.length) throw Error('duplicate rows in the eval pool')
  const bySource = new Map()
  for (const r of pool) { if (!bySource.has(r.source)) bySource.set(r.source, []); bySource.get(r.source).push(r) }
  const evalFiles = []
  for (const [source, rows] of bySource) evalFiles.push(...writeRows(join(sg, 'eval', source), rows, ['context', 'input', 'source_id', 'origin'], ['converted', 'typed', 'typed_note', 'accepted_goals']))
  // check: every cell of every old row is in the new files
  const now = new Map(csvFiles(join(sg, 'eval')).flatMap(f => records(f).map(r => [key(r), {...r, source: basename(dirname(f))}])))
  let cells = 0
  for (const r of [...b1, ...rpe, ...oe]) {
    const n = now.get(key(r)); if (!n) throw Error('row lost: ' + r.input.slice(0, 80))
    for (const [h, v] of Object.entries(r)) { if (h === 'origin' || v === '') continue; if (n[h] !== v) throw Error(`cell ${h} differs for ${r.input.slice(0, 60)}`); cells++ }
  }
  // --- train: the rows of real-pending/ that no training row holds yet, as rows not yet judged (empty accepted_by)
  const rp = csvFiles(join(sg, 'real-pending')).flatMap(f => records(f).map(r => ({...r, source: basename(dirname(f))})))
  const trained = new Map(csvFiles(join(sg, 'train')).flatMap(f => records(f).map(r => [key(r), r])))
  let idMismatch = 0
  for (const r of rp) { const t = trained.get(key(r)); if (t && t.source_id !== r.source_id) idMismatch++ }
  const pending = rp.filter(r => !trained.has(key(r)))
  const trainFiles = []
  for (const source of [...new Set(pending.map(r => r.source))])
    trainFiles.push(...writeRows(join(sg, 'train', source), pending.filter(r => r.source === source), ['context', 'input'], ['written_by', 'accepted_by', 'rules', 'source_id', 'converted', 'typed', 'typed_note']))
  console.log(JSON.stringify({eval: {benchmark1: b1.length, realPendingEval: rpe.length, repeatsOfBenchmark1Dropped: dropped.length, officialEval: oe.length,
    pool: pool.length, files: evalFiles.length, cellsChecked: cells, bySource: Object.fromEntries([...bySource].map(([s, r]) => [s, r.length]))},
    train: {realPending: rp.length, alreadyTrainRows: rp.length - pending.length, sourceIdMismatch: idMismatch, pendingRowsAdded: pending.length, files: trainFiles.map(f => relative(sg, f))}}, null, 1))
}

// ---- verdict caches
const jl = f => readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l))
/** Orders the judgments of one text: by date, then the order read, with the judgment that counted until now last
 * among its date for its reading (so the newest-wins rule gives the same winner wherever the dates allow). */
function ordered(list, groupOf, winners) {
  const last = new Map(), at = j => j.date + '\0' + groupOf(j)
  list.forEach((j, k) => last.set(at(j), k))
  return list.map((j, k) => ({j, k: winners.has(j.ref) ? last.get(at(j)) + 0.5 : k}))
    .sort((a, b) => a.j.date < b.j.date ? -1 : a.j.date > b.j.date ? 1 : a.k - b.k).map(x => x.j)
}

if (cmd === 'syntax-verdicts') {
  const old = join(data, 'annotations/syntax/v1/judged'), out = join(data, 'syntax/verdicts')
  // the winners under the old rules (readRegistry of this commit: supersedes chains, then the first file)
  const reg = readRegistry(old)
  const winners = new Set()
  for (const m of reg.byText.values()) for (const line of m.values()) winners.add(line)
  // every line again, as written (the registry renames old reader names; the cache keeps what was written), in file order
  const wkey = (text, core, file, r) => JSON.stringify([text, core, file, r.sop, r.verdict, r.grade, r.judge, r.run, r.note ?? null])
  const winKeys = new Set([...winners].map(w => wkey(w.text, w.core, w.file, w)))
  const entries = new Map()   // text -> [{...judgment, ref, core}]
  let n = 0, normalChanged = 0
  for (const file of reg.files) for (const r of jl(join(old, file))) {
    const normal = normalForm(r.text, r.sop), core = normal?.core ?? null
    if (normal && normal.sop !== r.sop) normalChanged++
    if (!entries.has(r.text)) entries.set(r.text, [])
    const {date, run} = splitRun(r.run)
    const ref = winKeys.has(wkey(r.text, core, file, r)) ? 'win' : null
    const {text, sop, core: _c, supersedes, verdict, grade, note, judge, run: _r, source, ...other} = r
    if (Object.keys(other).length) throw Error('unknown field ' + Object.keys(other))
    entries.get(r.text).push({ref, core, order: n++, sop, verdict, grade, note, judge: judgeId(judge), run, source, date})
  }
  winners.clear(); winners.add('win')
  // leftover verdicts of soplang-nlu eval-results (not in the store before): placed before the winner of their reading
  let leftovers = 0
  if (named.leftovers) for (const [runName, lines] of Object.entries(JSON.parse(readFileSync(named.leftovers, 'utf8')).plan)) for (const l of lines) {
    const core = normalForm(l.text, l.sop)?.core
    const {date, run} = splitRun(runName)
    if (!entries.has(l.text)) entries.set(l.text, [])
    entries.get(l.text).push({ref: null, core, order: -1, sop: l.sop, verdict: l.verdict, grade: l.grade, note: l.note ?? '', judge: judgeId(l.judge), run, source: l.source, date})
    leftovers++
  }
  // one line per text, judgments ordered; exact repeats (every field equal) collapsed
  const files = new Map()
  let judgments = 0, repeats = 0
  for (const [text, list] of entries) {
    list.sort((a, b) => a.order - b.order)
    const sorted = ordered(list, j => j.core, winners), out = [], keys = new Set()
    for (const {ref, core, order, ...j} of sorted) { const k = JSON.stringify(j); if (keys.has(k)) { repeats++; continue } keys.add(k); out.push(j) }
    judgments += out.length
    const name = fileOf(text, SHARDS.syntax)
    if (!files.has(name)) files.set(name, [])
    files.get(name).push({text, judgments: out})
  }
  for (const [name, lines] of files) writeLines(out, name, lines)
  console.log(JSON.stringify({oldLines: reg.rows, ignored: reg.ignored, leftovers, exactRepeatsCollapsed: repeats, judgments, texts: entries.size, files: files.size, storedSopNotNormal: normalChanged}, null, 1))
}

if (cmd === 'sg-verdicts') {
  const old = join(data, 'annotations/semantic-goal/judged'), out = join(data, 'semantic-goal/verdicts')
  const all = readdirSync(old).filter(f => f.endsWith('.jsonl')).sort().flatMap(f => jl(join(old, f)))
  // the winner of each goal under the old rule: the appeal when there is one, else the first verdict (finalGoals)
  const group = r => JSON.stringify([r.context ?? '', r.input, r.core, r.rules])
  const first = new Map(), appeal = new Map()
  for (const r of all) if (r.kind === 'goal' && r.core) { if (r.appeal) { if (!appeal.has(group(r))) appeal.set(group(r), r) } else if (!first.has(group(r))) first.set(group(r), r) }
  const winners = new Set([...first.keys()].map(g => appeal.get(g) ?? first.get(g)))
  for (const [g, r] of appeal) if (!first.has(g)) winners.add(r)
  const byText = new Map()
  for (const [k, r] of all.entries()) {
    const t = key(r)
    if (!byText.has(t)) byText.set(t, [])
    const {context, input, core, judge, run, ...rest} = r
    const {date, run: short} = splitRun(run, r.date)
    if (date !== r.date) throw Error('run date and date differ: ' + run)
    byText.get(t).push({ref: r, order: k, ...rest, judge: judgeId(judge), run: short, date: r.date})
  }
  const files = new Map()
  let judgments = 0, repeats = 0
  for (const [t, list] of byText) {
    const [context, input] = JSON.parse(t)
    const sorted = ordered(list, j => j.ref.kind === 'goal' ? group(j.ref) : 'ref', winners), outList = [], seenKeys = new Set()
    for (const {ref, order, ...j} of sorted) { const k = JSON.stringify(j); if (seenKeys.has(k)) { repeats++; continue } seenKeys.add(k); outList.push(j) }
    judgments += outList.length
    const name = fileOf(input, SHARDS['semantic-goal'])
    if (!files.has(name)) files.set(name, [])
    files.get(name).push({input, context, judgments: outList})
  }
  for (const [name, lines] of files) writeLines(out, name, lines)
  console.log(JSON.stringify({oldRecords: all.length, exactRepeatsCollapsed: repeats, judgments, texts: byText.size, files: files.size}, null, 1))
}
