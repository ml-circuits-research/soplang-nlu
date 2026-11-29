// GOAL by nlu source per reader, and the judged two-reading rule (spaCy + rVSS) for this run.
//   node --max-old-space-size=24000 eval-results/2026-11-29-nlu-benchmark/analyse.mjs
// Levels come from levelOf in tests/benchmark/syntax/lib.mjs, exactly as table.mjs counts them (labels before the run:
// key/labels-before.jsonl, the Codex nlu labels; this run's verdicts; the registry). The source of a message is the
// second part of its id (nlu/<source>/<file>#k).
// Two-reading rule: a message gets one reading when spaCy and rVSS write the same core, both otherwise (a reader with no
// valid circuit adds no reading). Measured on judged acceptability (L8, L9, L10), not on equality with the label:
//   acceptable among readings   an acceptable circuit is among the readings, over all messages
//   single readings acceptable  of the messages with one reading, the share whose reading is acceptable
//   mean readings               readings per message
// A message with a reading still waiting for a judge counts as not acceptable unless another reading is acceptable
// (the count of such messages is given). The exact variant (the label among the readings) is given beside it.
// Writes analysis.json and analysis.md here.
import {readFileSync, writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readOutputs, readRegistry, readRunVerdicts, readLabelsBefore, levelOf, LEVELS, GOAL_LEVELS, defaultRegistryDir} from '../../tests/benchmark/syntax/lib.mjs'

const runDir = dirname(fileURLToPath(import.meta.url))
const sample = JSON.parse(gunzipSync(readFileSync(join(runDir, 'sample.json.gz'))))
const sourceOf = new Map(sample.map(row => [row.id, row.id.split('/')[1]]))
const sources = [...new Set(sourceOf.values())]
const outputs = readOutputs(runDir), registry = readRegistry(defaultRegistryDir)
const labels = readLabelsBefore(runDir)
const {verdicts} = readRunVerdicts(runDir)
const level = row => levelOf(row, registry, verdicts, labels, new Map())
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '—'

const result = {byReader: {}, twoReadings: {}}
for (const {strategy, rows} of outputs) {
  const by = Object.fromEntries(['all', ...sources].map(s => [s, {messages: 0, goal: 0, waiting: 0, levels: Object.fromEntries(LEVELS.map(l => [l, 0]))}]))
  for (const row of rows) {
    const l = level(row)
    for (const s of ['all', sourceOf.get(row.id)]) {
      const x = by[s]; x.messages++
      if (l === 'waiting') { x.waiting++; continue }
      x.levels[l]++
      if (GOAL_LEVELS.includes(l)) x.goal++
    }
  }
  result.byReader[strategy] = by
}

const of = name => outputs.find(o => o.strategy === name)?.rows
const spacy = of('spacy'), rvss = of('rvss')
if (spacy && rvss) {
  const blank = () => ({messages: 0, acceptableAmong: 0, labelAmong: 0, readings: 0, single: 0, singleAcceptable: 0, singleLabel: 0,
    disagree: 0, spacyAcceptableOnDisagree: 0, rvssAcceptableOnDisagree: 0, withWaiting: 0})
  const two = Object.fromEntries(['all', ...sources].map(s => [s, blank()]))
  spacy.forEach((a, k) => {
    const b = rvss[k]
    if (a.id !== b.id) throw new Error('spacy.jsonl and rvss.jsonl do not follow the same sample')
    const label = labels.get(a.text)?.core ?? null
    const readings = [...new Map([a, b].filter(r => r.core).map(r => [r.core, r])).values()]
    const levels = readings.map(level)
    const ok = levels.some(l => GOAL_LEVELS.includes(l)), exact = readings.some(r => r.core === label)
    const disagree = readings.length === 2
    for (const s of ['all', sourceOf.get(a.id)]) {
      const x = two[s]; x.messages++; x.readings += readings.length
      if (ok) x.acceptableAmong++
      if (exact) x.labelAmong++
      if (levels.includes('waiting')) x.withWaiting++
      if (readings.length === 1) { x.single++; if (ok) x.singleAcceptable++; if (exact) x.singleLabel++ }
      if (disagree) { x.disagree++; if (GOAL_LEVELS.includes(level(a))) x.spacyAcceptableOnDisagree++; if (GOAL_LEVELS.includes(level(b))) x.rvssAcceptableOnDisagree++ }
    }
  })
  result.twoReadings = two
}

let md = '# GOAL by nlu source and the two-reading rule\n\nGOAL = messages whose circuit is at L8, L9 or L10, over all messages of the source (waiting circuits count as not accepted here).\n\n'
md += '| Source | Messages | ' + outputs.map(o => o.strategy).join(' | ') + ' |\n| --- | ---: | ' + outputs.map(() => '---:').join(' | ') + ' |\n'
for (const s of ['all', ...sources]) {
  const n = result.byReader[outputs[0].strategy][s].messages
  md += `| ${s} | ${n} | ` + outputs.map(o => { const x = result.byReader[o.strategy][s]; return `${pct(x.goal, x.messages)}${x.waiting ? ` (${x.waiting} waiting)` : ''}` }).join(' | ') + ' |\n'
}
if (spacy && rvss) {
  md += '\n## Two readings: spaCy and rVSS\n\nOne reading when spaCy and rVSS write the same core, both otherwise. Judged: a reading is acceptable at L8, L9 or L10.\n\n'
  md += '| Source | Messages | Acceptable among readings | Single readings acceptable (messages) | Mean readings | Label among readings (exact) | On disagreement: spaCy acceptable / rVSS acceptable (messages) |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: |\n'
  for (const s of ['all', ...sources]) {
    const x = result.twoReadings[s]
    md += `| ${s} | ${x.messages} | ${pct(x.acceptableAmong, x.messages)} | ${pct(x.singleAcceptable, x.single)} (${x.single}) | ${(x.readings / x.messages).toFixed(2)} | ${pct(x.labelAmong, x.messages)} | ${pct(x.spacyAcceptableOnDisagree, x.disagree)} / ${pct(x.rvssAcceptableOnDisagree, x.disagree)} (${x.disagree}) |\n`
  }
  const w = result.twoReadings.all.withWaiting
  if (w) md += `\n${w} messages have a reading still waiting for a judge; it counts as not acceptable.\n`
}
writeFileSync(join(runDir, 'analysis.json'), JSON.stringify(result, null, 1) + '\n')
writeFileSync(join(runDir, 'analysis.md'), md)
console.log(md)
