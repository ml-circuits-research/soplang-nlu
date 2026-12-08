// SWE-2 Flash (Cognition's `devin` CLI) as a judge of semantic-goal circuits: the same prompts as the wire judge
// (local-wire-judge.mjs) and the reference-label check (ds-refs-check.mjs), sent through `devin -p`, answers read with
// the same parsers. An evaluation tool: verdicts go to an output file, never to the verdict store.
//   node tests/benchmark/semantic-goal/devin-judge.mjs wires <baseline.jsonl ...> --out f.jsonl [--model swe-2-flash-medium]
//        [--batch 1] [--jobs 4] [--max-usd 1] [--limit n] [--only keys.json (a list of [context, input, sop])] [--cost f.json]
//   node tests/benchmark/semantic-goal/devin-judge.mjs refs <refs-rows.jsonl ...> --out f.jsonl [same options]
// wires: <baseline.jsonl> rows {context, input, goals: [sop]} as local-wire-judge.mjs reads them; the calls are cut as
//        there (the goals of one row, at most 6 a call), under the rules with completeness (--completeness on, as the
//        official benchmark and the train-data audit). --batch n packs whole row calls into one devin call until it
//        holds n goals: the rules are sent once, each row is a "CASE", the answer is asked as "=== CASE c" then the
//        lines of local-wire-judge.mjs. --batch 1 sends exactly the prompt of local-wire-judge.mjs (byte for byte, plus
//        one closing line that forbids tools).
//        Output line per goal: {context, input, sop, verdict, wires, goal_ok, goal_cause, model, call, batch}.
// refs:  rows {context, input, refs: [entry]} (or the per-entry lines of ds-refs-check.mjs --out, grouped back by
//        context and input in their order); one CASE per row, --batch n rows a call (1 = the prompt of ds-refs-check.mjs).
//        Output line per entry: {context, input, entry, answer, agrees, model, call, batch}.
// Both prompt builders are taken from the source of the two tools at run time (their text before the line that reads
// the input file, with relative imports made absolute, plus an export line), so a change of their rules text is
// followed without editing them. The rules name is printed and written to every output line.
// devin: `devin --model <m> --permission-mode normal --export <f> -p --prompt-file <f>`, stdin closed, run from the
// workspace (a trusted folder; devin refuses untrusted ones). Normal mode approves only read-only tools; the prompt
// says to use none, and a call whose export shows a tool call is counted (`toolCalls`). Token use comes from the export
// (final_metrics); the cost is counted at $0.10 / $0.01 cached / $0.50 per million tokens (input, cached input, output;
// SWE-2 Flash medium/high/max). Each call's devin session is deleted after it (devin rm). Answers are cached by the
// SHA-256 of model + prompt in $SOP_NLU_LOCAL_DATA/semantic-goal/devin-judge/cache (--fresh on: asked again, the cache
// overwritten; to measure speed or repeatability). No call starts once --max-usd is spent.
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, appendFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {LOCAL_DATA, WORKSPACE} from '../../../lib/local-paths.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode, ...inFiles] = files
if (!['wires', 'refs'].includes(mode) || !inFiles.length || !named.out) throw new Error('usage: devin-judge.mjs wires|refs <in.jsonl ...> --out f.jsonl [--model m] [--batch n] [--jobs n] [--max-usd x]')
const MODEL = named.model ?? 'swe-2-flash-medium', BATCH = Number(named.batch ?? 1), JOBS = Number(named.jobs ?? 4)
const maxUsd = Number(named['max-usd'] ?? 1), limit = Number(named.limit ?? Infinity)
const PRICE = /ultrafast/i.test(MODEL) ? {input: 1, cached: 0.1, output: 5} : {input: 0.10, cached: 0.01, output: 0.50}
const base = join(LOCAL_DATA, 'semantic-goal/devin-judge'), cacheDir = join(base, 'cache'), libDir = join(base, '.lib'), work = join(base, '.calls')
for (const d of [cacheDir, libDir, work]) mkdirSync(d, {recursive: true})
const spent = {calls: 0, cachedAnswers: 0, input: 0, cached: 0, output: 0, usd: 0, failed: 0, toolCalls: 0, stoppedByCap: 0, seconds: 0}

