// Where the local-LLM clients send their requests, and the headers that tag them for pworker (docs/tools/pworker.md).
//   SOP_LLM_URL       the base URL; first wins: SOP_LLM_URL, LOCAL_LLM_URL, http://127.0.0.1:8090 (the server of
//                     tools/local-llm.sh, unchanged default). Through pworker: http://127.0.0.1:18080/u/qwen
//   SOP_LLM_PURPOSE   x-pworker-purpose (what the work is for; its priority comes from workflows/priorities.md)
//   SOP_LLM_PRIORITY  x-pworker-priority (1-100 or background|low|normal|high|interactive; the priorities file wins)
//   SOP_LLM_JOB       x-pworker-job (a pworker job id: its pause holds these requests, its progress counts them)
//   SOP_LLM_CACHE     x-pworker-cache (use | strict | record | off: pworker's response cache)
// Without these variables the headers are not sent and nothing changes for a direct call to the server.
export function localLlmUrl(explicit = null) {
  return (explicit ?? process.env.SOP_LLM_URL ?? process.env.LOCAL_LLM_URL ?? 'http://127.0.0.1:8090').replace(/\/+$/, '')
}
export function localLlmHeaders() {
  const h = {'Content-Type': 'application/json'}
  const add = (name, v) => { if (v) h[name] = String(v) }
  add('x-pworker-purpose', process.env.SOP_LLM_PURPOSE)
  add('x-pworker-priority', process.env.SOP_LLM_PRIORITY)
  add('x-pworker-job', process.env.SOP_LLM_JOB)
  add('x-pworker-cache', process.env.SOP_LLM_CACHE)
  return h
}
