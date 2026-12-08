// Quality screen of goal judges reached through pworker (any upstream: the local Qwen, a command-line client of kind cli such as
// /u/opencode-<model> or /u/copilot, a pool), on the calibration items of the train-data audit of 2026-12-08. The prompts are the
// wire judge's (local-wire-judge.mjs, taken from its source at run time as devin-judge.mjs does: the rules with completeness, up
// to 6 goals of one row per call), the answers are read with its parser, and the verdicts are scored against the audit's truth
// (judge-vs-audit.mjs --dump: DeepSeek's verdict, Claude's adjudication of the goals DeepSeek rejected; M and G left out).
// An evaluation tool: verdicts go to the output folder only, never to the verdict store.
//   node tests/benchmark/semantic-goal/engine-screen.mjs items --n 100 [--from keys.json]    the calibration items (calib-<n>-keys.json)
//   node tests/benchmark/semantic-goal/engine-screen.mjs run <upstream ...> --n 20|100 [--url http://127.0.0.1:18085] [--jobs 2]
//        [--drop-after 30] [--engines-at-once 4] [--priority low] [--tag name: output <engine>@<name>.jsonl] [--stop-on-429 1: stop at the first]
//   node tests/benchmark/semantic-goal/engine-screen.mjs score [--n 100] [--agree a,b[,c]]           the table of every engine screened
// Folder: $SOP_NLU_LOCAL_DATA/semantic-goal/engine-screen (truth-dump.jsonl, calib-<n>-keys.json, <n>/<upstream>.jsonl and
// <n>/<upstream>.summary.json). The items are the first audit rows of --from (default a62c's devin subset-200-keys.json) whose goals
// all have a truth, taken whole until --n goals, so the 20 items are the first rows of the 100.
// run: one engine's calls `--jobs` at a time; an engine is dropped after --drop-after scored goals when more than 30% of its goals
// have no verdict (the answer format is not followed) or when it agrees with the truth on fewer than 50% of them (worse than chance
// on this balanced set: clearly worse than Qwen), or at once after 3 rate-limit walls (429) or 3 timeouts in a row.
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'
import {parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {httpFetch} from '../../../../external/Ploinky-Worker/lib/http-fetch.mjs' // no fixed 300 s header timeout (Node's fetch cut slow judges at 300 s)

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode, ...engines] = files
const DIR = join(LOCAL_DATA, 'semantic-goal/engine-screen'), N = Number(named.n ?? 100)
mkdirSync(DIR, {recursive: true})
const lines = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const key = g => JSON.stringify([g.context ?? '', g.input, g.sop])
const truthFile = join(DIR, 'truth-dump.jsonl')
if (!existsSync(truthFile)) throw new Error(`run: node tests/benchmark/semantic-goal/judge-vs-audit.mjs --dump ${truthFile}`)
const truth = new Map(lines(truthFile).map(g => [key(g), g]))

/** The prompt builders of local-wire-judge.mjs (its text before the line that reads the input file), as devin-judge.mjs takes them. */
async function borrow(file, marker, exports, argv) {
  const src = readFileSync(join(here, file), 'utf8'), cut = src.indexOf(marker)
  if (cut < 0) throw new Error(`${file}: the line "${marker}" was not found`)
  const body = src.slice(0, cut).replace(/from '(\.\.?\/[^']+)'/gu, (all, spec) => `from '${new URL(spec, pathToFileURL(join(here, file))).href}'`)
  const text = body + `\nexport {${exports.join(', ')}}\n`
  const libDir = join(DIR, '.lib'); mkdirSync(libDir, {recursive: true})
  const out = join(libDir, file.replace(/\.mjs$/u, '') + '-' + createHash('sha256').update(text).digest('hex').slice(0, 12) + '.mjs')
  if (!existsSync(out)) writeFileSync(out, text)
  const saved = process.argv
  process.argv = [saved[0], join(here, file), ...argv]
  try { return await import(pathToFileURL(out).href) } finally { process.argv = saved }
}

