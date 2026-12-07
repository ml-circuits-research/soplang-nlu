// The verdict store of the syntax judging: webmeet-dataset/annotations/syntax/v1/judged/ (the registry of lib.mjs).
// Every circuit a judge read, accepted or rejected, is one line there ({text, sop, core, verdict, grade, note, judge,
// run, source}); an accepted circuit that differs from the variants of its row becomes a further variant (sop2, sop3;
// L10) in the CSV of its message, found by text in nlu/ or syntactic/. Evaluation-only texts (real pieces of the
// official benchmarks, the real-segment dev set) get no variant: their verdicts stay in the store only.
// Since 2026-12-07 every judging tool reads its earlier verdicts from here and writes its new ones here; no verdict
// is kept in a side file of soplang-nlu.
//   readStore({texts})            the registry, only the lines of these texts (a Set) when given
//   known(store, text, core)      {text, core, sop, grade, note, judge} of the line that counts, or undefined
//   writeVerdicts(lines, {run})   appends a new file <run>.jsonl (or <run>.<k>.jsonl) with the lines the store lacks
//   publishVariants(lines)        adds the accepted circuits as variants of their rows
import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {packageRoot, defaultRegistryDir, readRegistry, addToRegistry, lookup, normalForm, writeJsonl, readCsv, readLabels, writeLabels, labelLine, addVariant, isVariant, filesWithTexts} from './lib.mjs'

export const STORE_DIR = defaultRegistryDir
export const DATASET_DIR = resolve(packageRoot, '../webmeet-dataset')
export const ACCEPTED_GRADES = new Set(['L8', 'L9', 'L10'])
export const REJECTED_GRADES = new Set(['L1', 'L2', 'L3', 'L4', 'L5', 'L6'])
// the judges of the owner's scheme (2026-12-06), by the names the work files used
export const JUDGE = Object.freeze({
  qwen: 'local qwen4-35b-a3b, local-judge default settings (tests/benchmark/syntax/local-judge/judge.mjs)',
  deepseek: 'deepseek-v4-1-flash-1017 low (vibe), rules.md',
  deepseekAfterQwen: 'deepseek-v4-1-flash-1017 low (vibe), rules.md, after a local qwen rejection',
})
/** The judge's name as the store keeps it. */
export function judgeName(judge, route) {
  if (route === 'qwen-accept') return typeof judge === 'string' && /^local qwen/u.test(judge) ? judge : JUDGE.qwen
  if (judge === 'qwen') return JUDGE.qwen
  if (judge === 'qwen+deepseek-v4-1-flash-1017') return JUDGE.deepseekAfterQwen
  if (typeof judge === 'string' && judge) return judge
  return 'unknown'
}
/** True for a verdict of the local Qwen judge alone: final as a verdict, but never published as a variant (L10 is a DeepSeek or stronger acceptance). */
export const qwenOnly = line => typeof line.judge === 'string' && /^local qwen/u.test(line.judge)

/**
 * One store line from a verdict of any of the work formats: {text, sop, grade, note, judge, route, readers|reader|source}.
 * Returns null when it is no verdict of a judge (no circuit, a label match, a copy of an earlier verdict) or the
 * circuit is not valid for its text.
 */
export function storeLine(v, {run, judge = null}) {
  if (!v || typeof v.text !== 'string' || typeof v.sop !== 'string') return null
  if (v.judge === 'earlier' || v.judge === 'label' || v.grade === 'L9' && v.note === 'NLU label or variant') return null
  const verdict = ACCEPTED_GRADES.has(v.grade) ? 'accepted' : REJECTED_GRADES.has(v.grade) ? 'rejected' : null
  if (!verdict) return null
  const normal = normalForm(v.text, v.sop)
  if (!normal?.core) return null
  const source = Array.isArray(v.readers) && v.readers.length ? v.readers.join('+') : typeof v.reader === 'string' && v.reader ? v.reader
    : typeof v.source === 'string' && v.source ? v.source : 'unrecorded'
  return {text: v.text, sop: normal.sop, core: normal.core, verdict, grade: verdict === 'accepted' ? 'L8' : v.grade, note: typeof v.note === 'string' ? v.note : '',
    judge: judge ?? judgeName(v.judge, v.route), run, source}
}

/** The registry of the store; only the lines of `texts` (a Set) when given. */
export const readStore = ({texts = null, dir = STORE_DIR} = {}) => readRegistry(dir, {texts})
/** The line that counts for (text, core), as a verdict {text, core, sop, grade, note, judge}, or undefined. */
export function known(store, text, core) {
  const line = lookup(store, text, core)
  return line && {text, core, sop: line.sop, grade: line.grade, note: line.note ?? '', judge: line.judge}
}
/** Every line of (text, core), the counting one included. */
const linesOf = (store, text, core) => store.history.get(text + '\0' + core) ?? [lookup(store, text, core)].filter(Boolean)

