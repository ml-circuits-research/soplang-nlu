// Scores readings by exact core against the labels of a row set: by length bucket, and by who wrote the label
// (spaCy's circuit accepted by a judge, Codex's circuit accepted by a judge, rVSS's circuit). Readings are matched to
// rows by text: reader files of webmeet-dataset tools/real-turns/read-segments.mjs ({text, sop}) or run.mjs files.
//   node strategies/qa-formaliser/score-readers.mjs <rows.jsonl> <readings.jsonl>...
import {readJsonl, matches, BUCKETS} from './lib.mjs'
import {basename} from 'node:path'
const [rowsFile, ...files] = process.argv.slice(2)
const rows = readJsonl(rowsFile)
const writer = r => r.source === 'codex' ? 'codex' : r.source === 'rvss' ? 'rvss' : 'spacy'
const groups = [...BUCKETS.map(b => [b, r => r.bucket === b]), ['all', () => true], ...['spacy', 'codex', 'rvss'].map(w => [`label by ${w}`, r => writer(r) === w])]
console.log(`| reading | ${groups.map(g => g[0] + ` (${rows.filter(g[1]).length})`).join(' | ')} |\n| --- | ${groups.map(() => '---:').join(' | ')} |`)
for (const f of files) {
  const by = new Map(readJsonl(f).map(r => [r.text, r]))
  const cells = groups.map(([, test]) => {
    const set = rows.filter(r => test(r) && by.has(r.text)), hit = set.filter(r => by.get(r.text).sop && matches(r, by.get(r.text).sop)).length
    return set.length ? `${hit} (${(100 * hit / set.length).toFixed(0)}%)` : '-'
  })
  console.log(`| ${basename(f, '.jsonl').replace(/^readings-/u, '')} | ${cells.join(' | ')} |`)
}