if (mode === 'items') {
  const from = named.from ?? join(LOCAL_DATA, 'semantic-goal/devin-judge/subset-200-keys.json')
  const keys = JSON.parse(readFileSync(from, 'utf8')).map(k => JSON.stringify(k))
  const rows = new Map()
  for (const k of keys) { const g = truth.get(k); if (!g) continue; const rk = JSON.stringify([g.context ?? '', g.input]); if (!rows.has(rk)) rows.set(rk, []); rows.get(rk).push(g) }
  const out = []
  for (const goals of rows.values()) {
    const scored = goals.filter(g => g.truth === 'wrong' || g.truth === 'fine')
    if (!scored.length) continue
    if (out.length + scored.length > N && out.length) continue
    out.push(...scored)
    if (out.length >= N) break
  }
  writeFileSync(join(DIR, `calib-${N}-keys.json`), JSON.stringify(out.map(g => [g.context ?? '', g.input, g.sop])) + '\n')
  console.log(`calib-${N}: ${out.length} goals in ${new Set(out.map(g => g.input)).size} rows; ${out.filter(g => g.truth === 'wrong').length} wrong, ${out.filter(g => g.truth === 'fine').length} fine`)
}

/** Scores verdict lines against the truth: {n, none, tp, fp, fn, tn, agreement, precision, recall}. */
function score(verdicts) {
  let tp = 0, fp = 0, fn = 0, tn = 0, none = 0
  for (const v of verdicts) {
    const t = truth.get(key(v))?.truth
    if (t !== 'wrong' && t !== 'fine') continue
    if (v.verdict !== 'accepted' && v.verdict !== 'rejected') { none++; continue }
    const w = v.verdict === 'rejected'
    if (t === 'wrong') w ? tp++ : fn++; else w ? fp++ : tn++
  }
  const n = tp + fp + fn + tn
  return {n, none, tp, fp, fn, tn, agreement: n ? (tp + tn) / n : null, precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null}
}

