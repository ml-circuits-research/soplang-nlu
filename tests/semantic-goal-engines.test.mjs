// The engine that answered (pworker's x-pworker-upstream) carried to written_by and to the judge names, the lenient
// reader of wrapped writer answers, the retries on 502/503/504, the virtual models and task kinds of the calls. No real
// model is called: a tiny local HTTP server answers with the header, every cache and store is a scratch folder.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {spawn, spawnSync} from 'node:child_process'

const scratch = mkdtempSync(join(tmpdir(), 'sg-engines-'))
// a scratch local-data folder (the answer cache) that borrows the installed lexicon (read only)
// (computed as lib/local-paths.mjs does, without importing it: that module fixes LOCAL_DATA when first loaded)
const REAL_LOCAL = resolve(process.env.SOP_NLU_LOCAL_DATA || join(import.meta.dirname, '..', '..', 'local-data', 'soplang-nlu'))
const localData = dir => { mkdirSync(dir, {recursive: true}); symlinkSync(join(REAL_LOCAL, 'lexicon'), join(dir, 'lexicon')); return dir }
process.env.SOP_NLU_LOCAL_DATA = localData(join(scratch, 'local'))
process.env.SEMANTIC_GOAL_JUDGED = join(scratch, 'verdicts')
test.after(() => rmSync(scratch, {recursive: true, force: true}))

const {LOCAL_DATA} = await import('../lib/local-paths.mjs')
assert.equal(LOCAL_DATA, join(scratch, 'local'), 'the caches of this test are in its scratch folder')
const E = await import('./benchmark/llm-engine.mjs')
const {readGoalLines} = await import('./benchmark/semantic-goal/goal-lines.mjs')
const {routeOf} = await import('../lib/train-filter.mjs')
const {checkWrittenBy, storedWriterColumns} = await import('./benchmark/semantic-goal/train-by-judging.mjs')
const {engineTracker, upstreamInBody, trackingClient, BODY_FIELD} = await import('./benchmark/semantic-goal/flow/engine-tracker.mjs')

/** A child process run without blocking this process (the test's server answers it): {status, stdout, stderr}. */
const runAsync = (argv, opts) => new Promise(ok => {
  const c = spawn(process.execPath, argv, {...opts, stdio: ['ignore', 'pipe', 'pipe']})
  let stdout = '', stderr = ''
  c.stdout.on('data', d => { stdout += d }); c.stderr.on('data', d => { stderr += d })
  c.on('exit', status => ok({status, stdout, stderr}))
})
/** A local server: each request is answered by reply(body, n) -> {status, upstream, content}; requests are kept. */
async function server(reply) {
  const seen = []
  const s = createServer((req, res) => {
    let data = ''
    req.on('data', d => { data += d })
    req.on('end', () => {
      const body = JSON.parse(data || '{}'), n = seen.push({headers: req.headers, body})
      const r = reply(body, n)
      const headers = {'content-type': 'application/json', ...(r.upstream ? {'x-pworker-upstream': r.upstream} : {}), ...(r.headers ?? {})}
      res.writeHead(r.status ?? 200, headers)
      res.end(JSON.stringify(r.status && r.status !== 200 ? {error: {message: 'busy'}} : {choices: [{message: {content: r.content}, finish_reason: 'stop'}], usage: {}}))
    })
  })
  await new Promise(ok => s.listen(0, '127.0.0.1', ok))
  return {url: `http://127.0.0.1:${s.address().port}`, seen, close: () => new Promise(ok => { s.close(ok); s.closeAllConnections() })}
}

