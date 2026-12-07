// brainVSS: the two-reading rule on fresh f against the current labels (readLabels on webmeet-dataset/syntax/train).
// One reading when spaCy's circuit (fresh-f spacy.jsonl) and the rVSS circuit have the same normal-form core, else both
// (an invalid or missing circuit is no reading). Per area (general = id starting with "general/"): exact of the rVSS
// circuit alone, exact of spaCy alone, the share of messages whose label is among the readings, the error rate of the
// single readings, the mean number of readings. Messages with no label are left out (counted).
//   node strategies/brainvss/b3/two-readings.mjs <rvss circuits.jsonl> [out.json]
import {readFileSync, writeFileSync} from 'node:fs'
import {RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readLabels, normalForm, readJsonl, readSample} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const run = RUNS + '/2026-11-28-syntax-benchmark-fresh-f/'
const [rvssFile, outFile] = process.argv.slice(2)
const labels = readLabels()
const core = (text, sop) => (sop ? normalForm(text, sop)?.core : null) ?? null
const byText = file => new Map(readJsonl(file).map(r => [r.text, r]))
const spacy = byText(run + 'spacy.jsonl'), rvss = byText(rvssFile)
const blank = () => ({messages: 0, rvssExact: 0, spacyExact: 0, covered: 0, single: 0, singleWrong: 0, readings: 0})
const res = {all: blank(), webmeet: blank(), general: blank(), noLabel: 0, noRvss: 0}
for (const {id, text} of readSample(run + 'sample.json.gz')) {
  const lab = labels.get(text); if (!lab) { res.noLabel++; continue }
  const g = core(text, lab.label), s = core(text, spacy.get(text)?.sop), rRow = rvss.get(text), r = core(text, rRow?.sop)
  if (!rRow) res.noRvss++
  const readings = [...new Set([s, r].filter(Boolean))]
  for (const a of ['all', id.startsWith('general/') ? 'general' : 'webmeet']) {
    const x = res[a]; x.messages++; x.readings += readings.length
    if (r === g) x.rvssExact++
    if (s === g) x.spacyExact++
    if (readings.includes(g)) x.covered++
    if (readings.length === 1) { x.single++; if (readings[0] !== g) x.singleWrong++ }
  }
}
for (const a of ['all', 'webmeet', 'general']) {
  const x = res[a]
  Object.assign(x, {'rVSS exact %': +(100 * x.rvssExact / x.messages).toFixed(1), 'spaCy exact %': +(100 * x.spacyExact / x.messages).toFixed(1),
    'label among the readings %': +(100 * x.covered / x.messages).toFixed(1), 'single readings wrong %': +(100 * x.singleWrong / x.single).toFixed(1),
    'mean readings': +(x.readings / x.messages).toFixed(2)})
}
console.log(JSON.stringify(res, null, 1))
if (outFile) writeFileSync(outFile, JSON.stringify(res, null, 1) + '\n')
