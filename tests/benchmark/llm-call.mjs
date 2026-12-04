// One LLM call with no tools, for the batch writers and judges: Codex by default, Mistral Vibe when the model is
// written `vibe:<alias>` (e.g. vibe:deepseek-v4-1-flash-1017; effort becomes Vibe's thinking level).
// Returns {status, stdout, stderr, answer}; the caller owns `dir` (an empty folder) and removes it.
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'

export function llmCall(text, {model, effort, dir}) {
  const options = {encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1800 * 1000}
  if (model.startsWith('vibe:')) {
    writeFileSync(join(dir, 'prompt.txt'), text)
    const run = spawnSync('vibe', ['-p', '--prompt-file', join(dir, 'prompt.txt'), '--model', model.slice(5), '--thinking', effort,
      '--max-turns', '1', '--max-price', '3', '--enabled-tools', 'none', '--output', 'text', '--output-dir', join(dir, 'out'), '--workdir', dir, '--trust'], {...options, input: ''})
    let cost = null
    try { const e = JSON.parse(readFileSync(join(dir, 'out', 'export.json'), 'utf8')); cost = {usage: e.usage ?? e.token_usage ?? null, cost: e.cost_usd ?? null} } catch {}
    const stderr = (run.stderr ?? '') + (run.status !== 0 ? run.stdout ?? '' : '')
    return {status: run.status, stderr: /budget exhausted/iu.test(stderr) ? stderr + ' usage limit' : stderr, answer: run.status === 0 ? run.stdout ?? '' : '', cost}
  }
  const last = join(dir, 'last.txt')
  const run = spawnSync('codex', ['exec', '-m', model, '-c', `model_reasoning_effort=${effort}`, '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '-C', dir, '-o', last, '-'], {...options, input: text})
  return {status: run.status, stderr: run.stderr ?? '', answer: existsSync(last) ? readFileSync(last, 'utf8') : ''}
}
