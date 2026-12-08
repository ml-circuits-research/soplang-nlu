// tools/sg-rewrite-step.mjs, the program steps of the workflow workflows/semantic-goal-rewrite.json, on a scratch copy:
// prepare -> check (a rewrite dropping a content word goes back to writer-strong) -> check (passes: judge) -> decide
// (judge rejects: a repair round) -> check -> decide (accepted) -> store (row written, original kept) -> commit counter.
// The phase map itself is checked by pworker's validateTask.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'

const scratch = mkdtempSync(join(tmpdir(), 'sg-wf-'))
test.after(() => rmSync(scratch, {recursive: true, force: true}))
const REAL_LOCAL = resolve(process.env.SOP_NLU_LOCAL_DATA || join(import.meta.dirname, '..', '..', 'local-data', 'soplang-nlu'))
mkdirSync(join(scratch, 'local'), {recursive: true}); symlinkSync(join(REAL_LOCAL, 'lexicon'), join(scratch, 'local', 'lexicon'))
const env = {...process.env, SOP_NLU_LOCAL_DATA: join(scratch, 'local'), SOP_DATASET: join(scratch, 'dataset'), SEMANTIC_GOAL_JUDGED: join(scratch, 'verdicts')}
mkdirSync(env.SEMANTIC_GOAL_JUDGED)
const tool = join(import.meta.dirname, '..', 'tools', 'sg-rewrite-step.mjs')
const step = (...a) => execFileSync(process.execPath, [tool, ...a], {env, encoding: 'utf8'})
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 12)

const INPUT = "I've already pulled their inventory turnover ratios and they're fascinating!"
const ORIG = '@g1 semantic-goal.info concept="pull" tense=present aspect=perfect agent=user theme=$i1 time="already"\n@i1 semantic-goal.info concept="ratio" property="turn" topic="inventory"'
const DROPS = ORIG.replace(' property="turn"', ' quantity=several')
const NOQ = ORIG.replace('property="turn"', 'property="turnover"')
const RIGHT = NOQ.replace('property="turnover"', 'property="turnover" quantity=several')
const file = join(env.SOP_DATASET, 'semantic-goal', 'train', 'qwen-rare', '0001.csv')
mkdirSync(join(env.SOP_DATASET, 'semantic-goal', 'train', 'qwen-rare'), {recursive: true})
symlinkSync(resolve(import.meta.dirname, '../../webmeet-dataset/semantic-goal/examples'), join(env.SOP_DATASET, 'semantic-goal', 'examples'))   // the writer's examples
const q = v => /[",\n]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
writeFileSync(file, ['context,input,goal1,written_by,accepted_by,rules,ds_verdicts', ['', INPUT, ORIG, 'qwen-write', 'qwen4-35b-a3b (local, wire by wire)', 'judge-rules x',
  JSON.stringify({goal1: {verdict: 'rejected', sop: hash(ORIG), cause: 'i1: missing «ratios» bare plural needs quantity=several', rules: '2b7306db28df'}})].map(q).join(',')].join('\n') + '\n')

test('the phase map is a valid pworker task', async () => {
  const {validateTask} = await import('../../external/Ploinky-Worker/lib/pworker/task.mjs')
  validateTask(JSON.parse(readFileSync(join(import.meta.dirname, '..', 'workflows', 'semantic-goal-rewrite.json'), 'utf8')))
})

test('one goal through the steps: bounce, judge rejection, repair, acceptance, store', () => {
  const sel = JSON.parse(step('select', '--limit', '5', '--wf', join(scratch, 'wf')))
  assert.equal(sel.goals, 1)
  const row = JSON.parse(readFileSync(sel.rows, 'utf8').trim())
  const dir = resolve(import.meta.dirname, '../..', row.dir)
  mkdirSync(dir, {recursive: true})
  let s = {...row}
  const run = (name, extra = {}) => { s = {...s, ...extra}; writeFileSync(join(dir, 'state.json'), JSON.stringify(s)); step(name, row.dir); const o = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')); s = {...s, ...(o.set ?? {})}; return o }
  assert.equal(run('prepare').action, 'write')
  assert.doesNotMatch(s.request, /Answer with JSON lines/u)
  let o = run('check', {answer: JSON.stringify({goal: 1, circuit: DROPS})})
  assert.equal(o.action, 'writeStrong'); assert.match(s.request, /content words dropped: «turnover»/u)
  o = run('check', {answer: JSON.stringify({goal: 1, circuit: NOQ})})
  assert.equal(o.action, 'judge'); assert.deepEqual(s.wireIds, ['g1', 'i1'])
  o = run('decide', {judgeAnswer: JSON.stringify({wires: {g1: 'ok', i1: 'wrong missing «ratios» bare plural needs quantity=several'}, goal: 'ok'}), judgeEngine: 'devin-swe2'})
  assert.equal(o.action, 'writeStrong'); assert.equal(s.round, 1); assert.match(s.request, /judge's findings on it[^\n]*bare plural/u)
  o = run('check', {answer: JSON.stringify({goal: 1, circuit: RIGHT})})
  assert.equal(o.action, 'judge')
  o = run('decide', {judgeAnswer: JSON.stringify({wires: {g1: 'ok', i1: 'ok'}, goal: 'ok'}), writer: 'devin-swe2'})
  assert.equal(o.action, 'store'); assert.equal(s.outcome, 'accepted'); assert.equal(s.acceptedRound, 1)
  o = run('store')
  assert.equal(o.value.outcome, 'accepted'); assert.equal(o.value.judgeCalls, 2)
  const text = readFileSync(file, 'utf8')
  assert.match(text, /property=""turnover"" quantity=several/u)
  assert.match(text, /replaced_goals/u); assert.match(text, /devin-swe2-fix/u)
  // the verdicts of both judge calls are in the store
  const lines = readdirSync(env.SEMANTIC_GOAL_JUDGED).flatMap(f => readFileSync(join(env.SEMANTIC_GOAL_JUDGED, f), 'utf8').split('\n').filter(Boolean))
  assert.equal(lines.join('\n').match(/"verdict":"(accepted|rejected)"/gu)?.length, 2)
})