if (mode === 'run') {
  const URL_BASE = (named.url ?? 'http://127.0.0.1:18085').replace(/\/+$/u, ''), JOBS = Number(named.jobs ?? 2)
  const dropAfter = Number(named['drop-after'] ?? 30), atOnce = Number(named['engines-at-once'] ?? 4)
  const W = await borrow('local-wire-judge.mjs', 'const rows = readFileSync(resolve(inFile)', ['wirePrompt', 'readWires', 'ownIds', 'RULES_NAME', 'PER_CALL'], ['--completeness', 'on'])
  const {goalRecord} = await import('./judged-store.mjs')
  const keys = JSON.parse(readFileSync(join(DIR, `calib-${N}-keys.json`), 'utf8'))
  const byRow = new Map()
  for (const [context, input, sop] of keys) { const rk = JSON.stringify([context, input]); if (!byRow.has(rk)) byRow.set(rk, {row: {context, input}, goals: []}); byRow.get(rk).goals.push(sop) }
  const calls = []
  for (const {row, goals} of byRow.values()) {
    const todo = []
    for (const goal of goals) { let wires; try { wires = parseGoalCircuit(goal) } catch { wires = [] } const ids = W.ownIds(wires); if (ids.length) todo.push({goal, ids}) }
    for (let k = 0; k < todo.length; k += W.PER_CALL) calls.push({row, batch: todo.slice(k, k + W.PER_CALL)})
  }
  // --list n: several rows in one request, about n goals (whole rows), goals numbered across the list
  const LIST = Number(named.list ?? 0)
  if (LIST > 1) {
    const grouped = []
    for (const c of calls) { const g = grouped.at(-1); if (g && g.parts.reduce((n, p) => n + p.batch.length, 0) + c.batch.length <= LIST) g.parts.push(c); else grouped.push({parts: [c]}) }
    calls.length = 0
    for (const g of grouped) calls.push({parts: g.parts, batch: g.parts.flatMap(p => p.batch)})
  }
  console.log(`rules ${W.RULES_NAME}; ${keys.length} goals in ${calls.length} calls; ${engines.length} engines, ${atOnce} at once, ${JOBS} calls each`)
  const outDir = join(DIR, String(N)); mkdirSync(outDir, {recursive: true})
  const headers = {'content-type': 'application/json', 'x-pworker-purpose': 'test:engine-screen', 'x-pworker-priority': named.priority ?? 'low', 'x-client-name': 'engine-screen', 'x-pworker-task-kind': 'goal-judge', 'x-pworker-cache': named.cache ?? 'off'}

  // --system-split: the fixed rules part (the prompt before its SESSION block) goes as a system message, the rest as the user
  // message, so an engine that reuses sessions primes one with the rules once (pworker acp `sessions.reuse`)
  const SPLIT = '\nSESSION. Earlier messages'
  // a list prompt: the rules part once, then each row (its session, input and goals) as ITEM i, goals numbered across the list
  const listPrompt = (parts) => {
    let off = 0
    const items = parts.map((p, i) => {
      const one = W.wirePrompt(p.row, p.batch), at = one.indexOf(SPLIT)
      const body = one.slice(at + 1).replace(/^--- goal (\d+)/gmu, (m, n) => `--- goal ${off + Number(n)}`)
      off += p.batch.length
      return `=== ITEM ${i + 1}\n${body}`
    })
    const head = W.wirePrompt(parts[0].row, parts[0].batch)
    return head.slice(0, head.indexOf(SPLIT)) + `\nLIST. The request holds ${parts.length} items (ITEM 1 ... ITEM ${parts.length}), each with its own session, input and goals. Judge each goal only by its own item's session and input. Goals are numbered across the whole list (1 to ${off}); answer for every goal in that numbering.\n\n` + items.join('\n')
  }
  const messagesFor = (prompt) => {
    const i = named['system-split'] == null ? -1 : prompt.includes('\nLIST. ') ? prompt.indexOf('\nLIST. ') : prompt.indexOf(SPLIT)
    return i > 0 ? [{role: 'system', content: prompt.slice(0, i)}, {role: 'user', content: prompt.slice(i + 1)}] : [{role: 'user', content: prompt}]
  }
  async function screen(engine) {
    const file = join(outDir, engine.replace(/[^A-Za-z0-9._-]/gu, '_') + (named.tag ? '@' + named.tag.replace(/[^A-Za-z0-9._-]/gu, '_') : '') + '.jsonl')
    writeFileSync(file, '')
    const s = {engine, calls: 0, ok: 0, status: {}, timeouts: 0, rateLimits: 0, seconds: 0, usd: 0, credits: 0, inTokens: 0, outTokens: 0, toolCalls: 0, dropped: null, started: Date.now()}
    const verdicts = []
    let next = 0, wall429 = 0, timeoutsInRow = 0
    const stop = () => s.dropped != null
    async function lane() {
      while (next < calls.length && !stop()) {
        const c = calls[next++]
        const prompt = c.parts ? listPrompt(c.parts) : W.wirePrompt(c.row, c.batch)
        const t0 = Date.now()
        let status = 0, text = null, j = null, res = null
        try {
          res = await httpFetch(`${URL_BASE}/u/${engine}/v1/chat/completions`, {method: 'POST', headers: {...headers, 'x-pworker-batch-size': String(c.batch.length)}, body: JSON.stringify({model: 'qwen4-35b-a3b', messages: messagesFor(prompt), temperature: 0, reasoning_effort: 'none', max_tokens: 1200}), signal: AbortSignal.timeout(Number(named['timeout-ms'] ?? 420_000))})
          status = res.status
          j = await res.json().catch(() => null)
          if (status === 200 && j?.choices?.[0]?.finish_reason === 'stop') text = j.choices[0].message.content
        } catch (e) { status = e.name === 'TimeoutError' ? 'timeout' : 'error' }
        const secs = (Date.now() - t0) / 1000
        s.calls++; s.status[status] = (s.status[status] ?? 0) + 1; s.seconds += secs
        if (status === 429) { s.rateLimits++; if (++wall429 >= (named['stop-on-429'] != null ? 1 : 3)) s.dropped = `rate limit or quota: ${String(j?.error?.message ?? '').slice(0, 160)}` } else wall429 = 0
        if (status === 504 || status === 'timeout') { s.timeouts++; if (++timeoutsInRow >= 3) s.dropped = '3 timeouts in a row' } else timeoutsInRow = 0
        if (text != null) s.ok++
        const u = j?.usage
        if (u) { s.inTokens += u.prompt_tokens ?? 0; s.cachedTokens = (s.cachedTokens ?? 0) + (u.prompt_tokens_details?.cached_tokens ?? 0); s.outTokens += u.completion_tokens ?? 0; s.usd += u.cost ?? 0 }
        const cr = Number(res?.headers?.get('x-credit-cost')); if (cr > 0) s.credits += cr
        s.toolCalls += Number(res?.headers?.get('x-pworker-cli-tool-calls') ?? 0) || 0
        const rowOf = (k) => { if (!c.parts) return c.row; let n = k; for (const p of c.parts) { if (n < p.batch.length) return p.row; n -= p.batch.length } return c.parts.at(-1).row }
        const lines = W.readWires(text, c.batch).map((v, k) => {
          const rec = goalRecord({context: rowOf(k).context, input: rowOf(k).input, goal: c.batch[k].goal, ...v}, {rules: W.RULES_NAME, date: new Date().toISOString(), run: 'engine-screen', source: 'engine-screen', judge: engine})
          return {context: rec.context, input: rec.input, sop: rec.sop, verdict: text == null ? null : rec.verdict, status, seconds: secs, engine, member: res?.headers?.get('x-pworker-pool-member') ?? null,
            ...(k === 0 ? {answer: text == null ? (j?.error?.message ?? null) : text.slice(0, 3000)} : {})}
        })
        verdicts.push(...lines)
        appendFileSync(file, lines.map(l => JSON.stringify(l)).join('\n') + '\n')
        const sc = score(verdicts)
        if (!stop() && sc.n + sc.none >= dropAfter && N > dropAfter) {
          if (s.calls - s.ok >= 3 && (s.calls - s.ok) / s.calls > 0.5) s.dropped = `provider errors: ${s.calls - s.ok} of ${s.calls} calls failed (${JSON.stringify(s.status)})`
          else if (sc.none / (sc.n + sc.none) > 0.3) s.dropped = `answer format: ${sc.none} of ${sc.n + sc.none} goals without a verdict`
          else if (sc.agreement < 0.5) s.dropped = `agreement ${Math.round(sc.agreement * 100)}% after ${sc.n} goals`
        }
      }
    }
    await Promise.all(Array.from({length: JOBS}, lane))
    s.wall = (Date.now() - s.started) / 1000
    Object.assign(s, {score: score(verdicts), jobs: JOBS, goals: verdicts.length})
    writeFileSync(file.replace(/\.jsonl$/u, '.summary.json'), JSON.stringify(s, null, 1) + '\n')
    const sc = s.score
    console.log(`${engine}: ${sc.n} scored, ${sc.none} without verdict, agreement ${pct(sc.agreement)}, P ${pct(sc.precision)} R ${pct(sc.recall)}; ${s.calls} calls ${JSON.stringify(s.status)}; ${(s.seconds / Math.max(1, s.calls)).toFixed(1)} s a call; wall ${s.wall.toFixed(0)} s${s.dropped ? '; DROPPED: ' + s.dropped : ''}`)
  }
  let k = 0
  await Promise.all(Array.from({length: Math.min(atOnce, engines.length)}, async () => { while (k < engines.length) await screen(engines[k++]) }))
}
if (mode === 'canaries') {
  // known-answer requests for pworker pools (lib/pool.mjs canaries.file): single-goal wire-judge prompts of truth-set goals that are
  // NOT among the calibration items (the screen and the canaries stay apart); expect: a goal judged wrong must get a "wrong" line,
  // a fine goal none. --count n (default 60, half wrong, half fine) --out file (default <folder>/canaries-goal-judge.jsonl).
  const W = await borrow('local-wire-judge.mjs', 'const rows = readFileSync(resolve(inFile)', ['wirePrompt', 'readWires', 'ownIds', 'RULES_NAME', 'PER_CALL'], ['--completeness', 'on'])
  const calib = new Set(JSON.parse(readFileSync(join(DIR, 'calib-100-keys.json'), 'utf8')).map(k => JSON.stringify(k)))
  const count = Number(named.count ?? 60), out = named.out ?? join(DIR, 'canaries-goal-judge.jsonl'), picked = {wrong: [], fine: []}
  for (const g of truth.values()) {
    if (calib.has(key(g)) || (g.truth !== 'wrong' && g.truth !== 'fine') || picked[g.truth].length >= count / 2) continue
    let wires; try { wires = parseGoalCircuit(g.sop) } catch { continue }
    const ids = W.ownIds(wires); if (!ids.length) continue
    const prompt = W.wirePrompt({context: g.context, input: g.input}, [{goal: g.sop, ids}])
    if (prompt.length > 30000) continue
    picked[g.truth].push({kind: 'goal-judge', id: g.id ?? null, truth: g.truth, messages: [{role: 'user', content: prompt}],
      expect: g.truth === 'wrong' ? {match: '(?im)^\\W*(?:1\\W+)?\\S+\\s.*\\bwrong\\b'} : {noMatch: '(?i)\\bwrong\\b'}})
  }
  const all = [...picked.wrong, ...picked.fine]
  writeFileSync(out, all.map(x => JSON.stringify(x)).join('\n') + '\n')
  console.log(`${all.length} canaries (${picked.wrong.length} wrong, ${picked.fine.length} fine) -> ${out}; rules ${W.RULES_NAME}`)
}
function pct(x) { return x == null ? '-' : Math.round(x * 100) + '%' }

