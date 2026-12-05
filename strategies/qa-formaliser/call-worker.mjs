// One model call in a child process, so that routes whose call in tests/benchmark/llm-call.mjs is synchronous
// (agy:, kiro:, local:, Codex) can run several at once from lib.mjs ask.
//   node call-worker.mjs <dir> <model> <effort>   reads <dir>/request.txt, writes <dir>/result.json
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {llmCall} from '../../tests/benchmark/llm-call.mjs'
const [dir, model, effort] = process.argv.slice(2)
const r = llmCall(readFileSync(join(dir, 'request.txt'), 'utf8'), {model, effort, dir})
writeFileSync(join(dir, 'result.json'), JSON.stringify(r))
