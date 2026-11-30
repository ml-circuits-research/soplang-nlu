#!/usr/bin/env node
// Rewrites circuits from the split pieces of contractions ("ca" + "n't", "it" + "'s") to their full
// words ("can" + "not", "it" + "is"): the two ways `wordsOf` of lib/syntax.mjs cuts a message.
//
//   node tests/benchmark/syntax/migrate-contractions.mjs [--write] [--all] [--examples 10] [--report out.json] [--failures out.jsonl] <file or folder>...
//
// It reads label files (.csv with the columns text, sop and, where present, sop2, sop3) and files of
// judged circuits (.jsonl, one {text, sop, ...} per line; another field that holds a circuit is rewritten too). Nothing is written unless --write is given
// (--dry-run says the same as leaving --write out). --all also validates the rows whose words are cut
// the same both ways, so that the report counts every circuit; without it only the rows with a
// contraction are validated.
//
// A circuit is rewritten value by value. The message is cut both ways; the words of the two cuts hold the
// same places, so every value keeps the words the validator gave it and only their text changes. Keys and
// wires never change. A circuit must be valid before; after, it must be valid and place every value where
// it was (so its core, `coreOf`, is the same). When a full word equals another word of the message ("what's"
// and a later "is"), the wires are written in another order if that keeps every value in its place; nothing
// else is tried. A circuit for which this does not hold is left as it is and reported with the reason; a row
// is rewritten only when all its circuits are.
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs'
import {join, relative} from 'node:path'
import {pathToFileURL} from 'node:url'
import {wordsOf, validateSyntax, coreOf, schema} from '../../../lib/syntax.mjs'
import {readCsv, rawRows, csvCell} from './lib.mjs'

