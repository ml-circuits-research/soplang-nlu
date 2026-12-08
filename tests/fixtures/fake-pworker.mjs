// A fake pworker proxy for tests of the workflows (flow/engine.mjs): every chat request is answered by
// answer({model, kind, prompt, batched}) -> {content, upstream} (content null: left out of a batched answer). A batched request (pworker's "Requests:\n[{id, input}]", format
// lines or json) is split into its items: each item is answered on its own (prompt = the instructions + the item) and
// the answers are joined in the requested format. Sets PWORKER_URL and SOP_LLM_URL to the fake. -> {seen, requests, url, close}
import {createServer} from 'node:http'

export async function fakePworker(answer) {
  const seen = [], requests = []   // seen: one entry per item answered; requests: the items of each HTTP request
  const server = createServer((req, res) => {
    let d = ''
    req.on('data', x => { d += x })
    req.on('end', () => {
      const body = JSON.parse(d), kind = req.headers['x-pworker-task-kind'] ?? null
      const msgs = body.messages.map(m => typeof m.content === 'string' ? m.content : m.content.map(p => p.text).join(''))
      // a batched request: the rule, "Requests:", the items as one JSON line, then the question (### question) if any
      const last = msgs.at(-1), cut = /\nRequests:\n(\[[^\n]*\])(\n[\s\S]*)?$/u.exec(last)
      let content, upstream = null
      const one = (prompt, batched = false) => { seen.push({model: body.model, kind, prompt, batched}); const r = answer({model: body.model, kind, prompt, batched}); upstream ??= r.upstream ?? null; return r.content }
      requests.push(cut ? JSON.parse(cut[1]).length : 1)
      if (!cut) content = one(msgs.join('\n'))
      else {
        const head = [...msgs.slice(0, -1)].join('\n'), items = JSON.parse(cut[1]), question = cut[2] ?? ''
        const answers = items.map(it => [it.id, one(head + '\n' + it.input + question, true)]).filter(([, a]) => a != null)   // null: the item left out
        content = /one line per request/u.test(last) ? answers.map(([id, a]) => `${id} ${String(a).replace(/\n/gu, ' ')}`).join('\n')
          : JSON.stringify({results: Object.fromEntries(answers)})
      }
      res.writeHead(200, {'content-type': 'application/json', ...(upstream ? {'x-pworker-upstream': upstream} : {})})
      res.end(JSON.stringify({choices: [{message: {content}, finish_reason: 'stop'}], usage: {}}))
    })
  })
  await new Promise(ok => server.listen(0, '127.0.0.1', ok))
  const url = `http://127.0.0.1:${server.address().port}`
  process.env.PWORKER_URL = url; process.env.SOP_LLM_URL = url
  return {seen, requests, url, close: () => { server.close(); server.closeAllConnections() }}
}

/** The judge's compact answer to a judge request of packs.mjs: per goal its wires `ok` (or the cause wrong(goal, wire)
 * gives), then GOAL ok; goals joined by " | ". */
export function judgeLine(prompt, wrong = () => null) {
  return [...prompt.matchAll(/^--- goal (\d+) \(wires to judge: ([^)]*)\)\n([\s\S]*?)(?=^--- goal |\n\n[A-Z]|$(?![\s\S]))/gmu)]
    .map(m => [...m[2].split(' ').map(id => `${id} ${wrong(m[3], id) ?? 'ok'}`), 'GOAL ok'].join(' ')).join(' | ')
}
