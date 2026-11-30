// One-off: the circuits of an hmm-rules output on the seed-1 official sample against everything already known, with no
// new judge: equal to a label variant (L9), accepted by an earlier verdict of a judge (the official run's verdicts and
// the earlier runs' it reads), rejected by one, or never judged. Same levels as run-official.mjs report (levelOf).
// The never-judged circuits are neither right nor wrong here: the accepted count is a lower bound of GOAL.
//   node --max-old-space-size=8000 known-levels.mjs <outputs .jsonl> [...more outputs]
import {readdirSync, existsSync} from 'node:fs'
import {join} from 'node:path'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const L = await import(root + 'tests/benchmark/syntax/lib.mjs')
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
for (const file of process.argv.slice(2)) {
  const c = {file, messages: 0, L9: 0, acceptedByAVerdict: 0, rejectedByAVerdict: 0, neverJudged: 0, noCircuit: 0}
  for (const row of L.readJsonl(file)) {
    c.messages++
    const core = row.sop ? L.normalForm(row.text, row.sop)?.core : null
    if (!core) { c.noCircuit++; continue }
    const lv = level(row.text, core)
    if (lv === 'L9') c.L9++; else if (L.GOAL_LEVELS.includes(lv)) c.acceptedByAVerdict++; else if (/^L[1-6]$/u.test(lv ?? '')) c.rejectedByAVerdict++; else c.neverJudged++
  }
  c.acceptedAtLeast = c.L9 + c.acceptedByAVerdict
  c.acceptedAtMost = c.acceptedAtLeast + c.neverJudged
  console.log(JSON.stringify(c))
}