/** The prompt builders of another tool: its source up to `marker`, relative imports made absolute, `exports` exported. */
async function borrow(file, marker, exports, argv) {
  const src = readFileSync(join(here, file), 'utf8'), cut = src.indexOf(marker)
  if (cut < 0) throw new Error(`${file}: the line "${marker}" was not found; the borrowed prompt builders need updating`)
  const body = src.slice(0, cut).replace(/from '(\.\.?\/[^']+)'/gu, (all, spec) => `from '${new URL(spec, pathToFileURL(join(here, file))).href}'`)
  const text = body + `\nexport {${exports.join(', ')}}\n`
  const out = join(libDir, file.replace(/\.mjs$/u, '') + '-' + createHash('sha256').update(text).digest('hex').slice(0, 12) + '.mjs')
  if (!existsSync(out)) writeFileSync(out, text)
  const saved = process.argv
  process.argv = [saved[0], join(here, file), ...argv]
  try { return await import(pathToFileURL(out).href) } finally { process.argv = saved }
}

/** One devin call; -> {answer, usage, seconds, toolCalls} or null. */
async function askDevin(prompt) {
  const key = createHash('sha256').update(MODEL + '\n' + prompt).digest('hex').slice(0, 24), file = join(cacheDir, key + '.json')
  if (existsSync(file) && named.fresh !== 'on') { spent.cachedAnswers++; return JSON.parse(readFileSync(file, 'utf8')) }
  if (spent.usd >= maxUsd) { spent.stoppedByCap++; return null }
  const dir = join(work, key + '-' + process.pid); mkdirSync(dir, {recursive: true})
  writeFileSync(join(dir, 'prompt.txt'), prompt)
  const started = Date.now()
  const {code, out, err} = await new Promise(done => {
    const child = spawn('devin', ['--model', MODEL, '--permission-mode', 'normal', '--export', join(dir, 'export.json'), '-p', '--prompt-file', join(dir, 'prompt.txt')],
      {cwd: WORKSPACE, stdio: ['ignore', 'pipe', 'pipe']})
    let out = '', err = ''
    child.stdout.on('data', d => { out += d }); child.stderr.on('data', d => { err += d })
    const timer = setTimeout(() => child.kill('SIGTERM'), 600 * 1000)
    child.on('exit', c => { clearTimeout(timer); done({code: c, out, err}) })
  })
  const seconds = (Date.now() - started) / 1000
  let usage = null, toolCalls = 0, session = null, answer = null
  try {
    const e = JSON.parse(readFileSync(join(dir, 'export.json'), 'utf8'))
    session = e.session_id
    const m = e.final_metrics ?? {}
    usage = {input: m.total_prompt_tokens ?? 0, cached: m.total_cached_tokens ?? 0, output: m.total_completion_tokens ?? 0}
    const agent = (e.steps ?? []).filter(s => s.source === 'agent')
    toolCalls = agent.reduce((n, s) => n + (s.tool_calls?.length ?? 0), 0)
    answer = agent.at(-1)?.message ?? null
  } catch {}
  if (session) await new Promise(done => spawn('devin', ['rm', '--force', session], {cwd: WORKSPACE, stdio: 'ignore'}).on('exit', done))
  rmSync(dir, {recursive: true, force: true})
  spent.seconds += seconds
  if (usage) {
    spent.calls++; spent.input += usage.input; spent.cached += usage.cached; spent.output += usage.output
    spent.usd = +(spent.usd + ((usage.input - usage.cached) * PRICE.input + usage.cached * PRICE.cached + usage.output * PRICE.output) / 1e6).toFixed(5)
  }
  if (toolCalls) spent.toolCalls++
  // the printed text ends with "Conversation exported: <file>"; the export's last agent message is the answer
  answer = (typeof answer === 'string' && answer.trim() ? answer : out.replace(/\n?Conversation exported:.*$/su, '')).trim()
  if (code !== 0 || !answer) { spent.failed++; process.stderr.write(`devin ended with ${code}: ${(err + out).slice(-300)}\n`); return null }
  const result = {answer, usage, seconds, toolCalls, model: MODEL}
  writeFileSync(file, JSON.stringify(result))
  return result
}

async function pool(items, fn) {
  let next = 0
  await Promise.all(Array.from({length: JOBS}, async () => { while (next < items.length) { const k = next++; await fn(items[k], k) } }))
}

