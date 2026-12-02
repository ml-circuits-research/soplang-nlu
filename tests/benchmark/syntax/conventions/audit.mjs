// node tests/benchmark/syntax/conventions/audit.mjs scan|plan|apply DATASET OUTPUT_DIRECTORY
import {createInterface} from 'node:readline'
import {
  createReadStream,
  openSync,
  closeSync,
  writeSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  existsSync
} from 'node:fs'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {wordsOf, validateSyntax} from '../../../../lib/syntax.mjs'
import {readCsv, rawRows, csvCell, alignedWires} from '../lib.mjs'
import {candidates, cases} from './patterns.mjs'
import {indexGraph, representation} from './representations.mjs'
import {repair} from './repair.mjs'
import {report} from './report.mjs'

const [mode, data, output] = process.argv.slice(2)
if (!['scan', 'plan', 'apply'].includes(mode) || !data || !output)
  throw Error('Usage: audit.mjs scan|plan|apply DATASET OUTPUT_DIRECTORY')
const out = resolve(output),
  splits = ['syntactic', 'nlu']
mkdirSync(out, {recursive: true})
const baseline = join(out, 'counts.json')
if (mode === 'scan' && existsSync(baseline)) throw Error('Choose a fresh output directory to preserve the baseline.')
const stats =
  mode !== 'scan'
    ? JSON.parse(readFileSync(baseline))
    : Object.fromEntries(splits.map(s => [s, {rows: 0, labels: 0, unlabelled: 0, invalidCandidates: 0, cases: {}}]))
// The planning pass remeasures each graph against the training distribution.
const planFile = join(out, 'plan.jsonl')
if (mode === 'plan' && existsSync(join(out, 'applied.json')))
  throw Error('Choose a new audit directory after applying a baseline.')
