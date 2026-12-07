// brainVSS B1: the measurement set. The texts of the fresh sample f (docs/results/2026-11-28-syntax-benchmark-fresh-f/
// sample.json.gz) with their current labels (the circuits the judges accepted, in webmeet-dataset/syntax/train, read with
// tests/benchmark/syntax/lib.mjs readLabels), turned into moves as the rVSS sets are (strategies/rvss/data/moves.mjs:
// the label in the benchmark's normal form, oracle2.mjs derive(late), replayed to check).
//
//   node strategies/brainvss/b1/eval-set.mjs [out.jsonl]     (default $SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl)
//
// One line per sample text with a derivable label: {text, id, area, words, gaps, moves, source, accepted_by}.
// Prints what was left out and why. Messages are found by text (never by file and row).
import {writeFileSync, mkdirSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {LOCAL_DATA, RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels, readSample, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {derive, replay, Fail} = await import(join(root, 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs'))
const {coreOf, wordsOf} = await import(root + 'lib/syntax.mjs')
const outFile = process.argv[2] ?? LOCAL_DATA + '/brainvss/b1/fresh-f.jsonl'
const sample = readSample(RUNS + '/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz')
const labels = readLabels()
const out = [], left = {}
const leave = why => { left[why] = (left[why] ?? 0) + 1 }
for (const {id, text} of sample) {
  const row = labels.get(text)
  if (!row) { leave('no label'); continue }
  const normal = normalForm(text, row.label)
  const sop = normal?.sop ?? row.label
  let d
  try { d = derive(text, sop, {late: true}) } catch (error) { leave('no derivation: ' + (error instanceof Fail ? error.message : 'error')); continue }
  let same = false
  try { same = coreOf(text, replay(text, d.moves)) === coreOf(text, sop) } catch { same = false }
  if (!same) { leave('replay differs'); continue }
  const ws = wordsOf(text); let prev = 0; const gaps = []
  for (const w of ws) { gaps.push(text.slice(prev, w.start).replace(/\s+/gu, '')); prev = w.end }
  gaps.push(text.slice(prev).replace(/\s+/gu, ''))
  out.push({text, id, area: id.startsWith('general/') ? 'general' : 'webmeet', words: ws.map(w => w.text), gaps, moves: d.moves, source: row.source, accepted_by: row.accepted_by})
}
mkdirSync(dirname(outFile), {recursive: true})
writeFileSync(outFile, out.map(o => JSON.stringify(o)).join('\n') + '\n')
console.log(JSON.stringify({sample: sample.length, kept: out.length, left, webmeet: out.filter(o => o.area === 'webmeet').length, general: out.filter(o => o.area === 'general').length}))
