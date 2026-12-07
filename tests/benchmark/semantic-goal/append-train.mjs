// Append judged semantic-goal rows to webmeet-dataset/semantic-goal/train/ without rewriting the stored rows.
//   node tests/benchmark/semantic-goal/append-train.mjs <rows.jsonl> --written-by <writer> --accepted-by <judge>
//        --verdicts <verdicts.jsonl> … [--dry-run]
//   … --store <run> instead of --verdicts: the acceptances are those of the store of judged circuits
//        (judged-store.mjs, webmeet-dataset/annotations/semantic-goal/judged/<run>.jsonl); `rules` is then the judge's
//        rules as the store names them ("judge-rules <hash>").
// <rows.jsonl>: one row per line, {source, context, input, goals, syntax?} (for example complete-rows.jsonl of a run).
// store-train.mjs writes train/ anew from the run folders and so undoes the in-place conversion of relations.mjs;
// this script only adds rows: it fills the last file of a folder up to 100 rows, then continues the numbering
// (NNNN.csv). A row with `syntax` goes to train/sentences/<source>/, the others to train/<source>/. Columns as stored:
// context, input, goal1 … goalN, written_by, accepted_by, rules, source_id, converted (empty: the rows are already in
// the form without linking-word keys). A file is widened (empty goal cells) when a new row has more goals.
//   - every goal must pass the current form check (checkForm of lib/semantic-goal.mjs: no linking-word key, schema
//     keys, order, values); a failing row is reported and not stored;
//   - `rules` is the commit stamped on the judge's accepting verdicts of the row's goals (judge.mjs, last verdict of a
//     goal wins, files in the given order); a row with a goal not accepted there is reported and not stored;
//   - rows already in train/ (same context and input) or repeated in the input are skipped;
//   - a row whose input is an input of a benchmark-*/ folder or of real-pending-eval/ stops the script before anything
//     is written (checked by text);
//   - source_id: from real-pending/ for real sessions (by context and input), from
//     syntactic/general/real-segments/sources.jsonl for sentence rows of real-segments (by the SHA-256 of the text);
//     otherwise empty.
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {readCsv} from '../syntax/lib.mjs'
import {datasetRoot} from './sample.mjs'
import {readVerdicts, goalKey} from './judge.mjs'
import {checkForm} from '../../../lib/semantic-goal.mjs'
import {readJudged} from './judged-store.mjs'

