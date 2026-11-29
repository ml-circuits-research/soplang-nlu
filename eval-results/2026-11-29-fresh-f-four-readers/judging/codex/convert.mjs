// Turns Codex's verdicts (judge-batch.mjs --mode full: part-<k>.verdicts.jsonl, lines {n, grade, note[, sop]}) into
// this run's judging files: verdicts-<k>.jsonl ({n, grade, note}, the format check.mjs checks) and
// corrections-<k>.jsonl ({n, sop}: the corrected circuit Codex wrote for a rejection; never in a verdict line).
//   node eval-results/2026-11-29-fresh-f-four-readers/judging/codex/convert.mjs
// part-<k>.csv holds exactly the rows of packet-<k>.jsonl, with the same n. A rejection whose note quotes no words
// of the message is reported and left out (its circuit stays waiting).
import {readFileSync, writeFileSync, existsSync, readdirSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {quotesTheMessage} from '../../../../tests/benchmark/syntax/check.mjs'

const here = dirname(fileURLToPath(import.meta.url)), judging = join(here, '..')
const readJsonl = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : []
const writeJsonl = (file, rows) => writeFileSync(file, rows.map(row => JSON.stringify(row)).join('\n') + (rows.length ? '\n' : ''))
for (const k of readdirSync(here).map(file => /^part-(\d+)\.csv$/u.exec(file)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b)) {
  const packet = new Map(readJsonl(join(judging, `packet-${k}.jsonl`)).map(row => [row.n, row]))
  const verdicts = [], corrections = [], skipped = []
  for (const v of readJsonl(join(here, `part-${k}.verdicts.jsonl`))) {
    const row = packet.get(v.n)
    if (!row) throw new Error(`part ${k}: n=${v.n} is no line of packet-${k}.jsonl`)
    if (v.grade !== 'L8' && !quotesTheMessage(v.note, row.text)) { skipped.push(v.n); continue }
    verdicts.push({n: v.n, grade: v.grade, note: v.grade === 'L8' ? v.note ?? '' : v.note})
    if (v.grade !== 'L8' && v.sop) corrections.push({n: v.n, sop: v.sop})
  }
  verdicts.sort((a, b) => a.n - b.n); corrections.sort((a, b) => a.n - b.n)
  writeJsonl(join(judging, `verdicts-${k}.jsonl`), verdicts)
  writeJsonl(join(judging, `corrections-${k}.jsonl`), corrections)
  console.log(`packet ${k}: ${packet.size} rows, ${verdicts.length} verdicts (${verdicts.filter(v => v.grade === 'L8').length} accepted), ${corrections.length} corrections` +
    (skipped.length ? `, ${skipped.length} rejections left out (no quote of the message): n=${skipped.join(',')}` : ''))
}
