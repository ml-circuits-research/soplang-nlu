// The official sample of seed 1 as a set for measure.mjs, for REPORTING only (repairs are chosen on devset.jsonl):
// for each of the 1,600 messages, the circuits known to be acceptable: the label variants before the run, every circuit
// the run's judge accepted (L8), and the judge's corrected circuits. Writes ../../.local-data/spacy-errors/sampleset.jsonl.
import {join, dirname} from 'node:path'
import {readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {readJsonl, writeJsonl, readRunVerdicts, readLabelsBefore, variantsOf} from '../../tests/benchmark/syntax/lib.mjs'
const here = dirname(fileURLToPath(import.meta.url))
const run = join(here, '../2026-11-30-official-1')
const labels = readLabelsBefore(run)
const accepted = new Map()
for (const dir of [run, join(here, '../2026-11-29-nlu-benchmark')]) {
  const {verdicts} = readRunVerdicts(dir)
  for (const [text, byCore] of verdicts) for (const v of byCore.values()) if (v.grade === 'L8' && v.sop) (accepted.get(text) ?? accepted.set(text, []).get(text)).push(v.sop)
}
for (const dir of [run, join(here, '../2026-11-29-nlu-benchmark')]) {
  const items = new Map(readJsonl(join(dir, 'key/items.jsonl')).map(i => [i.n, i]))
  for (const name of readdirSync(join(dir, 'judging')).filter(f => /^corrections-\d+\.jsonl$/u.test(f))) for (const c of readJsonl(join(dir, 'judging', name))) {
    const item = items.get(c.n); if (item && c.sop) (accepted.get(item.text) ?? accepted.set(item.text, []).get(item.text)).push(c.sop)
  }
}
const out = readJsonl(join(run, 'readers/spacy.sample.jsonl')).map(r => ({text: r.text, corpus: r.id.split('/')[1],
  labels: [...variantsOf(labels, r.text).map(l => l.label), ...accepted.get(r.text) ?? []]}))
writeJsonl(join(here, '../../.local-data/spacy-errors/sampleset.jsonl'), out)
console.log(out.length)
