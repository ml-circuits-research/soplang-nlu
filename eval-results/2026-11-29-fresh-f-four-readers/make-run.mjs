// Builds this run folder from the fresh-f run (2026-11-28-syntax-benchmark-fresh-f) and the readers' outputs.
//   node eval-results/2026-11-29-fresh-f-four-readers/make-run.mjs
// Copies sample.json.gz, sample.lock.json, key/labels-before.jsonl and the spaCy and rVSS a19b strategy files of the
// fresh-f run, writes rvss-heldout.jsonl (rVSS trained without the fresh-f texts, epoch 8) and brainvss-r0.jsonl
// (r0: a19b's grouping with the B1 route book's keys; a19b's circuit where r0's is invalid or where r0 read nothing),
// and writes summary.json with one entry per strategy.
import {readFileSync, writeFileSync, copyFileSync, mkdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../..')
const from = join(root, 'eval-results/2026-11-28-syntax-benchmark-fresh-f')
const heldoutFile = '.local-data/brainvss/b3/rvss-nf.jsonl', r0File = '.local-data/brainvss/b1/r0-fresh-f.outputs.jsonl'
const readJsonl = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
const writeJsonl = (file, rows) => writeFileSync(file, rows.map(row => JSON.stringify(row)).join('\n') + '\n')

mkdirSync(join(here, 'key'), {recursive: true})
for (const name of ['sample.json.gz', 'sample.lock.json', 'key/labels-before.jsonl']) copyFileSync(join(from, name), join(here, name))
copyFileSync(join(from, 'spacy.jsonl'), join(here, 'spacy.jsonl'))
copyFileSync(join(from, 'rvss.jsonl'), join(here, 'rvss.jsonl'))
const sample = JSON.parse(gunzipSync(readFileSync(join(here, 'sample.json.gz'))))
const a19b = readJsonl(join(from, 'rvss.jsonl'))

const heldout = readJsonl(join(root, heldoutFile))
if (heldout.length !== sample.length || heldout.some((row, k) => row.id !== sample[k].id || row.text !== sample[k].text)) throw new Error('rvss-nf.jsonl does not follow the sample')
writeJsonl(join(here, 'rvss-heldout.jsonl'), heldout)

const r0 = new Map(readJsonl(join(root, r0File)).map(row => [row.id, row]))
const counts = {r0: 0, invalidToA19b: 0, notReadToA19b: 0}
const brain = a19b.map((fallback, k) => {
  if (fallback.id !== sample[k].id) throw new Error('rvss.jsonl does not follow the sample')
  const own = r0.get(fallback.id)
  if (own?.sop) { counts.r0++; return {id: own.id, text: own.text, sop: own.sop, error: null, ms: null} }
  counts[own ? 'invalidToA19b' : 'notReadToA19b']++
  return {id: fallback.id, text: fallback.text, sop: fallback.sop, error: fallback.error, ms: null, from: 'a19b'}
})
writeJsonl(join(here, 'brainvss-r0.jsonl'), brain)

const entry = (file, rows, extra) => ({status: 'reused', file, ...extra, messages: rows.length, valid: rows.filter(row => row.sop).length,
  errors: rows.filter(row => !row.sop).reduce((all, row) => ({...all, [row.error ?? 'none']: (all[row.error ?? 'none'] ?? 0) + 1}), {})})
const old = JSON.parse(readFileSync(join(from, 'summary.json'), 'utf8'))
const summary = {
  run: '2026-11-29-fresh-f-four-readers',
  sample: 'eval-results/2026-11-29-fresh-f-four-readers/sample.json.gz',
  sampleFrom: 'eval-results/2026-11-28-syntax-benchmark-fresh-f (same sample, same labels before the run)',
  messages: sample.length,
  strategies: {
    spacy: {...old.strategies.spacy, status: 'reused', reusedFrom: 'eval-results/2026-11-28-syntax-benchmark-fresh-f/spacy.jsonl'},
    rvss: {...old.strategies.rvss, note: 'a19b saw every fresh-f text in training (seen data)'},
    'rvss-heldout': entry('rvss-heldout.jsonl', heldout, {reusedFrom: heldoutFile,
      model: 'rVSS with the a19b recipe trained without the fresh-f texts (strategies/brainvss/b3/heldout.sh), epoch 8, decoded on the CPU',
      note: 'held out: no fresh-f text was in its training data'}),
    'brainvss-r0': entry('brainvss-r0.jsonl', brain, {reusedFrom: r0File,
      model: 'brainVSS r0, the quick reader (strategies/brainvss/README.md, r0): a19b grouping, B1 route-book keys (full-rollin-s1)',
      note: `r0's own circuit for ${counts.r0} messages; a19b's circuit where r0's is invalid (${counts.invalidToA19b}) or where r0 has no reading (${counts.notReadToA19b}, texts outside B1's fresh-f set); such rows carry "from": "a19b". The a19b fallback inherits a19b's seen-data advantage.`,
      own: counts.r0, invalidToA19b: counts.invalidToA19b, notReadToA19b: counts.notReadToA19b}),
  },
}
writeFileSync(join(here, 'summary.json'), JSON.stringify(summary, null, 1) + '\n')
console.log(JSON.stringify(counts))
