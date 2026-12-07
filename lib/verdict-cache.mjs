// The verdict cache of a layer of webmeet-dataset (syntax/verdicts/, semantic-goal/verdicts/): every judgment a judge
// made about a reading, right and wrong, kept so that no reading is judged twice. It is a cache of judgments, not a set
// of labels: the labels are the CSV columns of the dataset (sop, sop2, sop3; goal1 … goalN, typed, accepted_goals).
//
// Format (the README of each verdicts/ folder says the same in plain words):
//   - a fixed number of files, named by the first hex digits of the SHA-256 of the line's text: 256 files 00.jsonl …
//     ff.jsonl for syntax, 16 files 0.jsonl … f.jsonl for semantic-goal (SHARDS below);
//   - one JSON line per text: syntax {"text", "judgments": [...]}, semantic-goal {"input", "context", "judgments": [...]}
//     (the file is chosen by the input alone, so every context of an input is in the same file);
//   - a judgment: {"sop", "verdict", "grade", "note", "judge", "run", "source", "date", ...}: `judge` and `run` are short
//     ids (JUDGES below; run = the run's name without its date, the date is in `date`); the core of a reading is never
//     stored: the readers compute it again (coreOf / goalCore);
//   - lines sorted by text inside a file (input, then context); a writer rewrites only the files it touches;
//   - judgments of a line in the order they were made; for one reading the newest judgment counts: the latest `date`,
//     and of judgments of the same date the later one in the list (newestIndex).
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'

/** Files per layer: syntax ~745,000 judgments (about 600 MB) -> 256 files of a few MB; semantic-goal ~4,600 (13 MB) -> 16. */
export const SHARDS = Object.freeze({syntax: 256, 'semantic-goal': 16})
const digits = shards => { const d = Math.round(Math.log(shards) / Math.log(16)); if (16 ** d !== shards) throw Error('shards must be a power of 16: ' + shards); return d }
/** The file name of a text: the first hex digits of the SHA-256 of its UTF-8 bytes. */
export const fileOf = (text, shards) => createHash('sha256').update(text, 'utf8').digest('hex').slice(0, digits(shards)) + '.jsonl'
/** Every file name of a cache with `shards` files. */
export const allFiles = shards => Array.from({length: shards}, (_, k) => k.toString(16).padStart(digits(shards), '0') + '.jsonl')
/** True when `dir` holds a verdict cache (its shard files), not files of another format. */
export const isCache = dir => existsSync(dir) && readdirSync(dir).some(f => /^[0-9a-f]{1,2}\.jsonl$/u.test(f))
/** The number of files of the cache in `dir` (from its file names), or `fallback` for an empty folder. */
export function shardsIn(dir, fallback) {
  const names = existsSync(dir) ? readdirSync(dir).filter(f => /^[0-9a-f]{1,2}\.jsonl$/u.test(f)) : []
  return names.length ? 16 ** (names[0].length - '.jsonl'.length) : fallback
}

// ---- short ids of the judges (the README of each verdicts/ folder has the same table)
export const JUDGES = Object.freeze({
  'opus': 'claude-opus-5-5',
  'opus-low': 'claude-opus low',
  'agreement': 'agreement',
  'sol': 'gpt-6.2-sol',
  'sol-codex': 'gpt-6.2-sol (codex)',
  'sol-medium': 'codex gpt-6.2-sol medium',
  'ds': 'deepseek-v4-1-flash-1017 low (vibe), rules.md',
  'ds-1205': 'deepseek-v4-1-flash-1017 low (vibe), rules.md 2026-12-05',
  'ds-plain': 'deepseek-v4-1-flash-1017',
  'ds-appeal': 'deepseek-v4-1-flash-1017 low (vibe), rules.md, after a local qwen rejection',
  'qwen': 'local qwen4-35b-a3b, local-judge default settings (tests/benchmark/syntax/local-judge/judge.mjs)',
  'qwen-r1': 'local qwen4-35b-a3b, local-judge round 1',
  'qwen-wire': 'qwen4-35b-a3b (local llama.cpp, thinking off, temperature 0)',
  'ds-wire': 'deepseek-v4-1-flash-1017 low (vibe)',
})
const SHORT = new Map(Object.entries(JUDGES).map(([id, name]) => [name, id]))
/** The short id of a judge's name; a name with no id is kept whole (add it to JUDGES and the READMEs). */
export const judgeId = name => SHORT.get(name) ?? name
/** The judge's name of a short id; a whole name is returned as it is. */
export const judgeName = id => JUDGES[id] ?? id

