// rewrite-rejected.mjs on a scratch copy of training rows, with a fake model server (no real model): a goal DeepSeek
// rejected is rewritten (the first answer fails the checks, the retry goes to writer-strong), judged, and stored in the row
// with its history; a goal never judged is judged; a goal rejected as a whole is queued; nothing is asked twice.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'

const scratch = mkdtempSync(join(tmpdir(), 'sg-rewrite-'))
const REAL_LOCAL = resolve(process.env.SOP_NLU_LOCAL_DATA || join(import.meta.dirname, '..', '..', 'local-data', 'soplang-nlu'))
mkdirSync(join(scratch, 'local'), {recursive: true}); symlinkSync(join(REAL_LOCAL, 'lexicon'), join(scratch, 'local', 'lexicon'))
process.env.SOP_NLU_LOCAL_DATA = join(scratch, 'local')
process.env.SEMANTIC_GOAL_JUDGED = join(scratch, 'verdicts'); mkdirSync(process.env.SEMANTIC_GOAL_JUDGED)
test.after(() => rmSync(scratch, {recursive: true, force: true}))

const G1 = '@g1 semantic-goal.query topic=$q1\n@q1 semantic-goal.query concept="model" property="language"'
const RW = '@g1 semantic-goal.query topic=$q1\n@q1 semantic-goal.query concept="model" property="large"'
const G2 = '@g1 semantic-goal.query topic=$q1\n@q1 semantic-goal.query concept="cat"'
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 12)

// the fake pworker: writer -> a circuit failing the checks; writer-strong -> RW; judge -> every wire ok
const seen = []
const server = createServer((req, res) => {
  let d = ''
  req.on('data', x => { d += x })
  req.on('end', () => {
    const body = JSON.parse(d), prompt = body.messages[0].content
    seen.push({model: body.model, kind: req.headers['x-pworker-task-kind']})
    let content, upstream
    if (body.model === 'writer') { content = '{"goal": 1, "circuit": "@g1 semantic-goal.query"}'; upstream = 'devin-flash' }
    else if (body.model === 'writer-strong') { content = JSON.stringify({goal: 1, circuit: RW}); upstream = 'devin-swe2' }
    else {
      upstream = 'devin-swe2,devin-flash'
      content = [...prompt.matchAll(/^--- goal (\d+) \(wires to judge: ([^)]*)\)/gmu)].map(m => [...m[2].split(' ').map(id => `${m[1]} ${id} ok`), `${m[1]} GOAL ok`].join('\n')).join('\n')
    }
    res.writeHead(200, {'content-type': 'application/json', 'x-pworker-upstream': upstream})
    res.end(JSON.stringify({choices: [{message: {content}, finish_reason: 'stop'}], usage: {}}))
  })
})
await new Promise(ok => server.listen(0, '127.0.0.1', ok))
test.after(() => { server.close(); server.closeAllConnections() })
process.env.SOP_LLM_URL = `http://127.0.0.1:${server.address().port}`

const R = await import('./benchmark/semantic-goal/rewrite-rejected.mjs')
const {readCsv} = await import('./benchmark/syntax/lib.mjs')
const {routeOf, usableGoals} = await import('../lib/train-filter.mjs')

const root = join(scratch, 'train'), file = join(root, 'qwen-rare', '0001.csv')
mkdirSync(join(root, 'qwen-rare'), {recursive: true})
const q = v => /[",\n]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
const cols = ['context', 'input', 'goal1', 'goal2', 'written_by', 'accepted_by', 'rules', 'ds_verdicts']
const rows = [
  ['', 'What is a language model? I like cats.', G1, G2, 'qwen-write', 'qwen4-35b-a3b (local, wire by wire)', 'judge-rules x',
    JSON.stringify({goal1: {verdict: 'rejected', sop: hash(G1), cause: 'q1: role «language» a language model is a kind, not a property', rules: '2b7306db28df'}})],
  ['', 'Tell me about cats and dogs.', G2, '', 'qwen-write', 'qwen4-35b-a3b (local, wire by wire)', 'judge-rules x',
    JSON.stringify({goal1: {verdict: 'rejected', sop: hash(G2), cause: 'goal merged two questions in one', rules: '2b7306db28df'}})],
  ['', 'Codex row', G2, '', 'codex-gpt-6.2-sol', 'codex-gpt-6.2-sol', 'abc', ''],
]
writeFileSync(file, [cols.join(','), ...rows.map(r => r.map(q).join(','))].join('\n') + '\n')
const read = () => { const [h, ...rs] = readCsv(readFileSync(file, 'utf8')); return rs.filter(r => r.length > 1).map(r => Object.fromEntries(h.map((c, i) => [c, r[i] ?? '']))) }

test('selection: rejected, rejected as a whole and not judged goals of filtered rows only', () => {
  const us = R.units(R.readRows(root))
  assert.equal(us.length, 2)
  assert.deepEqual(us.map(u => [u.rejected.length, u.goalLevel.length, u.unjudged.length]).sort(), [[0, 1, 0], [1, 0, 1]])
})

test('a batch: rewrite (retry on writer-strong), judge, store in the row; queue; nothing asked twice', async () => {
  const meta = await R.batch({limit: 10, jobs: 2, root})
  assert.deepEqual(seen.filter(s => s.model !== 'judge').map(s => [s.model, s.kind]), [['writer', 'goal-write'], ['writer-strong', 'goal-write']])
  assert.ok(seen.some(s => s.model === 'judge' && s.kind === 'goal-judge'))
  assert.equal(meta.store.accepted, 1); assert.equal(meta.store.goalLevel, 1); assert.equal(meta.store.judgedAccepted, 1)
  const [a, b, c] = read()
  assert.equal(a.goal1, RW)
  assert.equal(a.goal2, G2)
  assert.equal(a.written_by, 'qwen-write+devin-swe2-fix')
  assert.match(a.accepted_by, /devin-flash\+devin-swe2 \(pworker, wire by wire, rewrite by devin-swe2\)/u)
  assert.equal(a.fixed, 'goal1')
  const rep = JSON.parse(a.replaced_goals)
  assert.equal(rep.goal1[0].sop, G1); assert.match(rep.goal1[0].cause, /role/u)
  const ds = JSON.parse(a.ds_verdicts)
  assert.deepEqual(ds.goal1, {verdict: 'accepted', sop: hash(RW), rules: '2b7306db28df', judge: 'devin-flash,devin-swe2', writer: 'devin-swe2', by: 'rewrite-rejected'})
  assert.equal(ds.goal2.verdict, 'accepted'); assert.equal(ds.goal2.sop, hash(G2)); assert.equal(ds.goal2.by, 'rewrite-rejected judge')
  assert.equal(routeOf(a), 'R4')
  assert.deepEqual([...usableGoals(a).cols].sort(), ['goal1', 'goal2'])
  // the goal rejected as a whole and the codex row are unchanged; the first is queued
  assert.equal(b.goal1, G2); assert.equal(b.written_by, 'qwen-write'); assert.equal(c.ds_verdicts, '')
  const queue = JSON.parse(readFileSync(join(R.ROOT, 'queue.json'), 'utf8'))
  assert.equal(queue.goals, 1); assert.equal(queue.queue[0].attempts[0].outcome, 'goalLevel')
  // a second batch finds nothing left; status agrees
  const calls = seen.length
  const again = await R.batch({limit: 10, jobs: 2, root})
  assert.equal(again.store.rows, 0); assert.equal(seen.length, calls)
  const s = R.status(root)
  assert.equal(s.left.rows, 0); assert.equal(s.queue.goals, 1)
})
