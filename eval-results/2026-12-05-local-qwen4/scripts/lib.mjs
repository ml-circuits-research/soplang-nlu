// Copied from eval-results/2026-12-05-deepseek-decomposed/scripts (2026-12-05) for the local Qwen4 test; changes: the
// local: route is allowed and the ledger keeps the server's timings. Original header:
// Shared code of the decomposed DeepSeek judge experiment (2026-12-05): circuits turned into numbered items in plain
// words, batched calls to DeepSeek Flash through Mistral Vibe (tests/benchmark/llm-call.mjs), a cost ledger.
import {readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync, mkdtempSync, rmSync} from 'node:fs'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseCircuit, validateSyntax, wordsOf} from '../../../lib/syntax.mjs'
import {spawn} from 'node:child_process'
import {llmCall} from '../../../tests/benchmark/llm-call.mjs'

export const here = join(dirname(fileURLToPath(import.meta.url)), '..')
export const MODEL = 'vibe:deepseek-v4-1-flash-1017'
export const PRICE_IN = 0.30, PRICE_OUT = 1.20 // dollars per million tokens (estimate; Vibe reports 0)
export const ok = g => ['L8', 'L9', 'L10'].includes(g)
export const loadJsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))

/** The cost so far, from the ledger of every call of this experiment. */
export function spent() {
  const f = join(here, 'raw/ledger.jsonl')
  if (!existsSync(f)) return {calls: 0, input: 0, output: 0, dollars: 0}
  const rows = loadJsonl(f), input = rows.reduce((s, r) => s + r.input, 0), output = rows.reduce((s, r) => s + r.output, 0)
  return {calls: rows.length, input, output, dollars: (input * PRICE_IN + output * PRICE_OUT) / 1e6}
}

/** One call, cached on disk by name: raw/<method>/<name>.prompt.txt and .answer.txt. Returns the answer text. */
export async function ask(method, name, prompt, {effort = 'low', limit = 9.5, model = MODEL} = {}) {
  if (!/^(vibe|agy|kiro|local):/u.test(model)) throw new Error(`model ${model}: only vibe:, agy:, kiro: and local: routes are allowed here (no Codex calls)`)
  const d = join(here, 'raw', method); mkdirSync(d, {recursive: true})
  const answerFile = join(d, name + '.answer.txt')
  if (existsSync(answerFile)) return readFileSync(answerFile, 'utf8')
  if (model.startsWith('vibe:') && spent().dollars > limit) throw new Error(`budget limit $${limit} reached`)
  writeFileSync(join(d, name + '.prompt.txt'), prompt)
  for (let attempt = 1; attempt <= 2; attempt++) {
    const dir = mkdtempSync(join(here, 'raw/.call-')), started = Date.now()
    const run = model === MODEL ? await vibeCall(prompt, {effort, dir}) : llmCall(prompt, {model, effort, dir})
    rmSync(dir, {recursive: true, force: true})
    const u = run.cost?.usage ?? {}
    appendFileSync(join(here, model === MODEL ? 'raw/ledger.jsonl' : 'raw/ledger-other.jsonl'), JSON.stringify({method, name, model, attempt, status: run.status, input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, thinking: u.thinking_tokens ?? undefined, credits: run.cost?.credits ?? undefined, timings: run.cost?.timings ?? undefined, seconds: Math.round((Date.now() - started) / 1000)}) + '\n')
    if (run.status === 0 && run.answer.trim()) { writeFileSync(answerFile, run.answer); return run.answer }
    if (/usage limit/u.test(run.stderr)) throw new Error(`${method}/${name}: usage limit: ${run.stderr.slice(-300)}`)
    process.stderr.write(`${method}/${name}: call failed (${run.status}) ${run.stderr.slice(-300)}\n`)
  }
  return ''
}

