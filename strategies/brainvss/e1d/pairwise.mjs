// brainVSS E1d steps 3 and 4: judged levels of readers' circuits on fresh sample f, compared message by message.
// Levels are levelOf (tests/benchmark/syntax/lib.mjs) with the registry, the four-readers run's labels-before and run
// verdicts, and the Codex verdicts of the judging folders given (<dir>/key.jsonl + part-*.verdicts.jsonl; the first folder
// is this experiment's own, where new parts are written).
//   node --max-old-space-size=24000 pairwise.mjs export <dirs> <name=file.jsonl>... [--both-fail a,b]
//        the circuits no judge has settled, as <dir>/part-<k>.csv (3 parts); --both-fail: only on messages where readers a
//        and b are both judged unacceptable
//   node --max-old-space-size=24000 pairwise.mjs table <dirs> <name=file.jsonl>... [--pairs a:b,...] [--by file.jsonl:field] [--out x.json]
//        GOAL by area, and for each pair a:b the message-by-message outcome (both acceptable, only a, only b, neither),
//        also split by the value of a field of another file (e.g. word_keys_changed of b1keys.py)
//   node --max-old-space-size=24000 pairwise.mjs third <dirs> spacy=<f> second=<f> third=<f> [--out x.json]
//        the third reader's unique judged rescues: messages where spaCy and the second reader are both unacceptable and the
//        third reader's circuit is accepted; and what a third-reading slot would cost (messages where it adds a reading)
// <dirs>: comma-separated judging folders.
import {writeFileSync, existsSync, readdirSync, mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {RUNS} from '../../../lib/local-paths.mjs'
const root = '/home/salboaie/work/sopworlds/soplang-nlu/'
const L = await import(root + 'tests/benchmark/syntax/lib.mjs')
const runDir = RUNS + '/2026-11-29-fresh-f-four-readers'
const args = process.argv.slice(2), named = {}, pos = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else pos.push(args[i]) }
const [what, dirsArg, ...specs] = pos
const dirs = dirsArg.split(','); mkdirSync(dirs[0], {recursive: true})
const sample = L.readSample(join(runDir, 'sample.json.gz'))
const areaOf = new Map(sample.map(r => [r.text, r.id.startsWith('general/') ? 'general' : 'webmeet']))
const strategies = specs.map(s => {
  const [name, file] = s.split('='); const m = new Map(L.withCores(L.readJsonl(file)).map(r => [r.text, r]))
  return {name, rows: sample.map(x => m.get(x.text) ?? {text: x.text, sop: null, core: null, normal: null})}
})
const registry = L.readRegistry(L.defaultRegistryDir)
let present = null
const labelsNow = () => present ??= L.readLabels(L.syntacticDirOf(L.defaultRegistryDir))
const labelsBefore = L.readLabelsBefore(runDir, labelsNow)
const {verdicts: runV} = L.readRunVerdicts(runDir)
// the run's verdicts, then each judging folder's verdicts for circuits the run did not settle
const verdicts = new Map()
for (const [text, m] of runV) verdicts.set(text, new Map(m))
const keys = []
for (const d of dirs) {
  const kf = join(d, 'key.jsonl'); if (!existsSync(kf)) { keys.push(new Map()); continue }
  const key = new Map(L.readJsonl(kf).map(o => [o.n, o])); keys.push(key)
  for (const f of readdirSync(d).filter(f => /^part-\d+\.verdicts\.jsonl$/u.test(f)).sort()) {
    for (const v of L.readJsonl(join(d, f))) {
      const k = key.get(v.n); if (!k) continue
      const m = verdicts.get(k.text) ?? verdicts.set(k.text, new Map()).get(k.text)
      // rejudge: a verdict of these folders also counts for a circuit that is a label nobody judged (levelOf would call it L9)
      if (!m.has(k.core)) m.set(k.core, {grade: v.grade, note: v.note, rejudge: true})
    }
  }
}
const level = row => L.levelOf(row, registry, verdicts, labelsBefore, labelsNow)
const kind = lv => lv === 'waiting' ? 'waiting' : L.GOAL_LEVELS.includes(lv) ? 'accepted' : lv === 'L0' ? 'invalid' : 'rejected'
const levels = Object.fromEntries(strategies.map(s => [s.name, s.rows.map(level)]))
const byName = Object.fromEntries(strategies.map(s => [s.name, s]))
const ok = (name, k) => kind(levels[name][k]) === 'accepted'
const bad = (name, k) => ['rejected', 'invalid'].includes(kind(levels[name][k]))

