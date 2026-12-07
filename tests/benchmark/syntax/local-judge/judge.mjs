// Local syntax judge: judges circuits part by part ("wire by wire") with the local Qwen server of tools/local-llm.sh
// (one more client of the shared llama-server; it is never started or stopped here).
//   node tests/benchmark/syntax/local-judge/judge.mjs <in.jsonl> --out <verdicts.jsonl> [--rows 8] [--width 4]
//        [--threshold 0.8] [--band 0.15,0.9] [--rules digest|full] [--vote 1] [--cache <dir>] [--url http://127.0.0.1:8090]
// in.jsonl lines: {id, text, sop}. Out lines: {id, grade, note, pWrong, route, parts: [{label, verdict, pWrong, grade, note}], vote}.
// route: 'local' when pWrong < 0.15 or >= 0.9 (--band), else 'deepseek' (the hybrid of docs/results/2026-12-06-local-judge/).
// Give the circuits in a mixed order: a batch of similar circuits biases the answers (see that README).
//
// How: each circuit is written as numbered parts in plain words (render.mjs: one line per clause, nominal, relation,
// coordination). One call holds the judging rules and `rows` circuits; the model answers one line per part:
// "<k>.<part> ok" or "<k>.<part> wrong <L1..L6> '<quoted words>' <reason>". The probability of "wrong" is read from the
// token log-probabilities of that word. A circuit's pWrong is the largest pWrong of its parts; it is rejected when
// pWrong >= threshold (0.8, chosen on shuffled dev batches) and the wrong part quotes words of the message (a rejection must quote the words: rules.md).
// An invalid circuit (validateSyntax) is rejected in code. --vote k shuffles the batch order with seed k (a second
// independent vote for the hybrid). Answers are cached by prompt under --cache (default $SOP_NLU_LOCAL_DATA/local-judge/cache).
import {readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {renderCircuit} from './render.mjs'
import {localLlmUrl, localLlmHeaders} from '../../local-llm-endpoint.mjs'
import {verbCandidates, verbPrompt, readYes} from './verb-check.mjs'
import {passRules, appealPrompt, readBreak} from './appeal.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'

const here = import.meta.dirname
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(resolve(args[i])) }
const [bandLo, bandHi] = (named.band ?? '0.15,0.9').split(',').map(Number)
const verbOn = (named.verb ?? 'on') === 'on', verbThreshold = +(named['verb-threshold'] ?? 0.9)
// --appeal on: every rejection is appealed; nonverb: only rejections whose appealed parts carry no verb grade (L1/L5:
// a lost verb or a noun made a verb, the severe class, is never appealed); off (round 1)
const appealMode = named.appeal ?? 'nonverb', appealOn = appealMode === 'on' || appealMode === 'nonverb', appealThreshold = +(named['appeal-threshold'] ?? 0.1)
const rowsPer = +(named.rows ?? 8), width = +(named.width ?? 4), threshold = +(named.threshold ?? 0.8), vote = +(named.vote ?? 2)
const url = localLlmUrl(named.url ?? null) + '/v1/chat/completions' // --url, else SOP_LLM_URL, LOCAL_LLM_URL, 8090
const cacheDir = resolve(named.cache ?? join(LOCAL_DATA, 'local-judge/cache')); mkdirSync(cacheDir, {recursive: true})
const rulesKind = named.rules ?? 'digest-f'
// --rules digest (round 1, the default), digest-f (round 2: more readings that pass, 2 more examples) or full (../rules.md)
const rules = readFileSync(rulesKind === 'full' ? join(here, '../rules.md') : join(here, rulesKind === 'digest' ? 'rules-digest.md' : `rules-${rulesKind}.md`), 'utf8')

const appealRules = passRules(rules)

