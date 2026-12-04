// Compare each reader on the 807 public prompts before and after the whole-turn input changes.
// Grades: the original verdicts (rubric af788036606f) plus segmented/verdicts.jsonl, the new circuits judged with the same pinned rubric.
import {readFileSync} from 'node:fs'
import {readingId} from '../pack.mjs'
const load = p => readFileSync(new URL(p, import.meta.url), 'utf8').trim().split('\n').map(JSON.parse)
const prompts = load('../prompts.jsonl')
const grades = new Map([...load('../verdicts.jsonl'), ...load('verdicts.jsonl')].map(v => [v.n, v.grade]))
const pools = [['All', () => true], ['MT-Bench', r => r.pool === 'mtbench'], ['ARC-Challenge', r => r.pool === 'arc'],
  ['IFEval', r => r.pool === 'ifeval'], ['IFEval holdout', r => r.pool === 'ifeval-transfer'], ['Fixtures', r => r.pool === 'fixtures']]
const score = file => {
  const rows = new Map(load(file).map(r => [r.key, r]))
  return prompts.map(p => {
    const g = (rows.get(p.key)?.readings ?? []).map(s => grades.get(readingId(p.key, p.text, s)))
    if (g.includes(undefined)) throw Error('unjudged reading in ' + file)
    return {pool: p.pool, goal: g.includes('L8'), first: g[0] === 'L8', none: !g.length}
  })
}
const pct = (a, n) => (100 * a / n).toFixed(1) + '%'
console.log('| Reader | Pool | Cases | GOAL before | GOAL after | First accepted before | First accepted after | No reading before → after |')
console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |')
for (const [name, label] of [['brainvss', 'brainVSS'], ['spacy', 'spaCy'], ['rvss', 'rVSS']]) {
  const a = score('../' + name + '.jsonl'), b = score(name + '.jsonl')
  for (const [pool, keep] of pools) {
    const i = prompts.map((p, k) => k).filter(k => keep(prompts[k])), n = i.length, c = (x, f) => i.filter(k => x[k][f]).length
    console.log(`| ${label} | ${pool} | ${n} | ${pct(c(a, 'goal'), n)} | ${pct(c(b, 'goal'), n)} | ${pct(c(a, 'first'), n)} | ${pct(c(b, 'first'), n)} | ${c(a, 'none')} → ${c(b, 'none')} |`)
  }
}