if (what === 'export') {
  const own = keys[0]; const seen = new Set([...own.values()].map(o => o.text + '\0' + o.core))
  let n = Math.max(0, ...own.keys()) + 1
  const [a, b] = named['both-fail'] ? named['both-fail'].split(',') : []
  const fresh = []
  for (const s of strategies) s.rows.forEach((row, k) => {
    if (a && !(bad(a, k) && bad(b, k))) return
    if (levels[s.name][k] !== 'waiting') return
    const id = row.text + '\0' + row.core; if (seen.has(id)) return
    seen.add(id); fresh.push({n: n++, text: row.text, sop: row.normal, core: row.core})
  })
  const have = readdirSync(dirs[0]).filter(f => /^part-\d+\.csv$/u.test(f)).length
  const size = Math.max(1, Math.ceil(fresh.length / 3))
  for (let i = 0; i < fresh.length; i += size) writeFileSync(join(dirs[0], `part-${have + i / size + 1}.csv`), L.writeCsv(['n', 'text', 'sop'], fresh.slice(i, i + size).map(r => [r.n, r.text, r.sop])))
  writeFileSync(join(dirs[0], 'key.jsonl'), [...own.values(), ...fresh.map(({n, text, core}) => ({n, text, core}))].map(o => JSON.stringify(o)).join('\n') + '\n')
  console.log(JSON.stringify({'circuits to judge': fresh.length, parts: Math.ceil(fresh.length / size)}))
} else if (what === 'table') {
  const out = {goal: {}, pairs: {}}
  for (const s of strategies) {
    const by = {}
    s.rows.forEach((row, k) => {
      for (const a of ['all', areaOf.get(row.text)]) { const x = by[a] ??= {messages: 0, accepted: 0, rejected: 0, invalid: 0, waiting: 0}; x.messages++; x[kind(levels[s.name][k])]++ }
    })
    for (const x of Object.values(by)) x['GOAL %'] = +(100 * x.accepted / x.messages).toFixed(1)
    out.goal[s.name] = by
  }
  let byField = null
  if (named.by) { const [f, field] = named.by.split(':'); const m = new Map(L.readJsonl(f).map(o => [o.text, o[field]])); byField = {field, of: text => m.get(text)} }
  for (const pair of (named.pairs ?? '').split(',').filter(Boolean)) {
    const [a, b] = pair.split(':'); const t = {}
    sample.forEach((x, k) => {
      const ka = kind(levels[a][k]), kb = kind(levels[b][k])
      if (ka === 'waiting' || kb === 'waiting') return
      const sameCore = byName[a].rows[k].core === byName[b].rows[k].core
      const outcome = sameCore ? 'same circuit' : ok(a, k) && ok(b, k) ? 'both accepted' : ok(a, k) ? `only ${a} accepted` : ok(b, k) ? `only ${b} accepted` : 'neither accepted'
      const groups = ['all', areaOf.get(x.text)]
      if (byField) { const v = byField.of(x.text); groups.push(`${byField.field}=${v === undefined ? 'none' : Math.min(v, 3) + (v >= 3 ? '+' : '')}`) }
      for (const g of groups) { (t[g] ??= {}); t[g][outcome] = (t[g][outcome] ?? 0) + 1 }
    })
    out.pairs[pair] = t
  }
  if (named.out) writeFileSync(named.out, JSON.stringify(out, null, 1))
  console.log(JSON.stringify(out, null, 1))
} else if (what === 'third') {
  const S = 'spacy', R = 'second', T = 'third', res = {}
  sample.forEach((x, k) => {
    for (const a of ['all', areaOf.get(x.text)]) {
      const r = res[a] ??= {messages: 0, 'both fail': 0, 'both fail, third valid and new': 0, 'both fail, third accepted (unique rescue)': 0, 'both fail, third rejected': 0,
        'both fail, third waiting': 0, 'third differs from both (a third reading would be added)': 0, 'third differs from both, spaCy and second disagree': 0,
        'unique rescues where spaCy and second disagree': 0, 'third accepted': 0, 'third waiting': 0}
      r.messages++
      const cs = byName[S].rows[k].core, cr = byName[R].rows[k].core, ct = byName[T].rows[k].core
      if (ok(T, k)) r['third accepted']++
      if (kind(levels[T][k]) === 'waiting') r['third waiting']++
      const nw = ct && ct !== cs && ct !== cr
      if (nw) { r['third differs from both (a third reading would be added)']++; if (cs !== cr) r['third differs from both, spaCy and second disagree']++ }
      if (bad(S, k) && bad(R, k)) {
        r['both fail']++
        if (nw) {
          r['both fail, third valid and new']++
          const kt = kind(levels[T][k])
          if (kt === 'accepted') { r['both fail, third accepted (unique rescue)']++; if (cs !== cr) r['unique rescues where spaCy and second disagree']++ }
          else if (kt === 'waiting') r['both fail, third waiting']++
          else r['both fail, third rejected']++
        }
      }
    }
  })
  if (named.out) writeFileSync(named.out, JSON.stringify(res, null, 1))
  console.log(JSON.stringify(res, null, 1))
} else throw new Error('first argument: export, table or third')
