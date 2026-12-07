// Training and held-out data for the `links` head of syntacticSegmenter (plan step 10, docs/brainvss/plan.md): the semantic
// role of every linking word, from the `links` column (docs/results/2026-12-06-links-column/README.md). Labels come from
// the answers file of strategies/links-column (key = text + circuit, so a label always fits the circuit it was asked on)
// and, failing that, from a `links` cell already in the CSV that still fits the circuit (checkColumn).
// Rows: every webmeet-dataset syntactic/ row with a linking word and a complete answer, with the same exclusions as
// build-data.mjs (long-texts and real-turns-pending left out; evaluation texts by labels.mjs loadExcluded and
// strategies/cutter/eval-texts.mjs) plus the real-segment dev set (docs/results/2026-12-04-real-segments-dev, the
// selector's fitting texts). The first row of a text wins. Each row carries the labels of labels.mjs wordLabels and
// `links`: per word the value at the first word of a relation's marker or a coordination's conjunction, else null.
//   node strategies/syntactic-segmenter/links-data.mjs <out.jsonl>
import {readFileSync, writeFileSync} from 'node:fs'
import {join, relative} from 'node:path'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {validateSyntax} from '../../lib/syntax.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'
import {stripFlag} from '../cutter/cut-from-circuit.mjs'
import {wordLabels, loadExcluded, norm, files} from './labels.mjs'
import {rowKey, loadAnswers, ANSWERS_FILE, checkColumn} from '../links-column/core.mjs'
import {RUNS} from '../../lib/local-paths.mjs'

const nlu = join(import.meta.dirname, '../..'), syn = join(nlu, '../webmeet-dataset/syntax/train')
const out = process.argv[2]
if (!out) { console.error('usage: links-data.mjs <out.jsonl>'); process.exit(1) }
const answers = loadAnswers(readFileSync(ANSWERS_FILE, 'utf8').split('\n'))
const excluded = loadExcluded(), evalTexts = loadEvalTexts()
const [sh, ...seg] = readCsv(readFileSync(join(RUNS, '2026-12-04-real-segments-dev/segments.csv'), 'utf8'))
for (const r of seg) if (r.length > 1) excluded.add(norm(r[sh.indexOf('text')]))
const all = files(syn).filter(f => f.endsWith('.csv') && !/\/(long-texts|real-turns-pending)\//u.test(f)).sort()
const seen = new Set(), lines = [], stats = {rows_with_link: 0, from_answers: 0, from_cell: 0, no_label: 0, excluded: 0, not_valid: 0, written: 0, words: 0, by_src: {}}
for (const f of all) {
  const rel = relative(syn, f), group = rel.split('/').slice(0, 2).join('/')
  const csv = readCsv(readFileSync(f, 'utf8')); const head = csv[0] ?? []; const si = head.indexOf('sop'), li = head.indexOf('links')
  if (si < 0) continue
  for (const r of csv.slice(1)) {
    const text = r[0], sop = r[si]
    if (!text || !sop || !/ (marker|conjunction)=/u.test(sop)) continue
    stats.rows_with_link++
    let vals = answers.get(rowKey(text, sop)), how = 'answers'
    if (!vals && li >= 0 && r[li] && !checkColumn(text, sop, r[li]).length) { vals = Object.fromEntries(r[li].split('; ').map(e => e.split('='))); how = 'cell' }
    if (!vals) { stats.no_label++; continue }
    const kn = norm(text); if (seen.has(kn)) continue
    seen.add(kn)
    if (excluded.has(kn) || evalTexts.excluded(text)) { stats.excluded++; continue }
    let L = null
    try { L = wordLabels(text, sop) } catch { L = null }
    if (!L || !L.words.length || L.words.length > 160) { stats.not_valid++; continue }
    const links = new Array(L.words.length).fill(null)
    let missing = false
    for (const p of validateSyntax(text, stripFlag(sop)).placements) if (p.key === 'marker' || p.key === 'conjunction') {
      const v = vals[p.wire]; if (!v) { missing = true; continue }
      if (links[p.first] === null) links[p.first] = v
    }
    if (missing || !links.some(x => x !== null)) { stats.not_valid++; continue }
    stats[how === 'answers' ? 'from_answers' : 'from_cell']++; stats.written++; stats.words += links.filter(x => x !== null).length
    stats.by_src[group] = (stats.by_src[group] ?? 0) + 1
    lines.push(JSON.stringify({text, ...L, src: group, links}))
  }
}
writeFileSync(out, lines.join('\n') + '\n')
writeFileSync(out.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(stats, null, 1) + '\n')
console.log(JSON.stringify(stats))