/** tests/benchmark/llm-call.mjs's Vibe call (same arguments), asynchronous so that several run at once. */
export function vibeCall(text, {effort, dir}) {
  writeFileSync(join(dir, 'prompt.txt'), text)
  return new Promise(resolve => {
    const child = spawn('vibe', ['-p', '--prompt-file', join(dir, 'prompt.txt'), '--model', MODEL.slice(5), '--thinking', effort,
      '--max-turns', '1', '--max-price', '3', '--enabled-tools', 'none', '--output', 'text', '--output-dir', join(dir, 'out'), '--workdir', dir, '--trust'], {stdio: ['ignore', 'pipe', 'pipe']})
    let stdout = '', stderr = ''
    child.stdout.on('data', d => { stdout += d }); child.stderr.on('data', d => { stderr += d })
    const timer = setTimeout(() => child.kill('SIGTERM'), 1800 * 1000)
    child.on('close', status => {
      clearTimeout(timer)
      let cost = null
      try { const e = JSON.parse(readFileSync(join(dir, 'out', 'export.json'), 'utf8')); cost = {usage: e.usage ?? e.token_usage ?? null} } catch {}
      resolve({status, stderr: stderr + (status !== 0 ? stdout : ''), answer: status === 0 ? stdout : '', cost})
    })
  })
}

/** Runs async jobs with at most `width` at a time . */
export async function pool(jobs, width = 4) {
  const results = new Array(jobs.length); let next = 0
  await Promise.all(Array.from({length: width}, async () => { while (next < jobs.length) { const i = next++; results[i] = await jobs[i]() } }))
  return results
}

/** A circuit in plain items. Each wire gets a short label (C1 clause, N1 noun phrase, R1 tie, K1 coordination) and its
 *  words in message order; every word position gets the wire and key that hold it. */
