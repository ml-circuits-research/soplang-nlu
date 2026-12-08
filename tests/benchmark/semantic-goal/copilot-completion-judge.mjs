// Goal judge through GitHub Copilot's CODE-COMPLETION service (the inline "ghost text" suggestions of an editor), driven through the
// official client @github/copilot-language-server (installed outside the repo, in <workspace>/local-llm/copilot-language-server;
// COPILOT_LS overrides the path of dist/language-server.js). The server holds the GitHub login itself (device-flow sign-in): this
// script never reads, prints or sends a token, it only speaks the language-server protocol over stdio. Completions do not use
// premium requests. A prototype that can later become a pworker adapter.
// The judge is framed as a document to complete: the instructions as comments, a few solved examples (truth-dump items that are
// NOT calibration items), then the item and an open line "verdict: " that the model completes with "ok" or "wrong <cause> <why>".
// One verdict per goal (the goal as a whole, as the truth is given), scored like engine-screen.mjs.
//   node tests/benchmark/semantic-goal/copilot-completion-judge.mjs status                 the server's sign-in state
//   node tests/benchmark/semantic-goal/copilot-completion-judge.mjs signin                 device-flow sign-in (prints the code to enter)
//   node tests/benchmark/semantic-goal/copilot-completion-judge.mjs run --n 20|100 [--jobs 1|3|4] [--shots 6] [--tag name]
//        [--pace-ms 0] [--stop-on-429 1]   output $SOP_NLU_LOCAL_DATA/semantic-goal/copilot-completion/<n>/copilot-completion@j<jobs>[-tag].jsonl
//        and .summary.json; one language-server process per lane (parallel threads), each its own document.
import {spawn} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {LOCAL_DATA, WORKSPACE} from '../../../lib/local-paths.mjs'
import {messagesOf} from '../../../lib/goal-session.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode] = files
const SERVER = process.env.COPILOT_LS || join(WORKSPACE, 'local-llm/copilot-language-server/node_modules/@github/copilot-language-server/dist/language-server.js')
const SCREEN = join(LOCAL_DATA, 'semantic-goal/engine-screen'), DIR = join(LOCAL_DATA, 'semantic-goal/copilot-completion')
mkdirSync(DIR, {recursive: true})

/** A minimal language-server client: JSON-RPC over stdio with Content-Length framing. */
export class LspClient {
  constructor(log = () => {}) {
    this.log = log; this.id = 0; this.pending = new Map(); this.buf = Buffer.alloc(0); this.status = null; this.notes = []
    this.proc = spawn(process.execPath, [SERVER, '--stdio'], {stdio: ['pipe', 'pipe', 'pipe']})
    this.proc.stdout.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.drain() })
    this.proc.stderr.on('data', d => this.log('stderr: ' + String(d).trim().slice(0, 300)))
    this.proc.on('exit', c => { for (const p of this.pending.values()) p.reject(new Error('server exited ' + c)); this.pending.clear() })
  }
  drain() {
    for (;;) {
      const sep = this.buf.indexOf('\r\n\r\n'); if (sep < 0) return
      const len = Number(/Content-Length: *(\d+)/iu.exec(this.buf.slice(0, sep).toString())?.[1])
      if (this.buf.length < sep + 4 + len) return
      const msg = JSON.parse(this.buf.slice(sep + 4, sep + 4 + len).toString()); this.buf = this.buf.slice(sep + 4 + len)
      if (msg.id != null && (msg.result !== undefined || msg.error) && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id); this.pending.delete(msg.id); msg.error ? p.reject(Object.assign(new Error(msg.error.message), {code: msg.error.code, data: msg.error.data})) : p.resolve(msg.result)
      } else if (msg.method && msg.id != null) {
        // requests of the server to the editor: configuration, progress, message boxes, showDocument
        const result = msg.method === 'workspace/configuration' ? (msg.params?.items ?? []).map(() => null) : null
        this.send({jsonrpc: '2.0', id: msg.id, result})
        if (msg.method === 'window/showMessageRequest' || msg.method === 'window/showDocument') this.log(`${msg.method}: ${JSON.stringify(msg.params).slice(0, 300)}`)
      } else if (msg.method) {
        if (msg.method === 'didChangeStatus') this.status = msg.params
        if (msg.method === 'window/showMessage' || msg.method === 'window/logMessage' && msg.params?.type <= 2) { this.notes.push(msg.params.message); this.log(`${msg.method}: ${String(msg.params.message).slice(0, 300)}`) }
      }
    }
  }
  send(m) { const s = JSON.stringify(m); this.proc.stdin.write(`Content-Length: ${Buffer.byteLength(s)}\r\n\r\n${s}`) }
  request(method, params, timeoutMs = 60_000) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(Object.assign(new Error('timeout ' + method), {code: 'timeout'})) }, timeoutMs)
      this.pending.set(id, {resolve: v => { clearTimeout(t); resolve(v) }, reject: e => { clearTimeout(t); reject(e) }})
      this.send({jsonrpc: '2.0', id, method, params})
    })
  }
  notify(method, params) { this.send({jsonrpc: '2.0', method, params}) }
  async start(folder) {
    mkdirSync(folder, {recursive: true})
    await this.request('initialize', {processId: process.pid, workspaceFolders: [{uri: pathToFileURL(folder).href, name: 'judge'}], capabilities: {workspace: {workspaceFolders: true}},
      initializationOptions: {editorInfo: {name: 'soplang-nlu-judge', version: '0.1'}, editorPluginInfo: {name: 'copilot-completion-judge', version: '0.1'}}})
    this.notify('initialized', {})
    this.notify('workspace/didChangeConfiguration', {settings: {}})
  }
  stop() { try { this.proc.kill('SIGTERM') } catch {} }
}