/**
 * Appends the lines the store lacks as one new file of the store, named `<run>.jsonl` (or `<run>.<k>.jsonl` when that
 * name is taken: a file is never overwritten). A line whose (text, core) has a line with the same verdict is a
 * duplicate and is left out; one whose (text, core) has only the other verdict is a conflict: it is written, and
 * reported; `supersede(line, before)` may name the file of the line it replaces (a judgment made again under new rules).
 * `store` (from readStore, with these texts at least) is updated.
 * @returns {file, written, duplicates, conflicts: [{text, core, before, now}]}
 */
export const MAX_FILE_BYTES = 25_000_000

export function writeVerdicts(lines, {run, store = null, dir = STORE_DIR, dryRun = false, supersede = null}) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(run)) throw Error('A run name is made of letters, digits, ".", "_" and "-": ' + run)
  store ??= readStore({texts: new Set(lines.map(line => line.text)), dir})
  // A file of the store stays under MAX_FILE_BYTES (GitHub refuses files over 100 MB): a large run is written as several
  // files, each with a free name.
  const used = new Set(), freeName = () => { let n = run + '.jsonl'; for (let k = 2; existsSync(join(dir, n)) || used.has(n); k++) n = `${run}.${k}.jsonl`; used.add(n); return n }
  let name = freeName(), bytes = 0
  const out = [], conflicts = [], files = new Map()
  let duplicates = 0
  for (const line of lines) {
    if (!line) continue
    const before = linesOf(store, line.text, line.core)
    if (before.some(other => other.verdict === line.verdict)) { duplicates++; continue }
    const replaces = before.length && supersede ? supersede(line, before) : null
    if (before.length) conflicts.push({text: line.text, core: line.core, before: before.map(o => ({verdict: o.verdict, grade: o.grade, judge: o.judge, file: o.file})), now: {verdict: line.verdict, grade: line.grade, judge: line.judge, file: name, supersedes: replaces}})
    const row = {...line, run: line.run ?? run, ...replaces ? {supersedes: replaces} : {}}
    const size = Buffer.byteLength(JSON.stringify(row)) + 1
    if (bytes && bytes + size > MAX_FILE_BYTES) { name = freeName(); bytes = 0 }
    bytes += size
    addToRegistry(store, row, name)
    out.push(row); if (!files.has(name)) files.set(name, []); files.get(name).push(row)
  }
  if (out.length && !dryRun) for (const [file, rows] of files) writeJsonl(join(dir, file), rows)
  return {file: out.length ? [...files.keys()][0] : null, files: [...files.keys()], written: out.length, duplicates, conflicts}
}

// ---- evaluation-only texts: verdicts kept, never a variant in a CSV
const jl = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : []
const csvTexts = file => { if (!existsSync(file)) return []; const [header, ...rows] = readCsv(readFileSync(file, 'utf8')); const at = header.indexOf('text'); return rows.map(row => row[at]).filter(Boolean) }
export function evaluationTexts() {
  const results = join(packageRoot, 'eval-results'), texts = new Set()
  for (const r of jl(join(results, '2026-12-04-official-2/real/sample.jsonl'))) texts.add(r.text)
  for (const d of readdirSync(results).filter(d => /official-3$|-official-4-s\d+$/u.test(d))) for (const t of csvTexts(join(results, d, 'pieces.csv'))) texts.add(t)
  for (const t of csvTexts(join(results, '2026-12-04-real-segments-dev/segments.csv'))) texts.add(t)
  return texts
}

/**
 * Adds the accepted circuits of `lines` as further variants of their rows (L10): the label stays primary, whatever
 * accepted it; a circuit equal to a variant changes nothing; a row with three variants keeps them ('full'). Only
 * judge acceptances count: those of the local Qwen judge alone are final verdicts but no variants (the owner's
 * scheme: Qwen's rejections go to DeepSeek once, and a DeepSeek acceptance becomes L10). Rows are found by text in
 * nlu/ (no long-texts) and syntactic/; evaluation-only texts and texts with no row are left (verdict only).
 * `source` of a variant: the reader(s) that wrote it; accepted_by: judge.
 */