const SPLIT = {contractions: 'split'}, EXPAND = {contractions: 'expand'}
export const CIRCUIT_COLUMNS = ['sop', 'sop2', 'sop3']
/** Why a circuit is not rewritten. */
export const REASONS = {
  'invalid-before': 'the circuit is not valid with the split words, so its values have no known places',
  'word-joined': 'two values quote the two pieces of a word that is one word now ("ai" + "n\'t" of "ain\'t")',
  'order-decides': 'the piece occurs more than once in the message with different full words ("user\'s" and "it\'s"), only the order of the wires says which occurrence a value means, and that order puts a full word under a key where none is expected (marker="is")',
  'changes-places': 'a full word equals another word of the message, and no order of the wires keeps every value in its place',
  'invalid-after': 'the rewritten circuit is not valid with the full words',
  'line-not-rewritable': 'the line of the file does not hold the circuit in a form this tool can replace',
}
// The keys under which a full word is expected when a value holds that word alone. Another key is reported
// as a note ("it's" written for "its" gives dependent="is"); it is a failure only together with 'order-decides'.
const EXPECTED_KEYS = {not: ['negation'], us: ['head', 'discourse']}
const VERB_KEYS = ['verb', 'auxiliary']
const LONE_CLITIC = /^[’'](?:s|d|m|re|ve|ll)$/iu   // as in lib/syntax.mjs: a value may be a clitic by itself

/** For every word of the split cut, the word of the full cut that holds its place, and whether it holds only that place. */
function wordsAlike(before, after) {
  const to = [], alone = []
  let at = 0
  for (const word of before) {
    while (after[at] && after[at].end < word.end) at++
    if (!after[at] || after[at].start > word.start) return null
    to.push(at); alone.push(after[at].start === word.start && after[at].end === word.end)
  }
  return {to, alone}
}

/**
 * The wires of a circuit in an order in which the validator gives every value its place: a wire comes
 * after the wires that hold an earlier occurrence of the same words (the rule of `writeCircuit`).
 * @param places [{wire, first, last}] in the words of the message; @returns the circuit, or null when no order does
 */
function inOrder(sop, places, words) {
  const lines = sop.split('\n'), at = lines.flatMap((line, index) => line.startsWith('@') ? [index] : [])
  const idOf = line => /^@(\S+)/u.exec(line)[1]
  const owner = [], before = new Map(at.map(index => [idOf(lines[index]), new Set()]))
  for (const {wire, first, last} of places) for (let index = first; index <= last; index++) owner[index] = wire
  for (const {wire, first, last} of places) for (let start = 0; start < first; start++) {
    if (owner[start] !== wire && words.slice(first, last + 1).every((word, k) => words[start + k]?.text === word.text)) before.get(wire).add(owner[start])
  }
  const pending = at.map(index => lines[index]), ordered = []
  while (pending.length) {
    const next = pending.findIndex(line => [...before.get(idOf(line))].every(id => ordered.some(done => idOf(done) === id)))
    if (next < 0) return null
    ordered.push(...pending.splice(next, 1))
  }
  at.forEach((index, k) => { lines[index] = ordered[k] })
  return lines.join('\n')
}

/** The words of a quoted value with their places in the value, cut as the validator cuts them. */
function wordsOfValue(value) {
  const words = []
  for (const piece of value.matchAll(/\S+/gu)) {
    if (LONE_CLITIC.test(piece[0])) words.push({text: piece[0], start: piece.index, end: piece.index + piece[0].length})
    else for (const word of wordsOf(piece[0], SPLIT)) words.push({text: word.text, start: piece.index + word.start, end: piece.index + word.end})
  }
  return words
}

/**
 * One circuit of a message, rewritten.
 * @returns {status: 'same' | 'changed' | 'failed', sop, reason, detail, notes: [{note, detail}], rewrites: ["'s>is verb"]}
 *   'same': the message is cut alike both ways, or no value changes.
 */
export function migrateCircuit(text, sop) {
  const result = {status: 'same', sop, notes: [], rewrites: []}
  const failed = (reason, detail) => ({...result, status: 'failed', reason, detail})
  const before = wordsOf(text, SPLIT), after = wordsOf(text, EXPAND)
  if (before.length === after.length && before.every((word, at) => word.text === after[at].text)) return result
  const check = validateSyntax(text, sop, SPLIT)
  if (!check.valid) return failed('invalid-before', check.findings.map(finding => finding.code).join(' '))
  const alike = wordsAlike(before, after)
  if (!alike) return failed('word-joined', 'the two cuts do not hold the same places')
  const fullOf = at => alike.alone[at] ? after[alike.to[at]].text : null
  let count = 0, failure = null, orderDecides = null
  const lines = sop.split('\n').map(line => {
    const head = /^@([A-Za-z0-9_.-]+)\s+([a-z.]+)(?=\s|$)/u.exec(line)
    if (!head || failure) return line
    return head[0] + line.slice(head[0].length).replace(/(\s+)([a-z_]+)=("(?:[^"\\]|\\.)*"|[^\s"]+)/gu, (slot, space, key, raw) => {
      if (failure || !raw.startsWith('"') || schema[head[2]]?.[key]?.kind !== 'string') return slot
      const {first, last} = check.placements[count++]
      const value = JSON.parse(raw), words = wordsOfValue(value)
      if (words.length !== last - first + 1 || words.some((word, k) => word.text !== before[first + k].text)) { failure = failed('invalid-before', 'a value is not cut as the message is: ' + raw); return slot }
      const fulls = words.map((_, k) => fullOf(first + k))
      // a word that is one word now: both its pieces must stand side by side in this value, which then keeps its letters
      for (let k = 0; k < words.length; k++) {
        if (fulls[k] !== null) continue
        const pieces = before.flatMap((_, at) => alike.to[at] === alike.to[first + k] ? [at] : [])
        if (pieces[0] < first || pieces.at(-1) > last || pieces.some(at => at > pieces[0] && words[at - first].start !== words[at - first - 1].end)) { failure = failed('word-joined', `${key}=${raw}`); return slot }
      }
      const differs = words.map((word, k) => fulls[k] !== null && fulls[k] !== word.text)
      if (!differs.includes(true)) return slot
      // the same letters elsewhere in the message with other full words: the order of the wires decides
      const run = before.slice(first, last + 1).map(word => word.text)
      for (let start = 0; start + run.length <= before.length; start++) {
        if (start === first || !run.every((word, k) => before[start + k].text === word)) continue
        if (run.some((_, k) => fullOf(start + k) !== fulls[k])) orderDecides ??= `${key}=${raw}`
      }
      let next = value.slice(0, words[0].start)
      words.forEach((word, k) => {
        if (k) next += value.slice(words[k - 1].end, word.start) || (differs[k - 1] || differs[k] ? ' ' : '')
        next += differs[k] ? fulls[k] : word.text
        if (!differs[k]) return
        const full = fulls[k].toLowerCase()
        result.rewrites.push(`${word.text.toLowerCase().replace('’', "'")}>${full} ${key}`)
        if (words.length === 1 && !(EXPECTED_KEYS[full] ?? VERB_KEYS).includes(key)) result.notes.push({note: 'unexpected-key', detail: `${key}=${raw} becomes "${fulls[k]}"`})
      })
      next += value.slice(words.at(-1).end)
      if (words.length > 1) result.notes.push({note: 'several-words', detail: `${key}=${raw} becomes ${JSON.stringify(next)}`})
      return `${space}${key}=${JSON.stringify(next)}`
    })
  })
  if (failure) return failure
  if (orderDecides && result.notes.some(({note}) => note === 'unexpected-key')) return failed('order-decides', result.notes.find(({note}) => note === 'unexpected-key').detail)
  if (orderDecides) result.notes.push({note: 'order-decides', detail: orderDecides})
  let next = lines.join('\n')
  if (next === sop) return result
  // every value must stand where it stood
  const wanted = check.placements.map(place => ({...place, first: alike.to[place.first], last: alike.to[place.last]}))
  const placed = places => places.map(place => `${place.wire} ${place.key} ${place.first} ${place.last}`).sort().join('\n')
  const kept = circuit => { const now = validateSyntax(text, circuit, EXPAND); return {now, kept: now.valid && placed(now.placements) === placed(wanted)} }
  let state = kept(next)
  const misplaced = state.now.valid || state.now.findings.every(finding => ['words-not-in-message', 'uncovered-words'].includes(finding.code))
  if (!state.kept && misplaced) {
    const again = inOrder(next, wanted, after)
    if (again && again !== next && kept(again).kept) { next = again; state = {kept: true}; result.notes.push({note: 'wires-in-another-order', detail: 'a full word equals another word of the message'}) }
  }
  if (!state.kept) return failed(misplaced ? 'changes-places' : 'invalid-after', state.now.findings.map(finding => finding.code + (finding.value ? ' ' + JSON.stringify(finding.value) : '')).join('; ') || 'a value takes the place of another')
  return {...result, status: 'changed', sop: next}
}