/** Waits for the server's first status notification (or 15 s). */
async function settled(c) { for (let k = 0; k < 150 && !c.status; k++) await new Promise(r => setTimeout(r, 100)); return c.status }

if (mode === 'status' || mode === 'signin') {
  const c = new LspClient(m => console.log(m))
  await c.start(join(DIR, 'ws'))
  const st = await settled(c)
  console.log('status:', JSON.stringify(st))
  try { const r = await c.request('checkStatus', {}); console.log('checkStatus:', JSON.stringify({status: r?.status, kind: r?.kind})) } catch (e) { console.log('checkStatus failed:', e.message) }
  if (mode === 'signin') {
    const r = await c.request('signIn', {})
    console.log('signIn:', JSON.stringify({userCode: r?.userCode, verificationUri: r?.verificationUri, status: r?.status, command: r?.command?.command}))
    if (r?.command) { console.log('waiting for the device flow (enter the code at https://github.com/login/device) ...'); try { await c.request('workspace/executeCommand', r.command, 900_000) } catch (e) { console.log('finish:', e.message) } }
    const r2 = await c.request('checkStatus', {}); console.log('checkStatus:', JSON.stringify({status: r2?.status}))
  }
  c.stop(); process.exit(0)
}

// ---- the judge as a document to complete ----
const lines = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const key = g => JSON.stringify([g.context ?? '', g.input, g.sop])
const clip = (t, n) => t.length > n ? t.slice(0, n * 0.6) + ' [...] ' + t.slice(-n * 0.4) : t
const py = t => '"""' + String(t).replace(/\\/gu, '\\\\').replace(/"""/gu, '\\"\\"\\"').replace(/"$/u, '\\"') + '"""'
const CAUSES = 'type, role, reference, missing, invented, form, link, merged, split, none'
const sessionText = context => { const ms = messagesOf(context ?? ''); return ms.length ? ms.map((m, k) => `[${k + 1} ${m.role === 'request' ? 'user' : m.role}] ${clip(m.text, 700)}`).join('\n') : '' }
const shortSop = sop => sop.replace(/text=("(?:[^"\\]|\\.)*")/gu, (all, raw) => { let t; try { t = JSON.parse(raw) } catch { return all } return t.length < 120 ? all : `text=«${t.slice(0, 50).replace(/\n/gu, ' ')}…${t.slice(-40).replace(/\n/gu, ' ')}» (${t.length} characters)` })
const caseText = (g, verdict) => `    Case(\n        context=${py(sessionText(g.context))},\n        input=${py(clip(g.input, 1500))},\n        goal=${py(shortSop(g.sop))},\n        verdict="${verdict ?? ''}`

/** The head of every document: the rules as comments, the Case type. --rules short: a digest only (the full rules may be cut by the client's prompt budget). */
async function header() {
  const {judgeRules} = await import('./judge-rules.mjs')
  const rules = named.rules === 'short' ? '' : judgeRules(undefined, {complete: true}).text
  return `# Semantic-goal judge: labelled cases (gold verdicts written by careful human reviewers).
# Each Case gives the chat session before (context), the user's new message (input) and ONE goal circuit written for it.
# A goal circuit states one goal of the user: "@id semantic-goal.<type> concept=<content word> <role>=<value or $id> ...".
# verdict = "ok" when the circuit is a plausible reading of what the user meant under the RULES below (a reasonable reading is
# acceptable even if one would write it differently); else "wrong <cause>: <at most 12 words why>", cause one of:
# ${CAUSES}  (type: wrong wire type; role: wrong role key or value; reference: a $id or pronoun bound to the wrong thing;
# missing: a stated part or a required role is left out; invented: holds something the text does not say; form: breaks the
# form; link: wrong given/depends; merged/split: several goals in one, or a piece of one goal; none: the input states no such goal).
${rules ? rules.split('\n').map(l => '# ' + l).join('\n') + '\n' : ''}
from dataclasses import dataclass

@dataclass
class Case:
    context: str
    input: str
    goal: str
    verdict: str

CASES = [
`
}

/** Solved examples: truth items that are not calibration items, short, half wrong (with the reviewer's reason), half fine. */
function shots(truth, calib, n) {
  const pool = truth.filter(g => !calib.has(key(g)) && (g.truth === 'wrong' || g.truth === 'fine') && g.input.length < 500 && g.sop.length < 700 && (g.context ?? '').length < 800)
  const wrong = [], fine = [], kinds = new Set()
  for (const g of pool) {
    if (g.truth === 'wrong' && wrong.length < n / 2 && !kinds.has(g.kind) && (g.why || g.dsNote)) { kinds.add(g.kind); wrong.push(g) }
    if (g.truth === 'fine' && fine.length < n / 2 && !fine.some(f => f.input === g.input)) fine.push(g)
  }
  const reason = g => `wrong ${['role', 'missing', 'type', 'reference', 'form', 'invented', 'link', 'split'].includes(g.kind) ? g.kind : 'role'}: ${(g.why || g.dsNote).replace(/\s+/gu, ' ').replace(/"/gu, "'").slice(0, 90)}`
  const out = []; for (let k = 0; k < Math.max(wrong.length, fine.length); k++) { if (fine[k]) out.push(caseText(fine[k], 'ok') + '",\n    ),'); if (wrong[k]) out.push(caseText(wrong[k], reason(wrong[k])) + '",\n    ),') }
  return out.join('\n')
}

function readVerdict(insert) {
  const t = String(insert ?? '').replace(/^[\s\S]*?verdict="/u, '').trim()
  const m = /^(ok|wrong)\b\s*([^"\n]*)/iu.exec(t)
  return m ? {verdict: m[1].toLowerCase() === 'ok' ? 'accepted' : 'rejected', why: m[2].replace(/^[:\s]+/u, '').trim() || null} : {verdict: null, why: null}
}

function score(verdicts, truthOf) {
  let tp = 0, fp = 0, fn = 0, tn = 0, none = 0
  for (const v of verdicts) {
    const t = truthOf.get(key(v))?.truth
    if (t !== 'wrong' && t !== 'fine') continue
    if (v.verdict !== 'accepted' && v.verdict !== 'rejected') { none++; continue }
    const w = v.verdict === 'rejected'
    if (t === 'wrong') w ? tp++ : fn++; else w ? fp++ : tn++
  }
  const n = tp + fp + fn + tn
  return {n, none, tp, fp, fn, tn, agreement: n ? (tp + tn) / n : null, precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null}
}
const pct = x => x == null ? '-' : Math.round(x * 100) + '%'

if (mode === 'run') {
  const N = Number(named.n ?? 20), JOBS = Number(named.jobs ?? 1), PACE = Number(named['pace-ms'] ?? 0), SHOTS = Number(named.shots ?? 6)
  const truthAll = lines(join(SCREEN, 'truth-dump.jsonl')), truthOf = new Map(truthAll.map(g => [key(g), g]))
  const calib = new Set(JSON.parse(readFileSync(join(SCREEN, 'calib-100-keys.json'), 'utf8')).map(k => JSON.stringify(k)))
  const items = JSON.parse(readFileSync(join(SCREEN, `calib-${N}-keys.json`), 'utf8')).map(([context, input, sop]) => ({context, input, sop}))
  const head = await header() + shots(truthAll, calib, SHOTS) + '\n'
  const outDir = join(DIR, String(N)); mkdirSync(outDir, {recursive: true})
  const file = join(outDir, `copilot-completion@j${JOBS}${named.tag ? '-' + named.tag : ''}.jsonl`); writeFileSync(file, '')
  writeFileSync(file.replace(/\.jsonl$/u, '.example-doc.py'), head + caseText(items[0]))
  console.log(`${items.length} goals, ${JOBS} lanes, document head ${head.length} characters, ${SHOTS} shots`)
  const s = {calls: 0, ok: 0, empty: 0, errors: {}, seconds: 0, started: Date.now(), stopped: null, statuses: []}
  const verdicts = []
  let next = 0
  async function lane(k) {
    const c = new LspClient(m => process.stderr.write(`[lane ${k}] ${m}\n`)), ws = join(DIR, 'ws')
    await c.start(ws)
    await settled(c)
    try { const st = await c.request('checkStatus', {}); if (st?.status !== 'OK' && st?.status !== 'MaybeOk') { s.stopped = `not signed in (${st?.status})`; c.stop(); return } } catch (e) { s.stopped = 'checkStatus: ' + e.message; c.stop(); return }
    while (next < items.length && !s.stopped) {
      const i = next++, g = items[i], text = head + caseText(g)
      const uri = pathToFileURL(join(ws, `case-${k}-${i}.py`)).href, lastLine = text.split('\n').length - 1
      c.notify('textDocument/didOpen', {textDocument: {uri, languageId: 'python', version: 1, text}})
      c.notify('textDocument/didFocus', {textDocument: {uri}})
      const t0 = Date.now()
      let res = null, err = null
      try { res = await c.request('textDocument/inlineCompletion', {textDocument: {uri, version: 1}, position: {line: lastLine, character: text.split('\n')[lastLine].length}, context: {triggerKind: 1}, formattingOptions: {tabSize: 4, insertSpaces: true}}, 60_000) } catch (e) { err = e }
      const secs = (Date.now() - t0) / 1000
      c.notify('textDocument/didClose', {textDocument: {uri}})
      s.calls++; s.seconds += secs
      const insert = res?.items?.[0]?.insertText ?? null
      if (err) { const code = String(err.code ?? err.message); s.errors[code] = (s.errors[code] ?? 0) + 1; if (/429|rate|quota|limit/iu.test(err.message + JSON.stringify(err.data ?? ''))) s.stopped = '429/limit: ' + err.message.slice(0, 160) }
      else if (insert == null) s.empty++; else s.ok++
      if (c.status && c.status.kind !== 'Normal') { s.statuses.push(c.status); if (/limit|quota|429|rate/iu.test(c.status.message ?? '')) s.stopped = 'status: ' + c.status.message }
      const v = readVerdict(insert)
      const rec = {context: g.context, input: g.input, sop: g.sop, truth: truthOf.get(key(g))?.truth ?? null, verdict: v.verdict, why: v.why, insert: insert?.slice(0, 400) ?? null, error: err ? err.message : null, seconds: secs, lane: k}
      verdicts.push(rec); appendFileSync(file, JSON.stringify(rec) + '\n')
      if (PACE) await new Promise(r => setTimeout(r, PACE))
    }
    c.stop()
  }
  await Promise.all(Array.from({length: JOBS}, (_, k) => lane(k)))
  s.wall = (Date.now() - s.started) / 1000
  const sc = score(verdicts, truthOf)
  Object.assign(s, {score: sc, jobs: JOBS, goals: verdicts.length, shots: SHOTS, rules: named.rules ?? 'full', headChars: head.length})
  writeFileSync(file.replace(/\.jsonl$/u, '.summary.json'), JSON.stringify(s, null, 1) + '\n')
  console.log(`copilot completion j${JOBS}: ${sc.n} scored, ${sc.none} without verdict, agreement ${pct(sc.agreement)}, P ${pct(sc.precision)} R ${pct(sc.recall)}; ${s.calls} calls (${s.ok} ok, ${s.empty} empty, errors ${JSON.stringify(s.errors)}); ${(s.seconds / Math.max(1, s.calls)).toFixed(2)} s a call; wall ${s.wall.toFixed(0)} s${s.stopped ? '; STOPPED: ' + s.stopped : ''}`)
  process.exit(0)
}
