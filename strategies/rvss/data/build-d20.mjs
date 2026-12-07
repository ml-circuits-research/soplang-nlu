// rvss data: the set d20 (2026-11-30): every labelled row of webmeet-dataset/syntax/train/ with its own label as the
// target (the `sop` column), split into parts small enough for moves.mjs and prep.py to run under ~10 GB each.
// Unlike d19s (build-labels.mjs --all --spacy-first: spaCy's circuit first, the label only where a judge accepted or
// wrote it), the target here is always the row's label; `accepted_by` is kept as the line's origin, so the trainer
// can weigh the provisional labels (pick, about 88% right) apart.
//
//   node strategies/rvss/data/build-d20.mjs [--out $SOP_NLU_LOCAL_DATA/rvss/at-d20] [--dataset ../webmeet-dataset]
//        [--pick-share 0.25] [--parts 3]
//
// Left out, by text up to case and spaces (squash of eval/common.mjs):
//   - the fresh-f texts ($SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz, 2,592), the held-out rVSS's
//     dev split: written instead to part `f` with split `fresh-f` (as d19nf held them), never to a training part;
//   - the dev split of brainVSS E1 ($SOP_NLU_LOCAL_DATA/brainvss/e1/dev.jsonl, 2,443 texts), left out entirely;
//   - the texts E1's prep.py would take as its dev split if it were built from this set (sha1(text), first 8 hex
//     digits, = 0 mod 100): written to part `e` (split train for E1's export, distill20.jsonl), never to an rVSS
//     training part, so rVSS d20 does not train on brainVSS's future dev texts;
//   - every text of webmeet-dataset/syntax/eval/nlu/ (the official benchmark): the CSV rows, and the texts of the long-text
//     documents and cuts (*.jsonl, every string field `text`), whole and split into sentences (a safety check).
// Rows without a label, and labels that fail validateSyntax (normalForm null), are left out (counted).
// Parts (by a hash of the text, so stable across runs): a, b, c, ... = every row whose accepted_by is not `pick`;
//   p = the share --pick-share of the pick rows (by the same hash); e = E1's dev rule (above, before the pick share);
//   q = the other pick rows (in the export distill20.jsonl for brainVSS, not in rVSS's prepared arrays: disk);
//   f = the fresh-f texts (split fresh-f).
// Writes <out>/<part>/distill.jsonl.gz ({text, file, row, area, split, sop, origin, accepted_by}; origin =
// accepted_by), an empty <out>/<part>/mixed.jsonl.gz (moves.mjs reads both), <out>/excluded.jsonl.gz and
// <out>/build-d20.json (counts).
import {readFileSync, writeFileSync, mkdirSync, readdirSync, statSync} from 'node:fs'
import {gzipSync, gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {LOCAL_DATA, RUNS} from '../../../lib/local-paths.mjs'

const repo = resolve(fileURLToPath(import.meta.url), '../../../..')
const args = process.argv.slice(2)
const opt = (name, fallback) => { const at = args.indexOf('--' + name); return at >= 0 ? args[at + 1] : fallback }
const dataset = resolve(opt('dataset', join(repo, '../webmeet-dataset')))
const out = resolve(opt('out', join(LOCAL_DATA, 'rvss/at-d20')))
const pickShare = Number(opt('pick-share', 0.25)), nParts = Number(opt('parts', 3))
const {messagesOf} = await import(join(repo, 'strategies/rvss/data/run-spacy.mjs'))
const {normalForm} = await import(join(repo, 'tests/benchmark/syntax/lib.mjs'))
const {wordsOf} = await import(join(repo, 'lib/syntax.mjs'))
const {squash} = await import(join(repo, 'strategies/rvss/eval/common.mjs'))
const inc = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n }
const e1DevOf = text => parseInt(createHash('sha1').update(text).digest('hex').slice(0, 8), 16) % 100 === 0
const unit = text => parseInt(createHash('sha1').update('d20\0' + text).digest('hex').slice(0, 8), 16) / 2 ** 32