// ---- runs and dates
const DATED = /^(\d{4}-\d\d-\d\d)-(.+)$/u
/** {date, run} of a run name "<date>-<rest>"; a name with no date gets `date` (default today) and is kept whole. */
export function splitRun(name, date = new Date().toISOString().slice(0, 10)) {
  const m = DATED.exec(name ?? '')
  return m ? {date: m[1], run: m[2]} : {date, run: name ?? ''}
}
/** The run name of a judgment again: "<date>-<run>". */
export const fullRun = j => j.date && j.run && !DATED.test(j.run) ? `${j.date}-${j.run}` : j.run ?? ''

/** The index of the judgment that counts among `judgments` (all of one reading): the latest date, then the later one. */
export function newestIndex(judgments, dateOf = j => j.date ?? '') {
  let best = -1
  judgments.forEach((j, k) => { if (best < 0 || dateOf(j) >= dateOf(judgments[best])) best = k })
  return best
}

// ---- reading and writing
const readFile = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(line => line.trim()).map(line => JSON.parse(line)) : []
/** The text of a line by which its file is chosen and its place sorted. */
export const textOf = line => typeof line.text === 'string' ? line.text : line.input
const sortKey = line => [textOf(line), line.context ?? '']
const compare = (a, b) => { const [x, y] = [sortKey(a), sortKey(b)]; return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0 }

/**
 * The lines of the cache: all of them, or only those whose text is in `texts` (a Set); only the files of those texts
 * are read. Calls visit(line, file) for each in file order, or returns them as an array when no visitor is given.
 */
export function readCache(dir, {shards = shardsIn(dir, 256), texts = null, visit = null} = {}) {
  const names = texts ? [...new Set([...texts].map(t => fileOf(t, shards)))].sort() : allFiles(shards)
  const out = []
  for (const name of names) for (const line of readFile(join(dir, name))) {
    if (texts && !texts.has(textOf(line))) continue
    if (visit) visit(line, name); else out.push(line)
  }
  return visit ? undefined : out
}

/**
 * Adds judgments: entries [{text} or {input, context}, judgment]. A line is created for a new text (and context);
 * the judgment is appended to its list unless `skip(line, judgment)` says it is known. Only the files of these texts
 * are read and written again, each sorted by text. -> {written, skipped, files}
 */
export function appendJudgments(dir, entries, {shards = shardsIn(dir, 256), skip = null, dryRun = false} = {}) {
  const byFile = new Map()
  for (const [key, judgment] of entries) {
    const name = fileOf(textOf(key), shards)
    if (!byFile.has(name)) byFile.set(name, [])
    byFile.get(name).push([key, judgment])
  }
  let written = 0, skipped = 0
  const files = []
  for (const [name, list] of [...byFile].sort((a, b) => a[0] < b[0] ? -1 : 1)) {
    const lines = readFile(join(dir, name)), index = new Map(lines.map(line => [JSON.stringify(sortKey(line)), line]))
    let changed = false
    for (const [key, judgment] of list) {
      const k = JSON.stringify(sortKey(key))
      let line = index.get(k)
      if (line && skip?.(line, judgment)) { skipped++; continue }
      if (!line) {
        line = typeof key.text === 'string' ? {text: key.text, judgments: []} : {input: key.input, context: key.context ?? '', judgments: []}
        index.set(k, line); lines.push(line)
      }
      line.judgments.push(judgment); written++; changed = true
    }
    if (!changed) continue
    files.push(name)
    if (!dryRun) writeLines(dir, name, lines)
  }
  return {written, skipped, files}
}

/** Writes one file of the cache: the lines sorted by text, one JSON line each (through a temporary file). */
export function writeLines(dir, name, lines) {
  mkdirSync(dir, {recursive: true})
  const file = join(dir, name), tmp = file + '.tmp'
  writeFileSync(tmp, lines.sort(compare).map(line => JSON.stringify(line)).join('\n') + (lines.length ? '\n' : ''))
  renameSync(tmp, file)
}