test('engine names: header, merge, writer names, labels', () => {
  assert.equal(E.engineOfHeaders(new Headers({'x-pworker-upstream': 'devin-flash'})), 'devin-flash')
  assert.equal(E.engineOfHeaders(new Headers({'x-pworker-upstream': 'devin-flash, copilot'})), 'copilot,devin-flash')
  assert.equal(E.engineOfHeaders(new Headers()), 'qwen')                        // a direct llama server: qwen
  assert.equal(E.engineOfHeaders({'X-Pworker-Upstream': 'qwen'}), 'qwen')
  assert.equal(E.engineOfHeaders('HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 200 OK\r\nx-pworker-upstream: copilot\r\n'), 'copilot')
  assert.equal(E.mergeEngines('copilot', 'devin-swe2', null, 'copilot'), 'copilot,devin-swe2')
  assert.equal(E.writerOf('qwen', 'write'), 'qwen-write')
  assert.equal(E.writerOf('devin-flash', 'write'), 'devin-flash-write')
  assert.equal(E.writerOf('copilot,devin-flash', 'write'), 'copilot-write+devin-flash-write')
  const J = 'qwen4-35b-a3b (local llama.cpp, thinking off, temperature 0)'
  assert.equal(E.engineLabel(J, 'qwen'), J)
  assert.equal(E.engineLabel(J, 'devin-flash'), 'devin-flash (pworker, thinking off, temperature 0)')
  assert.equal(E.engineLabel('qwen4-35b-a3b (local, wire by wire)', 'copilot,devin-swe2'), 'copilot+devin-swe2 (pworker, wire by wire)')
  assert.equal(E.engineLabel('qwen4-35b-a3b twice, two orders (reference fix)', 'copilot'), 'copilot twice, two orders (reference fix)')
  for (const e of ['qwen', 'devin-flash', 'copilot,devin-swe2', 'deepseek-vibe', 'devin-swe21'])
    for (const l of [J, 'qwen4-35b-a3b (local, wire by wire)', 'qwen4-35b-a3b twice (two orders, temperature 0)']) assert.equal(E.engineOfLabel(E.engineLabel(l, e)), e)
  assert.equal(E.engineOfLabel('deepseek-v4-1-flash-1017 low (vibe)'), null)
})

test('virtual models by role: defaults, and the variables restore the old model', () => {
  assert.equal(E.modelFor('judge', {}), 'judge')
  assert.equal(E.modelFor('writer', {}), 'writer')
  assert.equal(E.modelFor('writer-retry', {}), 'writer-strong')
  assert.equal(E.modelFor('fast', {}), 'fast')
  assert.equal(E.modelFor('judge', {SOP_LLM_MODEL_JUDGE: 'qwen4-35b-a3b'}), 'qwen4-35b-a3b')
  assert.equal(E.roleOfKind('precheck'), 'fast')
  assert.equal(E.roleOfKind('goal-write'), 'writer')
  assert.equal(E.roleOfKind('ref-judge'), 'judge')
})

test('task kind header: argument, else SOP_LLM_TASK_KIND', async () => {
  const {localLlmHeaders} = await import('./benchmark/local-llm-endpoint.mjs')
  assert.equal(localLlmHeaders('goal-judge')['x-pworker-task-kind'], 'goal-judge')
  process.env.SOP_LLM_TASK_KIND = 'precheck'
  try {
    assert.equal(localLlmHeaders()['x-pworker-task-kind'], 'precheck')
    assert.equal(localLlmHeaders('goal-write')['x-pworker-task-kind'], 'goal-write')
  } finally { delete process.env.SOP_LLM_TASK_KIND }
  assert.equal(localLlmHeaders()['x-pworker-task-kind'], undefined)
})

test('fetchRetrying: 503 then 200, and a 400 is not retried', async () => {
  const s = await server((b, n) => n === 1 ? {status: 503} : {content: 'ok', upstream: 'copilot'})
  try {
    const res = await E.fetchRetrying(fetch, s.url + '/v1/chat/completions', {method: 'POST', body: '{}'}, {waitMs: 10})
    assert.equal(res.status, 200)
    assert.equal(E.engineOfHeaders(res.headers), 'copilot')
    assert.equal(s.seen.length, 2)
  } finally { await s.close() }
  const t = await server(() => ({status: 400}))
  try {
    const res = await E.fetchRetrying(fetch, t.url, {method: 'POST', body: '{}'}, {waitMs: 10})
    assert.equal(res.status, 400); assert.equal(t.seen.length, 1)
  } finally { await t.close() }
})

