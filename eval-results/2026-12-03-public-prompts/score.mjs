import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import {combineReadings} from '../../tests/benchmark/syntax/official/official-lib.mjs'
import {readingId, readings} from './pack.mjs'

const file = name => new URL(name, import.meta.url)
const load = name => readFileSync(file(name), 'utf8').trimEnd().split('\n').map(JSON.parse)
const prompts = load('prompts.jsonl')
const expected = new Set(prompts.map(row => row.key))
assert.equal(prompts.length, 807)
assert.equal(expected.size, prompts.length)
for (const row of prompts) assert.equal(createHash('sha256').update(row.text).digest('hex'), row.key)

const allReadings = readings()
const verdicts = load('verdicts.jsonl')
const grades = new Map(verdicts.map(v => [v.n, v.grade]))
assert.equal(grades.size, verdicts.length, 'duplicate verdict')
assert.deepEqual(new Set(grades.keys()), new Set(allReadings.keys()), 'judge coverage')
for (const grade of grades.values()) assert.match(grade, /^L[1-68]$/u)

const names = ['brainvss', 'spacy', 'rvss']
const display = {brainvss: 'brainVSS', spacy: 'spaCy', rvss: 'rVSS'}
const combinations = [...names.map(n => [n]), ['rvss', 'brainvss'], ['spacy', 'brainvss'], ['spacy', 'rvss', 'brainvss']]
const byReader = new Map()
for (const name of names) {
  const rows = load(name + '.jsonl')
  assert.equal(rows.length, expected.size, name)
  assert.deepEqual(new Set(rows.map(r => r.key)), expected, name)
  const input = new Map(rows.map(row => [row.key, row]))
  const options = new Map()
  for (const {key, text} of prompts) {
    const {error, readings} = input.get(key)
    assert.equal(Boolean(error), !readings.length)
    const ids = readings.map(sop => readingId(key, text, sop))
    assert.equal(new Set(ids).size, ids.length)
    options.set(key, ids.map(n => ({core: n, grade: grades.get(n)})))
  }
  byReader.set(name, options)
}

const pools = [
  ['All cases', prompts],
  ['Four public pools', prompts.filter(r => r.pool !== 'fixtures')],
  ...[['MT-Bench','mtbench'],['ARC-Challenge','arc'],['IFEval','ifeval'],['IFEval holdout','ifeval-transfer'],
      ['Additional fixtures','fixtures']].map(([label, pool]) => [label, prompts.filter(r => r.pool === pool)])
]
const rate = (hits, n) => hits + ' (' + (100 * hits / n).toFixed(2) + '%)'
const lines = [`Codex judged all **${grades.size.toLocaleString('en-US')} distinct readings**. All ${prompts.length} cases have a recorded outcome for each reader. Percentages include cases with zero readings.`]
const official = {brainvss: 1499, spacy: 1443, rvss: 1419}
lines.push('', '### Comparison with the official short-message sample', '',
  '| Reader | All 807 public-part cases | Official sample (1,600) | Difference (percentage points) |',
  '| --- | ---: | ---: | ---: |')
for (const name of names) {
  const hits = prompts.filter(r => byReader.get(name).get(r.key).some(o => o.grade === 'L8')).length
  const difference = 100 * (hits / prompts.length - official[name] / 1600)
  lines.push(`| ${display[name]} | ${rate(hits, prompts.length)} | ${rate(official[name], 1600)} | ${difference.toFixed(2)} |`)
}
lines.push('', 'The official seed-1 sample contains short messages from WebMeet’s held-out NLU collection. The public pools contain complete instructions, passages, and answer lists. Each additional clause or option is another opportunity for the entire reading to fail the rubric. The spaCy comparison uses the rule-101 replay. The earlier published writer scored 86.8%. [brainVSS c7](../../strategies/brainvss/e1/RUNS.md) · [spaCy rule 101](../2026-11-30-spacy-errors/r101/README.md) · [rVSS d20](../2026-11-30-rvss-d20/README.md)')
for (const [label, cases] of pools) {
  lines.push('', `### ${label} · ${cases.length} cases`, '', '| Reader | GOAL | First reading accepted | No reading |',
    '| --- | ---: | ---: | ---: |')
  for (const group of combinations) {
    let accepted = 0, first = 0, missing = 0
    for (const {key} of cases) {
      const ranked = combineReadings(group.map(name => byReader.get(name).get(key)))
      accepted += Number(ranked.some(r => r.grade === 'L8'))
      first += Number(ranked[0]?.grade === 'L8')
      missing += Number(!ranked.length)
    }
    lines.push(`| ${group.map(n => display[n]).join(' + ')} | ${rate(accepted, cases.length)} | ${rate(first, cases.length)} | ${missing} |`)
  }
}
lines.push('', '### Coverage if every available reading is retained', '',
  'The official tables cap each combination at three. The counts below measure the effect of lifting that cap on all 807 cases.', '',
  '| Readers | GOAL with all distinct candidates |', '| --- | ---: |')
for (const group of combinations.filter(g => g.length > 1)) {
  const hits = prompts.filter(r => group.some(n => byReader.get(n).get(r.key).some(c => c.grade === 'L8'))).length
  lines.push(`| ${group.map(n => display[n]).join(' + ')} | ${rate(hits, prompts.length)} |`)
}
lines.push('', '### Public structure reports', '',
  'The ARC row also counts in the ARC pool. Each cell lists the blind verdicts in reader order. The notes describe the attachment the upstream fixture tests. A plausible alternative can pass the official rubric.', '',
  '| Prompt | Expected structure | brainVSS | spaCy | rVSS |', '| --- | --- | --- | --- | --- |')
for (const row of prompts.filter(r => r.attachment)) {
  const label = row.pool === 'arc' ? row.text.split('\n')[0].split('. ')[0] + '. …' : row.text
  const scores = names.map(n => byReader.get(n).get(row.key).map(r => r.grade).join(', ') || 'No reading')
  lines.push(`| ${label} | ${row.attachment} | ${scores.join(' | ')} |`)
}
const readme = file('README.md')
const marker = '<!-- scored results -->'
const [preamble, ...old] = readFileSync(readme, 'utf8').split(marker)
assert.equal(old.length, 1, 'README results marker')
const next = '\n<!-- segmented replay -->'
const replay = old[0].indexOf(next)
writeFileSync(readme, preamble + marker + '\n\n' + lines.join('\n') + '\n' + (replay < 0 ? '' : old[0].slice(replay)))
