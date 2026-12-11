// Clause recall of a rules reading (meaning conservation B6, 2026-12-11): of the clauses the syntax reading holds, how many
// have their verb in some goal of the row. A clause is counted by its verb's base form (not "be", "have", "do" as
// auxiliaries or modals); it is covered when a goal of the same row holds that word as `concept` (a phrasal verb
// "find-out" covers "find"). Separately for the clauses that hang on a thing (the target of a relation from a nominal,
// or a conjunct of such a coordination: relative and linked clauses, what relcoord and relgap act on).
// No LLM; whether the arguments of a recovered clause are right is measured elsewhere (gold frame roles, references).
//   node tests/benchmark/semantic-goal/clause-recall.mjs <dir with syntax.<reader>.*.jsonl> <baseline.jsonl> [more baseline.jsonl …]
import {readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {parseWires} from '../../../lib/schema.mjs'
import {verbBase} from '../../../lib/goal-words.mjs'

const [dir, ...files] = process.argv.slice(2)
if (!dir || !files.length) { console.error('Usage: clause-recall.mjs <syntax dir> <baseline.jsonl> …'); process.exit(2) }
const syntax = new Map()
for (const f of readdirSync(dir).filter(f => /^syntax\..+\.jsonl$/u.test(f)))
  for (const line of readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); if (r.sop) syntax.set(r.text, r.sop) }
const SKIP = new Set(['be', 'have', 'do', 'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must'])

/** The clauses of one syntax circuit: [{lemma, onThing}]. */
function clausesOf(sop) {
  let wires
  try { wires = parseWires(sop) } catch { return [] }
  const byId = new Map(wires.map(w => [w.id, w])), val = (w, k) => w.slots.filter(([key]) => key === k).map(([, raw]) => raw)
  const onThing = new Set()
  for (const r of wires.filter(w => w.type === 'syntax.relation')) {
    const from = byId.get(val(r, 'from')[0]?.slice(1)), to = byId.get(val(r, 'to')[0]?.slice(1))
    if (from?.type !== 'syntax.nominal' || !to) continue
    if (to.type === 'syntax.clause') onThing.add(to.id)
    if (to.type === 'syntax.coordination') for (const c of val(to, 'conjunct')) onThing.add(c.slice(1))
  }
  return wires.filter(w => w.type === 'syntax.clause').flatMap(w => {
    const verb = val(w, 'verb').map(v => JSON.parse(v)).join(' ').trim().split(/\s+/u).at(-1)?.toLowerCase()
    if (!verb) return []
    const lemma = verbBase(verb).lemma
    return SKIP.has(lemma) ? [] : [{lemma, onThing: onThing.has(w.id)}]
  })
}

for (const file of files) {
  const rows = readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  const all = {clauses: 0, covered: 0}, thing = {clauses: 0, covered: 0}
  for (const r of rows) {
    const concepts = new Set((r.goals ?? []).flatMap(g => [...String(g.sop ?? g).matchAll(/concept="([^"]+)"/gu)].flatMap(m => [m[1], m[1].split('-')[0]])))
    for (const piece of r.pieces ?? [r.input]) for (const c of clausesOf(syntax.get(piece) ?? '')) {
      const hit = concepts.has(c.lemma)
      all.clauses++; all.covered += hit
      if (c.onThing) { thing.clauses++; thing.covered += hit }
    }
  }
  const pct = x => (100 * x.covered / Math.max(1, x.clauses)).toFixed(1)
  console.log(`${file}\n  clauses ${all.covered}/${all.clauses} = ${pct(all)}%; on a thing ${thing.covered}/${thing.clauses} = ${pct(thing)}%`)
}
