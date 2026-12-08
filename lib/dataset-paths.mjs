// Where the data is (webmeet-dataset, next to this repository; its README.md is the map) and the one train/eval rule:
// a path with a folder named `eval` never reaches training, and neither does one with a folder named `legacy` (the
// dataset's legacy/, kept for history). Every training or data-building script takes its inputs through trainingOnly()
// or skips what notForTraining() marks, and leaves out the held-out texts of heldOutTexts(), which adds the few
// evaluation sets that live outside the dataset (HELD_OUT_OUTSIDE). A script may read legacy/ only as a reference
// source, naming it explicitly (the list is in the dataset's README.md, "Train and eval: one rule").
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs'
import {join, relative, resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {RUNS} from './local-paths.mjs'
import {readerInput, wordsOf} from './syntax.mjs'

export const PACKAGE_ROOT = resolve(import.meta.dirname, '..')
/** The dataset: SOP_DATASET, else ../webmeet-dataset beside soplang-nlu. */
export const DATASET = resolve(process.env.SOP_DATASET ?? join(PACKAGE_ROOT, '../webmeet-dataset'))
/** A path inside the dataset. */
export const dataset = (...parts) => join(DATASET, ...parts)

// ---- the layout (webmeet-dataset/README.md)
export const SYNTAX_TRAIN = dataset('syntax/train')            // labelled messages for training, by source
export const SYNTAX_EVAL = dataset('syntax/eval')              // evaluation only
export const NLU_EVAL = dataset('syntax/eval/nlu')             // 16,000 held-out messages and the long texts
export const REAL_TURNS = dataset('syntax/eval/real-turns/sample.jsonl')   // 1,600 held-out real turns
export const SYNTAX_VERDICTS = dataset('syntax/verdicts')      // the verdict cache of the syntax layer
export const SYNTAX_PROVISIONAL = dataset('syntax/verdicts-provisional')   // local only: provenance of the bulk picks
export const SG_ROOT = dataset('semantic-goal')
export const SG_TRAIN = dataset('semantic-goal/train')         // training rows, by source (empty accepted_by: not judged yet)
export const SG_EVAL = dataset('semantic-goal/eval')           // evaluation only, one pool by source (column origin)
export const SG_EXAMPLES = dataset('semantic-goal/examples')   // hand-written examples used in prompts
export const SG_VERDICTS = dataset('semantic-goal/verdicts')   // the verdict cache of the semantic-goal layer
export const SG_COLAB = dataset('semantic-goal/colab')
// the human annotations of the public corpora (dialogue acts, intents, slots, references, coreference), mapped to the
// goal types, roles and references of the semantic-goal layer (webmeet-dataset corpus-annotations/README.md). Its eval/
// holds the sources' official test splits: held out like every folder named eval (datasetEvalDirs finds it by name).
export const CA_TRAIN = dataset('corpus-annotations/train')
export const CA_EVAL = dataset('corpus-annotations/eval')
export const LEGACY = dataset('legacy')                        // history: never training (reference sources only)
export const LEGACY_SEMANTIC = dataset('legacy/semantic')

// ---- the rule
/** True for a path with a folder named `eval` (in the dataset or anywhere): never training data. */
export const isEvalPath = path => String(path).split(/[\\/]/u).includes('eval')
/** True for a path with a folder named `legacy` (the dataset's legacy/): kept for history, never training data. */
export const isLegacyPath = path => String(path).split(/[\\/]/u).includes('legacy')
/** True for a path that never reaches training: evaluation data or legacy data. */
export const notForTraining = path => isEvalPath(path) || isLegacyPath(path)
/** The paths given, after a check that none is evaluation or legacy data; throws otherwise. */
export function trainingOnly(...paths) {
  for (const path of paths.flat()) {
    if (isEvalPath(path)) throw Error(`evaluation data may not be read for training: ${path}`)
    if (isLegacyPath(path)) throw Error(`legacy data may not be read for training: ${path}`)
  }
  return paths.length === 1 ? paths[0] : paths.flat()
}

/**
 * The evaluation sets that live outside the dataset (the run folders of SOP_NLU_RUNS, lib/local-paths.mjs), held out like
 * the `eval` folders:
 * folders whose name matches `folders`, and single files.
 */
export const HELD_OUT_OUTSIDE = Object.freeze({
  results: RUNS,
  // benchmark runs (official 1-4, the fresh and fixed samples), the public prompts (MT-Bench, ARC-Challenge, IFEval),
  // the real-segment dev set
  folders: /official|benchmark|public-prompts|real-segments-dev/u,
  // the 140 end-to-end rows of the question-answer formaliser (measure, dev)
  files: ['2026-12-05-qa-formaliser/measure.jsonl', '2026-12-05-qa-formaliser/dev.jsonl'],
})

const walk = dir => !existsSync(dir) ? [] : readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p] })
/** The folders of the dataset that hold evaluation data: syntax/eval, semantic-goal/eval, corpus-annotations/eval (every folder named eval). */
export function datasetEvalDirs(root = DATASET) {
  const out = []
  const visit = dir => { for (const f of readdirSync(dir).sort()) { const p = join(dir, f); if (f === '.git' || f === 'imported' || !statSync(p).isDirectory()) continue; if (f === 'eval') out.push(p); else visit(p) } }
  if (existsSync(root)) visit(root)
  return out
}
/** Every folder and file held out: the dataset's eval folders, the outside folders and files. -> {dirs, files} */
export function heldOutPlaces() {
  const ev = HELD_OUT_OUTSIDE.results
  const outside = existsSync(ev) ? readdirSync(ev).filter(d => HELD_OUT_OUTSIDE.folders.test(d)).map(d => join(ev, d)) : []
  return {dirs: [...datasetEvalDirs(), ...outside], files: HELD_OUT_OUTSIDE.files.map(f => join(ev, f)).filter(existsSync)}
}