// ---- files
const newCounts = () => ({files: 0, filesChanged: 0, rows: 0, rowsWithContraction: 0, rowsChanged: 0, rowsFailed: 0, circuits: 0, circuitsWithContraction: 0,
  circuitsChanged: 0, circuitsFailed: 0, validBefore: 0, validAfter: 0, validated: 0, coresChecked: 0, coresNotStored: 0, rowsRewrittenOtherwise: 0,
  reasons: {}, notes: {}, rewrites: {}, examples: {}})
const bump = (object, key, by = 1) => { object[key] = (object[key] ?? 0) + by }
const short = text => text.length > 200 ? text.slice(0, 200) + '…' : text
const cutDiffers = text => {
  if (!/[’']/u.test(text)) return false
  const before = wordsOf(text, SPLIT), after = wordsOf(text, EXPAND)
  return before.length !== after.length || before.some((word, at) => word.text !== after[at].text)
}
/**
 * The circuits of one row, rewritten; counts them.
 * @param circuits [[column, sop, record]]: `record` marks a circuit that is kept only as a record of what a reader
 *   wrote; when it cannot be rewritten it stays as it is, and the row is rewritten all the same
 * @returns the new circuits, or null when the row stays as it is
 */
function migrateRow(text, circuits, counts, where, {all, examples}) {
  counts.rows++
  const differs = cutDiffers(text)
  if (differs) counts.rowsWithContraction++
  const keep = (kind, name, example) => { const list = counts.examples[kind + ' ' + name] ??= []; if (list.length < examples) list.push(example) }
  const results = circuits.map(([column, sop]) => {
    counts.circuits++
    if (!differs) {
      if (all) { counts.validated++; if (validateSyntax(text, sop, SPLIT).valid) { counts.validBefore++; counts.validAfter++ } }
      return null
    }
    counts.circuitsWithContraction++; counts.validated++
    const result = migrateCircuit(text, sop)
    if (result.status !== 'failed' || result.reason !== 'invalid-before') counts.validBefore++
    for (const rewrite of result.status === 'changed' ? result.rewrites : []) bump(counts.rewrites, rewrite)
    for (const {note, detail} of result.status === 'changed' ? result.notes : []) { bump(counts.notes, note); keep('note', note, {...where, column, text: short(text), detail}) }
    if (result.status === 'failed') { bump(counts.reasons, result.reason); keep('failed', result.reason, {...where, column, text: short(text), detail: result.detail, sop: short(sop)}) }
    return {column, ...result}
  })
  if (!differs) return null
  const failures = results.filter((result, at) => result.status === 'failed' && !circuits[at][2])
  results.forEach((result, at) => {
    if (result.status === 'failed') counts.circuitsFailed++
    // a row with a failure stays as it is: its other circuits are counted as they will stand with the full words
    else if (!failures.length || validateSyntax(text, circuits[at][1], EXPAND).valid) counts.validAfter++
    if (result.status === 'changed' && !failures.length) counts.circuitsChanged++
  })
  if (failures.length) {
    counts.rowsFailed++
    counts.failures?.push({...where, text, reasons: failures.map(failure => `${failure.column}: ${failure.reason}`)})
    return null
  }
  if (!results.some(result => result.status === 'changed')) return null
  counts.rowsChanged++
  return results.map(result => result.sop)
}

const endOf = row => /\r?\n$/u.exec(row)?.[0] ?? ''
/** Where the first cell of a CSV row ends, in the row as it is written. */
function firstCellEnd(row) {
  if (row[0] !== '"') { const end = row.search(/[,\r\n]/u); return end < 0 ? row.length : end }
  for (let at = 1; at < row.length; at++) if (row[at] === '"') { if (row[at + 1] === '"') at++; else return at + 1 }
  return row.length
}
/** A label file, rewritten. The message cell and every row that does not change stay as they are written. */
export function migrateCsv(content, counts = newCounts(), options = {}, file = '') {
  const rows = rawRows(content)
  const header = rows.length ? readCsv(rows[0])[0] ?? [] : []
  const columns = CIRCUIT_COLUMNS.map(name => header.indexOf(name)).filter(at => at > 0)
  if (header[0] !== 'text' || !columns.length) return content
  let changed = false
  const next = rows.map((row, k) => {
    if (k === 0) return row
    const cells = readCsv(row)[0]
    if (!cells) return row
    const circuits = columns.filter(at => cells[at]).map(at => [header[at], cells[at]])
    const rewritten = migrateRow(cells[0], circuits, counts, {file, row: k}, {examples: 10, ...options})
    if (!rewritten) return row
    const write = list => row.slice(0, firstCellEnd(row)) + ',' + list.slice(1).map(csvCell).join(',') + endOf(row)
    if (write(cells) !== row) counts.rowsRewrittenOtherwise++   // the row was not written the way this tool writes cells
    const cellsNow = [...cells]
    circuits.forEach(([name], at) => { cellsNow[header.indexOf(name)] = rewritten[at] })
    changed = true
    return write(cellsNow)
  })
  return changed ? next.join('') : content
}

const ascii = json => json.replace(/[\u0080-￿]/gu, sign => '\\u' + sign.charCodeAt(0).toString(16).padStart(4, '0'))
const isCircuit = value => typeof value === 'string' && /^@\S+\s+syntax\./u.test(value)
/**
 * A file with one {text, sop, ...} per line, rewritten: only the circuits of a line change, in the line as it is
 * written. Another field that holds a circuit of the same message (what a reader wrote, in the files of picks) is
 * rewritten too where it can be.
 */
export function migrateJsonl(content, counts = newCounts(), options = {}, file = '') {
  let changed = false
  const next = content.split('\n').map((line, k) => {
    if (!line.trim()) return line
    let row
    try { row = JSON.parse(line) } catch { return line }
    if (typeof row?.text !== 'string' || typeof row.sop !== 'string' || !row.sop) return line
    const differs = cutDiffers(row.text)
    if (typeof row.core === 'string' && (differs || options.all)) { counts.coresChecked++; if (coreOf(row.text, row.sop, SPLIT) !== row.core) counts.coresNotStored++ }
    const circuits = [['sop', row.sop], ...Object.entries(row).filter(([key, value]) => key !== 'sop' && isCircuit(value)).map(([key, value]) => [key, value, true])]
    const rewritten = migrateRow(row.text, circuits, counts, {file, row: k + 1}, {examples: 10, ...options})
    if (!rewritten) return line
    // a circuit as the line holds it: written by JSON.stringify, or with every sign outside ASCII escaped
    let now = line
    const differing = circuits.filter(([, was], at) => rewritten[at] !== was)
    for (const [, was] of new Map(differing.map(circuit => [circuit[1], circuit])).values()) {
      const encode = [JSON.stringify, value => ascii(JSON.stringify(value))].find(encode => now.includes(encode(was)))
      if (!encode) { now = null; break }
      now = now.split(encode(was)).join(encode(rewritten[circuits.findIndex(circuit => circuit[1] === was)]))
    }
    if (now !== null) { changed = true; return now }
    counts.rowsChanged--; counts.rowsFailed++; counts.circuitsChanged -= differing.length; counts.circuitsFailed += differing.length; counts.validAfter -= differing.length
    bump(counts.reasons, 'line-not-rewritable')
    return line
  })
  return changed ? next.join('\n') : content
}

const filesOf = path => statSync(path).isDirectory()
  ? readdirSync(path, {withFileTypes: true}).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0).flatMap(entry => entry.isDirectory() || /\.(?:csv|jsonl)$/u.test(entry.name) ? filesOf(join(path, entry.name)) : [])
  : [path]

/** Rewrites the files under the given paths. @returns the counts of every path: {path: counts} */
export function migratePaths(paths, {write = false, all = false, examples = 10, failures = null} = {}) {
  const report = {}
  for (const path of paths) {
    const counts = report[path] = newCounts(), started = Date.now()
    if (failures) counts.failures = failures
    for (const file of filesOf(path)) {
      const content = readFileSync(file, 'utf8')
      const next = (file.endsWith('.csv') ? migrateCsv : migrateJsonl)(content, counts, {all, examples}, relative(path, file) || file)
      counts.files++
      if (next !== content) { counts.filesChanged++; if (write) writeFileSync(file, next) }
    }
    delete counts.failures
    counts.seconds = Math.round((Date.now() - started) / 100) / 10
    counts.written = write
  }
  return report
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2), flag = name => argv.includes(name)
  const named = name => { const at = argv.indexOf(name); return at < 0 ? null : argv[at + 1] }
  const paths = argv.filter((word, at) => !word.startsWith('--') && !['--examples', '--report', '--failures'].includes(argv[at - 1]))
  if (!paths.length || (flag('--write') && flag('--dry-run'))) {
    console.error('Usage: node tests/benchmark/syntax/migrate-contractions.mjs [--write | --dry-run] [--all] [--examples 10] [--report out.json] [--failures out.jsonl] <file or folder>...')
    process.exit(2)
  }
  const failures = named('--failures') ? [] : null
  const report = migratePaths(paths, {write: flag('--write'), all: flag('--all'), examples: Number(named('--examples') ?? 10), failures})
  for (const [path, counts] of Object.entries(report)) {
    console.log(`\n${path}${counts.written ? '' : '  (dry run: nothing written)'}`)
    console.log(`  files ${counts.files}, to change ${counts.filesChanged}; rows ${counts.rows}, with a contraction ${counts.rowsWithContraction}, to change ${counts.rowsChanged}, left as they are ${counts.rowsFailed}`)
    console.log(`  circuits ${counts.circuits}, with a contraction ${counts.circuitsWithContraction}, changed ${counts.circuitsChanged}, failed ${counts.circuitsFailed}`)
    console.log(`  validated ${counts.validated}: valid before ${counts.validBefore}, valid after ${counts.validAfter}; ${counts.seconds} s`)
    for (const [reason, count] of Object.entries(counts.reasons)) console.log(`  failed, ${reason}: ${count} — ${REASONS[reason]}`)
    for (const [note, count] of Object.entries(counts.notes)) console.log(`  note, ${note}: ${count}`)
  }
  if (named('--report')) writeFileSync(named('--report'), JSON.stringify(report, null, 2) + '\n')
  if (failures) writeFileSync(named('--failures'), failures.map(line => JSON.stringify(line)).join('\n') + (failures.length ? '\n' : ''))
}