const args = process.argv.slice(2)
const option = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1] }
const verdictFiles = []
for (let i = 0; i < args.length; i++) if (args[i] === '--verdicts') while (args[i + 1] && !args[i + 1].startsWith('--')) verdictFiles.push(resolve(args[++i]))
const rowsFile = args[0], WRITER = option('--written-by'), JUDGE = option('--accepted-by'), dry = args.includes('--dry-run')
const STORE_RUN = option('--store')
if (!rowsFile || rowsFile.startsWith('--') || !WRITER || !JUDGE || !verdictFiles.length && !STORE_RUN) {
  console.error('Usage: node append-train.mjs <rows.jsonl> --written-by <writer> --accepted-by <judge> --verdicts <file> … [--dry-run]')
  process.exit(2)
}
const jsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const sha = t => createHash('sha256').update(t).digest('hex')
const quote = v => /[",\n\r]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
const textKey = (context, input) => JSON.stringify([context ?? '', input])
const csvFiles = folder => !existsSync(folder) ? [] : readdirSync(folder, {withFileTypes: true})
  .flatMap(e => e.isDirectory() ? csvFiles(join(folder, e.name)) : e.name.endsWith('.csv') ? [join(folder, e.name)] : [])
const csvRecords = file => (([h, ...rows]) => rows.filter(r => r.length > 1).map(r => Object.fromEntries(h.map((c, i) => [c, r[i] ?? '']))))(readCsv(readFileSync(file, 'utf8')))

const out = join(datasetRoot, 'train')
const stored = new Set(csvFiles(out).flatMap(f => csvRecords(f).map(r => textKey(r.context, r.input))))
const held = new Set(readdirSync(datasetRoot).filter(n => /^benchmark-|^real-pending-eval$|^official-eval$/u.test(n))
  .flatMap(n => csvFiles(join(datasetRoot, n))).flatMap(f => csvRecords(f).map(r => r.input.trim())))
const sourceIds = new Map(csvFiles(join(datasetRoot, 'real-pending')).flatMap(f => csvRecords(f).map(r => [textKey(r.context, r.input), r.source_id])))
const segments = join(datasetRoot, '../syntactic/general/real-segments/sources.jsonl')
const segmentIds = new Map(existsSync(segments) ? jsonl(segments).map(s => [s.sha256, s.source_id]) : [])
const verdicts = readVerdicts(...verdictFiles)
if (STORE_RUN) for (const r of readJudged({kind: 'goal'}).filter(r => r.run === STORE_RUN && r.verdict === 'accepted'))
  verdicts.goals.set(goalKey(r.context, r.input, r.sop), {verdict: 'accept', rules: r.rules})

const rows = jsonl(resolve(rowsFile)), kept = [], skipped = [], seen = new Set()
for (const r of rows) {
  const context = r.context ?? '', key = textKey(context, r.input)
  if (held.has(r.input.trim())) { console.error(`held-out input found, nothing written: ${r.input.slice(0, 80)}`); process.exit(1) }
  const form = r.goals.flatMap((sop, goal) => checkForm(sop).map(f => ({goal: goal + 1, ...f})))
  const judged = r.goals.map(g => verdicts.goals.get(goalKey(context, r.input, g)))
  let reason = null
  if (stored.has(key)) reason = 'already stored'
  else if (seen.has(key)) reason = 'repeated in the input'
  else if (form.length) reason = 'form: ' + form.map(f => `goal ${f.goal} ${f.code}${f.key ? ' ' + f.key : ''}`).join('; ')
  else if (judged.some(v => v?.verdict !== 'accept')) reason = 'not accepted in the verdict files'
  seen.add(key)
  if (reason) { skipped.push({source: r.source, context, input: r.input, reason }); continue }
  const sourceId = r.source_id ?? sourceIds.get(key) ?? (r.source?.startsWith('real-segments/') ? segmentIds.get(sha(r.input)) : null) ?? ''
  kept.push({...r, context, sourceId, rules: [...new Set(judged.map(v => v.rules ?? '2bd2b84'))].sort().join(' ')})
}

const groups = new Map()
for (const r of kept) {
  const folder = r.syntax ? join('sentences', r.source) : r.source
  if (!groups.has(folder)) groups.set(folder, [])
  groups.get(folder).push(r)
}
// typed, typed_note: the type conversion of 2026-12-07 (convert-types.mjs); empty for new rows, which are written in the 20 types.
const TAIL = ['written_by', 'accepted_by', 'rules', 'source_id', 'converted', 'typed', 'typed_note']
const record = r => ({context: r.context, input: r.input, goals: r.goals, written_by: WRITER, accepted_by: JUDGE, rules: r.rules, source_id: r.sourceId, converted: ''})
function writeFile(file, records) {
  const width = Math.max(...records.map(r => r.goals.length))
  const header = ['context', 'input', ...Array.from({length: width}, (_, k) => `goal${k + 1}`), ...TAIL]
  const lines = records.map(r => [r.context, r.input, ...Array.from({length: width}, (_, k) => r.goals[k] ?? ''), ...TAIL.map(c => r[c] ?? '')].map(quote).join(','))
  if (!dry) writeFileSync(file, [header.join(','), ...lines].join('\n') + '\n')
}
const report = []
for (const [folder, list] of [...groups].sort()) {
  list.sort((a, b) => sha(a.context + '\0' + a.input) < sha(b.context + '\0' + b.input) ? -1 : 1)
  const dir = join(out, folder)
  if (!dry) mkdirSync(dir, {recursive: true})
  const files = existsSync(dir) ? readdirSync(dir).filter(n => /^\d{4}\.csv$/u.test(n)).sort() : []
  let pending = list.map(record), number = files.length
  if (files.length) {
    const last = join(dir, files.at(-1))
    const old = csvRecords(last).map(r => ({...r, goals: Object.keys(r).filter(c => /^goal\d+$/u.test(c)).map(c => r[c]).filter(Boolean)}))
    const room = Math.max(0, 100 - old.length)
    if (room) { writeFile(last, [...old, ...pending.slice(0, room)]); pending = pending.slice(room) }
  }
  for (; pending.length; pending = pending.slice(100)) writeFile(join(dir, `${String(++number).padStart(4, '0')}.csv`), pending.slice(0, 100))
  report.push(`${folder} ${list.length}`)
}
const reasons = {}
for (const s of skipped) { const k = s.reason.split(':')[0]; reasons[k] = (reasons[k] ?? 0) + 1 }
for (const s of skipped) console.error(`skipped (${s.reason}): ${s.source} | ${s.input.slice(0, 100)}`)
console.log(`${dry ? '[dry run] ' : ''}${kept.length} of ${rows.length} rows appended -> ${out}: ${report.join(', ')}; skipped ${skipped.length}: ${JSON.stringify(reasons)}`)