export function analyse(text, sop) {
  const wires = parseCircuit(sop), check = validateSyntax(text, sop), words = wordsOf(text).map(w => w.text)
  const byId = new Map(wires.map(w => [w.id, w])), count = {clause: 0, nominal: 0, relation: 0, coordination: 0}
  const prefix = {clause: 'C', nominal: 'N', relation: 'R', coordination: 'K'}
  for (const w of wires) { const t = w.type.split('.')[1]; w.kind = t; w.label = prefix[t] + (++count[t]); w.pos = []; w.keyPos = {} }
  const at = new Array(words.length).fill(null)
  for (const p of check.placements) {
    const w = byId.get(p.wire)
    for (let i = p.first; i <= p.last; i++) { at[i] = {wire: w, key: p.key}; w.pos.push(i); (w.keyPos[p.key] ??= []).push(i) }
  }
  const val = (w, key) => w.slots.filter(s => s[0] === key).map(s => s[1])
  const ref = r => byId.get(r.slice(1))
  const span = idx => [...idx].sort((a, b) => a - b).map(i => words[i]).join(' ')
  const phrase = w => {
    if (!w) return '?'
    if (w.kind === 'nominal') return `${w.label} "${span(w.pos)}"`
    if (w.kind === 'clause') return `${w.label} (clause of ${w.keyPos.verb ? '"' + span([...(w.keyPos.auxiliary ?? []), ...(w.keyPos.negation ?? []), ...w.keyPos.verb]) + '"' : 'no verb'})`
    if (w.kind === 'coordination') return `${w.label} (${val(w, 'conjunct').map(r => phrase(ref(r))).join(' + ')})`
    if (w.kind === 'relation') return `${w.label} (tie ${phrase(ref(val(w, 'from')[0]))} -> ${phrase(ref(val(w, 'to')[0]))})`
  }
  // where each wire is tied: as subject/complement of a clause, as end or start of a tie, as a conjunct
  const ties = new Map(wires.map(w => [w, []]))
  for (const w of wires) {
    if (w.kind === 'clause') {
      for (const r of val(w, 'subject')) ties.get(ref(r))?.push(`subject of ${phrase(w)}`)
      for (const r of val(w, 'complement')) ties.get(ref(r))?.push(`complement of ${phrase(w)}`)
      for (const r of val(w, 'ellipsis')) ties.get(w)?.push(`shares the verb of ${phrase(ref(r))}`)
    }
    if (w.kind === 'relation') {
      const f = ref(val(w, 'from')[0]), t = ref(val(w, 'to')[0]), m = w.keyPos.marker ? `"${span(w.keyPos.marker)}"` : 'no marker'
      ties.get(t)?.push(`end of tie ${w.label} from ${phrase(f)}, marker ${m}`)
      ties.get(f)?.push(`start of tie ${w.label} to ${phrase(t)}, marker ${m}`)
    }
    if (w.kind === 'coordination') for (const r of val(w, 'conjunct')) ties.get(ref(r))?.push(`conjunct of ${w.label}`)
  }
  const describe = w => {
    const t = ties.get(w).length ? ties.get(w).join('; ') : 'tied to nothing'
    if (w.kind === 'nominal') {
      const ws = [...w.pos].sort((a, b) => a - b).map(i => at[i].key === 'head' ? `[${words[i]}]` : words[i]).join(' ')
      return `${w.label} noun phrase: ${ws}   (head in brackets) | ${t}`
    }
    if (w.kind === 'clause') {
      const k = key => w.keyPos[key] ? `"${span(w.keyPos[key])}"` : '-'
      const refs = key => val(w, key).map(r => phrase(ref(r))).join(', ') || '-'
      return `${w.label} clause, form ${val(w, 'form')[0]} | verb ${k('verb')} | auxiliary ${k('auxiliary')} | negation ${k('negation')} | subject ${refs('subject')} | complement ${refs('complement')} | modifier ${(w.keyPos.modifier ?? []).map(i => '"' + words[i] + '"').join(', ') || '-'} | discourse ${k('discourse')} | ${t}`
    }
    if (w.kind === 'relation') {
      const m = w.keyPos.marker ? `"${span(w.keyPos.marker)}"` : 'no marker'
      return `${w.label} tie: from ${phrase(ref(val(w, 'from')[0]))} to ${phrase(ref(val(w, 'to')[0]))}, marker ${m}${w.keyPos.negation ? `, negation "${span(w.keyPos.negation)}"` : ''}${val(w, 'attachment').length ? ', attachment ambiguous' : ''} | ${t}`
    }
    if (w.kind === 'coordination') return `${w.label} coordination: conjuncts ${val(w, 'conjunct').map(r => phrase(ref(r))).join(' + ')}, conjunction ${w.keyPos.conjunction ? '"' + span(w.keyPos.conjunction) + '"' : '-'} | ${t}`
  }
  // the role of one word position, in plain words, for comparing two readings
  const role = i => {
    const a = at[i]; if (!a) return 'not placed'
    const w = a.wire, t = ties.get(w).map(s => s.replace(/ R\d+| K\d+|[CNRK]\d+ /gu, ' ').replace(/ +/gu, ' ')).join('; ') || 'tied to nothing'
    const plain = s => s.replace(/\b[CNRK]\d+ /gu, '').replace(/\b[CNRK]\d+\b/gu, '')
    if (w.kind === 'nominal') return `${a.key} of the noun phrase "${span(w.pos)}", which is ${plain(t)}`
    if (w.kind === 'clause') return `${a.key} of the ${val(w, 'form')[0]} ${plain(phrase(w))}, which is ${plain(t)}`
    if (w.kind === 'relation') return `marker of a tie from ${plain(phrase(ref(val(w, 'from')[0])))} to ${plain(phrase(ref(val(w, 'to')[0])))}`
    if (w.kind === 'coordination') return `conjunction joining ${val(w, 'conjunct').map(r => plain(phrase(ref(r)))).join(' and ')}`
  }
  return {wires, words, at, valid: check.valid, describe, role, phrase, val, ref, span, ties}
}

/** Reads answer lines "<n>.<label> OK" / "<n>.<label> WRONG ..." into Map key -> {ok, why}. */
export function parseItemAnswers(answer) {
  const m = new Map()
  for (const line of answer.split('\n')) {
    const x = /^\s*[-*`]*\s*(\d+)\.([A-Z]+\d*)\s*[:\-]?\s*(OK|WRONG|A|B|BOTH|NEITHER)\b\s*[:\-–—]?\s*(.*)$/iu.exec(line)
    if (x) m.set(`${x[1]}.${x[2].toUpperCase()}`, {answer: x[3].toUpperCase(), why: x[4].trim()})
  }
  return m
}

export function chunk(list, size) { const out = []; for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size)); return out }

/** Agreement with Codex: a method gives rejected:Set(n). */
export function score(rows, rejected) {
  const codexBad = rows.filter(r => !ok(r.codex_grade)), codexOk = rows.filter(r => ok(r.codex_grade))
  const caught = codexBad.filter(r => rejected.has(r.n)).length, falseRej = codexOk.filter(r => rejected.has(r.n)).length
  return {caught, codexBad: codexBad.length, falseRej, codexOk: codexOk.length, agree: caught + codexOk.length - falseRej, of: rows.length}
}
