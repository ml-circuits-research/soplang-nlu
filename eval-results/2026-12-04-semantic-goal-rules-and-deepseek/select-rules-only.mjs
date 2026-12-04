// Scratch: sentences with an accepted syntax circuit from every source (at most PER per source), converted by the rules
// baseline; kept when no decision had more than one candidate and no undecided linking key is left in the goals.
//   node select-rules-only.mjs <per-source> <out.jsonl> [salt] [exclude.jsonl ...]
// salt 'rules-only-v1' drew clean.jsonl; 'rules-only-v2' drew the held-out heldout-v2.jsonl (texts of clean.jsonl skipped).
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
const nlu = '/home/salboaie/work/sopworlds/soplang-nlu', general = '/home/salboaie/work/sopworlds/webmeet-dataset/syntactic/general'
const {readCsv} = await import(nlu + '/tests/benchmark/syntax/lib.mjs')
const {createGoalSession} = await import(nlu + '/lib/goal-session.mjs')
const {goalRules} = await import(nlu + '/strategies/goal-rules/index.mjs')
const {goalSchema} = await import(nlu + '/lib/semantic-goal.mjs')
const {unsafe} = await import(nlu + '/tests/benchmark/semantic-goal/sample.mjs')
const LINKING = new Set(goalSchema.order.slice(goalSchema.order.indexOf('depends') + 1))
const PER = Number(process.argv[2] ?? 60), ACCEPTED = new Set(['agreement', 'judge', 'written'])
const skip = new Set(['real-turns-pending', 'long-texts', 'gaps-2026-12-02', 'odd-sentences', 'real-word-variants'])
const SALT = process.argv[4] ?? 'rules-only-v1'
const excluded = new Set(process.argv.slice(5).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).input)))
const sha = t => createHash('sha256').update(SALT + '\0' + t).digest('hex')
const walk = d => readdirSync(d, {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.csv') ? [join(d, e.name)] : [])
const out = [], tally = {}
for (const source of readdirSync(general).filter(s => !skip.has(s)).sort()) {
  const rows = []
  for (const f of walk(join(general, source))) {
    const [h, ...rs] = readCsv(readFileSync(f, 'utf8')); const ti = h.indexOf('text'), si = h.indexOf('sop'), ai = h.indexOf('accepted_by')
    for (const r of rs) { const n = r[ti]?.split(/\s+/).filter(Boolean).length ?? 0
      if (r[si] && (ai < 0 || ACCEPTED.has(r[ai])) && n >= 4 && n <= 25 && !unsafe(r[ti]) && !excluded.has(r[ti])) rows.push({text: r[ti], sop: r[si]}) }
  }
  rows.sort((a, b) => sha(a.text).localeCompare(sha(b.text)))
  const t = tally[source] = {candidates: rows.length, tried: 0, clean: 0}
  for (const r of rows) {
    if (t.clean >= PER || t.tried >= PER * 6) break
    t.tried++
    const reader = {async propose() { return {candidates: [{sop: r.sop}], error: null} }}
    const session = await createGoalSession({strategy: goalRules, reader})
    try {
      const {goals, error} = await session.send({role: 'request', text: r.text})
      const decisions = session.memory.decisions ?? []
      const open = decisions.filter(d => d.count > 1).length
      const linking = goals.some(g => /\b([a-z]+)=/g.test(g.sop) && [...g.sop.matchAll(/\b([a-z]+)=/g)].some(m => LINKING.has(m[1])))
      if (!error && goals.length && !open && !linking) { t.clean++; out.push({source, context: '', input: r.text, syntax: r.sop, goals: goals.map(g => g.sop)}) }
    } catch {}
    await session.close()
  }
}
writeFileSync(process.argv[3], out.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(JSON.stringify(tally))
console.log(out.length, 'clean rows')
