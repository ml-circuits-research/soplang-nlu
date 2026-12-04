// Route 2, step 4: counts at each stage, DeepSeek token use, Codex agreement, grouped DeepSeek rejection causes, and
// the training rows (complete-rows.jsonl: rows DeepSeek calls complete AND Codex judges complete).
//   node report.mjs > report.md
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const nlu = '/home/salboaie/work/sopworlds/soplang-nlu'
const {readVerdicts, rowKey} = await import(nlu + '/tests/benchmark/semantic-goal/judge.mjs')
const lines = f => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const rulesCommit = spawnSync('git', ['log', '-1', '--format=%h', '--', 'strategies/goal-rules', 'worlds/en.goal', 'lib/goal-session.mjs', 'lib/semantic-goal.mjs'], {cwd: nlu, encoding: 'utf8'}).stdout.trim()
const drawn = lines('drawn.jsonl')
const ds = new Map(), dsGoals = []
for (const i of [0, 1, 2]) for (const v of lines(`ds-verdicts-${i}.jsonl`)) { if (v.kind === 'row') ds.set(v.input, v.verdict); else dsGoals.push(v) }
const codex = readVerdicts(...[0, 1].map(i => `codex-verdicts-${i}.jsonl`))
const stage = r => {
  const s = {drawn: 1, converted: r.goals.length && !r.error ? 1 : 0, dsJudged: 0, dsComplete: 0, codexJudged: 0, codexComplete: 0}
  const d = ds.get(r.input); if (d) { s.dsJudged = 1; s.dsComplete = d === 'complete' ? 1 : 0 }
  const c = codex.rows.get(rowKey('', r.input, r.goals)); if (s.dsComplete && c) { s.codexJudged = 1; s.codexComplete = c.verdict === 'complete' ? 1 : 0 }
  return s
}
const groups = {}, add = (g, s) => { const t = groups[g] ??= {drawn: 0, converted: 0, dsJudged: 0, dsComplete: 0, codexJudged: 0, codexComplete: 0}; for (const k in s) t[k] += s[k] }
const kept = []
for (const r of drawn) {
  const s = stage(r)
  add('all', s); add('source: ' + r.source, s); add(r.open ? 'open decisions > 0' : 'open decisions 0', s); add(r.linking ? 'undecided linking key' : 'no undecided linking key', s)
  if (s.codexComplete) kept.push({key: r.key, source: r.source, context: '', input: r.input, syntax: r.syntax, goals: r.goals, judged_by: 'codex', rules_commit: rulesCommit})
}
writeFileSync('complete-rows.jsonl', kept.map(r => JSON.stringify(r)).join('\n') + '\n')
const out = []
out.push(`Rules commit: ${rulesCommit}\n`, '| Group | Drawn | Converted | DeepSeek judged | DeepSeek complete | Codex judged | Codex complete |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
for (const [g, t] of Object.entries(groups).sort((a, b) => (a[0] === 'all' ? -1 : b[0] === 'all' ? 1 : a[0].localeCompare(b[0])))) out.push(`| ${g} | ${t.drawn} | ${t.converted} | ${t.dsJudged} | ${t.dsComplete} | ${t.codexJudged} | ${t.codexComplete} |`)
// tokens
const tok = {calls: 0, input: 0, cached: 0, output: 0, failed: 0}
for (const i of [0, 1, 2]) for (const l of lines(`ds-verdicts-${i}.jsonl.log`)) { tok.calls++; if (l.status !== 0) tok.failed++; const u = l.cost?.usage; if (u) { tok.input += u.input_tokens ?? 0; tok.cached += u.cached_input_tokens ?? 0; tok.output += u.output_tokens ?? 0 } }
const usd = (pi, po) => (tok.input * pi + tok.output * po) / 1e6
out.push('', `DeepSeek: ${tok.calls} calls (${tok.failed} failed), input ${tok.input} tokens (${tok.cached} of them cached), output ${tok.output} tokens; USD at $0.30/$1.20 per million: ${usd(0.3, 1.2).toFixed(2)}; at $0.15/$0.60: ${usd(0.15, 0.6).toFixed(2)}`)
const codexCalls = [0, 1].reduce((n, i) => n + (existsSync(`codex-verdicts-${i}.log`) ? readFileSync(`codex-verdicts-${i}.log`, 'utf8').split('\n').filter(Boolean).length : 0), 0)
out.push(`Codex: ${codexCalls} calls (log lines)`)
// Codex goal causes on DeepSeek-complete rows
const cc = {}; for (const v of codex.goals.values()) if (v.verdict !== 'accept') cc[v.cause] = (cc[v.cause] ?? 0) + 1
out.push(`Codex causes of rejected goals (rows DeepSeek called complete): ${JSON.stringify(Object.entries(cc).sort((a, b) => b[1] - a[1]))}`)
// DeepSeek rejection causes, grouped by failing check and by theme of the reason
const checks = ['C1 complete', 'C2 references', 'C3 number', 'C4 roles', 'C5 type', 'C6 grammar kept', 'C7 nothing invented'], byCheck = {}
const themes = [
  ['connective or discourse word made a value', /connective|discourse|however|nevertheless|therefore|filler/i],
  ['pronoun or reference left unresolved', /\b(they|it|he|she|them|this|that|these|those|pronoun|refer|vague|unresolved|referent)\b/i],
  ['plural without quantity=several', /plural|several/i],
  ['negation lost', /negat|polarity/i],
  ['tense or aspect wrong or missing', /tense|aspect|past|future|perfect/i],
  ['statement / request typed wrongly (info vs task vs query)', /typed|type|should be info|should be (a )?task|should be (a )?query|statement/i],
  ['modality, certainty, emphasis or attitude lost', /modal|certain|emphas|attitude|focus/i],
  ['number, quantity or unit wrong', /number|quantit|unit|percent|digit/i],
  ['possessor or "of" relation wrong', /possess/i],
  ['name or multiword expression split', /name|split|compound|phrasal|multiword|idiom/i],
  ['agent vs theme confusion', /agent|theme|subject|object/i],
  ['time, place or other role key wrong', /time|location|destination|source|topic|manner|purpose|cause|role/i],
  ['content word missing', /missing|lost|dropped|omit/i],
  ['invented content', /invent|not (in|said)|added/i],
]
const byTheme = {}, examples = {}
let rejected = 0
for (const v of dsGoals) if (v.verdict === 'reject') {
  rejected++
  ;[...v.checks].forEach((c, i) => { if (c === 'N') byCheck[checks[i]] = (byCheck[checks[i]] ?? 0) + 1 })
  for (const part of String(v.why ?? '').split(/;\s*/)) {
    const t = themes.find(([, re]) => re.test(part.replace(/^C\d:?\s*/, '')))?.[0] ?? 'other'
    byTheme[t] = (byTheme[t] ?? 0) + 1; (examples[t] ??= []).length < 3 && examples[t].push(`${v.input.slice(0, 80)} -> ${part.slice(0, 120)}`)
  }
}
out.push('', `DeepSeek rejected goals: ${rejected} of ${dsGoals.length}`, '', '| Failing check | Goals |', '| --- | ---: |', ...Object.entries(byCheck).sort((a, b) => b[1] - a[1]).map(([k, n]) => `| ${k} | ${n} |`))
out.push('', '| Reason group (first matching theme of each reason) | Reasons | Example |', '| --- | ---: | --- |', ...Object.entries(byTheme).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `| ${k} | ${n} | ${(examples[k][0] ?? '').replace(/\|/g, '/')} |`))
console.log(out.join('\n'))