export function publishVariants(lines, {dataset = DATASET_DIR, dryRun = false, evaluation = evaluationTexts()} = {}) {
  const counts = {accepted: 0, qwenOnly: 0, evaluation: 0, added: 0, same: 0, full: 0, unlabelled: 0, noRow: 0, rows: 0, files: 0}
  const wanted = new Map()
  for (const line of lines) {
    if (!line || line.verdict !== 'accepted' || line.judge === 'agreement') continue
    counts.accepted++
    // local Qwen acceptances are variants too (owner, 2026-12-07: L10 = every accepted circuit that differs from the label)
    if (evaluation.has(line.text)) { counts.evaluation++; continue }
    const list = wanted.get(line.text) ?? wanted.set(line.text, []).get(line.text)
    if (!list.some(other => other.core === line.core)) list.push(line)
  }
  if (!wanted.size) return counts
  for (const part of ['nlu', 'syntactic']) {
    const labels = readLabels(join(dataset, part), filesWithTexts(join(dataset, part), new Set(wanted.keys())))
    const changes = new Map()
    for (const [text, list] of wanted) {
      if (!labels.files.has(text) || part === 'nlu' && labels.files.get(text).startsWith('long-texts/')) continue
      for (const line of list) {
        if (line.done) continue
        line.done = true
        const now = changes.has(text) ? labelLine(changes.get(text)) : labels.get(text)
        const {change, how} = keepLabelAddVariant(text, now, {label: line.sop, source: line.source && line.source !== 'unrecorded' ? line.source : 'judged:' + line.run, accepted_by: 'judge'})
        counts[how === 'variant' ? 'added' : how in counts ? how : 'same']++
        if (change) changes.set(text, change)
      }
    }
    if (!changes.size || dryRun) continue
    const written = writeLabels(labels, changes)
    counts.rows += written.rows; counts.files += written.files.length
  }
  for (const list of wanted.values()) for (const line of list) if (!line.done) counts.noRow++
  return counts
}
/** addVariant with the label kept primary, whatever accepted it (official-lib addNluVariant, for every accepted_by). */
function keepLabelAddVariant(text, now, circuit) {
  if (!now) return {change: null, how: 'unlabelled'}
  const core = normalForm(text, circuit.label)?.core
  if (!core || isVariant(new Map([[text, now]]), text, core)) return {change: null, how: 'same'}
  const original = [now, ...now.extra ?? []]
  const asJudged = labelLine({text, label: now.label, source: now.source, accepted_by: 'judge', extra: (now.extra ?? []).map(e => ({label: e.label, source: e.source, accepted_by: 'judge'}))})
  const {line, how} = addVariant(text, asJudged, circuit)
  if (how !== 'variant' || !line) return {change: null, how}
  const keep = one => original.find(o => o.core === one.core) ?? one
  const cells = one => { const k = keep(one); return {label: k.label, source: k.source, accepted_by: k.accepted_by} }
  return {change: {text, ...cells(line), extra: (line.extra ?? []).map(cells)}, how}
}

// ---- pairs: the owner's scheme, first step
/** The pairs of the files ({text, sop[, core, form]}), each once by (text, normal-form core), with `normal` and `normalSop`. */
export function readPairs(files) {
  const seen = new Set(), pairs = []
  for (const file of files) for (const p of jl(file)) {
    const normal = typeof p.sop === 'string' ? normalForm(p.text, p.sop) : null
    const core = normal?.core ?? p.form ?? p.core
    if (typeof p.text !== 'string' || !core || seen.has(p.text + '\0' + core)) continue
    seen.add(p.text + '\0' + core)
    pairs.push({...p, normal: core, normalSop: normal?.sop ?? p.sop})
  }
  return pairs
}
/**
 * Splits pairs into those that need no judge, with their verdict ({text, core, form, sop, grade, note, judge}: `core`
 * as the pair gave it, else the normal-form core; `form` the normal-form core), and those left for a judge (`todo`,
 * the pairs as given). A pair needs no judge when the store holds a verdict for its (text, core), or, with `labels`,
 * when it equals the label or a variant of its row in nlu/ or syntactic/ (grade L9, judge "label").
 */
export function splitPairs(files, {labels = true, dataset = DATASET_DIR} = {}) {
  const pairs = readPairs(files), texts = new Set(pairs.map(p => p.text)), store = readStore({texts})
  const parts = labels ? ['nlu', 'syntactic'].map(part => readLabels(join(dataset, part), filesWithTexts(join(dataset, part), texts))) : []
  const known_ = [], todo = [], counts = {pairs: pairs.length, known: 0, label: 0, todo: 0}
  for (const p of pairs) {
    const {normal, normalSop, ...given} = p
    const v = known(store, p.text, normal)
    if (v) { counts.known++; known_.push({text: p.text, core: p.core ?? normal, form: normal, sop: v.sop, grade: v.grade, note: v.note, judge: v.judge}); continue }
    if (parts.some(l => isVariant(l, p.text, normal))) { counts.label++; known_.push({text: p.text, core: p.core ?? normal, form: normal, sop: normalSop, grade: 'L9', note: 'label or variant', judge: 'label'}); continue }
    counts.todo++; todo.push(given)
  }
  return {known: known_, todo, counts}
}