const fd = mode === 'apply' ? null : openSync(mode === 'scan' ? join(out, 'observations.jsonl') : planFile + '.new', 'w')
const digest = s => createHash('sha256').update(s).digest('hex')
const changes = new Map()
if (mode === 'apply') {
  // Only changed cells enter this map. Files and record numbers have no identity.
  for await (const line of createInterface({input: createReadStream(planFile), crlfDelay: Infinity})) {
    const row = JSON.parse(line),
      key = JSON.stringify([row.split, row.text, row.label])
    if (changes.has(key)) throw Error('Duplicate plan entry for ' + row.text)
    changes.set(key, row)
  }
}
const planned = changes.size
const log = obj => writeSync(fd, JSON.stringify(obj) + '\n')
function* csvFiles(dir) {
  for (const e of readdirSync(dir, {withFileTypes: true}).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = join(dir, e.name)
    if (e.isDirectory()) yield* csvFiles(p)
    else if (e.name.endsWith('.csv')) yield p
  }
}
function count(stat, text, hits) {
  const rowForms = new Map()
  for (const {name, form} of hits) {
    const group = (stat.cases[name] ??= {rows: 0, votes: 0, forms: {}})
    const bucket = (group.forms[form] ??= {rows: 0, votes: 0, examples: []})
    group.votes++
    bucket.votes++
    if (!rowForms.has(name)) {
      group.rows++
      rowForms.set(name, new Set())
    }
    if (rowForms.get(name).has(form)) continue
    rowForms.get(name).add(form)
    bucket.rows++
    // Keep two complete, deterministic examples, preferring texts short enough for a table.
    const rank = (text.length > 250 ? '1' : '0') + createHash('sha256').update(text).digest('hex')
    bucket.examples.push({rank, text})
    bucket.examples.sort((a, b) => a.rank.localeCompare(b.rank))
    bucket.examples.length = Math.min(2, bucket.examples.length)
  }
}
// Assemble changed circuit cells with every other byte taken from the original CSV row.
function replaceCells(raw, updates) {
  let result = '',
    start = 0,
    index = 0,
    quoted = false
  for (let i = 0; i <= raw.length; i++) {
    if (raw[i] === '"') quoted = !quoted
    if (quoted || (i < raw.length && ![',', '\r', '\n'].includes(raw[i]))) continue
    result += updates.has(index) ? csvCell(updates.get(index)) : raw.slice(start, i)
    if (raw[i] !== ',') return result + raw.slice(i)
    result += ','
    index++
    start = i + 1
  }
}
for (const split of splits) {
  const stat = stats[split]
  const adjectives =
    mode === 'apply'
      ? null
      : new Map(
          readFileSync(join(out, split + '-adjectives.jsonl'), 'utf8')
            .split('\n')
            .filter(Boolean)
            .map(line => {
              const entry = JSON.parse(line)
              return [entry.text, entry]
            })
        )
  for (const file of csvFiles(join(data, split))) {
    const contents = readFileSync(file, 'utf8'),
      rows = rawRows(contents),
      header = readCsv(rows[0])[0]
    const columns = header.flatMap((key, index) => (/^sop[23]?$/u.test(key) ? [{key, index}] : []))
    if (header[0] !== 'text' || columns[0]?.key !== 'sop') throw Error('Unexpected dataset header in ' + file)
    let changed = false
    for (let r = 1; r < rows.length; r++) {
      const cells = readCsv(rows[r])[0]
      if (!cells) continue
      const text = cells[0],
        observed = [],
        updates = new Map()
      if (mode === 'scan') {
        stat.rows++
        stat.labels += columns.filter(c => cells[c.index]).length
        if (!cells[columns[0].index]) stat.unlabelled++
      }
      if (mode === 'apply') {
        for (const {key: label, index} of columns) {
          const key = JSON.stringify([split, text, label]),
            change = changes.get(key)
          if (!change) continue
          const sop = cells[index]
          if (sop !== change.sop) {
            if (digest(sop) !== change.before) throw Error('Label changed since audit for ' + text)
            if (!validateSyntax(text, change.sop).valid) throw Error('Invalid plan for ' + text)
            updates.set(index, change.sop)
          }
          changes.delete(key)
        }
      } else {
        const words = wordsOf(text),
          tagged = adjectives.get(text)
        const hits = candidates(text, words, tagged?.offsets)
        for (const h of hits)
          if (h.name === 'something + postpositive adjective') h.positive = tagged.positive.includes(words[h.i].start)
        if (!hits.length) continue
        for (const {key: label, index} of columns) {
          const sop = cells[index]
          if (!sop) continue
          const built = alignedWires(text, sop)
          if (!built) {
            if (mode === 'scan') {
              stat.invalidCandidates++
              log({split, text, label, error: 'invalid input circuit'})
            }
            continue
          }
          const g = indexGraph(built)
          const forms = hits.map(hit => ({...hit, form: representation(g, hit, text)})).filter(h => h.form !== null)
          if (mode === 'scan') observed.push(...forms.map(h => ({...h, label})))
          else if (forms.length) {
            const revised = repair(text, sop, g, forms, stats.syntactic.cases)
            if (revised) log({split, text, label, before: digest(sop), ...revised})
          }
        }
        if (observed.length) {
          count(stat, text, observed)
          log({split, text, hits: observed})
        }
      }
      if (updates.size) {
        rows[r] = replaceCells(rows[r], updates)
        changed = true
      }
    }
    if (changed) {
      if (readFileSync(file, 'utf8') !== contents) throw Error('Concurrent change in ' + file)
      const stage = file + '.conventions-' + process.pid
      writeFileSync(stage, rows.join(''), {flag: 'wx'})
      renameSync(stage, file)
    }
  }
  console.log(split + ' complete')
}
if (fd !== null) closeSync(fd)
if (mode === 'plan') renameSync(planFile + '.new', planFile)
if (mode === 'apply') {
  if (changes.size) throw Error('Missing texts or circuit columns: ' + changes.size)
  writeFileSync(join(out, 'applied.json'), JSON.stringify({circuits: planned}) + '\n')
}
if (mode === 'scan') writeFileSync(baseline, JSON.stringify(stats, null, 2) + '\n')
await report(out, stats, cases)