// the texts left out
const freshF = new Set(JSON.parse(gunzipSync(readFileSync(join(RUNS, '2026-11-28-syntax-benchmark-fresh-f/sample.json.gz')))).map(o => squash(o.text)))
const e1dev = new Set(readFileSync(join(LOCAL_DATA, 'brainvss/e1/dev.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => squash(JSON.parse(l).text)))
const nluRows = new Set(messagesOf(join(dataset, 'syntax/eval/nlu')).map(m => squash(m.text)))
const nluLong = new Set()
const walk = dir => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const texts = (o, acc) => { if (Array.isArray(o)) o.forEach(x => texts(x, acc)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'text' && typeof v === 'string') acc.push(v); else texts(v, acc) } return acc }
for (const f of walk(join(dataset, 'syntax/eval/nlu')).filter(f => f.endsWith('.jsonl'))) {
  for (const l of readFileSync(f, 'utf8').split('\n')) {
    if (!l) continue
    for (const t of texts(JSON.parse(l), [])) {
      nluLong.add(squash(t))
      for (const s of t.split(/(?<=[.!?])\s+|\n+/u)) if (s.trim()) nluLong.add(squash(s))
    }
  }
}

const rows = messagesOf(join(dataset, 'syntax/train'), true)
const count = {rows: rows.length, kept: 0, left: {}, found: {freshF: 0, e1dev: 0, nluRows: 0, nluLongTexts: 0}, invalid: {}, byPart: {}, byAcceptedBy: {}, byCorpus: {}, picksNotTaken: 0}
const parts = {}, excluded = []
for (const m of rows) {
  const text = m.text, sop = m.cells[1] || null, accepted_by = m.cells[3] || null
  const area = m.file.startsWith('general/') ? m.file.split('/').slice(0, 2).join('/') : m.file.split('/')[0]
  const s = squash(text)
  const isF = freshF.has(s), isE1 = e1dev.has(s), isNlu = nluRows.has(s), isLong = nluLong.has(s)
  if (isF) count.found.freshF++
  if (isE1) count.found.e1dev++
  if (isNlu) count.found.nluRows++
  if (isLong) count.found.nluLongTexts++
  let why = null
  if (!sop || !accepted_by) why = 'no label'
  else if (isE1) why = 'brainVSS E1 dev text'
  else if (isNlu || isLong) why = 'nlu text'
  if (!why) {
    let core = null
    try { core = normalForm(text, sop)?.core ?? null } catch {}
    if (!core) { why = 'label fails validateSyntax'; inc(count.invalid, accepted_by) }
  }
  if (why) { inc(count.left, why); excluded.push({text, file: m.file, row: m.row, why}); continue }
  let part
  if (isF) part = 'f'
  else if (e1DevOf(text)) part = 'e'
  else if (accepted_by === 'pick') { if (unit(text) >= pickShare) { count.picksNotTaken++; part = 'q' } else part = 'p' }
  else part = String.fromCharCode(97 + Math.floor(unit('part\0' + text) * nParts))
  const line = {text, file: m.file, row: m.row, area, split: isF ? 'fresh-f' : 'train', sop, origin: accepted_by, accepted_by}
  ;(parts[part] ??= []).push(line)
  count.kept++
  const n = wordsOf(text).length
  const c = count.byPart[part] ??= {messages: 0, words: 0}; c.messages++; c.words += n
  if (part !== 'f' && part !== 'e' && part !== 'q') { inc(count.byAcceptedBy, accepted_by); inc(count.byCorpus, area) }
}
mkdirSync(out, {recursive: true})
const gz = rows => gzipSync(Buffer.concat(rows.map(l => Buffer.from(JSON.stringify(l) + '\n'))))
for (const [part, lines] of Object.entries(parts)) {
  mkdirSync(join(out, part), {recursive: true})
  writeFileSync(join(out, part, 'distill.jsonl.gz'), gz(lines))
  writeFileSync(join(out, part, 'mixed.jsonl.gz'), gzipSync(Buffer.alloc(0)))
}
writeFileSync(join(out, 'excluded.jsonl.gz'), gz(excluded))
const datasetCommit = execFileSync('git', ['-C', dataset, 'rev-parse', '--short', 'HEAD'], {encoding: 'utf8'}).trim()
const dirty = execFileSync('git', ['-C', dataset, 'status', '--porcelain', '--', 'syntax/train', 'syntax/eval/nlu'], {encoding: 'utf8'}).split('\n').filter(Boolean).length
const result = {built: new Date().toISOString(), datasetCommit, datasetDirtyFiles: dirty, pickShare, parts: nParts,
  exclusionLists: {freshF: freshF.size, e1dev: e1dev.size, nluRows: nluRows.size, nluLongTexts: nluLong.size}, ...count}
writeFileSync(join(out, 'build-d20.json'), JSON.stringify(result, null, 1) + '\n')
console.log(JSON.stringify(result, null, 1))
