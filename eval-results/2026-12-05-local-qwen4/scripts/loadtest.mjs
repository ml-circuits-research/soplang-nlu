// Load test of the local LLM server: N requests one after another (varied short prompts, thinking off, about 100-300
// output tokens each) through the local: route of tests/benchmark/llm-call.mjs. Memory is sampled meanwhile by
// scripts/mem-sample.sh; this prints the time and tokens per request.
//   node scripts/loadtest.mjs [N = 200] [effort = none]
import {mkdtempSync, rmSync, appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {llmCall} from '../../../tests/benchmark/llm-call.mjs'
import {here} from './lib.mjs'
const [n = '200', effort = 'none'] = process.argv.slice(2)
const topics = ['a lighthouse', 'bread', 'a river delta', 'chess openings', 'the moon', 'a bicycle chain', 'rain', 'a library', 'volcanoes', 'a violin']
const out = join(here, 'results', `loadtest-${effort}.jsonl`)
let total = 0
for (let i = 0; i < Number(n); i++) {
  const dir = mkdtempSync(join(here, 'raw-call-')), t = Date.now()
  const prompt = `Request ${i}. Write ${2 + (i % 4)} plain sentences about ${topics[i % topics.length]}, then a list of ${3 + (i % 5)} related words.`
  const r = llmCall(prompt, {model: 'local:qwen4-35b-a3b', effort, dir})
  rmSync(dir, {recursive: true, force: true})
  const s = (Date.now() - t) / 1000; total += s
  const u = r.cost?.usage ?? {}, tm = r.cost?.timings ?? {}
  appendFileSync(out, JSON.stringify({i, status: r.status, seconds: s, input: u.input_tokens, output: u.output_tokens, gen_tps: tm.predicted_per_second, prompt_tps: tm.prompt_per_second, draft_accepted: tm.draft_n_accepted, draft: tm.draft_n}) + '\n')
  if (r.status !== 0) console.error(i, r.stderr.slice(0, 300))
  if (i % 20 === 0) console.log(i, s.toFixed(1) + ' s', u.output_tokens, 'tokens', tm.predicted_per_second?.toFixed(1), 'tok/s')
}
console.log('done', n, 'requests in', total.toFixed(0), 's')
