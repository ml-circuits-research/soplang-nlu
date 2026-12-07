// The training rows of the semantic-goal layer: webmeet-dataset/semantic-goal/train/<folder>/NNNN.csv, at most 100 rows
// a file. A row whose `accepted_by` is empty is not judged yet (it holds no goal); storing a judged row with the same
// context and input fills that row in place. Other rows are added at the end of their folder: the last file is filled
// up to 100 rows, then the numbering continues. A row that is already judged is skipped.
// Columns: context, input, goal1 … goalN, then the other columns (written_by, accepted_by, rules, source_id, converted,
// typed, typed_note, and for rows made by judging complete and refs); a file is widened when a row needs more columns.
import {existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {readCsv} from '../syntax/lib.mjs'
import {SG_TRAIN, trainingOnly} from '../../../lib/dataset-paths.mjs'

const quote = v => /[",\n\r]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
const textKey = (context, input) => JSON.stringify([context ?? '', input])
const csvFiles = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? csvFiles(p) : f.endsWith('.csv') ? [p] : [] })
const isGoal = c => /^goal\d+$/u.test(c)
/** True for a row with no judged goal yet (empty accepted_by). */
export const isPending = r => !(r.accepted_by ?? '').trim()

function readFile(file) {
  const [header, ...rows] = readCsv(readFileSync(file, 'utf8'))
  return {header, records: rows.filter(r => r.length > 1).map(r => {
    const o = Object.fromEntries(header.map((c, i) => [c, r[i] ?? '']))
    return {...o, goals: header.filter(isGoal).map(c => o[c]).filter(Boolean)}
  })}
}
function writeFile(file, header, records) {
  const width = Math.max(1, ...records.map(r => r.goals.length))
  const tail = header.filter(c => !isGoal(c) && c !== 'context' && c !== 'input')
  for (const r of records) for (const c of Object.keys(r)) if (c !== 'goals' && !isGoal(c) && c !== 'context' && c !== 'input' && !tail.includes(c)) tail.push(c)
  const cols = ['context', 'input', ...Array.from({length: width}, (_, k) => `goal${k + 1}`), ...tail]
  mkdirSync(dirname(file), {recursive: true})
  writeFileSync(file, [cols.join(','), ...records.map(r => cols.map(c => isGoal(c) ? r.goals[+c.slice(4) - 1] ?? '' : r[c] ?? '').map(quote).join(','))].join('\n') + '\n')
}

/** Every training row: [{file, ...columns, goals}] */
export function trainRows(root = SG_TRAIN) {
  return csvFiles(trainingOnly(root)).flatMap(file => readFile(file).records.map(r => ({file, ...r})))
}

/**
 * Store judged rows. rows: [{folder, context, input, goals, written_by, accepted_by, …}] (folder below train/, e.g.
 * oasst2 or sentences/clinc150). -> {filled, added, skipped: [{row, reason}], files}
 */
export function storeTrainRows(rows, {root = SG_TRAIN, dryRun = false} = {}) {
  trainingOnly(root)
  const files = new Map(), at = new Map()   // file -> {header, records}; key -> {file, record}
  for (const file of csvFiles(root)) { const t = readFile(file); files.set(file, t); for (const r of t.records) if (!at.has(textKey(r.context, r.input))) at.set(textKey(r.context, r.input), {file, record: r}) }
  const touched = new Set(), skipped = [], fresh = new Map()
  let filled = 0, added = 0
  for (const row of rows) {
    const {folder, ...cells} = row, k = textKey(row.context, row.input), home = at.get(k)
    if (home && !isPending(home.record)) { skipped.push({row, reason: 'already stored'}); continue }
    if (home) {   // fill the row that waited for its judgment; its source_id and other columns are kept when not given
      for (const [c, v] of Object.entries(cells)) if (c === 'goals' || v !== undefined && v !== '') home.record[c] = v
      touched.add(home.file); filled++; continue
    }
    if (!fresh.has(folder)) fresh.set(folder, [])
    fresh.get(folder).push({...cells, context: row.context ?? ''})
    at.set(k, {file: null, record: cells}); added++
  }
  for (const [folder, list] of fresh) {
    const dir = join(root, folder), numbered = [...files.keys()].filter(f => dirname(f) === dir && /\/\d{4}\.csv$/u.test(f)).sort()
    let pending = list, number = numbered.length
    if (numbered.length) {
      const last = files.get(numbered.at(-1)), room = Math.max(0, 100 - last.records.length)
      last.records.push(...pending.slice(0, room)); pending = pending.slice(room); touched.add(numbered.at(-1))
    }
    for (; pending.length; pending = pending.slice(100)) {
      const file = join(dir, `${String(++number).padStart(4, '0')}.csv`)
      files.set(file, {header: [], records: pending.slice(0, 100)}); touched.add(file)
    }
  }
  if (!dryRun) for (const file of touched) writeFile(file, files.get(file).header, files.get(file).records)
  return {filled, added, skipped, files: [...touched].sort()}
}
