// brainVSS r0b: judged acceptability (GOAL) of readers' circuits on the fresh-f sample, with the levels exactly as
// tests/benchmark/syntax/lib.mjs levelOf counts them (the registry of judged circuits, the labels before the
// four-readers run, this experiment's Codex verdicts), by area.
//   node strategies/brainvss/r0b/goal.mjs export <judging dir> <name=file.jsonl> ...   the circuits no judge has seen,
//        as <dir>/part-<k>.csv (n, text, sop in normal form; four parts, one per Codex process) and <dir>/key.jsonl
//        (n -> text, core)
//   node strategies/brainvss/r0b/goal.mjs table <judging dir> <name=file.jsonl> ...    GOAL by area, the level changes
//        between consecutive strategies of the list; writes <dir>/goal.json and <dir>/goal.md
// The verdicts are <dir>/part-<k>.verdicts.jsonl (tests/benchmark/syntax/codex/judge-batch.mjs --mode full).
import {readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const L = await import(root + 'tests/benchmark/syntax/lib.mjs')
const runDir = RUNS + '/2026-11-29-fresh-f-four-readers'
const [what, dir, ...specs] = process.argv.slice(2)
mkdirSync(dir, {recursive: true})
const sample = L.readSample(join(runDir, 'sample.json.gz'))
const areaOf = new Map(sample.map(r => [r.text, r.id.startsWith('general/') ? 'general' : 'webmeet']))
const strategies = specs.map(s => { const [name, file] = s.split('='); return {name, rows: L.withCores(L.readJsonl(file))} })
for (const s of strategies) if (s.rows.length !== sample.length || s.rows.some((r, k) => r.text !== sample[k].text)) throw new Error(s.name + ' does not follow the sample')
const registry = L.readRegistry(L.defaultRegistryDir)
let present = null
const labelsNow = () => present ??= L.readLabels(L.syntacticDirOf(L.defaultRegistryDir))
const labelsBefore = L.readLabelsBefore(runDir, labelsNow)
// this experiment's verdicts, as the run verdicts levelOf reads: text -> core -> {grade, note}
const verdicts = new Map()
const keyFile = join(dir, 'key.jsonl')
const key = existsSync(keyFile) ? new Map(L.readJsonl(keyFile).map(o => [o.n, o])) : new Map()
for (const f of readdirSync(dir).filter(f => /^part-\d+\.verdicts\.jsonl$/u.test(f)).sort()) {
  for (const v of L.readJsonl(join(dir, f))) {
    const k = key.get(v.n); if (!k) continue
    const m = verdicts.get(k.text) ?? verdicts.set(k.text, new Map()).get(k.text)
    m.set(k.core, {grade: v.grade, note: v.note})
  }
}
const level = row => L.levelOf(row, registry, verdicts, labelsBefore, labelsNow)

if (what === 'export') {
  const seen = new Set([...key.values()].map(o => o.text + '\0' + o.core))
  let n = Math.max(0, ...key.keys()) + 1
  const fresh = []
  for (const s of strategies) for (const row of s.rows) {
    if (level(row) !== 'waiting') continue
    const k = row.text + '\0' + row.core; if (seen.has(k)) continue
    seen.add(k); fresh.push({n: n++, text: row.text, sop: row.normal, core: row.core})
  }
  const parts = readdirSync(dir).filter(f => /^part-\d+\.csv$/u.test(f)).length
  const size = Math.max(1, Math.ceil(fresh.length / 4))
  for (let i = 0; i < fresh.length; i += size) {
    const rows = fresh.slice(i, i + size)
    writeFileSync(join(dir, `part-${parts + i / size + 1}.csv`), L.writeCsv(['n', 'text', 'sop'], rows.map(r => [r.n, r.text, r.sop])))
  }
  writeFileSync(keyFile, [...key.values(), ...fresh.map(({n, text, core}) => ({n, text, core}))].map(o => JSON.stringify(o)).join('\n') + '\n')
  console.log(JSON.stringify({'circuits to judge': fresh.length, parts: Math.ceil(fresh.length / size)}))
} else if (what === 'table') {
  const out = {}, levels = {}
  for (const s of strategies) {
    const by = {all: {messages: 0, accepted: 0, rejected: 0, invalid: 0, waiting: 0}, webmeet: {messages: 0, accepted: 0, rejected: 0, invalid: 0, waiting: 0}, general: {messages: 0, accepted: 0, rejected: 0, invalid: 0, waiting: 0}}
    levels[s.name] = s.rows.map(level)
    s.rows.forEach((row, k) => {
      const lv = levels[s.name][k]
      for (const a of ['all', areaOf.get(row.text)]) {
        const x = by[a]; x.messages++
        if (lv === 'waiting') x.waiting++
        else if (L.GOAL_LEVELS.includes(lv)) x.accepted++
        else if (lv === 'L0') x.invalid++
        else x.rejected++
      }
    })
    for (const x of Object.values(by)) x.goal = +(100 * x.accepted / x.messages).toFixed(1)
    out[s.name] = by
  }
  const kind = lv => lv === 'waiting' ? 'waiting' : L.GOAL_LEVELS.includes(lv) ? 'accepted' : lv === 'L0' ? 'invalid' : 'rejected'
  const changes = {}
  for (let i = 1; i < strategies.length; i++) {
    const a = strategies[i - 1], b = strategies[i], c = {}
    a.rows.forEach((row, k) => {
      const t = kind(levels[a.name][k]) + ' -> ' + kind(levels[b.name][k])
      for (const ar of ['all', areaOf.get(row.text)]) { (c[ar] ??= {}); c[ar][t] = (c[ar][t] ?? 0) + 1 }
    })
    changes[a.name + ' -> ' + b.name] = c
  }
  let md = '| Reader | Area | Messages | Accepted (GOAL) | Rejected | Invalid | Waiting |\n| --- | --- | ---: | ---: | ---: | ---: | ---: |\n'
  for (const [name, by] of Object.entries(out)) for (const a of ['all', 'webmeet', 'general']) {
    const x = by[a]; md += `| ${name} | ${a} | ${x.messages} | ${x.goal}% (${x.accepted}) | ${x.rejected} | ${x.invalid} | ${x.waiting} |\n`
  }
  for (const [pair, c] of Object.entries(changes)) {
    md += `\n${pair}:\n\n| Change | all | webmeet | general |\n| --- | ---: | ---: | ---: |\n`
    for (const t of Object.keys(c.all).sort()) if (t.split(' -> ')[0] !== t.split(' -> ')[1]) md += `| ${t} | ${c.all[t] ?? 0} | ${c.webmeet?.[t] ?? 0} | ${c.general?.[t] ?? 0} |\n`
  }
  writeFileSync(join(dir, 'goal.json'), JSON.stringify({goal: out, changes}, null, 1))
  writeFileSync(join(dir, 'goal.md'), md)
  console.log(md)
} else throw new Error('first argument: export or table')
