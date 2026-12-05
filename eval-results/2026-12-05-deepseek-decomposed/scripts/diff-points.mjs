// Method 2 of the decomposed syntax judge: compare the judged circuit with another reader's circuit for the same text
// (here spaCy's), word by word, and ask DeepSeek only about the points where they differ: reading A, reading B, both
// pass, or neither. A and B are swapped by a seeded hash so that position gives no hint. The judged circuit is
// rejected when DeepSeek prefers the other reading or neither at any point.
//   node scripts/diff-points.mjs <set> [rows per call = 20] [effort = low] [tag = ''] [--stats] [--other=spacy|rvss]
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join, dirname} from 'node:path'
const model = (process.argv.find(a => a.startsWith('--model=')) ?? '--model=vibe:deepseek-v4-1-flash-1017').slice(8)
import {here, loadJsonl, analyse, ask, pool, chunk, parseItemAnswers, spent} from './lib.mjs'
import {globSync} from 'node:fs'

const args = process.argv.slice(2).filter(a => !a.startsWith('--')), stats = process.argv.includes('--stats')
const [set = 'written', per = '20', effort = 'low', tag = ''] = args
const otherName = (process.argv.find(a => a.startsWith('--other=')) ?? '--other=spacy').slice(8)
const method = `diff-${set}${otherName === 'spacy' ? '' : '-vs-' + otherName}${effort === 'low' ? '' : '-' + effort}${tag ? '-' + tag : ''}${model.startsWith('vibe:') ? '' : '-' + model.replace(/:/gu, '-')}`
const rules = readFileSync(join(here, '../../tests/benchmark/syntax/rules.md'), 'utf8')
const rows = loadJsonl(join(here, `calib-${set}.jsonl`))

// the other reading: spaCy's circuit for the same text (default), or rVSS's (--other=rvss), from the webmeet-dataset
// working files of the v14/long-label runs
const work = join(here, '../../../webmeet-dataset/imported/_work/real-segments-v1')
const other = new Map()
const sources = otherName === 'rvss' ? globSync(join(work, 'read/rvss/*/*.jsonl')) : [...globSync(join(work, 'judge/spacy/*/*.circuits.jsonl')), ...globSync(join(work, 'read/spacy/*/*.jsonl'))]
for (const f of sources)
  for (const l of readFileSync(f, 'utf8').split('\n')) if (l.trim()) { const r = JSON.parse(l); if (r.sop && !other.has(r.text)) other.set(r.text, r.sop) }

const plain = s => s.replace(/\b[CNRK]\d+ (?=["(])/gu, '').replace(/\b(tie|of|to|from) [CNRK]\d+\b/gu, '$1').replace(/^[CNRK]\d+ /u, '').replace(/ +/gu, ' ')
function points(r) {
  const sop = other.get(r.text); if (!sop) return null
  const A = analyse(r.text, r.sop), B = analyse(r.text, sop)
  if (!B.valid) return null
  const groups = []
  A.words.forEach((w, i) => {
    if (A.role(i) === B.role(i)) return
    const wa = A.at[i]?.wire, wb = B.at[i]?.wire, last = groups.at(-1)
    if (last && last.wa === wa && last.wb === wb) last.pos.push(i); else groups.push({wa, wb, pos: [i]})
  })
  // merge groups that show the same pair of wires (a wire's words need not be adjacent)
  const merged = []
  for (const g of groups) { const m = merged.find(x => x.wa === g.wa && x.wb === g.wb); if (m) m.pos.push(...g.pos); else merged.push(g) }
  return merged.map((g, k) => {
    const words = g.pos.map(i => A.words[i]).join(' ')
    const da = g.pos.map(i => `"${A.words[i]}": ${A.role(i)}`).join('\n      ')
    const db = g.pos.map(i => `"${B.words[i]}": ${B.role(i)}`).join('\n      ')
    const swap = createHash('sha256').update(`diff-1\0${r.text}\0${k}`).digest()[0] % 2 === 1
    return {label: 'P' + (k + 1), words, judged: swap ? 'B' : 'A', A: swap ? db : da, B: swap ? da : db}
  })
}

const prepared = rows.map(r => ({r, p: points(r)}))
if (stats) {
  const n = prepared.map(x => x.p?.length ?? -1)
  console.log('no other reading', n.filter(x => x < 0).length, 'points per circuit', n.filter(x => x >= 0).sort((a, b) => a - b).join(' '))
  process.exit(0)
}
const prompt = batch => `You are a careful judge of syntactic circuits. First the judges' RULES, then a TASK, then ROWS.

RULES
${rules}

TASK
For each message, two formalizers wrote circuits. They agree on most words; below are only the POINTS where they differ. Each point names some words of the message and says, word by word, how reading A holds them and how reading B holds them (which wire and key, and how that wire is tied). For each point, decide by the rules which reading is right for those words:
A    - reading A is right and reading B is wrong here
B    - reading B is right and reading A is wrong here
BOTH - grammar allows both ("Where several readings pass", the settled cases)
NEITHER - both are wrong here
Decide each point by the words of the message alone. Neither reading is known to be the better one.

ANSWER
One line for every point, in row order, nothing else:
<n>.<label> A|B|BOTH|NEITHER <one short reason>

ROWS
${batch.map(({r, p}) => `--- row ${r.n}
message: ${r.text}
${p.map(x => `${r.n}.${x.label} words: ${x.words}
   A: ${x.A}
   B: ${x.B}`).join('\n')}`).join('\n\n')}
`
const work2 = prepared.filter(x => x.p?.length)
const batches = chunk(work2, Number(per))
const answers = await pool(batches.map((b, k) => () => ask(method, `batch-${k + 1}`, prompt(b), {effort, model})), model.startsWith('vibe:') ? 4 : 1)
const results = {}
for (const r of rows) results[r.n] = {flags: [], missing: 0, asked: 0, answers: {}}
let asked = 0, missing = 0
batches.forEach((b, k) => {
  const m = parseItemAnswers(answers[k])
  for (const {r, p} of b) for (const x of p) {
    asked++; results[r.n].asked++
    const v = m.get(`${r.n}.${x.label}`)
    if (!v) { missing++; results[r.n].missing++; continue }
    const verdict = v.answer === 'BOTH' || v.answer === 'NEITHER' ? v.answer : v.answer === x.judged ? 'judged' : 'other'
    results[r.n].answers[x.label] = verdict
    if (verdict === 'other' || verdict === 'NEITHER') results[r.n].flags.push({item: x.label, verdict, words: x.words, why: v.why})
  }
})
mkdirSync(join(here, 'results'), {recursive: true})
writeFileSync(join(here, 'results', method + '.json'), JSON.stringify(results, null, 1))
const all = Object.values(results).flatMap(x => Object.values(x.answers)), c = v => all.filter(a => a === v).length
console.log(method, `points ${asked}, unanswered ${missing}; judged ${c('judged')} other ${c('other')} both ${c('BOTH')} neither ${c('NEITHER')}; rows flagged ${Object.values(results).filter(x => x.flags.length).length}`, `spent $${spent().dollars.toFixed(2)}`)
