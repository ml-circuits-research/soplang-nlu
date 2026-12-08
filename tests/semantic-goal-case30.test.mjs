// Settled case 30 (owner 2026-12-08, docs/semantic-goal/form.md): when the session shows the assistant's reply, a goal
// that points at it with the unseen-reply stand-in (concept="reply" possessor=assistant, with or without inferred marks)
// is wrong. The program check (lib/train-filter.mjs shownReplyStandIns) and its use in rewrite-rejected.mjs: such a goal
// is rewritten, not judged; a rewrite that uses the stand-in goes once more to writer-strong with the cause, and one that
// still uses it is not judged (problem case30).
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'

const scratch = mkdtempSync(join(tmpdir(), 'sg-case30-'))
const REAL_LOCAL = resolve(process.env.SOP_NLU_LOCAL_DATA || join(import.meta.dirname, '..', '..', 'local-data', 'soplang-nlu'))
mkdirSync(join(scratch, 'local'), {recursive: true}); symlinkSync(join(REAL_LOCAL, 'lexicon'), join(scratch, 'local', 'lexicon'))
process.env.SOP_NLU_LOCAL_DATA = join(scratch, 'local')
process.env.SEMANTIC_GOAL_JUDGED = join(scratch, 'verdicts'); mkdirSync(process.env.SEMANTIC_GOAL_JUDGED)
test.after(() => rmSync(scratch, {recursive: true, force: true}))

const {shownReplyStandIns, case30Finding, CASE30_CAUSE} = await import('../lib/train-filter.mjs')
const SHOWN = 'Can you recommend a book about Rome?\n\nresponse: Try "SPQR" by Mary Beard.'
const UNSEEN = 'Can you recommend a book about Rome?'
const STAND_IN_MARKED = '@g1 semantic-goal.expressive concept="thanks" topic=$q1\n@q1 semantic-goal.query concept="reply" possessor=assistant inferred=concept inferred=possessor'
const STAND_IN = '@g1 semantic-goal.expressive concept="thanks" topic=$q1\n@q1 semantic-goal.query concept="reply" possessor=assistant'
const NAMED = '@g1 semantic-goal.expressive concept="thanks" topic=$q1\n@q1 semantic-goal.query concept="book" name="SPQR"'
const ANSWER = '@g1 semantic-goal.opinion concept="wrong" theme=$q1\n@q1 semantic-goal.query concept="answer" possessor=assistant'

// the fake pworker: writer answers with the stand-in (no inferred marks), writer-strong with the named thing
const seen = []
const server = createServer((req, res) => {
  let d = ''
  req.on('data', x => { d += x })
  req.on('end', () => {
    const body = JSON.parse(d), prompt = body.messages[0].content
    seen.push({model: body.model, prompt})
    let content, upstream
    if (body.model === 'writer') { content = JSON.stringify({goal: 1, circuit: STAND_IN}); upstream = 'devin-flash' }
    else if (body.model === 'writer-strong') { content = JSON.stringify({goal: 1, circuit: NAMED}); upstream = 'devin-swe2' }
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
const root = join(scratch, 'train'), file = join(root, 'qwen-rare', '0001.csv')
mkdirSync(join(root, 'qwen-rare'), {recursive: true})
const q = v => /[",\n]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
const cols = ['context', 'input', 'goal1', 'written_by', 'accepted_by', 'rules', 'ds_verdicts']
// a goal never judged that uses the stand-in while the reply is shown
writeFileSync(file, [cols.join(','), [SHOWN, 'Thanks, that\'s great!', STAND_IN_MARKED, 'qwen-write', 'qwen4-35b-a3b (local, wire by wire)', 'judge-rules x', ''].map(q).join(',')].join('\n') + '\n')

// (every test is defined after the top-level awaits: a test defined before them may end the file's run early)
test('the check: the stand-in with or without inferred marks, only when the reply is shown and not said', () => {
  assert.deepEqual(shownReplyStandIns(SHOWN, 'Thanks, that\'s great!', STAND_IN_MARKED), ['q1'])
  assert.deepEqual(shownReplyStandIns(SHOWN, 'Thanks, that\'s great!', STAND_IN), ['q1'])
  assert.deepEqual(shownReplyStandIns(SHOWN, 'Thanks, that\'s great!', ANSWER.replace('"answer"', '"response"')), ['q1'])
  assert.deepEqual(shownReplyStandIns(SHOWN, 'Thanks, that\'s great!', NAMED), [])                 // names what the reply gives
  assert.deepEqual(shownReplyStandIns(UNSEEN, 'Thanks, that\'s great!', STAND_IN_MARKED), [])      // case 24: the reply is not shown
  assert.deepEqual(shownReplyStandIns('', 'Thanks!', STAND_IN), [])
  assert.deepEqual(shownReplyStandIns(SHOWN, 'Your answer is wrong.', ANSWER), [])                 // the user's own word
  assert.deepEqual(shownReplyStandIns(SHOWN, 'That is wrong.', ANSWER), ['q1'])
  assert.deepEqual(shownReplyStandIns(SHOWN, 'Thanks', 'not a circuit'), [])
  assert.match(case30Finding(SHOWN, 'Thanks!', STAND_IN), /^q1 wrong form: case 30/u)
  assert.equal(case30Finding(SHOWN, 'Thanks!', NAMED), null)
})

test('rewrite-rejected: a stand-in goal is rewritten, not judged; the stand-in rewrite goes back with the case 30 cause', async () => {
  const us = R.units(R.readRows(root))
  assert.equal(us.length, 1); assert.equal(us[0].unjudged.length, 0); assert.equal(us[0].rejected[0].cause, CASE30_CAUSE)
  const meta = await R.batch({limit: 10, jobs: 1, root})
  const writes = seen.filter(s => s.model !== 'judge')
  assert.deepEqual(writes.map(s => s.model), ['writer', 'writer-strong'])
  assert.match(writes[1].prompt, /checker's findings on it[^\n]*case 30/u)
  assert.equal(meta.store.accepted, 1)
  const [h, r] = readCsv(readFileSync(file, 'utf8')), row = Object.fromEntries(h.map((c, i) => [c, r[i]]))
  assert.equal(row.goal1, NAMED)
  assert.equal(JSON.parse(row.replaced_goals).goal1[0].sop, STAND_IN_MARKED)    // the original is kept
  assert.equal(row.written_by, 'qwen-write+devin-swe2-fix')
})
