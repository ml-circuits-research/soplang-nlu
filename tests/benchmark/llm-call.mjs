// One LLM call with no tools, for the batch writers and judges: Codex by default, Mistral Vibe when the model is
// written `vibe:<alias>` (e.g. vibe:deepseek-v4-1-flash-1017; effort becomes Vibe's thinking level), Google's models
// through the agy CLI when written `agy:<model>` (e.g. agy:gemini-4-hydrogen-low; the tier is in the model id, effort
// is passed as --effort). agy is an agent: it runs in `dir` with --sandbox and --mode plan (no edits); its print mode
// takes the prompt as one argument, so a prompt is limited to about 120 KB (Linux MAX_ARG_STRLEN is 128 KiB).
// `kiro:<model>` (e.g. kiro:qwen3-coder-next) runs kiro-cli chat --no-interactive with no trusted tools in `dir`; the
// prompt is one argument too (120 KB); kiro reports credits (cost.credits) and context use, not tokens.
// `local:<name>` (e.g. local:qwen4-35b-a3b) posts to the local llama-server of tools/local-llm.sh (OpenAI-compatible
// /v1/chat/completions at SOP_LLM_URL, else LOCAL_LLM_URL, default http://127.0.0.1:8090); effort becomes reasoning_effort (none/off =
// no thinking); temperature from LOCAL_LLM_TEMPERATURE (default 0.3; the server's own default, 1.0, is too random for
// structured answers); max_tokens from LOCAL_LLM_MAX_TOKENS (unset: the server cap); tokens are in cost.usage (input_tokens, output_tokens), the server's timings in cost.timings.
// Returns {status, stdout, stderr, answer} (local: also engine, the x-pworker-upstream that answered, and httpStatus); the caller owns `dir` (an empty folder) and removes it.
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import {localLlmUrl, localLlmHeaders} from './local-llm-endpoint.mjs'
import {RETRY_STATUS, engineOfHeaders} from './llm-engine.mjs'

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
  if (model.startsWith('agy:')) {
    if (Buffer.byteLength(text) > 120000) return {status: 1, stderr: 'prompt over 120 KB: agy takes it as one argument', answer: '', cost: null}
    const run = spawnSync('agy', [`--print=${text}`, '--output-format', 'json', '--model', model.slice(4), '--effort', effort, '--sandbox', '--mode', 'plan', '--disable-slash-commands'], {...options, cwd: dir, input: ''})
    let e = null
    try { e = JSON.parse(run.stdout) } catch {}
    const good = run.status === 0 && e?.status === 'SUCCESS'
    const stderr = (run.stderr ?? '') + (good ? '' : run.stdout ?? '')
    return {status: good ? 0 : run.status || 1, stderr: /quota|rate limit|exhausted/iu.test(stderr) ? stderr + ' usage limit' : stderr, answer: good ? e.response ?? '' : '', cost: e?.usage ? {usage: e.usage, cost: null} : null}
  }
  if (model.startsWith('kiro:')) {
    if (Buffer.byteLength(text) > 120000) return {status: 1, stderr: 'prompt over 120 KB: kiro-cli takes it as one argument', answer: '', cost: null}
    const args = ['chat', '--no-interactive', '--model', model.slice(5), '--trust-tools=', '--output-format', 'stream-json', '--wrap', 'never']
    if (effort && effort !== 'none') args.push('--effort', effort)
    const run = spawnSync('kiro-cli', [...args, text], {...options, cwd: dir, input: ''})
    let final = null, credits = 0, context = null
    for (const line of (run.stdout ?? '').split('\n')) {
      let e; try { e = JSON.parse(line) } catch { continue }
      if (e.type === 'runFinished') final = e.data
      if (e.type === 'metadata') { for (const m of e.data?.meteringUsage ?? []) credits += m.value; context = e.data?.contextUsagePercentage ?? context }
    }
    const good = run.status === 0 && final?.status === 'success' && !final.finalTextTruncated
    const stderr = (run.stderr ?? '') + (good ? '' : (run.stdout ?? '').slice(-2000))
    return {status: good ? 0 : run.status || 1, stderr: /quota|limit reached|insufficient credit/iu.test(stderr) ? stderr + ' usage limit' : stderr, answer: good ? final.finalText ?? '' : '', cost: {usage: null, credits, contextPercent: context}}
  }
  if (model.startsWith('local:')) {
    const url = localLlmUrl() + '/v1/chat/completions' // SOP_LLM_URL, else LOCAL_LLM_URL, else 8090
    writeFileSync(join(dir, 'request.json'), JSON.stringify({model: model.slice(6), messages: [{role: 'user', content: text}], temperature: +(process.env.LOCAL_LLM_TEMPERATURE ?? 0.3), ...(effort ? {reasoning_effort: effort} : {}), ...(process.env.LOCAL_LLM_MAX_TOKENS ? {max_tokens: +process.env.LOCAL_LLM_MAX_TOKENS} : {})}))
    // headers (x-pworker-task-kind from SOP_LLM_TASK_KIND) as -H; the response headers go to headers.txt: x-pworker-upstream
    // names the engine that answered (llm-engine.mjs; none = qwen). 502/503/504: asked again up to twice after a short wait.
    const headerFile = join(dir, 'headers.txt')
    let run, status = 0
    for (let attempt = 0; ; attempt++) {
      run = spawnSync('curl', ['-sS', '--max-time', '1800', '-D', headerFile, '-w', '\n%{http_code}', ...Object.entries(localLlmHeaders()).flatMap(([k, v]) => ['-H', `${k}: ${v}`]), '--data-binary', '@' + join(dir, 'request.json'), url], {...options, input: ''})
      const cut = (run.stdout ?? '').lastIndexOf('\n')
      status = Number((run.stdout ?? '').slice(cut + 1)) || 0
      run.stdout = cut >= 0 ? run.stdout.slice(0, cut) : run.stdout
      if (!RETRY_STATUS.has(status) || attempt >= 2) break
      spawnSync('sleep', [String(5 * (attempt + 1))])
    }
    const engine = engineOfHeaders(existsSync(headerFile) ? readFileSync(headerFile, 'utf8') : null)
    let e = null
    try { e = JSON.parse(run.stdout) } catch {}
    const answer = e?.choices?.[0]?.message?.content ?? ''
    const good = run.status === 0 && !e?.error && e?.choices?.[0]?.finish_reason === 'stop'
    const u = e?.usage
    return {status: good ? 0 : run.status || 1, stderr: (run.stderr ?? '') + (good ? '' : (run.stdout ?? '').slice(-2000)), answer: good ? answer : '', engine, httpStatus: status,
      cost: u ? {usage: {input_tokens: u.prompt_tokens, output_tokens: u.completion_tokens, thinking_tokens: u.completion_tokens_details?.reasoning_tokens}, timings: e.timings ?? null} : null}
  }
  const last = join(dir, 'last.txt')
  const run = spawnSync('codex', ['exec', '-m', model, '-c', `model_reasoning_effort=${effort}`, '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '-C', dir, '-o', last, '-'], {...options, input: text})
  return {status: run.status, stderr: run.stderr ?? '', answer: existsSync(last) ? readFileSync(last, 'utf8') : ''}
}
