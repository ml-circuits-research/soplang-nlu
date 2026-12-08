// rewrite-rejected.mjs repair rounds (the workflow sg-goal.md through flow/engine.mjs), with a fake pworker: the judge rejects the first rewrite (a plural left out);
// the writer gets the original, its rewrite and the judge's finding, writes again; the repaired rewrite is judged again
// and accepted. A rewrite that drops a content word goes back to the writer before any judge call.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {fakePworker, judgeLine} from './fixtures/fake-pworker.mjs'

const scratch = mkdtempSync(join(tmpdir(), 'sg-repair-'))
const REAL_LOCAL = resolve(process.env.SOP_NLU_LOCAL_DATA || join(import.meta.dirname, '..', '..', 'local-data', 'soplang-nlu'))
mkdirSync(join(scratch, 'local'), {recursive: true}); symlinkSync(join(REAL_LOCAL, 'lexicon'), join(scratch, 'local', 'lexicon'))
process.env.SOP_NLU_LOCAL_DATA = join(scratch, 'local')
process.env.SEMANTIC_GOAL_JUDGED = join(scratch, 'verdicts'); mkdirSync(process.env.SEMANTIC_GOAL_JUDGED)
test.after(() => rmSync(scratch, {recursive: true, force: true}))
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 12)

const INPUT = "I've already pulled their inventory turnover ratios and they're fascinating!"
const ORIG = '@g1 semantic-goal.info concept="pull" tense=present aspect=perfect agent=user theme=$i1 time="already"\n@i1 semantic-goal.info concept="ratio" property="turn" topic="inventory"'
const DROPS = '@g1 semantic-goal.info concept="pull" tense=present aspect=perfect agent=user theme=$i1 time="already"\n@i1 semantic-goal.info concept="ratio" quantity=several topic="inventory"'
const NOQ = '@g1 semantic-goal.info concept="pull" tense=present aspect=perfect agent=user theme=$i1 time="already"\n@i1 semantic-goal.info concept="ratio" property="turnover" topic="inventory"'
const RIGHT = NOQ.replace('property="turnover"', 'property="turnover" quantity=several')

// writer: drops "turnover" (caught by the program check), then, in the repair round, right; writer-strong (the bounce):
// without the plural (the judge rejects it)
let writes = 0
const fake = await fakePworker(({model, prompt}) => {
  if (model === 'writer') return {content: JSON.stringify({1: writes++ === 0 ? DROPS : RIGHT}), upstream: 'devin-flash'}
  if (model === 'writer-strong') return {content: JSON.stringify({1: NOQ}), upstream: 'devin-swe2'}
  return {content: judgeLine(prompt, (goal, id) => id === 'i1' && !goal.includes('quantity=several') ? 'missing' : null), upstream: 'devin-swe2'}
})
const seen = fake.seen
test.after(() => fake.close())

const R = await import('./benchmark/semantic-goal/rewrite-rejected.mjs')
const {readCsv} = await import('./benchmark/syntax/lib.mjs')
const root = join(scratch, 'train'), file = join(root, 'qwen-rare', '0001.csv')
mkdirSync(join(root, 'qwen-rare'), {recursive: true})
const q = v => /[",\n]/u.test(v) ? `"${v.replace(/"/gu, '""')}"` : v
const cols = ['context', 'input', 'goal1', 'written_by', 'accepted_by', 'rules', 'ds_verdicts']
writeFileSync(file, [cols.join(','), ['', INPUT, ORIG, 'qwen-write', 'qwen4-35b-a3b (local, wire by wire)', 'judge-rules x',
  JSON.stringify({goal1: {verdict: 'rejected', sop: hash(ORIG), cause: 'i1: missing «ratios» bare plural needs quantity=several', rules: '2b7306db28df'}})].map(q).join(',')].join('\n') + '\n')

test('a dropped word goes back before judging; a judge rejection gets a repair round; accepted in round 1', async () => {
  const meta = await R.batch({limit: 10, root})
  // round 0: writer (drops "turnover"), bounced to writer-strong with the dropped word, judged and rejected;
  // round 1 (repair): writer with the judge's cause on the wrong wire, judged and accepted
  assert.deepEqual(seen.map(s => s.model), ['writer', 'writer-strong', 'judge', 'writer', 'judge'])
  assert.match(seen[1].prompt, /content words dropped: «turnover»/u)
  assert.match(seen[3].prompt, /your earlier rewrite:\n[^\n]*\n[^\n]*property="turnover" topic/u)
  assert.match(seen[3].prompt, /fix only wire i1: the judge found it wrong: missing/u)
  assert.match(seen[3].prompt, /FREQUENT FAULTS/u)
  assert.deepEqual(meta.store.acceptedByRound, [0, 1, 0])
  assert.equal(meta.store.judgeCalls, 2)
  const [h, r] = readCsv(readFileSync(file, 'utf8')), row = Object.fromEntries(h.map((c, i) => [c, r[i]]))
  assert.equal(row.goal1, RIGHT)
  assert.equal(JSON.parse(row.replaced_goals).goal1[0].sop, ORIG)
  const a = JSON.parse(readFileSync(join(R.ROOT, 'attempts.jsonl'), 'utf8').trim().split('\n')[0])
  assert.equal(a.acceptedRound, 1); assert.deepEqual(a.rounds.map(e => e.verdict), ['rejected', 'accepted'])
})
