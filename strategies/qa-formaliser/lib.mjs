// Shared code of the question-answer formaliser: length buckets, the model call (cached on disk, with a ledger of
// tokens and seconds), a pool of parallel calls, and the comparison of two circuits by their core.
import {readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync, mkdtempSync, rmSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {normalForm} from '../../tests/benchmark/syntax/lib.mjs'

export const BUCKETS = ['1-10', '11-20', '21-40', '41+']
export const bucketOf = n => n <= 10 ? '1-10' : n <= 20 ? '11-20' : n <= 40 ? '21-40' : '41+'
export const DEFAULT_MODEL = 'vibe:deepseek-v4-1-flash-1017'
// DeepSeek Flash through Vibe: Vibe reports cost 0, so the cost is estimated from tokens (dollars per million).
export const PRICE = {'vibe:deepseek-v4-1-flash-1017': {input: 0.30, cached: 0.03, output: 1.20}}
export const readJsonl = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))

/** Totals of a ledger file: calls, tokens, seconds, estimated dollars. */
export function ledgerTotals(file, filter = () => true) {
  if (!existsSync(file)) return {calls: 0, input: 0, cached: 0, output: 0, seconds: 0, dollars: 0}
  const rows = readJsonl(file).filter(filter)
  const sum = key => rows.reduce((s, r) => s + (r[key] ?? 0), 0)
  const dollars = rows.reduce((s, r) => { const p = PRICE[r.model]; return s + (p ? ((r.input - (r.cached ?? 0)) * p.input + (r.cached ?? 0) * p.cached + r.output * p.output) / 1e6 : 0) }, 0)
  return {calls: rows.length, input: sum('input'), cached: sum('cached'), output: sum('output'), seconds: sum('seconds'), dollars}
}

function vibeCall(text, model, effort, dir) {
  writeFileSync(join(dir, 'prompt.txt'), text)
  return new Promise(resolve => {
    const child = spawn('vibe', ['-p', '--prompt-file', join(dir, 'prompt.txt'), '--model', model.slice(5), '--thinking', effort,
      '--max-turns', '1', '--max-price', '1', '--enabled-tools', 'none', '--output', 'text', '--output-dir', join(dir, 'out'), '--workdir', dir, '--trust'], {stdio: ['ignore', 'pipe', 'pipe']})
    let stdout = '', stderr = ''
    child.stdout.on('data', d => { stdout += d }); child.stderr.on('data', d => { stderr += d })
    const timer = setTimeout(() => child.kill('SIGTERM'), 900 * 1000)
    child.on('close', status => {
      clearTimeout(timer)
      let usage = null
      try { usage = JSON.parse(readFileSync(join(dir, 'out', 'export.json'), 'utf8')).usage } catch {}
      resolve({status, stderr: stderr + (status !== 0 ? stdout : ''), answer: status === 0 ? stdout : '', usage})
    })
  })
}

