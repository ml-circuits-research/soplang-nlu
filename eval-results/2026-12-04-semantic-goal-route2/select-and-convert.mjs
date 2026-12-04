// Route 2, step 1: draw NEW sentences with an accepted syntax circuit and convert each with the rules baseline.
//   node select-and-convert.mjs <out.jsonl> [--count 3000]
// Sources: every folder of webmeet-dataset/syntactic/general except real-turns-pending, long-texts, gaps-*,
// odd-sentences, real-word-variants; real-segments/<sub> counts as its own source. Accepted labels only (agreement,
// judge, written), 4 to 25 words, no credential or contact details, each text once (case-insensitive).
// Draw: real-segments sources give about half; at most 15% of the count from any one source; inside each half the
// sources take turns, each in SHA-256 order of a new salt and the text.
// Left out: texts of eval-results/2026-12-04-semantic-goal-train/ (all jsonl) and of the rules-and-deepseek sets, and
// the evaluation texts found by the held-out test of tests/benchmark/semantic-goal/select-sentences.mjs (copied here).
// Conversion: the logic of ../2026-12-04-semantic-goal-rules-and-deepseek/convert-rows.mjs (the text as one piece), but
// no row is dropped for open decisions: `open` = decisions with more than one candidate, `linking` = goals keep an
// undecided linking key.
// Output: {key, source, context: "", input, syntax, accepted_by, goals, open, linking, error}.
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {dirname, join, resolve} from 'node:path'
const nlu = '/home/salboaie/work/sopworlds/soplang-nlu', dataset = join(nlu, '../webmeet-dataset')
const {readCsv} = await import(nlu + '/tests/benchmark/syntax/lib.mjs')
const {rowKey, unsafe, wordCount} = await import(nlu + '/tests/benchmark/semantic-goal/sample.mjs')
const {createGoalSession} = await import(nlu + '/lib/goal-session.mjs')
const {goalRules} = await import(nlu + '/strategies/goal-rules/index.mjs')
const {goalSchema} = await import(nlu + '/lib/semantic-goal.mjs')
const args = process.argv.slice(2), out = resolve(args[0]), count = args.includes('--count') ? Number(args[args.indexOf('--count') + 1]) : 3000
const SALT = 'semantic-goal-route2-v1', ACCEPTED = new Set(['agreement', 'judge', 'written'])
const sha = t => createHash('sha256').update(SALT + '\0' + t, 'utf8').digest('hex')
const CAP = Math.floor(count * 0.15)

// ---- texts already used
const taken = new Set()
const used = [join(nlu, 'eval-results/2026-12-04-semantic-goal-train'), join(nlu, 'eval-results/2026-12-04-semantic-goal-rules-and-deepseek')]
const jsonl = d => readdirSync(d, {withFileTypes: true}).flatMap(e => e.isDirectory() ? jsonl(join(d, e.name)) : e.name.endsWith('.jsonl') ? [join(d, e.name)] : [])
for (const d of used) for (const f of jsonl(d)) for (const l of readFileSync(f, 'utf8').split('\n')) { if (!l.trim()) continue; try { const x = JSON.parse(l); if (x.input) taken.add(x.input.trim().toLowerCase()) } catch {} }

