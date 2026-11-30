// One-off: hmm-rules against spaCy, rVSS and brainVSS on the sample of the official run seed 1: messages only hmm-rules
// gets right, messages no reader gets right, and how many of its circuits equal another reader's. Levels as
// run-official.mjs report (levelOf with the same memory: registry lines of the run's texts, earlier runs' verdicts, this
// run's verdicts, labels before the run). Same method as brainvss-compare.mjs.
//   node --max-old-space-size=8000 .local-data/official/2026-11-30-official-1/hmm-rules-compare.mjs [out.json]
import {readdirSync, existsSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const L = await import(root + 'tests/benchmark/syntax/lib.mjs')
const {readingsOf, sopsOfRow} = await import(root + 'tests/benchmark/syntax/official/official-lib.mjs')
const runName = '2026-11-30-official-1', runDir = join(root, 'eval-results', runName)
const sample = L.readSample(join(runDir, 'sample.json.gz')), texts = new Set(sample.map(m => m.text))
const memory = L.readRegistry(L.defaultRegistryDir, {texts})
for (const name of ['2026-11-29-nlu-benchmark', ...readdirSync(join(root, 'eval-results')).filter(n => /-official-/u.test(n))].filter(n => n !== runName)) {
  const dir = join(root, 'eval-results', name)
  if (!existsSync(join(dir, 'key/items.jsonl'))) continue
  for (const [text, byCore] of L.readRunVerdicts(dir).verdicts) {
    if (!texts.has(text)) continue
    for (const v of byCore.values()) if (v.by === 'judge')
      L.addToRegistry(memory, {text, sop: v.sop, verdict: v.grade === 'L8' ? 'accepted' : 'rejected', grade: v.grade, note: v.note, judge: 'gpt-6.2-sol', run: name, source: (v.sources ?? []).join('+')}, `run:${name}`)
  }
}
const {verdicts} = L.readRunVerdicts(runDir), before = L.readLabelsBefore(runDir)
let now = null
const level = (text, core) => L.levelOf({text, core}, memory, verdicts, before, () => now ??= L.readLabels(join(root, '../webmeet-dataset/nlu')))
const read = r => new Map(L.readJsonl(join(runDir, 'readers', `${r}.sample.jsonl`)).map(row => [row.text, readingsOf(row.text, sopsOfRow(row))[0] ?? null]))
const others = ['spacy', 'rvss', 'brainvss'], me = 'hmm-rules'
const R = Object.fromEntries([...others, me].map(r => [r, read(r)]))
const ok = l => L.GOAL_LEVELS.includes(l), bad = l => /^L[1-6]$/u.test(l ?? '')
const c = {messages: 0, accepted: Object.fromEntries([...others, me].map(r => [r, 0])), levelsOfHmmRules: {}, onlyHmmRules: 0, onlyHmmRulesAgainstSpacyAndRvss: 0, onlyHmmRulesExamples: [],
  noneOfTheFourAccepted: 0, allFourAccepted: 0, hmmRulesRejected: 0, hmmRulesWaiting: 0, sameCircuitAs: Object.fromEntries(others.map(r => [r, 0])),
  hmmRulesRejectedBySource: {}, acceptedBySource: {}}
for (const {id, text} of sample) {
  c.messages++
  const lv = {}
  for (const r of Object.keys(R)) { const x = R[r].get(text); lv[r] = x ? level(text, x.core) : 'L0' }
  const mine = R[me].get(text), source = id.split('/')[1]
  c.levelsOfHmmRules[lv[me]] = (c.levelsOfHmmRules[lv[me]] ?? 0) + 1
  const s = c.acceptedBySource[source] ??= {messages: 0, ...Object.fromEntries([...others, me].map(r => [r, 0]))}
  s.messages++
  for (const r of Object.keys(R)) if (ok(lv[r])) { c.accepted[r]++; s[r]++ }
  for (const r of others) if (mine && R[r].get(text)?.core === mine.core) c.sameCircuitAs[r]++
  if (lv[me] === 'waiting') c.hmmRulesWaiting++
  if (bad(lv[me])) c.hmmRulesRejected++
  if (ok(lv[me]) && !ok(lv.spacy) && !ok(lv.rvss)) c.onlyHmmRulesAgainstSpacyAndRvss++
  if (ok(lv[me]) && others.every(r => !ok(lv[r]))) { c.onlyHmmRules++; if (c.onlyHmmRulesExamples.length < 15) c.onlyHmmRulesExamples.push({text, sop: mine.sop, level: lv[me]}) }
  if ([...others, me].every(r => !ok(lv[r]))) c.noneOfTheFourAccepted++
  if ([...others, me].every(r => ok(lv[r]))) c.allFourAccepted++
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(c, null, 1) + '\n')
console.log(JSON.stringify({...c, onlyHmmRulesExamples: c.onlyHmmRulesExamples.map(e => e.text)}, null, 1))