// the strict reader the writers had before (write-rare.mjs parseGoals, fix-rejected.mjs parseRewrites)
const oldStrict = answer => {
  const got = []
  for (const line of (answer ?? '').split('\n')) {
    const s = line.trim(); if (!s.startsWith('{')) continue
    let v; try { v = JSON.parse(s) } catch { continue }
    if (typeof v.circuit === 'string' && v.circuit.trim()) got.push({goal: Number(v.goal), circuit: v.circuit.replace(/\r/gu, '').trim()})
  }
  return got
}
/** Wraps a text at spaces to lines of at most n columns (as the Copilot CLI prints): the space becomes the line break. */
const wrap = (t, n) => { const out = []; let line = ''; for (const w of t.split(' ')) { if (line && (line + ' ' + w).length > n) { out.push(line); line = w } else line = line ? line + ' ' + w : w } out.push(line); return out.join('\n') }
const G1 = '@g1 semantic-goal.query topic=$q1\n@q1 semantic-goal.query concept="model" property="language"'
const G2 = '@g1 semantic-goal.task concept="summarize" agent=assistant theme=$a1\n@a1 semantic-goal.attachment concept="article" text="He said \\"no\\" twice."'
test('goal lines: a clean answer reads exactly as before', () => {
  const clean = [
    [G1, G2].map((c, k) => JSON.stringify({goal: k + 1, circuit: c})).join('\n'),
    'Here are the goals:\n' + JSON.stringify({goal: 1, circuit: G1}) + '\n\n' + JSON.stringify({goal: 2, circuit: G2}) + '\n',
    JSON.stringify({goal: 1, circuit: G1}) + '\r\n' + JSON.stringify({goal: 2, circuit: ' ' + G2 + ' '}),
    '',
    'no json at all',
  ]
  for (const a of clean) assert.deepEqual(readGoalLines(a), oldStrict(a))
})
test('goal lines: a Copilot answer wrapped at about 100 columns, without the backslash of \\"', () => {
  const line = JSON.stringify({goal: 1, circuit: G2}).replace(/\\"/gu, '"')   // the backslashes dropped
  const wrapped = wrap(line, 100) + '\n' + wrap(JSON.stringify({goal: 2, circuit: G1}), 40)
  assert.equal(oldStrict(wrapped).length, 0)
  const got = readGoalLines(wrapped)
  assert.equal(got.length, 2)
  assert.equal(got[1].circuit, G1)
  assert.equal(got[0].circuit.split('\n').length, 2)
  assert.equal(got[0].circuit, G2)   // the escaped quotes of the circuit come back
})

test('write-rare and fix-rejected use the shared reader', async () => {
  const {parseGoals} = await import('./benchmark/semantic-goal/write-rare.mjs')
  const {parseRewrites} = await import('./benchmark/semantic-goal/fix-rejected.mjs')
  const a = wrap(JSON.stringify({goal: 1, circuit: G1}), 50)
  assert.equal(parseGoals(a).length, 1)
  const m = parseRewrites(a, 1, 'devin-flash')
  assert.equal(m.get(0).sop, G1); assert.equal(m.get(0).engine, 'devin-flash')
})

test('written_by and routes: the new engine names, the old names unchanged', async () => {
  const {rareWrittenBy} = await import('./benchmark/semantic-goal/write-rare.mjs')
  assert.equal(rareWrittenBy({}, 'qwen'), 'qwen-write')
  assert.equal(rareWrittenBy({}, undefined), 'qwen-write')
  assert.equal(rareWrittenBy({synthetic: true, generator: {}}, 'qwen'), 'qwen-gen+qwen-write')
  assert.equal(rareWrittenBy({}, 'devin-flash'), 'devin-flash-write')
  assert.equal(rareWrittenBy({synthetic: true, generator: {engine: 'copilot'}}, 'copilot,devin-swe2'), 'copilot-gen+copilot-write+devin-swe2-write')
  for (const w of ['devin-flash-write', 'copilot-gen+devin-swe21-write', 'goal-rules-3e0531f+deepseek-vibe-fix+devin-flash-ref-fix']) assert.equal(checkWrittenBy(w), w)
  assert.throws(() => checkWrittenBy('copilot,devin-flash-write'), /not a list of writer names/u)
  assert.deepEqual(storedWriterColumns({}, {rulesCommit: 'abc1234', writers: new Set(['devin-flash-fix', 'copilot-ref-fix'])}), {written_by: 'goal-rules-abc1234+copilot-ref-fix+devin-flash-fix'})
  const R = (written_by, accepted_by = '') => routeOf({written_by, accepted_by})
  // old names: the same routes as before
  assert.equal(R('qwen-write'), 'R4'); assert.equal(R('qwen-gen+qwen-write'), 'R5'); assert.equal(R('goal-rules-ab12+qwen-ask'), 'R6')
  assert.equal(R('goal-rules-ab12+qwen-fix'), 'R2'); assert.equal(R('goal-rules-ab12+qwen-fix+qwen-ref-fix'), 'R2'); assert.equal(R('goal-rules-ab12+qwen-ref-fix'), 'R3')
  assert.equal(R('goal-rules-ab12', 'qwen4-35b-a3b (local, wire by wire)'), 'R1'); assert.equal(R('goal-rules-ab12', 'codex'), null)
  assert.equal(R('goal-rules-ab12+deepseek-fix'), null); assert.equal(R('codex-gpt-6.2-sol'), null); assert.equal(R(''), null)
  // new names: the same classes
  assert.equal(R('devin-flash-write'), 'R4'); assert.equal(R('copilot-write+devin-flash-write'), 'R4')
  assert.equal(R('copilot-gen+devin-swe2-write'), 'R5'); assert.equal(R('goal-rules-ab12+copilot-ask'), 'R6')
  assert.equal(R('goal-rules-ab12+copilot-ref-fix+devin-flash-fix'), 'R2'); assert.equal(R('goal-rules-ab12+deepseek-vibe-fix'), 'R2')
  assert.equal(R('goal-rules-ab12+devin-swe21-ref-fix'), 'R3')
  assert.equal(R('goal-rules-ab12', 'devin-flash (pworker, wire by wire)'), 'R1')
})

test('fix-rejected llm(): engine from the header, kept in the cache; an old cache entry is qwen; 503 retried; model and kind sent', async () => {
  const s = await server((b, n) => n === 1 ? {status: 503} : {content: 'ANSWER 1', upstream: 'devin-flash'})
  process.env.SOP_LLM_URL = s.url
  try {
    const {llm} = await import('./benchmark/semantic-goal/fix-rejected.mjs')
    const {call, qwen} = llm({maxUsd: 0})
    const t0 = Date.now()
    assert.deepEqual(await call('prompt one', {kind: 'goal-write', role: 'writer-retry'}), {content: 'ANSWER 1', engine: 'devin-flash'})
    assert.ok(Date.now() - t0 >= 4000, 'waited before the retry')
    assert.equal(s.seen.length, 2)
    assert.equal(s.seen[1].body.model, 'writer-strong')
    assert.equal(s.seen[1].headers['x-pworker-task-kind'], 'goal-write')
    // cached: no new request, the engine comes back from the cache
    assert.deepEqual(await call('prompt one'), {content: 'ANSWER 1', engine: 'devin-flash'})
    assert.equal(s.seen.length, 2)
    await qwen('prompt two', 5, 'precheck')
    assert.equal(s.seen[2].body.model, 'fast')
    // an entry written before engines were kept
    const dir = join(process.env.SOP_NLU_LOCAL_DATA, 'semantic-goal/local-judge'), f = readdirSync(dir).find(x => x.endsWith('.json'))
    const j = JSON.parse(readFileSync(join(dir, f), 'utf8')); delete j.engine
    for (const x of readdirSync(dir).filter(x => x.endsWith('.json'))) writeFileSync(join(dir, x), JSON.stringify(j))
    assert.equal((await call('prompt one')).engine, 'qwen')
  } finally { delete process.env.SOP_LLM_URL; await s.close() }
})

test('local-wire-judge: the store records the engine that judged (old name for qwen)', async () => {
  const ids = ['g1', 'q1']
  for (const [upstream, judge, split] of [['copilot', 'copilot (pworker, thinking off, temperature 0)'], [null, 'qwen4-35b-a3b (local llama.cpp, thinking off, temperature 0)'],
    ['devin-swe2,devin-flash', 'devin-flash+devin-swe2 (pworker, thinking off, temperature 0)', true]]) {
    const lines = split ? '1 g1 ok\n1 q1 wrong role «language» not a property\n1 GOAL ok' : ids.map(id => `1 ${id} ok`).join('\n') + '\n1 GOAL ok'
    const s = await server(b => ({content: lines, ...(upstream ? {upstream} : {}), ...(split ? {headers: {'x-pworker-split-items': '1'}} : {})}))
    const dir = mkdtempSync(join(scratch, 'judge-')), store = join(dir, 'verdicts'); mkdirSync(store)
    const input = join(dir, 'baseline.x.jsonl')
    writeFileSync(input, JSON.stringify({context: '', input: `What is a language model? (${upstream})`, goals: [G1]}) + '\n')
    try {
      const run = await runAsync([new URL('./benchmark/semantic-goal/local-wire-judge.mjs', import.meta.url).pathname, 'wires', input, '2026-12-08-engines-test', '--jobs', '1'],
        {env: {...process.env, SOP_LLM_URL: s.url, SEMANTIC_GOAL_JUDGED: store, SOP_NLU_LOCAL_DATA: localData(join(dir, 'local'))}})
      assert.equal(run.status, 0, run.stderr)
      assert.equal(s.seen[0].body.model, 'judge')
      assert.equal(s.seen[0].headers['x-pworker-task-kind'], 'goal-judge')
      const check = spawnSync(process.execPath, ['--input-type=module', '-e', `const {readJudged} = await import(${JSON.stringify(new URL('./benchmark/semantic-goal/judged-store.mjs', import.meta.url).href)}); console.log(JSON.stringify(readJudged({kind: 'goal'}).map(r => [r.judge, r.verdict, r.split ?? null, r.note])))`],
        {encoding: 'utf8', env: {...process.env, SEMANTIC_GOAL_JUDGED: store}})
      assert.deepEqual(JSON.parse(check.stdout), split ? [[judge, 'rejected', true, 'split between engines: q1: role «language» not a property']] : [[judge, 'accepted', null, null]])
    } finally { await s.close() }
  }
})

test('engine tracker: batched compact lines and single calls keep their engine', async () => {
  const t = engineTracker()
  const batch = 'instructions\n[{"id":"r1","input":"ITEM ONE"},{"id":"r2","input":"ITEM TWO"}]\nquestion'
  t.note('r1 g1 ok GOAL ok\nr2 ok', 'copilot', batch)
  t.note('{"goal": 1, "circuit": "@g1 x"}', 'devin-swe2', 'rules ... ITEM THREE ... question')
  assert.equal(t.of('g1 ok GOAL ok', 'ITEM ONE'), 'copilot')
  assert.equal(t.of('ok', 'ITEM TWO'), 'copilot')
  assert.equal(t.of({goal: 1, circuit: '@g1 x'}, 'ITEM THREE'), 'devin-swe2')
  assert.equal(t.of('{"goal": 1, "circuit": "@g1 x"}'), 'devin-swe2')   // by answer when no request is given
  assert.equal(engineTracker().of('anything'), 'qwen')
  // the transport copies the header into the body; the client wrapper notes it
  const fake = async () => new Response(JSON.stringify({choices: [{message: {content: 'x'}}]}), {headers: {'content-type': 'application/json', 'x-pworker-upstream': 'devin-flash'}})
  const res = await upstreamInBody(fake)('u', {})
  assert.equal((await res.json())[BODY_FIELD], 'devin-flash')
  const c = trackingClient({chat: async () => ({ok: true, text: 'r9 ok', body: {[BODY_FIELD]: 'devin-flash'}}), json: async () => ({ok: false}), with() { return this }}, t)
  const r = await c.with({}).chat({prompt: '[{"id":"r9","input":"ITEM NINE"}]'})
  assert.equal(r.engine, 'devin-flash'); assert.equal(t.of('ok', 'ITEM NINE'), 'devin-flash')
})

test('workflow calls ask the virtual model of their task kind', async () => {
  const {virtualModel} = await import('./benchmark/semantic-goal/flow/engine.mjs')
  const env = {SOP_LLM_URL: 'http://127.0.0.1:18080/u/qwen'}
  assert.deepEqual(virtualModel({tier: 'small', taskKind: 'goal-judge', prompt: 'p'}, env), {taskKind: 'goal-judge', prompt: 'p', upstream: 'qwen', model: 'judge'})
  assert.equal(virtualModel({tier: 'medium', taskKind: 'goal-write'}, env).model, 'writer')
  assert.equal(virtualModel({tier: 'medium-retry', taskKind: 'goal-write'}, env).model, 'writer-strong')
  assert.equal(virtualModel({tier: 'tiny', taskKind: 'ask'}, env).model, 'fast')
  assert.equal(virtualModel({tier: 'tiny', taskKind: 'ref-judge'}, {...env, SOP_LLM_MODEL_JUDGE: 'qwen4-35b-a3b'}).model, 'qwen4-35b-a3b')
  assert.deepEqual(virtualModel({tier: 'good'}, env), {tier: 'good'})
})
