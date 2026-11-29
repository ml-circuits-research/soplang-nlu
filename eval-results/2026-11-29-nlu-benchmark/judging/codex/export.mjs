// Writes part-<k>.csv (columns n, text, sop) from every judging/packet-<k>.jsonl that has no part yet: what
// tests/benchmark/syntax/codex/judge-batch.mjs reads. Same rows, same n.
//   node eval-results/2026-11-29-nlu-benchmark/judging/codex/export.mjs
import {readFileSync, writeFileSync, existsSync, readdirSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {writeCsv} from '../../../../tests/benchmark/syntax/lib.mjs'

const here = dirname(fileURLToPath(import.meta.url)), judging = join(here, '..')
for (const k of readdirSync(judging).map(f => /^packet-(\d+)\.jsonl$/u.exec(f)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b)) {
  const out = join(here, `part-${k}.csv`)
  if (existsSync(out)) continue
  const rows = readFileSync(join(judging, `packet-${k}.jsonl`), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  writeFileSync(out, writeCsv(['n', 'text', 'sop'], rows.map(r => [r.n, r.text, r.sop])))
  console.log(`part-${k}.csv: ${rows.length} rows`)
}
