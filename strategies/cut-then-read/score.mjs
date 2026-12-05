// Validity and exact-core match against the accepted labels, by length bucket, for readings files of cut-then-read
// (or any readings file with {id, sop}).
//   node strategies/cut-then-read/score.mjs <rows.jsonl> <readings.jsonl>...
import {readJsonl, matches, BUCKETS} from '../qa-formaliser/lib.mjs'
import {validateSyntax} from '../../lib/syntax.mjs'
const [rowsFile, ...files] = process.argv.slice(2)
const rows = new Map(readJsonl(rowsFile).map(r => [r.id, r]))
console.log(`| Readings | ${BUCKETS.join(' | ')} | valid | pieces per text |\n| --- | ${BUCKETS.map(() => '---:').join(' | ')} | ---: | ---: |`)
for (const f of files) {
  const rs = readJsonl(f).filter(r => rows.has(r.id))
  const cell = b => { const s = rs.filter(r => rows.get(r.id).bucket === b); return s.length ? `${s.filter(r => r.sop && matches(rows.get(r.id), r.sop)).length}/${s.length}` : '-' }
  const valid = rs.filter(r => r.sop && validateSyntax(r.text ?? rows.get(r.id).text, r.sop).valid).length
  const pieces = rs[0]?.pieces ? (rs.reduce((s, r) => s + r.pieces.length, 0) / rs.length).toFixed(1) : '-'
  console.log(`| ${f.split('/').pop()} | ${BUCKETS.map(cell).join(' | ')} | ${valid}/${rs.length} | ${pieces} |`)
}
