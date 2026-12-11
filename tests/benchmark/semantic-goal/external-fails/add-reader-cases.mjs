// Links nlu-demo/fail-proposal/reader-cases.json (commit 3627681: 14 open cases, 14 resolved, 7 controls) to the suite and
// brings sources.json up to date with the consolidated nlu-demo (retired fails/ files stay as cases, with their sha).
// Every reader case is the same input and context as a case already in cases.jsonl (matched by text); a case with no
// match is appended as a reported case (status "review" when its expectedMeaning is null: no check is guessed).
// Idempotent. Reads nlu-demo only.   node add-reader-cases.mjs --demo <nlu-demo>
import {existsSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const DEMO = process.argv[process.argv.indexOf('--demo') + 1]
const REV = '3627681'
const n = s => String(s).split(/\s+/u).filter(Boolean).join(' ').toLowerCase()
const rq = ctx => ctx.filter(m => m.role === 'request').map(m => n(m.text))
const rc = JSON.parse(readFileSync(join(DEMO, 'fail-proposal/reader-cases.json'), 'utf8'))
const cases = readFileSync(join(here, 'cases.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const linked = new Map()   // demo case id -> suite case ids
for (const c of cases) delete c.readerCases
for (const [set, list] of [['open', rc.cases], ['resolved', rc.resolved], ['control', rc.controls]]) for (const r of list) {
  const hit = cases.filter(c => n(c.input) === n(r.input) && JSON.stringify(rq(c.context)) === JSON.stringify(rq(r.context)))
  if (!hit.length) throw Error(`reader case ${r.id} (${r.input}) is not in the suite: add it as a reported case`)
  for (const c of hit) (c.readerCases ??= []).push({id: r.id, set, family: r.family, status: r.expectedMeaning ? 'checked' : 'review',
    expectedMeaning: r.expectedMeaning, review: r.review, capture: r.historicalCapture})
  linked.set(r.id, hit.map(c => c.id))
}
writeFileSync(join(here, 'cases.jsonl'), cases.map(c => JSON.stringify(c)).join('\n') + '\n')

const sha = rel => {
  const p = join(DEMO, rel)
  if (statSync(p).isDirectory()) return createHash('sha256').update(readdirSync(p).sort().map(f => f + ':' + sha(rel + '/' + f)).join('\n')).digest('hex')
  return createHash('sha256').update(readFileSync(p)).digest('hex')
}
const src = JSON.parse(readFileSync(join(here, 'sources.json'), 'utf8'))
const NOT = 'not ours'
const notes = {
  'fail-proposal/README.md': 'index of the proposals; now says fails/ and the duplicate proposal indexes are retired and reader-cases.json is the case record',
  'fail-proposal/downstream.md': [NOT + ': goal-to-tool and client presentation (downstream); its cited goals reviewed in the results page', 'now: current knowledge, tools and planning priorities (composable obligations, typed requested nouns, source diagnostics)'],
  'fail-proposal/missing-data.md': [NOT + ': knowledge ingestion and source owners (missing data)', 'now: bulk acquisition (Wikidata5M, labels, entity metadata, YAGO literals)'],
  'fail-proposal/semantic-goal.md': ['processed', 'now: upstream a83e942 supplies relative-clause links and asked-noun identity; 35 historical cases replayed with both readers (14 resolved); "do not restore a local pronoun or relative-gap filler" is advice to their host, not to us'],
  'fail-proposal/syntax.md': ['processed', 'now: keep syntax observations apart from semantic outcomes; old arithmetic syntax contrasts are no longer an active syntax reason'],
  'fail-proposal/date-value-consumer-contract.md': ['processed', 'ours, handled as meaning-conservation B12 (exact calendar values at the semantic-goal boundary), by another agent as form work'],
  'fail-proposal/goal-to-tool-implementation-handoff.md': [NOT + ': goal-to-tool implementation handoff (composable obligations; Romanian)'],
  'fail-proposal/goal-to-tool-schema-learning-proposals.md': [NOT + ': goal-to-tool schema-learning proposal (Romanian)'],
  'fail-proposal/planning-diagnosis.md': [NOT + ': downstream planning diagnosis guide (limits, evidence, attribution procedure)'],
  'fail-proposal/schema-learning-experiment-review.md': [NOT + ': schema-learning experiment review (first frozen experiment negative, 0/40)'],
  'fail-proposal/schema-learning-handoff.md': [NOT + ': schema-learning review handoff (intuition and deterministic feedback)'],
  'fail-proposal/schema-learning-v3': [NOT + ': schema-learning v3 frozen schema, library and outcomes (.sop)'],
  'fail-proposal/schema-learning-v4': [NOT + ': schema-learning v4 frozen schema, library and outcomes (.sop)'],
  'fail-proposal/schema-learning-v5': [NOT + ': schema-learning v5 frozen schema, library and outcomes (.sop)'],
  'fail-proposal/schema-learning-v6': [NOT + ': schema-learning v6 frozen schema, library and outcomes (.sop)'],
  'fail-proposal/reader-cases.json': ['processed', 'the consolidated record: 14 open, 14 resolved, 7 controls; every case is linked to the suite case(s) of the same input and context (readerCases field of cases.jsonl); status "review" where expectedMeaning is null (no check guessed)']}
const byId = new Map(src.files.map(f => [f.file, f]))
for (const f of src.files) if (f.repo) continue   // another repository's source (goal-to-tool: add-goal-to-tool-cases.mjs)
  else if (!existsSync(join(DEMO, f.file))) f.retired = `retired upstream at ${REV}`
  else if (notes[f.file]) f.sha256 = sha(f.file)
for (const [file, v] of Object.entries(notes)) {
  const [status, note] = Array.isArray(v) ? v : ['processed', v]
  let e = byId.get(file)
  if (!e) { e = {file, sha256: null, status, cases: []}; src.files.push(e); byId.set(file, e) }
  e.sha256 = sha(file); e.status = status; e.note = note ?? e.note
}
if (!existsSync(join(DEMO, 'fail-proposal/semantic-goal.md'))) throw Error('unexpected')
const rcEntry = byId.get('fail-proposal/reader-cases.json')
rcEntry.cases = [...new Set([...linked.values()].flat())]
for (const f of src.files) if (f.retired && !f.repo) f.note = [f.note, f.retired].filter(Boolean).join('; ')
src.demoCommit = REV; src.built = new Date().toISOString().slice(0, 10)
writeFileSync(join(here, 'sources.json'), JSON.stringify(src, null, 1) + '\n')
console.log(`${linked.size} reader cases linked to ${rcEntry.cases.length} suite cases; ${src.files.filter(f => f.retired).length} retired sources kept`)