if (mode === 'score') {
  // every screened engine of --n, plus DeepSeek (the audit's verdicts) and optional agreement combinations of engines (--agree a,b[,c])
  const {readdirSync} = await import('node:fs')
  const outDir = join(DIR, String(N))
  const keys = JSON.parse(readFileSync(join(DIR, `calib-${N}-keys.json`), 'utf8')).map(k => JSON.stringify(k))
  const rowsOf = {}
  rowsOf['DeepSeek v4.1 flash (audit)'] = {verdicts: keys.map(k => ({...truth.get(k), verdict: truth.get(k).ds}))}
  for (const f of readdirSync(outDir).filter(f => f.endsWith('.jsonl'))) {
    const v = lines(join(outDir, f)); const sum = existsSync(join(outDir, f.replace(/\.jsonl$/u, '.summary.json'))) ? JSON.parse(readFileSync(join(outDir, f.replace(/\.jsonl$/u, '.summary.json')), 'utf8')) : null
    rowsOf[f.replace(/\.jsonl$/u, '')] = {verdicts: v, sum}
  }
  for (const combo of (named.agree ?? '').split(';').filter(Boolean)) {
    const names = combo.split(','), maps = names.map(n => new Map((rowsOf[n]?.verdicts ?? []).map(v => [key(v), v.verdict])))
    const verdicts = keys.map(k => { const vs = maps.map(m => m.get(k)).filter(x => x === 'accepted' || x === 'rejected'); const r = vs.filter(x => x === 'rejected').length, a = vs.filter(x => x === 'accepted').length
      const need = names.length === 2 ? 2 : 2; const verdict = r >= need ? 'rejected' : a >= need ? 'accepted' : null; const [context, input, sop] = JSON.parse(k); return {context, input, sop, verdict} })
    rowsOf[`agree(${names.join('+')})`] = {verdicts}
  }
  console.log(`| Engine | Scored | No verdict | Agreement | Precision "wrong" | Recall "wrong" | s a call | goals a minute | calls: status | dropped |`)
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const [name, {verdicts, sum}] of Object.entries(rowsOf)) {
    const sc = score(verdicts.filter(v => keys.includes(key(v))))
    const perCall = sum ? (sum.seconds / Math.max(1, sum.calls)).toFixed(1) : '-'
    const perMin = sum ? (sum.goals / (sum.wall / 60)).toFixed(1) : '-'
    console.log(`| ${name} | ${sc.n} | ${sc.none} | ${pct(sc.agreement)} | ${pct(sc.precision)} | ${pct(sc.recall)} | ${perCall} | ${perMin} | ${sum ? JSON.stringify(sum.status) : '-'} | ${sum?.dropped ?? ''} |`)
  }
}
