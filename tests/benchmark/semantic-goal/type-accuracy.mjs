// Type accuracy of the rules baseline on the converted labels (the 20 wire types; column `typed` of the dataset CSVs,
// written by convert-types.mjs): each written goal is paired with the rules' goal that says the same thing (the same
// content words on the goal wire: concept and names, or for a request said as a wish the wanted action), and the types
// of their goal wires are compared. query and task count as one (settled case 18).
//   node tests/benchmark/semantic-goal/type-accuracy.mjs <baseline.jsonl> <labels.csv or folder> [--origin benchmark-1] [--out report.json]
// Rows are found by their text (context and input). A folder means every CSV under it; --origin keeps only the rows
// whose column `origin` has that value (the eval pool keeps where each row came from in that column).
import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {readCsv} from '../syntax/lib.mjs'
import {parseGoalCircuit, valuesOf} from '../../../lib/semantic-goal.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [baselineFile, labelsFile] = files
const baseline = new Map(readFileSync(resolve(baselineFile), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => [r.context + '\0' + r.input, r]))
const csvFiles = p => statSync(p).isDirectory() ? readdirSync(p).sort().flatMap(f => csvFiles(join(p, f))) : p.endsWith('.csv') ? [p] : []
// every row as {name: cell}; `header` lists every column name met
const header = [], rows = []
for (const f of csvFiles(resolve(labelsFile))) {
  const [h, ...body] = readCsv(readFileSync(f, 'utf8'))
  for (const n of h) if (!header.includes(n)) header.push(n)
  for (const cells of body) if (cells.length >= 2 && (!named.origin || cells[h.indexOf('origin')] === named.origin)) rows.push(Object.fromEntries(h.map((n, i) => [n, cells[i] ?? ''])))
}

const typeOf = sop => { try { return parseGoalCircuit(sop)[0]?.type.replace('semantic-goal.', '') ?? null } catch { return null } }
const same = t => t === 'task' ? 'query' : t
/** The content words of the goal wire: concept and names, lower case. */
const words = sop => { try { const g = parseGoalCircuit(sop)[0]; return new Set(valuesOf(g).filter(([k]) => k === 'concept' || k === 'name').map(([, v]) => v.toLowerCase())) } catch { return new Set() } }

const t = {rowsFound: 0, written: 0, paired: 0, typeAgree: 0, newTypeWritten: 0, newTypePaired: 0, newTypeAgree: 0, byType: {}, confusion: {}}
const FIRST_SIX = new Set(['info', 'query', 'task', 'constraint', 'expressive', 'attachment'])
for (const row of rows) {
  const b = baseline.get(row.context + '\0' + row.input)
  if (!b) continue
  t.rowsFound++
  const typed = row.typed ? JSON.parse(row.typed) : {}
  const written = header.filter(h => /^goal\d+$/u.test(h) && row[h]).map(h => typed[h] ?? row[h])
  const free = b.goals.map(sop => ({sop, used: false, words: words(sop), type: typeOf(sop)}))
  for (const sop of written) {
    const type = typeOf(sop), mine = words(sop)
    t.written++
    const isNew = !FIRST_SIX.has(type)
    if (isNew) t.newTypeWritten++
    t.byType[type] ??= {written: 0, paired: 0, agree: 0}
    t.byType[type].written++
    if (!mine.size) continue
    const match = free.filter(f => !f.used && [...mine].every(w => f.words.has(w)))
    const pick = match.find(f => same(f.type) === same(type)) ?? match[0]
    if (!pick) continue
    pick.used = true
    t.paired++; t.byType[type].paired++
    if (isNew) t.newTypePaired++
    const agree = same(pick.type) === same(type)
    if (agree) { t.typeAgree++; t.byType[type].agree++; if (isNew) t.newTypeAgree++ }
    else { const c = `${type} written, ${pick.type} by the rules`; t.confusion[c] = (t.confusion[c] ?? 0) + 1 }
  }
}
const pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null
const report = {...t, typeAgreePct: pct(t.typeAgree, t.paired), newTypeAgreePct: pct(t.newTypeAgree, t.newTypePaired),
  confusion: Object.fromEntries(Object.entries(t.confusion).sort((a, b) => b[1] - a[1]))}
if (named.out) writeFileSync(resolve(named.out), JSON.stringify(report, null, 1) + '\n')
console.log(JSON.stringify(report, null, 1))
