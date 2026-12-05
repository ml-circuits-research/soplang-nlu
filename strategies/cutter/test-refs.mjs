// Reference and answer files of the test split for both writers: every test text cut by Qwen4 and by DeepSeek (the
// writer of the text's dataset row, and the other one in a separate cross-labelling run, xtest/).
//   node strategies/cutter/test-refs.mjs <cutter dir>   (reads pool*.jsonl, gen/{qwen,deepseek}.jsonl, xtest/{qwen,deepseek}.jsonl)
// Writes <cutter dir>/xtest/ref-<writer>.jsonl (dataset rows; texts whose answer fails the code check are left out)
// and <cutter dir>/xtest/answers-<writer>.jsonl ({id, cut, attach} for every test text, null cut when it failed).
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {readJsonl} from '../qa-formaliser/lib.mjs'
import {rowOf, splitOf} from './build-dataset.mjs'
const dir = process.argv[2]
const test = [...readJsonl(join(dir, 'pool.jsonl')), ...readJsonl(join(dir, 'pool-d.jsonl'))].filter(r => splitOf(r.source_id) === 'test')
for (const [w, name] of [['qwen', 'qwen4-35b-a3b'], ['deepseek', 'deepseek-flash']]) {
  const ans = new Map([...readJsonl(join(dir, 'gen', `${w}.jsonl`)), ...readJsonl(join(dir, 'xtest', `${w}.jsonl`))].map(o => [o.id, o]))
  const refs = test.map(r => rowOf(r, ans.get(r.id), name)).filter(Boolean)
  writeFileSync(join(dir, 'xtest', `ref-${w}.jsonl`), refs.map(o => JSON.stringify(o)).join('\n') + '\n')
  writeFileSync(join(dir, 'xtest', `answers-${w}.jsonl`), test.map(r => JSON.stringify({id: r.id, cut: ans.get(r.id)?.cut ?? null, attach: ans.get(r.id)?.attach ?? {}})).join('\n') + '\n')
  console.log(`${w}: ${test.length} test texts, ${refs.length} with a valid cut`)
}
