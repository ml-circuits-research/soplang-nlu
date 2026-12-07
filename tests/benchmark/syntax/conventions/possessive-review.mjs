import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {readFileSync, writeFileSync} from 'node:fs'
import {readCsv, alignedWires} from '../lib.mjs'
import {indexGraph, form} from './representations.mjs'
import {csvFiles} from './csv-files.mjs'
const [data, out] = process.argv.slice(2)
const counts = {},
  paired = {},
  ex = {}
const re = /^\s*(?:hi|hey|hello)\s+my\s+assistant\s*,/iu
function layout(t, s) {
  const g = indexGraph(alignedWires(t, s)),
    [a, m, b] = g.tokens,
    first = g.tokens.find((v) => v.key === 'verb')?.wire
  return (
    (a.wire === first ? 'first verb' : (form(a.wire) ?? a.wire.type.slice(7))) +
    ' / ' +
    [a, m, b].map((v) => v.wire.type.slice(7) + '.' + v.key).join(' + ')
  )
}
for (const f of csvFiles(join(data, 'syntax/train'))) {
  for (const [t, s] of readCsv(readFileSync(f, 'utf8')).slice(1)) {
    if (s && re.test(t)) {
      const v = layout(t, s)
      counts[v] = (counts[v] ?? 0) + 1
      ex[v] ??= t
    }
  }
}
for (const r of [0, 1, 2].flatMap((i) =>
  readFileSync(join(out, 'probe-' + i + '.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
)) {
  if (parseInt(createHash('sha1').update(r.text).digest('hex').slice(0, 8), 16) % 100 === 0) continue
  if (re.test(r.text) && r.first && !r.exact) {
    const a = layout(r.text, r.gold),
      b = layout(r.text, r.first)
    if (a !== b) paired[a + ' → ' + b] = (paired[a + ' → ' + b] ?? 0) + 1
  }
}
writeFileSync(join(out, 'possessive-review.json'), JSON.stringify({counts, paired, ex}, null, 2) + '\n')