export function promptOf(batch) {
  return `You check syntax circuits part by part. A circuit was written for a message by a formalizer that saw only the words. Each circuit below is the message and its numbered parts, one per line: <circuit>.<part> then the part; "#n" refers to part n of the same circuit.

For EVERY part of EVERY circuit write one line, in order:
<k>.<part> ok
<k>.<part> wrong <grade> '<the message words that are wrong>' <few words why>
Write "wrong" only when the part breaks a rule below and you can quote the words; a plausible or incomplete reading that a later step can complete is ok. Several readings pass where the rules say so. Do not compare with the circuit you would write. No other text.

RULES:
${rules}

CIRCUITS:
${batch.map((r, k) => `### ${k + 1}\nMessage: ${JSON.stringify(r.text)}\n${r.view.parts.map(p => `${k + 1}.${p.n} ${p.line}`).join('\n')}`).join('\n\n')}
`
}

async function callModel(prompt, attempts = 3, maxTokens = 3000) {
  const key = createHash('sha256').update('v1\n' + prompt).digest('hex').slice(0, 24), file = join(cacheDir, key + '.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  for (let attempt = 1; attempt <= attempts; attempt++) {
    // the first attempt at temperature 0; a retry at 0.3 (a greedy answer that ran into prose would repeat itself)
    const body = {model: 'qwen4-35b-a3b', messages: [{role: 'user', content: prompt}], temperature: attempt === 1 ? 0 : 0.3, reasoning_effort: 'none', max_tokens: maxTokens, logprobs: true, top_logprobs: 5}
    const started = Date.now()
    try {
      const res = await fetch(url, {method: 'POST', headers: localLlmHeaders(), body: JSON.stringify(body), signal: AbortSignal.timeout(1200 * 1000)})
      const e = await res.json(), c = e?.choices?.[0]
      if (c?.finish_reason === 'stop' || (maxTokens < 10 && c?.finish_reason === 'length')) {
        const out = {content: c.message.content, tokens: (c.logprobs?.content ?? []).map(t => ({t: t.token, top: (t.top_logprobs ?? []).map(x => [x.token, x.logprob])})),
          usage: e.usage, seconds: (Date.now() - started) / 1000}
        writeFileSync(file, JSON.stringify(out))
        return out
      }
      process.stderr.write(`call failed (${c?.finish_reason ?? res.status}): ${JSON.stringify(e).slice(0, 300)}\n`)
    } catch (err) { process.stderr.write(`call error: ${err.message}\n`) }
  }
  return null
}

// pWrong for each answer line: from the top log-probabilities of the token where "ok" or "wrong" stands
function readAnswer(out) {
  const lines = new Map()
  if (!out) return lines
  let text = ''
  for (const tok of out.tokens) {
    const lineStart = text.lastIndexOf('\n') + 1, before = text.slice(lineStart)
    const m = /^\s*(\d+)\.(\d+)\s*$/u.exec(before)
    if (m && /^\s*(ok|wr|w|o)/iu.test(tok.t)) {
      let pOk = 0, pWr = 0
      for (const [t, lp] of tok.top) { if (/^\s*o/iu.test(t)) pOk += Math.exp(lp); else if (/^\s*w/iu.test(t)) pWr += Math.exp(lp) }
      lines.set(`${m[1]}.${m[2]}`, {p: pOk + pWr > 0 ? pWr / (pOk + pWr) : (/^\s*w/iu.test(tok.t) ? 1 : 0)})
    }
    text += tok.t
  }
  for (const line of out.content.split('\n')) {
    const m = /^\s*(\d+)\.(\d+)\s+(ok|wrong)\b\s*(L[1-6])?\s*(.*)$/iu.exec(line)
    if (!m) continue
    const k = `${m[1]}.${m[2]}`, v = lines.get(k) ?? {p: m[3].toLowerCase() === 'wrong' ? 1 : 0}
    lines.set(k, {...v, verdict: m[3].toLowerCase(), grade: m[4], note: m[5].trim()})
  }
  return lines
}

const shuffle = (list, seed) => { let s = seed * 7919 + 1; const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; return list.map(x => [r(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]) }
const quoteOk = (text, note) => { const q = [...(note ?? '').matchAll(/'([^']+)'/gu)].map(m => m[1].toLowerCase()); const t = text.toLowerCase(); return q.length > 0 && q.some(x => t.includes(x.replace(/\s*…\s*/gu, ' ').trim()) || x.split(/\s+/u).every(w => t.includes(w))) }

export async function judge(rows, {onDone} = {}) {
  const valid = [], results = []
  for (const r of rows) { const view = renderCircuit(r.text, r.sop); if (view) valid.push({...r, view}); else results.push({id: r.id, grade: 'L3', note: 'invalid circuit (validateSyntax)', pWrong: 1, parts: [], vote}) }
  const order = vote === 1 ? valid : shuffle(valid, vote)
  const batches = []; for (let i = 0; i < order.length; i += rowsPer) batches.push(order.slice(i, i + rowsPer))
  let next = 0
  await Promise.all(Array.from({length: width}, async () => {
    while (next < batches.length) {
      const batch = batches[next++]
      let out = await callModel(promptOf(batch), 2)
      // a batch with no usable answer: each circuit is asked alone
      const alone = !out && batch.length > 1 ? await Promise.all(batch.map(r => callModel(promptOf([r]), 2))) : null
      for (const [k0, r] of batch.entries()) {
        const k = alone ? 0 : k0, ans = readAnswer(alone ? alone[k0] : out)
        if (alone) out = alone[k0]
        const parts = r.view.parts.map(p => { const a = ans.get(`${k + 1}.${p.n}`); return {label: p.label, verdict: a?.verdict ?? (a ? (a.p >= 0.5 ? 'wrong' : 'ok') : 'missing'), pWrong: a?.p ?? null, grade: a?.grade, note: a?.note} })
        const answered = parts.filter(p => p.pWrong !== null)
        const scored = answered.map(p => ({...p, s: p.verdict === 'wrong' && !quoteOk(r.text, p.note) ? p.pWrong * 0.5 : p.pWrong}))
        scored.sort((a, b) => b.s - a.s)
        let worst = scored[0], pMain = worst?.s ?? null
        // the appeal (appeal.mjs): each part at or above the threshold (at most 3) is asked again with the rules of what
        // passes; when no part is confirmed as a break, the rejection is dropped (pMain scaled by the largest P(break))
        let appeals = []
        if (appealOn && pMain !== null && pMain >= threshold) {
          const toAppeal = scored.filter(p => p.s >= threshold).slice(0, 3)
          if (appealMode === 'nonverb' && toAppeal.some(p => /^L[15]$/u.test(p.grade ?? ''))) toAppeal.length = 0
          appeals = await Promise.all(toAppeal.map(async p => { const o = await callModel(appealPrompt(r.text, r.view, p, appealRules), 2, 2); return {label: p.label, pBreak: readBreak(o), seconds: o?.seconds, usage: o?.usage} }))
          const kept = appeals.filter(a => a.pBreak === null || a.pBreak >= appealThreshold)
          if (appeals.length && !kept.length) pMain = pMain * Math.max(...appeals.map(a => a.pBreak))
          else if (kept.length) worst = scored.find(p => p.label === kept[0].label)
        }
        // the verb check: one short yes/no call per candidate word (verb-check.mjs); P(yes) at or above verbThreshold rejects
        const verbs = verbOn ? await Promise.all(verbCandidates(r.text, r.sop).map(async c => { const o = await callModel(verbPrompt(r.text, c), 2, 2); return {...c, pYes: readYes(o), seconds: o?.seconds, usage: o?.usage} })) : []
        const vTop = verbs.filter(c => c.pYes !== null).sort((a, b) => b.pYes - a.pYes)[0]
        // P(yes) is scaled so that verbThreshold falls on the rejection threshold (one scale for the hybrid band)
        const pVerb = vTop ? (vTop.pYes >= verbThreshold ? Math.max(vTop.pYes, threshold) : vTop.pYes * threshold / verbThreshold) : null
        const byVerb = pVerb !== null && pVerb > (pMain ?? 0)
        const pWrong = byVerb ? pVerb : pMain
        if (byVerb) worst = {label: 'verb check', grade: vTop.first ? 'L1' : 'L5', note: `'${vTop.word}' is a verb here, held as ${vTop.key === 'modifier' ? 'a modifier' : 'a nominal word'} (P(yes) ${vTop.pYes.toFixed(2)})`}
        const v = {id: r.id, grade: pWrong === null ? 'none' : pWrong >= threshold ? (worst.grade ?? 'L3') : 'L8', note: pWrong !== null && pWrong >= threshold ? `${worst.label}: ${worst.note ?? ''}` : '', pWrong,
          route: pWrong === null || (pWrong >= bandLo && pWrong < bandHi) ? 'deepseek' : 'local', missing: parts.length - answered.length, parts, pMain, verbs, appeals, vote, seconds: out?.seconds, usage: out?.usage}
        results.push(v); onDone?.(v)
      }
    }
  }))
  return results
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [input] = files, outFile = resolve(named.out ?? input.replace(/\.jsonl$/u, `.local-v${vote}.jsonl`))
  const rows = readFileSync(input, 'utf8').split('\n').filter(Boolean).map(JSON.parse)
  const done = new Set(existsSync(outFile) ? readFileSync(outFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).id) : [])
  const todo = rows.filter(r => !done.has(r.id)), started = Date.now()
  let n = 0
  await judge(todo, {onDone: v => { appendFileSync(outFile, JSON.stringify(v) + '\n'); if (++n % 40 === 0) process.stderr.write(`${n}/${todo.length} judged, ${(n / ((Date.now() - started) / 60000)).toFixed(1)} circuits/min\n`) }})
  process.stderr.write(`${todo.length} judged in ${((Date.now() - started) / 60000).toFixed(1)} min -> ${outFile}\n`)
}
