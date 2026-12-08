// Which engine answered an LLM call, and how the loops name it (2026-12-08: pworker routes the semantic-goal training
// purposes to cloud engines: copilot, devin-flash, devin-swe2, devin-swe21, deepseek-vibe, or the local qwen).
// Every pworker answer carries the response header `x-pworker-upstream`: the upstream that answered, a comma-separated
// list when a consensus pool used several ("copilot,devin-flash"), the fallback's name after a fallback. A direct call to
// the llama server (no pworker) has no such header: that is qwen.
// An engine is kept as a string: the distinct upstream names, sorted, joined by ','. Writer names (written_by parts) are
// `<engine>-<role>` per name joined by '+' ('qwen-write', 'devin-flash-write', 'copilot-write+devin-flash-write'), so the
// names of the rows written by the local Qwen stay exactly as before. Judge labels keep their old Qwen text for qwen and
// name the engine otherwise (engineLabel).
export const UPSTREAM_HEADER = 'x-pworker-upstream'
export const QWEN = 'qwen'
const NAME = /^[A-Za-z0-9._-]+$/u

/** The engine names of an engine string (or list), distinct and sorted; empty -> ['qwen']. */
export function enginesOf(engine) {
  const list = (Array.isArray(engine) ? engine : [engine]).flatMap(e => String(e ?? '').split(/[,+]/u)).map(s => s.trim()).filter(s => NAME.test(s))
  const out = [...new Set(list)].sort()
  return out.length ? out : [QWEN]
}
/** One engine string from several (null and undefined left out; none -> 'qwen'). */
export const mergeEngines = (...engines) => enginesOf(engines.flat().filter(e => e != null)).join(',')
/** The engine of a response: its x-pworker-upstream header (Headers, a plain object or a raw header text); none -> 'qwen'. */
export function engineOfHeaders(headers) {
  let v = null
  if (!headers) v = null
  else if (typeof headers.get === 'function') v = headers.get(UPSTREAM_HEADER)
  else if (typeof headers === 'string') v = [...headers.matchAll(/^x-pworker-upstream:\s*(.*?)\s*$/gimu)].at(-1)?.[1] ?? null
  else v = headers[UPSTREAM_HEADER] ?? Object.entries(headers).find(([k]) => k.toLowerCase() === UPSTREAM_HEADER)?.[1] ?? null
  return mergeEngines(v ?? QWEN)
}
export const isQwen = engine => mergeEngines(engine) === QWEN
/** The writer names of an engine for a role: 'qwen' + 'write' -> 'qwen-write'; 'copilot,devin-flash' -> 'copilot-write+devin-flash-write'. */
export const writerOf = (engine, role) => enginesOf(engine).map(e => `${e}-${role}`).join('+')

/** A label written for the local Qwen ("qwen4-35b-a3b (local, wire by wire)", "qwen4-35b-a3b twice, …") for the engine
 * that answered: unchanged for qwen; else the model name becomes the engine ('+' between several) and "local" or
 * "local llama.cpp" becomes "pworker": "devin-flash (pworker, wire by wire)". */
export function engineLabel(qwenLabel, engine) {
  if (isQwen(engine)) return qwenLabel
  const name = enginesOf(engine).join('+')
  const swapped = String(qwenLabel).replace(/^qwen4-35b-a3b(\s*\(local(?: llama\.cpp)?)?/u, (all, local) => local ? `${name} (pworker` : name)
  return swapped === qwenLabel ? `${name} (pworker): ${qwenLabel}` : swapped
}
/** The engine named by a label of engineLabel (or a store judge name): a label of the local Qwen -> 'qwen'; null when the
 * label names no pworker engine (DeepSeek through Vibe, Codex, Opus). */
export function engineOfLabel(label) {
  const s = String(label ?? '')
  if (/^qwen4-35b-a3b\b|^local qwen/u.test(s)) return QWEN
  const m = /^([A-Za-z0-9._-]+(?:\+[A-Za-z0-9._-]+)*) (?:\(pworker\b|twice\b)/u.exec(s)
  return m ? mergeEngines(m[1]) : null
}

/** HTTP statuses worth one or two more tries after a short wait (the proxy or an upstream is briefly unavailable). */
export const RETRY_STATUS = new Set([502, 503, 504])
const sleep = ms => new Promise(r => setTimeout(r, ms))
/** fetchFn(url, init), tried again up to `retries` times (with `waitMs` x attempt between) while the status is 502, 503
 * or 504. The body must be a string or a buffer (it is sent again). -> the last response. */
export async function fetchRetrying(fetchFn, url, init, {retries = 2, waitMs = 5000, onRetry = null} = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchFn(url, init)
    if (!RETRY_STATUS.has(res.status) || attempt >= retries) return res
    try { await res.arrayBuffer() } catch {}   // free the socket
    onRetry?.(res.status, attempt + 1)
    await sleep(waitMs * (attempt + 1))
  }
}

// ---- the model a call asks for (owner 2026-12-08): pworker serves VIRTUAL MODELS, each an engine chain that falls back
// to Qwen last; a client picks one by the `model` field of its request (the URL stays SOP_LLM_URL). One variable per role,
// so setting it to the old model name (qwen4-35b-a3b) restores the old behaviour:
//   judge         SOP_LLM_MODEL_JUDGE         default judge          goal, wire and reference judging
//   writer        SOP_LLM_MODEL_WRITER        default writer         writing, fixing, rewriting circuits; generated turns
//   writer-retry  SOP_LLM_MODEL_WRITER_RETRY  default writer-strong  the one retry after a written answer fails the
//                                                                       schema, form or completeness checks
//   fast          SOP_LLM_MODEL_FAST          default fast           short answers: yes/no pre-checks, the ask loop's questions
//   judge-strong  SOP_LLM_MODEL_JUDGE_STRONG  default judge-strong   the hard-case judge: goals still rejected after the
//                                                                       repair rounds (capped in pworker's configuration)
export const MODEL_ROLES = {
  judge: ['SOP_LLM_MODEL_JUDGE', 'judge'],
  writer: ['SOP_LLM_MODEL_WRITER', 'writer'],
  'writer-retry': ['SOP_LLM_MODEL_WRITER_RETRY', 'writer-strong'],
  fast: ['SOP_LLM_MODEL_FAST', 'fast'],
  'judge-strong': ['SOP_LLM_MODEL_JUDGE_STRONG', 'judge-strong'],
}
/** The model name of a role (judge, writer, writer-retry, fast). */
export function modelFor(role, env = process.env) {
  const r = MODEL_ROLES[role]
  if (!r) throw new Error(`unknown model role ${role}`)
  return env[r[0]] || r[1]
}
/** The role of a task kind (the x-pworker-task-kind a call sends: goal-judge, ref-judge, goal-write, precheck, ask). */
export const roleOfKind = kind => ({'goal-judge': 'judge', 'goal-judge-lines': 'judge', 'ref-judge': 'judge', 'goal-write': 'writer', 'goal-repair': 'writer', 'goal-judge-strong': 'judge-strong', precheck: 'fast', ask: 'fast'})[kind] ?? null
