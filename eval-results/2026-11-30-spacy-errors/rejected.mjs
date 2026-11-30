// The spaCy circuits of the official run seed 1 (sample part) that were rejected, with the label variants,
// the judge's grade, note and corrected circuit. Writes rejected.jsonl.
// node eval-results/2026-11-30-spacy-errors/rejected.mjs
import {join, dirname} from 'node:path'
import {readdirSync, readFileSync, existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {readJsonl, writeJsonl, normalForm, readRunVerdicts, readLabelsBefore, isVariant, variantsOf} from '../../tests/benchmark/syntax/lib.mjs'
const here = dirname(fileURLToPath(import.meta.url))
const run = join(here, '../2026-11-30-official-1'), older = join(here, '../2026-11-29-nlu-benchmark')
const labels = readLabelsBefore(run)
const {verdicts} = readRunVerdicts(run)
const {verdicts: oldVerdicts} = readRunVerdicts(older)
// the judge's corrected circuit of an item, by the item's message and core, in this run and the earlier one
const corrections = new Map()
for (const dir of [run, older]) {
  const itemOf = new Map(readJsonl(join(dir, 'key/items.jsonl')).map(item => [item.n, item]))
  for (const name of readdirSync(join(dir, 'judging')).filter(f => /^corrections-\d+\.jsonl$/u.test(f))) for (const c of readJsonl(join(dir, 'judging', name))) {
    const item = itemOf.get(c.n)
    if (item && c.sop) corrections.set(item.text + '\0' + item.core, c.sop)
  }
}
// the error type of each message, from the reading of README.md (types.json: text -> type)
const types = existsSync(join(here, 'types.json')) ? JSON.parse(readFileSync(join(here, 'types.json'), 'utf8')) : {}
const out = []
let accepted = 0
for (const row of readJsonl(join(run, 'readers/spacy.sample.jsonl'))) {
  const core = row.sop ? normalForm(row.text, row.sop)?.core : null
  if (isVariant(labels, row.text, core)) { accepted++; continue }
  const v = verdicts.get(row.text)?.get(core) ?? oldVerdicts.get(row.text)?.get(core)
  if (v && v.grade === 'L8') { accepted++; continue }
  out.push({id: row.id, corpus: row.id.split('/')[1], text: row.text, spacy: row.sop, grade: v?.grade ?? '?', note: v?.note ?? '',
    correction: corrections.get(row.text + '\0' + core) ?? null, labels: variantsOf(labels, row.text).map(l => l.label), type: types[row.text] ?? null})
}
writeJsonl(join(here, 'rejected.jsonl'), out)
console.log('accepted', accepted, 'rejected', out.length, 'no verdict', out.filter(r => r.grade === '?').length)