// any other route: tests/benchmark/llm-call.mjs in a child process (call-worker.mjs), so that calls run in parallel
function workerCall(text, model, effort, dir) {
  writeFileSync(join(dir, 'request.txt'), text)
  return new Promise(resolve => {
    const child = spawn(process.execPath, [join(import.meta.dirname, 'call-worker.mjs'), dir, model, effort], {stdio: ['ignore', 'ignore', 'pipe']})
    let stderr = ''
    child.stderr.on('data', d => { stderr += d })
    child.on('close', () => {
      let r = null
      try { r = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8')) } catch {}
      if (!r) return resolve({status: 1, stderr: 'worker failed: ' + stderr.slice(-500), answer: '', usage: null})
      resolve({...r, usage: r.cost?.usage ?? null, credits: r.cost?.credits ?? undefined})
    })
  })
}

/**
 * One question to the model, cached by the hash of model, effort and prompt under <cacheDir>/<stage>/.
 * Every real call appends {stage, model, input, cached, output, seconds} to <cacheDir>/ledger.jsonl.
 * Options: model (vibe:<alias> asynchronous; any other route of tests/benchmark/llm-call.mjs, e.g. local:<name>),
 * effort, budget (dollars; refuses a new paid call above it).
 */
let quotaWaits = 0, quotaUntil = 0
export async function ask(prompt, {stage, cacheDir, model = DEFAULT_MODEL, effort = 'low', budget = 5}) {
  const key = createHash('sha256').update(model + '\n' + effort + '\n' + prompt).digest('hex').slice(0, 20)
  const dir = join(cacheDir, stage); mkdirSync(dir, {recursive: true})
  const answerFile = join(dir, key + '.answer.txt'), ledger = join(cacheDir, 'ledger.jsonl')
  if (existsSync(answerFile)) return readFileSync(answerFile, 'utf8')
  if (PRICE[model] && ledgerTotals(ledger).dollars > budget) throw new Error(`budget of $${budget} reached (${ledger})`)
  writeFileSync(join(dir, key + '.prompt.txt'), prompt)
  for (let attempt = 1; attempt <= 3; attempt++) {
    const tmp = mkdtempSync(join(cacheDir, '.call-')), started = Date.now()
    let run
    if (model.startsWith('vibe:')) run = await vibeCall(prompt, model, effort, tmp)
    else run = await workerCall(prompt, model, effort, tmp)
    rmSync(tmp, {recursive: true, force: true})
    const u = run.usage ?? {}
    appendFileSync(ledger, JSON.stringify({stage, key, model, effort, attempt, status: run.status, input: u.input_tokens ?? 0, cached: u.cached_input_tokens ?? 0,
      output: u.output_tokens ?? 0, thinking: u.thinking_tokens ?? undefined, credits: run.credits, seconds: (Date.now() - started) / 1000}) + '\n')
    if (run.status === 0 && run.answer.trim()) { writeFileSync(answerFile, run.answer); return run.answer }
    // a quota that names its reset time ("Resets in 36m33s"): wait for it, at most twice per process, then go on
    const reset = /Resets in (?:(\d+)h)?(?:(\d+)m)?(\d+)s/u.exec(run.stderr)
    if (reset && quotaWaits < 2) {
      const ms = ((+(reset[1] ?? 0) * 60 + +(reset[2] ?? 0)) * 60 + +reset[3] + 60) * 1000
      if (!quotaUntil || quotaUntil < Date.now()) { quotaWaits++; quotaUntil = Date.now() + ms; process.stderr.write(`${model}: quota reached, waiting ${(ms / 60000).toFixed(0)} min\n`) }
      await new Promise(r => setTimeout(r, Math.max(0, quotaUntil - Date.now()))); attempt--; continue
    }
    if (/usage limit|budget|quota/iu.test(run.stderr)) throw new Error(`${stage}: usage limit: ${run.stderr.slice(-300)}`)
    process.stderr.write(`${stage}/${key}: call failed (${run.status}) ${run.stderr.slice(-300)}\n`)
  }
  return ''
}

/** Runs async jobs with at most `width` at a time. */
export async function pool(jobs, width = 4) {
  const results = new Array(jobs.length); let next = 0
  await Promise.all(Array.from({length: width}, async () => { while (next < jobs.length) { const i = next++; results[i] = await jobs[i]() } }))
  return results
}

export function chunk(list, size) { const out = []; for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size)); return out }

/** The core used for exact match: normalForm's core after removing `attachment=ambiguous` (labels omit it now and
 *  judges accept a relation with or without it). null for an invalid circuit. */
export function coreForMatch(text, sop) {
  if (typeof sop !== 'string' || !sop.trim()) return null
  return normalForm(text, sop.replace(/ attachment=ambiguous/gu, ''))?.core ?? null
}

/** Exact-core match of a circuit with any accepted variant of a row (sop, sop2, sop3). */
export function matches(row, sop) {
  const core = coreForMatch(row.text, sop)
  return Boolean(core) && [row.sop, row.sop2, row.sop3].some(label => label && coreForMatch(row.text, label) === core)
}
