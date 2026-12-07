// Append judged semantic-goal rows to webmeet-dataset/semantic-goal/train/ without rewriting the stored rows.
//   node tests/benchmark/semantic-goal/append-train.mjs <rows.jsonl> --written-by <writer> --accepted-by <judge>
//        --verdicts <verdicts.jsonl> … [--dry-run]
//   … --store <run> instead of --verdicts: the acceptances are those of the store of judged circuits
//        (judged-store.mjs, webmeet-dataset/semantic-goal/verdicts/ (run <run>)); `rules` is then the judge's
//        rules as the store names them ("judge-rules <hash>").
// <rows.jsonl>: one row per line, {source, context, input, goals, syntax?} (for example complete-rows.jsonl of a run).
// The rows are stored through train-rows.mjs: a row that waits in train/ for its judgment (empty accepted_by) is filled
// in place; any other row is added at the end of its folder (the last file filled up to 100 rows, then the numbering
// continues). A row with `syntax` goes to train/sentences/<source>/, the others to train/<source>/. Columns as stored:
// context, input, goal1 … goalN, written_by, accepted_by, rules, source_id, converted (empty: the rows are already in
// the form without linking-word keys). A file is widened (empty goal cells) when a new row has more goals.
//   - every goal must pass the current form check (checkForm of lib/semantic-goal.mjs: no linking-word key, schema
//     keys, order, values); a failing row is reported and not stored;
//   - `rules` is the commit stamped on the judge's accepting verdicts of the row's goals (judge.mjs, last verdict of a
//     goal wins, files in the given order); a row with a goal not accepted there is reported and not stored;
//   - rows already judged in train/ (same context and input) or repeated in the input are skipped;
//   - a row whose input is an input of the eval pool semantic-goal/eval/ stops the script before anything is written
//     (checked by text);
//   - source_id: from the waiting row of train/ for real sessions (by context and input), from
//     syntax/train/general/real-segments/sources.jsonl for sentence rows of real-segments (by the SHA-256 of the text);
//     otherwise empty.
import {existsSync, readFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {evalInputs} from './sample.mjs'
import {readVerdicts, goalKey} from './judge.mjs'
import {checkForm} from '../../../lib/semantic-goal.mjs'
import {readJudged} from './judged-store.mjs'
import {isPending, storeTrainRows, trainRows} from './train-rows.mjs'
import {SYNTAX_TRAIN, SG_TRAIN} from '../../../lib/dataset-paths.mjs'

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
const textKey = (context, input) => JSON.stringify([context ?? '', input])

const train = trainRows()
const stored = new Set(train.filter(r => !isPending(r)).map(r => textKey(r.context, r.input)))
const held = evalInputs()
const sourceIds = new Map(train.map(r => [textKey(r.context, r.input), r.source_id]))
const segments = join(SYNTAX_TRAIN, 'general/real-segments/sources.jsonl')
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

// typed, typed_note: the type conversion of 2026-12-07 (convert-types.mjs); empty for new rows, which are written in the 20 types.
const record = r => ({folder: r.syntax ? join('sentences', r.source) : r.source, context: r.context, input: r.input, goals: r.goals,
  written_by: WRITER, accepted_by: JUDGE, rules: r.rules, source_id: r.sourceId, converted: '', typed: '', typed_note: ''})
const result = storeTrainRows(kept.map(record), {dryRun: dry})
const byFolder = {}
for (const r of kept) { const f = record(r).folder; byFolder[f] = (byFolder[f] ?? 0) + 1 }
const report = Object.entries(byFolder).sort().map(([f, n]) => `${f} ${n}`)
const reasons = {}
for (const s of skipped) { const k = s.reason.split(':')[0]; reasons[k] = (reasons[k] ?? 0) + 1 }
for (const s of skipped) console.error(`skipped (${s.reason}): ${s.source} | ${s.input.slice(0, 100)}`)
console.log(`${dry ? '[dry run] ' : ''}${kept.length} of ${rows.length} rows stored -> ${SG_TRAIN} (${result.filled} waiting rows filled, ${result.added} added): ${report.join(', ')}; skipped ${skipped.length}: ${JSON.stringify(reasons)}`)