/** The strings of a data file (CSV: first two cells; JSON/JSONL: every `text`, `input`, `context`). */
export function textsOfFile(file) {
  if (!/\.(csv|jsonl|json|tsv)(\.gz)?$/u.test(file)) return []
  let raw = readFileSync(file)
  if (file.endsWith('.gz')) { try { raw = gunzipSync(raw) } catch { return [] } }
  const s = raw.toString('utf8'), out = []
  const collect = v => { if (Array.isArray(v)) v.forEach(collect); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if ((k === 'text' || k === 'input' || k === 'context') && typeof x === 'string') out.push(x); else collect(x) } }
  if (/\.csv(\.gz)?$/u.test(file) || /\.tsv(\.gz)?$/u.test(file)) for (const row of csvRows(s, file.includes('.tsv') ? '\t' : ',')) { if (row[0]) out.push(row[0]); if (row[1]) out.push(row[1]) }
  else if (/\.jsonl(\.gz)?$/u.test(file)) { for (const line of s.split('\n')) if (line.trim()) { try { collect(JSON.parse(line)) } catch {} } }
  else { try { collect(JSON.parse(s)) } catch {} }
  return out
}
function csvRows(s, comma) {
  const rows = []; let row = [], cell = '', quoted = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += c; continue }
    if (c === '"') quoted = true
    else if (c === comma) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell.replace(/\r$/u, '')); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}
/** Every held-out text (exact strings), from the dataset's eval folders and the outside sets; a released text
 * (releasedTexts) found only in an outside set is not held out. */
export function heldOutTexts() {
  const {dirs, files} = heldOutPlaces(), texts = new Set(), released = releasedBy(t => t)
  for (const f of [...dirs.flatMap(walk), ...files]) {
    const inDataset = f.startsWith(DATASET + '/')
    for (const t of textsOfFile(f)) if (inDataset || !released(t)) texts.add(t)
  }
  return texts
}

// ---- released texts (owner, 2026-12-08: "move them to training and that's it")
// The old semantic-goal eval rows with a validated goal moved to semantic-goal/train/ (column `origin` kept:
// benchmark-1, official-eval, real-pending-eval) and the pieces of their real turns to
// syntax/train/general/real-turns-from-eval/ (soplang-nlu tools/eval-to-train.mjs). Copies of these texts stay in the old
// run folders of SOP_NLU_RUNS (HELD_OUT_OUTSIDE): there the text now living in train/ wins, so every exclusion built from
// the held-out places skips a released text. A text that is still in an eval folder of the dataset (the 957 real
// turns, the fresh pool, the open rows, nlu/) is never released, nor is a piece of one.
export const RELEASED_SYNTAX = dataset('syntax/train/general/real-turns-from-eval')
export const RELEASED_ORIGINS = new Set(['benchmark-1', 'official-eval', 'real-pending-eval'])
const messages = context => String(context ?? '').split(/\n[ \t]*\n/u).map(m => m.trim().replace(/^(system|response):\s*/iu, '')).filter(Boolean)
/** The pieces of a text as the readers cut it (readerInput segments, literal blocks left out), with the text itself. */
function withPieces(text) {
  const out = [text]
  try { for (const s of readerInput(text, {segments: true}).segments) { const p = text.slice(s.start, s.end).trim(); if (!s.literal && p && wordsOf(p).length) out.push(p) } } catch {}
  return out
}
let releasedCache = null
/** The released texts (exact strings: inputs, contexts, context messages, and their pieces), less every text, and piece
 * of a text, of the dataset's eval folders. */
export function releasedTexts() {
  if (releasedCache) return releasedCache
  const loose = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const csvOf = f => { const [h, ...rows] = csvRows(readFileSync(f, 'utf8'), ','); return {h, rows: rows.filter(r => r.length > 1)} }
  const out = new Set()
  for (const f of walk(RELEASED_SYNTAX).filter(f => f.endsWith('.csv'))) { const {h, rows} = csvOf(f), i = h.indexOf('text'); for (const r of rows) if (r[i]) out.add(r[i]) }
  for (const f of walk(SG_TRAIN).filter(f => f.endsWith('.csv'))) {
    const {h, rows} = csvOf(f), oi = h.indexOf('origin'), ii = h.indexOf('input'), ci = h.indexOf('context')
    if (oi < 0) continue
    for (const r of rows) {
      if (!RELEASED_ORIGINS.has(r[oi])) continue
      for (const t of [r[ii], r[ci], ...messages(r[ci])]) if (t?.trim()) for (const p of withPieces(t)) out.add(p)
    }
  }
  const held = new Set()
  for (const f of datasetEvalDirs().flatMap(walk)) for (const t of textsOfFile(f)) for (const x of [t, ...messages(t)]) for (const p of withPieces(x)) held.add(loose(p))
  releasedCache = new Set([...out].filter(t => !held.has(loose(t))))
  return releasedCache
}
/** The released texts under a consumer's own normal form (a Set of normal forms). */
export const releasedNorms = norm => new Set([...releasedTexts()].map(norm).filter(Boolean))
/** A test for released texts under a consumer's own normal form: releasedBy(norm)(text) -> boolean. */
export function releasedBy(norm) {
  const set = releasedNorms(norm)
  return text => set.has(norm(text))
}
/** A path relative to the dataset, for messages. */
export const inDataset = path => relative(DATASET, path)
