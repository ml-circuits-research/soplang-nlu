// Which engine answered a model request of the pworker workflows (train-flow.mjs, train-ask.mjs). The Pworker library
// delivers only answer text to the host operations: a batched phase (compact lines, calibration) splits one model answer
// into one line per request. So the client is wrapped: the transport copies the response header x-pworker-upstream into
// the JSON body (field x_pworker_upstream, read back from the chat result's `body`), and the chat wrapper notes every call
// with its engine: by request (each input of a batched call's JSON list of {id, input}; the prompt of a single call) and
// by answer (the whole text, each line, each line without its request id, and their JSON forms). A host operation asks
// `of(answer, item)`, item = the request text it sent: the request is looked up first (the newest call that held it), then
// the answer; neither found (a rare reformatting by the library), the engine when every call so far came from one engine,
// else the latest; nothing noted yet (a fake or replay client, a direct llama server) is qwen.
import {QWEN, UPSTREAM_HEADER, mergeEngines} from '../../llm-engine.mjs'

export const BODY_FIELD = 'x_pworker_upstream'
const clean = t => String(t ?? '').replace(/<think>[\s\S]*?<\/think>/gu, '').replace(/<think>[\s\S]*$/gu, '').replace(/```(?:json)?/gu, '').trim()
const forms = t => {
  const s = clean(t), out = [s]
  try { out.push(JSON.stringify(JSON.parse(s))) } catch {}
  return out.filter(Boolean)
}

export function engineTracker({limit = 20000, singles = 300} = {}) {
  const byKey = new Map(), byRequest = new Map(), engines = new Set(), prompts = []
  let last = null
  const put = (k, engine) => { if (byKey.has(k)) byKey.delete(k); byKey.set(k, engine); if (byKey.size > limit) byKey.delete(byKey.keys().next().value) }
  return {
    /** Model calls by "<model or tier> <engine>" ("<model> failed" for a call without an answer). */
    calls: {},
    /** Notes one model call: its answer (text), the engine that wrote it, and its prompt. */
    note(text, engine, prompt = null) {
      const e = mergeEngines(engine ?? QWEN)
      engines.add(e); last = e
      if (prompt != null) {
        const line = String(prompt).split('\n').find(l => l.startsWith('[{"id":'))
        let list = null
        if (line) try { list = JSON.parse(line) } catch {}
        if (Array.isArray(list)) for (const x of list) { const k = String(x?.input ?? ''); if (byRequest.has(k)) byRequest.delete(k); byRequest.set(k, e); if (byRequest.size > limit) byRequest.delete(byRequest.keys().next().value) }
        else { prompts.push({prompt: String(prompt), engine: e}); if (prompts.length > singles) prompts.shift() }
      }
      for (const f of forms(text)) put(f, e)
      for (const raw of clean(text).split('\n')) {
        const line = raw.trim().replace(/^[-*]\s+/u, '')
        if (!line) continue
        for (const f of forms(line)) put(f, e)
        const m = /^\[?([^\s\]:]+)\]?[:.)]?\s+(.+)$/u.exec(line)   // a compact line: "<request id> <answer>"
        if (m) for (const f of forms(m[2])) put(f, e)
      }
    },
    /** The engine of an answer a host operation received (a string or the parsed JSON value); item: the request text sent. */
    of(answer, item = null) {
      if (item) {
        const k = String(item)
        if (byRequest.has(k)) return byRequest.get(k)
        for (let i = prompts.length - 1; i >= 0; i--) if (prompts[i].prompt.includes(k)) return prompts[i].engine
      }
      const s = typeof answer === 'string' ? answer : JSON.stringify(answer)
      for (const f of forms(s)) if (byKey.has(f)) return byKey.get(f)
      for (const raw of clean(s).split('\n').map(l => l.trim()).filter(Boolean).reverse()) for (const f of forms(raw)) if (byKey.has(f)) return byKey.get(f)
      if (engines.size === 1) return [...engines][0]
      return last ?? QWEN
    },
    engines,
  }
}

/** A transport (fetch) that copies x-pworker-upstream into the JSON body of the answer; other answers pass unchanged. */
export function upstreamInBody(fetchFn) {
  return async (url, init) => {
    const res = await fetchFn(url, init)
    const up = res.headers?.get?.(UPSTREAM_HEADER)
    if (!up || !/json/iu.test(res.headers.get('content-type') ?? '')) return res
    const text = await res.text()
    let j; try { j = JSON.parse(text) } catch { j = null }
    const headers = new Headers(res.headers); headers.delete('content-length'); headers.delete('content-encoding')
    const body = j && typeof j === 'object' && !Array.isArray(j) ? JSON.stringify({...j, [BODY_FIELD]: up}) : text
    return new Response(body, {status: res.status, statusText: res.statusText, headers})
  }
}

/** Wraps a Pworker client (chat, json, with): every answer is noted in `tracker` with its engine; the result gets `engine`. */
export function trackingClient(c, tracker) {
  const engineOf = r => mergeEngines(r?.body?.[BODY_FIELD] ?? QWEN)
  const promptOf = o => o?.prompt ?? (o?.messages ?? []).map(m => m.content).join('\n')
  const count = (o, r) => { if (!tracker.calls) return; const k = `${o?.model ?? o?.tier ?? '?'} ${r?.ok ? engineOf(r) : 'failed'}`; tracker.calls[k] = (tracker.calls[k] ?? 0) + 1 }
  const wrap = x => ({
    ...x,
    chat: async o => { const r = await x.chat(o); count(o, r); if (r?.ok) { r.engine = engineOf(r); tracker.note(r.text ?? r.raw, r.engine, promptOf(o)) } return r },
    json: async o => { const r = await x.json(o); if (r?.ok) { r.engine = engineOf(r); tracker.note(r.text ?? r.raw, r.engine, promptOf(o)) } return r },
    with: t => wrap(x.with(t)),
  })
  return wrap(c)
}