// ---- candidates per source
const general = join(dataset, 'syntactic/general'), seen = new Set(), bySource = new Map()
const skip = s => ['real-turns-pending', 'long-texts', 'odd-sentences', 'real-word-variants'].includes(s) || s.startsWith('gaps-')
function walk(folder, source) {
  for (const e of readdirSync(folder, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(folder, e.name)
    if (e.isDirectory()) { walk(path, source); continue }
    if (!e.name.endsWith('.csv')) continue
    const [h, ...rows] = readCsv(readFileSync(path, 'utf8')); const [t, s, a] = ['text', 'sop', 'accepted_by'].map(c => h.indexOf(c))
    for (const r of rows) {
      const text = (r[t] ?? '').trim(), sop = r[s] ?? '', how = a < 0 ? 'unknown' : r[a] ?? ''
      if (!text || !sop || (a >= 0 && !ACCEPTED.has(how))) continue
      const n = wordCount(text), lower = text.toLowerCase()
      if (n < 4 || n > 25 || seen.has(lower) || taken.has(lower) || unsafe(text)) continue
      seen.add(lower)
      if (!bySource.has(source)) bySource.set(source, [])
      bySource.get(source).push({source, text, sop, accepted_by: how, rank: sha(text)})
    }
  }
}
for (const e of readdirSync(general, {withFileTypes: true})) {
  if (!e.isDirectory() || skip(e.name)) continue
  if (e.name === 'real-segments') { for (const sub of readdirSync(join(general, e.name), {withFileTypes: true})) if (sub.isDirectory()) walk(join(general, e.name, sub.name), `real-segments/${sub.name}`) }
  else walk(join(general, e.name), e.name)
}
console.error(JSON.stringify(Object.fromEntries([...bySource].map(([s, l]) => [s, l.length]))), taken.size)
for (const l of bySource.values()) l.sort((a, b) => a.rank < b.rank ? -1 : 1)

// ---- draw: real-segments half, other half, sources taking turns, cap per source
function draw(limit, bad) {
  const picked = [], group = real => [...bySource.keys()].filter(s => s.startsWith('real-segments') === real).sort()
  const fill = (sources, want) => {
    const at = new Map(sources.map(s => [s, 0])), per = new Map(sources.map(s => [s, 0])), got = []
    let progress = true
    while (got.length < want && progress) {
      progress = false
      for (const s of sources) {
        if (got.length >= want || per.get(s) >= CAP) continue
        const list = bySource.get(s); let i = at.get(s)
        while (i < list.length && bad.has(list[i].text)) i++
        at.set(s, i + 1)
        if (i < list.length) { got.push(list[i]); per.set(s, per.get(s) + 1); progress = true }
      }
    }
    return got
  }
  const real = fill(group(true), Math.round(limit / 2))
  return [...real, ...fill(group(false), limit - real.length)]
}
// Held-out test copied from tests/benchmark/semantic-goal/select-sentences.mjs (this route's own folder is left out too).
const heldOutFolders = [join(dataset, 'nlu'), join(dataset, 'semantic-goal/real-pending-eval'),
  ...readdirSync(join(dataset, 'semantic-goal')).filter(n => /^benchmark-/u.test(n)).map(n => join(dataset, 'semantic-goal', n)), join(nlu, 'eval-results')]
function heldOut(texts) {
  const dir = join(dirname(out), '.select'); mkdirSync(dir, {recursive: true})
  const patterns = join(dir, 'patterns.txt'), forms = new Map()
  for (const t of texts) for (const f of new Set([t, JSON.stringify(t).slice(1, -1), t.replace(/"/gu, '""')])) forms.set(f, t)
  writeFileSync(patterns, [...forms.keys()].join('\n') + '\n')
  const q = p => `'${p.replace(/'/gu, `'\\''`)}'`
  const run = spawnSync('sh', ['-c', `grep -rhoF --include='*.csv' --include='*.jsonl' --include='*.json' --include='*.tsv' --include='*.txt' --exclude-dir='*semantic-goal-train*' --exclude-dir='*semantic-goal-route2*' -f ${q(patterns)} ${heldOutFolders.map(q).join(' ')} | sort -u`], {encoding: 'utf8', maxBuffer: 1 << 29})
  return new Set((run.stdout ?? '').split('\n').filter(Boolean).map(m => forms.get(m)).filter(Boolean))
}
const bad = new Set()
for (let round = 0; round < 6; round++) {
  const found = heldOut(draw(Math.ceil(count * 1.3), bad).map(c => c.text))
  for (const t of found) bad.add(t)
  if (!found.size) break
}
let picked = draw(count, bad)
const late = heldOut(picked.map(c => c.text)); picked = picked.filter(c => !late.has(c.text))
console.error(`${picked.length} drawn; ${bad.size + late.size} left out as held-out text`)

// ---- convert with the rules
const LINKING = new Set(goalSchema.order.slice(goalSchema.order.indexOf('depends') + 1))
const strategy = {...goalRules, piecesOf: text => { const p = goalRules.piecesOf(text); return p.some(x => x.attachment) ? p : [{text}] }}
const rows = []
for (const c of picked) {
  const reader = {async propose() { return {candidates: [{sop: c.sop}], error: null} }}
  const session = await createGoalSession({strategy, reader})
  let goals = [], open = 0, linking = false, error = null
  try {
    const res = await session.send({role: 'request', text: c.text})
    goals = res.goals.map(g => g.sop); error = res.error ? String(res.error.message ?? res.error) : null
    open = (session.memory.decisions ?? []).filter(d => d.count > 1).length
    linking = goals.some(g => [...g.matchAll(/\b([a-z]+)=/g)].some(m => LINKING.has(m[1])))
  } catch (e) { error = e.message }
  await session.close()
  rows.push({key: rowKey('', c.text), source: c.source, context: '', input: c.text, syntax: c.sop, accepted_by: c.accepted_by, goals, open, linking, error})
}
writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
const by = {}; for (const r of rows) by[r.source] = (by[r.source] ?? 0) + 1
console.log(JSON.stringify({rows: rows.length, withGoals: rows.filter(r => r.goals.length && !r.error).length, open0: rows.filter(r => !r.open).length, bySource: by}))
