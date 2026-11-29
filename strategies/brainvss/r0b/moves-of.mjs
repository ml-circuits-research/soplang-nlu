// brainVSS r0b: the groupings to re-key, as moves (the rVSS sets' form: oracle2.mjs derive(late) of the circuit in the
// benchmark's normal form, replayed to check), one line per message of the fresh-f sample.
//   node strategies/brainvss/r0b/moves-of.mjs gold <out.jsonl>                  the labels' groupings (current labels)
//   node strategies/brainvss/r0b/moves-of.mjs circuits <reader.jsonl> <out.jsonl>   a reader's circuits ({id, text, sop})
// Line: {id, text, area, words, gaps, moves}. Messages are found by text. Prints what was left out and why.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {dirname, join} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels, readSample, normalForm} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {derive, replay, Fail} = await import(join(root, 'strategies/rvss/hierarchy-checks/v2/oracle2.mjs'))
const {coreOf, wordsOf} = await import(root + 'lib/syntax.mjs')

const [what, ...rest] = process.argv.slice(2)
const outFile = rest.at(-1)
// R0B_SAMPLE: another sample file (default: fresh f); its messages outside webmeet/general (nlu/...) count as area general
const sample = readSample(process.env.R0B_SAMPLE ?? root + 'eval-results/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz')
let circuitOf
if (what === 'gold') { const labels = readLabels(); circuitOf = text => labels.get(text)?.label }
else if (what === 'circuits') {
  const m = new Map(readFileSync(rest[0], 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(o => [o.text, o.sop]))
  circuitOf = text => m.get(text)
} else throw new Error('first argument: gold or circuits')
const out = [], left = {}
const leave = why => { left[why] = (left[why] ?? 0) + 1 }
for (const {id, text} of sample) {
  const sop0 = circuitOf(text)
  if (!sop0) { leave('no circuit'); continue }
  const normal = normalForm(text, sop0)
  if (!normal) { leave('invalid circuit'); continue }
  let d
  try { d = derive(text, normal.sop, {late: true}) } catch (error) { leave('no derivation: ' + (error instanceof Fail ? error.message : 'error')); continue }
  let same = false
  try { same = coreOf(text, replay(text, d.moves)) === coreOf(text, normal.sop) } catch { same = false }
  if (!same) { leave('replay differs'); continue }
  const ws = wordsOf(text); let prev = 0; const gaps = []
  for (const w of ws) { gaps.push(text.slice(prev, w.start).replace(/\s+/gu, '')); prev = w.end }
  gaps.push(text.slice(prev).replace(/\s+/gu, ''))
  out.push({id, text, area: id.startsWith('general/') || id.startsWith('nlu/') ? 'general' : 'webmeet', words: ws.map(w => w.text), gaps, moves: d.moves})
}
mkdirSync(dirname(outFile), {recursive: true})
writeFileSync(outFile, out.map(o => JSON.stringify(o)).join('\n') + '\n')
console.log(JSON.stringify({sample: sample.length, kept: out.length, left}))
