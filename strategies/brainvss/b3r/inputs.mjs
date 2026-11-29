// brainVSS B3r: the rVSS pilot's input lines {id, text, words, gaps} for every text of a run's sample (words and the
// marks between them, as strategies/rvss/data builds them), so that nbest.py can decode a sample with no inputs file.
//   node strategies/brainvss/b3r/inputs.mjs <run dir> <out.jsonl>
import {writeFileSync} from 'node:fs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const {readSample} = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {wordsOf} = await import(root + 'lib/syntax.mjs')
const [run, out] = process.argv.slice(2)
const rows = readSample(run + '/sample.json.gz').map(({id, text}) => {
  const ws = wordsOf(text); let prev = 0; const gaps = []
  for (const w of ws) { gaps.push(text.slice(prev, w.start).replace(/\s+/gu, '')); prev = w.end }
  gaps.push(text.slice(prev).replace(/\s+/gu, ''))
  return {id, text, words: ws.map(w => w.text), gaps}
})
writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(rows.length)