/** Packs units (each with .size) into groups that hold at least `batch` items where possible (whole units only). */
function pack(units, batch) {
  const groups = []
  let g = []
  for (const u of units) {
    if (g.length && g.reduce((s, x) => s + x.size, 0) + u.size > Math.max(batch, 1)) { groups.push(g); g = [] }
    g.push(u)
  }
  if (g.length) groups.push(g)
  return groups
}
const NO_TOOLS = '\nAnswer from the text above only. Do not use any tools: do not read files, search or run commands.\n'
const caseHead = c => `=== CASE ${c}`
/** The answer cut by "=== CASE c" lines: [text of case 1, …]. */
function splitCases(answer, n) {
  const parts = Array.from({length: n}, () => '')
  let cur = -1
  for (const line of answer.split('\n')) {
    const m = /^\W*=*\s*CASE\s+(\d+)\b/iu.exec(line)
    if (m) { cur = Number(m[1]) - 1; continue }
    if (cur >= 0 && cur < n) parts[cur] += line + '\n'
  }
  return parts
}
// --dry on: no call; counts the prompts and, for single-case prompts, how many are byte for byte the prompt DeepSeek was
// asked (its answer cache in $SOP_NLU_LOCAL_DATA/semantic-goal/local-judge is keyed by the SHA-256 of the prompt).
const dryCount = {prompts: 0, single: 0, sameAsDeepSeek: 0, chars: 0}
function dry(prompt, prefix, cases) {
  if (named.dry !== 'on') return false
  dryCount.prompts++; dryCount.chars += prompt.length
  if (cases === 1) {
    dryCount.single++
    const asked = prompt.slice(0, -NO_TOOLS.length)
    if (existsSync(join(LOCAL_DATA, 'semantic-goal/local-judge', createHash('sha256').update(prefix + asked).digest('hex').slice(0, 24) + '.json'))) dryCount.sameAsDeepSeek++
  }
  return true
}
process.on('exit', () => { if (named.dry === 'on') console.log('dry:', JSON.stringify(dryCount)) })
const readJsonl = f => readFileSync(resolve(f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const outFile = resolve(named.out)
const date = new Date().toISOString()

if (mode === 'wires') {
  const W = await borrow('local-wire-judge.mjs', 'const rows = readFileSync(resolve(inFile)', ['wirePrompt', 'readWires', 'ownIds', 'RULES_NAME', 'PER_CALL'], ['--completeness', 'on'])
  const {parseGoalCircuit} = await import('../../../lib/semantic-goal.mjs')
  const {goalRecord} = await import('./judged-store.mjs')
  console.log(`rules: ${W.RULES_NAME}; model ${MODEL}; batch ${BATCH} goals; ${JOBS} calls at once`)
  const only = named.only ? new Set(JSON.parse(readFileSync(resolve(named.only), 'utf8')).map(k => JSON.stringify(k))) : null // [[context, input, sop]]
  const units = []
  for (const row of inFiles.flatMap(readJsonl)) {
    const todo = []
    for (const goal of [...new Set(row.goals)]) {
      if (only && !only.has(JSON.stringify([row.context ?? '', row.input, goal]))) continue
      let wires; try { wires = parseGoalCircuit(goal) } catch { wires = [] }
      const ids = W.ownIds(wires)
      if (ids.length) todo.push({goal, ids})
    }
    for (let k = 0; k < todo.length; k += W.PER_CALL) units.push({row, batch: todo.slice(k, k + W.PER_CALL), size: todo.slice(k, k + W.PER_CALL).length})
  }
  const groups = pack(units, BATCH).slice(0, Number.isFinite(limit) ? limit : undefined)
  writeFileSync(outFile, '')
  let done = 0, goals = 0, missing = 0
  await pool(groups, async (group, call) => {
    let prompt
    if (group.length === 1) prompt = W.wirePrompt(group[0].row, group[0].batch) + NO_TOOLS
    else {
      const parts = group.map(u => W.wirePrompt(u.row, u.batch)), cut = parts[0].lastIndexOf('SESSION. Earlier messages (context):')
      prompt = parts[0].slice(0, cut) + `There are ${group.length} CASES below, each with its own session, input and goal circuits; judge each case by itself.\n\n`
        + parts.map((p, c) => `${caseHead(c + 1)} ===\n` + p.slice(p.lastIndexOf('SESSION. Earlier messages (context):'))).join('\n')
        + `\nANSWER for every case: first the line "${caseHead(1)}", then the lines of that case as described in HOW TO ANSWER (goal numbers start at 1 in each case); then "${caseHead(2)}", and so on up to case ${group.length}.` + NO_TOOLS
    }
    if (dry(prompt, 'deepseek v1\n', group.length)) return
    const r = await askDevin(prompt)
    const texts = r === null ? group.map(() => null) : group.length === 1 ? [r.answer] : splitCases(r.answer, group.length)
    const lines = []
    group.forEach((u, c) => W.readWires(texts[c], u.batch).forEach((v, k) => {
      const rec = goalRecord({context: u.row.context, input: u.row.input, goal: u.batch[k].goal, ...v}, {rules: W.RULES_NAME, date, run: 'devin-judge', source: 'devin-judge', judge: MODEL})
      if (rec.verdict === 'incomplete') missing++
      lines.push(JSON.stringify({context: rec.context, input: rec.input, sop: rec.sop, verdict: r === null ? null : rec.verdict, grade: rec.grade, note: rec.note, wires: rec.wires,
        goal_ok: rec.goal_ok, goal_cause: rec.goal_cause, model: MODEL, rules: W.RULES_NAME, call: call, batch: group.reduce((s, x) => s + x.size, 0), seconds: r?.seconds ?? null, toolCalls: r?.toolCalls ?? null}))
    }))
    goals += lines.length
    appendFileSync(outFile, lines.join('\n') + '\n')
    if (++done % 20 === 0) console.log(`${done} of ${groups.length} calls; ${JSON.stringify(spent)}`)
  })
  console.log(`wires: ${goals} goals in ${groups.length} calls; ${missing} without an answer for every wire; ${JSON.stringify(spent)}`)
}

if (mode === 'refs') {
  const R = await borrow('ds-refs-check.mjs', 'const rows = readFileSync(resolve(inFile)', ['prompt', 'readAnswer', 'agrees', 'CLASS', 'RULES'], ['in', 'run'])
  console.log(`refs rules: ${R.RULES}; model ${MODEL}; batch ${BATCH} rows; ${JOBS} calls at once`)
  // rows: either {context, input, refs} or ds-refs-check --out lines (one entry each), grouped back in order
  const rows = [], byKey = new Map()
  for (const x of inFiles.flatMap(readJsonl)) {
    if (x.refs) { if (x.refs.length) rows.push(x); continue }
    const k = JSON.stringify([x.context ?? '', x.input])
    if (!byKey.has(k)) { const row = {context: x.context, input: x.input, route: x.route ?? null, refs: []}; byKey.set(k, row); rows.push(row) }
    byKey.get(k).refs.push(x.entry)
  }
  const groups = pack(rows.map(row => ({row, size: 1})), BATCH).slice(0, Number.isFinite(limit) ? limit : undefined)
  writeFileSync(outFile, '')
  let done = 0, entries = 0, unanswered = 0
  await pool(groups, async (group, call) => {
    let prompt
    if (group.length === 1) prompt = R.prompt(group[0].row) + NO_TOOLS
    else {
      const parts = group.map(u => R.prompt(u.row)), first = parts[0].indexOf('\n\n')
      prompt = parts[0].slice(0, first) + ` There are ${group.length} CASES below, each with its own session, input and questions; answer each case by itself.\n\n`
        + parts.map((p, c) => `${caseHead(c + 1)} ===\n` + p.slice(p.indexOf('\n\n') + 2)).join('\n')
        + `\nANSWER for every case: first the line "${caseHead(1)}", then the answer lines of that case as described in it; then "${caseHead(2)}", and so on up to case ${group.length}.` + NO_TOOLS
    }
    if (dry(prompt, 'deepseek refs v1\n', group.length)) return
    const r = await askDevin(prompt)
    const texts = r === null ? group.map(() => null) : group.length === 1 ? [r.answer] : splitCases(r.answer, group.length)
    const lines = []
    group.forEach(({row}, c) => {
      const got = texts[c] === null ? row.refs.map(() => null) : R.readAnswer(texts[c], row.refs.length)
      row.refs.forEach((e, k) => {
        const a = R.agrees(e, got[k]); if (a === null) unanswered++
        lines.push(JSON.stringify({context: row.context, input: row.input, route: row.route ?? null, entry: e, answer: got[k], agrees: a, model: MODEL, call,
          batch: group.length, seconds: r?.seconds ?? null, toolCalls: r?.toolCalls ?? null}))
      })
    })
    entries += lines.length
    appendFileSync(outFile, lines.join('\n') + '\n')
    if (++done % 20 === 0) console.log(`${done} of ${groups.length} calls; ${JSON.stringify(spent)}`)
  })
  console.log(`refs: ${entries} entries in ${groups.length} calls; ${unanswered} unanswered; ${JSON.stringify(spent)}`)
}
if (named.cost) writeFileSync(resolve(named.cost), JSON.stringify({model: MODEL, batch: BATCH, jobs: JOBS, maxUsd, prices: `$${PRICE.input} / $${PRICE.cached} cached / $${PRICE.output} per million tokens`, ...spent}, null, 1) + '\n')
