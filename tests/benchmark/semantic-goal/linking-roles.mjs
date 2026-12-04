// Count, for rows of the sentence stream, what the writer did with each undecided linking word: kept it as its own key,
// or decided a role (location, time, beneficiary, …), and how often the judge accepted the goal.
//   node tests/benchmark/semantic-goal/linking-roles.mjs <selection.jsonl> <written.jsonl> [<verdicts.jsonl> …]
// <selection.jsonl>: the rows of select-sentences.mjs, which give the linking words of each sentence (by key).
// For each sentence and each linking word it holds (the `linking` list of the row): if a goal has the word as a key, the
// word was kept. Otherwise the decided role is the key whose value is the word after the linking word (in base form,
// compared by its first four letters) or a reference to a wire whose concept or name is that word. If neither is found,
// "not found" (the word was dropped or the phrase was written another way). Approximate: an automatic alignment.
import {readFileSync} from 'node:fs'
import {parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {readVerdicts, goalKey} from './judge.mjs'

const [selection, written, ...verdictFiles] = process.argv.slice(2)
const linkingOf = new Map(readFileSync(selection, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => [r.key, r.linking]))
const verdicts = readVerdicts(...verdictFiles)
const ROLES = new Set(['agent', 'theme', 'recipient', 'possessor', 'location', 'time', 'source', 'destination', 'beneficiary', 'instrument', 'manner', 'cause', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier', 'property'])
const stem = w => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 4)
const table = new Map(), byRole = new Map()
for (const line of readFileSync(written, 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(line)
  r.linking ??= linkingOf.get(r.key)
  if (!r.linking) continue
  const wires = r.goals.flatMap(g => { try { return parseGoalCircuit(g) } catch { return [] } })
  const accepted = r.goals.length && r.goals.every(g => verdicts.goals.get(goalKey(r.context ?? '', r.input, g))?.verdict === 'accept')
  const words = r.input.split(/\s+/u)
  for (const w of r.linking) {
    let outcome = 'not found'
    if (wires.some(x => x.slots.some(([k]) => k === w))) outcome = 'kept'
    else {
      const at = words.findIndex(t => t.toLowerCase().replace(/[^\p{L}']/gu, '') === w)
      const next = words.slice(at + 1).find(t => !/^(the|a|an|my|your|his|her|its|our|their|this|that|these|those)$/iu.test(t))
      if (at >= 0 && next) {
        const s = stem(next), byId = new Map(wires.map(x => [x.id, x]))
        const hit = wires.flatMap(x => x.slots).find(([k, raw]) => ROLES.has(k) && (raw.startsWith('"') ? stem(JSON.parse(raw)) === s
          : raw.startsWith('$') && byId.get(raw.slice(1))?.slots.some(([kk, v]) => (kk === 'concept' || kk === 'name') && stem(JSON.parse(v)) === s)))
        if (hit) outcome = hit[0]
      }
    }
    const row = table.get(w) ?? {rows: 0, accepted: 0, outcomes: {}}
    row.rows++; if (accepted) row.accepted++
    row.outcomes[outcome] = (row.outcomes[outcome] ?? 0) + 1
    table.set(w, row)
    byRole.set(outcome, (byRole.get(outcome) ?? 0) + 1)
  }
}
console.log('| Linking word | Sentences (all goals accepted); what the writer did |\n| --- | --- |')
for (const [w, v] of [...table].sort((a, b) => b[1].rows - a[1].rows)) console.log(`| ${w} | ${v.rows} (${v.accepted}); ${Object.entries(v.outcomes).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')} |`)
console.log('\n| Outcome | Count |\n| --- | --- |')
for (const [k, n] of [...byRole].sort((a, b) => b[1] - a[1])) console.log(`| ${k} | ${n} |`)
