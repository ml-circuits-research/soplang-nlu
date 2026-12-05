// Copied from eval-results/2026-12-05-deepseek-decomposed/scripts (2026-12-05). One change: a bare grade line (Qwen4 often
// answers so) is read as the verdict: "<n> L1..L7 ..." counts as a rejection, "<n> L8".."L10" as an acceptance.
// The plain holistic syntax judge (the verdict prompt of tests/benchmark/syntax/codex/judge-batch.mjs) on a calibration
// set, with any model of llm-call.mjs, for comparing a model with the decomposed judges.
//   node scripts/holistic.mjs <set> <model, e.g. agy:gemini-4-hydrogen-low> [rows per call = 25] [effort = low]
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {here, loadJsonl, ask, chunk} from './lib.mjs'
const [set = 'written', model = 'agy:gemini-4-hydrogen-low', per = '25', effort = 'low'] = process.argv.slice(2)
const method = `holistic-${set}-${model.replace(/[:]/gu, '-')}${effort === 'low' ? '' : '-' + effort}`
const rules = readFileSync(join(here, '../../tests/benchmark/syntax/rules.md'), 'utf8')
const rows = loadJsonl(join(here, `calib-${set}.jsonl`))
const promptVerdict = batch => `You are a judge of syntactic circuits. Below are the judges' RULES (fixed text, identical in every call), then ROWS as JSON lines {n, text, sop}: a message and one circuit written for it by a formalizer that saw only the words of the message.
For every row decide by the RULES whether sop is acceptable. Answer with one line per row and nothing else, tab-separated:
<n>\tA            when acceptable (a plausible or incomplete reading the next layer can continue from)
<n>\tR\t<grade L1..L6>\t<at most 12 words: the quoted words and what is wrong>   when it states something wrong or loses explicit information
Do not run commands; just answer.

RULES:
${rules}

ROWS:
${batch.map(r => JSON.stringify({n: r.n, text: r.text, sop: r.sop})).join('\n')}
`
const results = {}
for (const r of rows) results[r.n] = {flags: [], missing: 1, asked: 1}
const batches = chunk(rows, Number(per))
for (const [k, b] of batches.entries()) {
  const answer = await ask(method, `batch-${k + 1}`, promptVerdict(b), {effort, model})
  for (const line of answer.split('\n')) {
    const x = /^\s*(\d+)\s+(A|R|(?=L(?:[1-9]|10)\b))\b\s*(.*)$/u.exec(line.replace(/\t/gu, ' '))
    if (!x || !results[x[1]]) continue
    results[x[1]].missing = 0
    if (!x[2]) { results[x[1]].noR = 1; x[2] = /^L(8|9|10)\b/u.test(x[3]) ? 'A' : 'R' }
    if (x[2] === 'R') results[x[1]].flags = [{item: 'verdict', why: x[3].trim()}]
  }
}
mkdirSync(join(here, 'results'), {recursive: true})
writeFileSync(join(here, 'results', method + '.json'), JSON.stringify(results, null, 1))
console.log(method, 'answered without R', Object.values(results).filter(x => x.noR).length, 'unanswered', Object.values(results).filter(x => x.missing).length, 'rejected', Object.values(results).filter(x => x.flags.length).length)
