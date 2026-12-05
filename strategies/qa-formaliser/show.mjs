// Shows the readings that do not match their label: the text, the label and the reading, both in normal form, with
// the lines that differ marked (- only in the label, + only in the reading).
//   node strategies/qa-formaliser/show.mjs <rows.jsonl> <readings.jsonl> [--all] [--bucket=1-10]
import {readJsonl} from './lib.mjs'
import {normalForm} from '../../tests/benchmark/syntax/lib.mjs'
const [rowsFile, readingsFile] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const bucket = process.argv.find(a => a.startsWith('--bucket='))?.slice(9)
const rows = new Map(readJsonl(rowsFile).map(r => [r.id, r]))
const nf = (text, sop) => sop ? normalForm(text, sop.replace(/ attachment=ambiguous/gu, ''))?.sop ?? sop : '(none)'
for (const r of readJsonl(readingsFile)) {
  if ((r.match && !process.argv.includes('--all')) || (bucket && r.bucket !== bucket)) continue
  const row = rows.get(r.id), label = nf(row.text, row.sop).split('\n'), mine = nf(row.text, r.sop).split('\n')
  console.log(`=== ${r.id} [${row.source}/${row.accepted_by}] ${r.match ? 'MATCH' : ''} ${row.text}`)
  for (const l of label) console.log((mine.includes(l) ? '  ' : '- ') + l)
  for (const l of mine) if (!label.includes(l)) console.log('+ ' + l)
  if (r.problems?.length) console.log('  problems: ' + JSON.stringify(r.problems))
}
