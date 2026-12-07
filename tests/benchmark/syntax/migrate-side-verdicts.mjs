// Moves the syntax verdicts that were kept in side files of soplang-nlu (2026-11-29 to 2026-12-07) into the verdict
// store of the dataset (verdict-store.mjs: webmeet-dataset/annotations/syntax/v1/judged/), and publishes the accepted
// circuits that differ from their row's variants as further variants (L10). Idempotent: a verdict the store already
// holds for the same (text, core) with the same decision is a duplicate and is not written again; one with the other
// decision is a conflict, written and reported.
//   node --max-old-space-size=16000 tests/benchmark/syntax/migrate-side-verdicts.mjs [--dry-run] [--report <file.json>]
// SOURCES lists every side file, in the order they are read: the original judging of a run first, then the unions
// that later runs assembled from them (their lines are mostly duplicates). Each source names the store file its
// verdicts go to (`run`, which starts with the date of the run). Verdicts that hold only the core of a circuit take
// the circuit from the packet or pair files of the same work (`sopIndex`).
// Left out on purpose (listed in the report under `notMigrated`): judge calibration experiments (other models or
// prompt versions measured against verdicts the store already has), blind comparisons of pipelines (slots, no
// circuit per verdict), and the semantic-goal layer (not the syntax store).
import {spawnSync} from 'node:child_process'
import {existsSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {basename, dirname, join} from 'node:path'
import {packageRoot, readCsv, readRunVerdicts, readArguments} from './lib.mjs'
import {coreOf} from '../../../lib/syntax.mjs'
import {storeLine, readStore, writeVerdicts, publishVariants, judgeName} from './verdict-store.mjs'

const {named} = readArguments(process.argv.slice(2))
const dryRun = Boolean(named['dry-run'])
const R = join(packageRoot, 'eval-results'), L = join(packageRoot, '.local-data')
const jl = file => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(l => l.trim()).flatMap(l => { try { return [JSON.parse(l)] } catch { return [] } }) : []
const csvRows = file => { if (!existsSync(file)) return []; const [h, ...rows] = readCsv(readFileSync(file, 'utf8')); return rows.map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))) }
const ls = (dir, re) => existsSync(dir) ? readdirSync(dir).filter(f => re.test(f)).sort().map(f => join(dir, f)) : []
const DEEPSEEK = 'deepseek-v4-1-flash-1017 low (vibe), rules.md'
const CODEX = 'gpt-6.2-sol (codex)'
// a packet verdict names its model in the note of an acceptance ("accepted (first pass, <model>)"); otherwise the engine of its log
const packetJudge = (logFile, fallback) => {
  const first = existsSync(logFile) ? readFileSync(logFile, 'utf8').split('\n')[0] : ''
  const engine = /"engine":"(\w+)"/u.exec(first)?.[1]
  return engine === 'codex' ? CODEX : engine === 'vibe' ? DEEPSEEK : engine === 'claude' ? 'claude-opus' : fallback
}
const fromNote = (note, fallback) => { const m = /first pass, ([\w.-]+)\)/u.exec(note ?? ''); return m ? (m[1].startsWith('deepseek') ? DEEPSEEK : m[1] === 'gpt-6.2-sol' ? CODEX : m[1]) : fallback }

// ---- readers of the work formats; each yields raw verdicts {text, sop?, core?, grade, note, judge, route, readers|reader|source}
const resolved = file => jl(file)
/** index.jsonl ({file, n, text, core}) + NNNN.csv (n, text, sop) + NNNN.verdicts.jsonl ({n, grade, note}) */
function indexPackets(dir) {
  const out = [], csv = new Map()
  for (const r of jl(join(dir, 'index.jsonl'))) {
    if (!r.file) continue
    if (!csv.has(r.file)) csv.set(r.file, new Map(csvRows(join(dir, r.file)).map(x => [Number(x.n), x])))
  }
  const idx = new Map(jl(join(dir, 'index.jsonl')).map(r => [r.file + ' ' + r.n, r]))
  for (const vf of ls(dir, /^\d{4}\.verdicts\.jsonl$/u)) {
    const file = basename(vf).replace('.verdicts.jsonl', '.csv'), judge = packetJudge(vf.replace('.jsonl', '.log'), DEEPSEEK)
    for (const v of jl(vf)) {
      const r = idx.get(file + ' ' + v.n), row = csv.get(file)?.get(Number(v.n))
      if (r) out.push({text: r.text, core: r.core, sop: row?.text === r.text ? row.sop : undefined, grade: v.grade, note: v.note, judge: fromNote(v.note, judge), source: r.reader ?? r.readers})
    }
  }
  return out
}
/** X.csv (n, text, sop) + X.verdicts.jsonl, for every X of the folder */
function csvPackets(dir, csvName = name => name.replace('.verdicts.jsonl', '.csv'), fallback = DEEPSEEK) {
  const out = []
  for (const vf of ls(dir, /verdicts\.jsonl$/u)) {
    const rows = new Map(csvRows(join(dir, csvName(basename(vf)))).map(r => [Number(r.n), r]))
    const judge = packetJudge(vf.replace('.jsonl', '.log'), fallback)
    for (const v of jl(vf)) { const r = rows.get(Number(v.n)); if (r?.text) out.push({text: r.text, sop: v.sop && !rows.size ? v.sop : r.sop, grade: v.grade, note: v.note, judge: fromNote(v.note, judge)}) }
  }
  return out
}
/** a run of the item/packet protocol (key/items.jsonl, judging/packet-k + verdicts-k): the newest verdict of every circuit */
function itemsRun(dir, judge) {
  const out = []
  for (const [text, circuits] of readRunVerdicts(dir).verdicts) for (const [, v] of circuits) if (v.by === 'judge') out.push({text, sop: v.sop, grade: v.grade, note: v.note, judge, source: (v.sources ?? []).join('+')})
  return out
}
/** packets keyed by readingId (eval-results/2026-12-03-public-prompts/pack.mjs) */
async function publicPrompts(file, readingsDir, judge) {
  const {readings} = await import(join(R, '2026-12-03-public-prompts/pack.mjs'))
  const index = readings(readingsDir)
  return jl(file).flatMap(v => { const r = index.get(v.n); return r ? [{text: r.text, sop: r.sop, grade: v.grade, note: v.note, judge: v.judge === 'claude-opus-low' ? 'claude-opus low' : judge}] : [] })
}
/** official benchmark v2: verdicts keyed by the circuit ids of score-v2.mjs */
let v2circuits = null
function official2(file, judge) {
  if (!v2circuits) {
    const dump = join(L, 'official/v2-circuits.jsonl')
    if (!existsSync(dump)) {
      const r = spawnSync(process.execPath, ['--max-old-space-size=12000', join(packageRoot, 'tests/benchmark/syntax/official/score-v2.mjs'), join(R, '2026-12-04-official-2')], {env: {...process.env, DUMP_CIRCUITS: dump}, encoding: 'utf8'})
      if (r.status !== 0) throw Error('score-v2 dump failed: ' + r.stderr)
    }
    v2circuits = new Map(jl(dump).map(c => [c.id, c]))
  }
  return jl(file).flatMap(v => { const c = v2circuits.get(v.id); return c ? [{text: c.text, sop: c.sop, grade: v.grade, note: v.note, judge: v.judge === 'claude-opus-low' ? 'claude-opus low' : judge}] : [] })
}

// ---- the sources, in order: [run (store file name), reader, what produced it]
const C = (run, read, what) => ({run, read, what})
const union = (run, files, what) => C(run, () => files.flatMap(resolved), what)
const SOURCES = [
  C('2026-11-29-nlu-benchmark', () => itemsRun(join(R, '2026-11-29-nlu-benchmark'), CODEX), 'NLU benchmark of 2026-11-29, Codex Sol (judging/verdicts-k)'),
  C('2026-11-29-long-texts-codex', () => csvPackets(join(R, '2026-11-29-long-texts-codex/run/judge'), undefined, CODEX), 'held-out long texts, Codex'),
  C('2026-11-30-official-1', () => itemsRun(join(R, '2026-11-30-official-1'), CODEX), 'official benchmark v1 seed 1, Codex Sol (judging/verdicts-k)'),
  C('2026-12-03-public-prompts', async () => [...await publicPrompts(join(R, '2026-12-03-public-prompts/verdicts.jsonl'), join(R, '2026-12-03-public-prompts'), CODEX),
    ...await publicPrompts(join(R, '2026-12-03-public-prompts/segmented/verdicts.jsonl'), join(R, '2026-12-03-public-prompts/segmented'), CODEX),
    ...await publicPrompts(join(R, '2026-12-03-public-prompts/segmented/verdicts-codex-rubric-d4e9163e0b20.jsonl'), join(R, '2026-12-03-public-prompts/segmented'), CODEX)], 'public prompts (whole and segmented), Codex Sol'),
  C('2026-12-03-public-prompts-opus-low', async () => publicPrompts(join(R, '2026-12-03-public-prompts/segmented/verdicts-claude-opus-low.jsonl'), join(R, '2026-12-03-public-prompts/segmented'), 'claude-opus low'), 'public prompts segmented, Claude Opus low'),
  C('2026-12-03-first-reading', () => csvPackets(join(R, '2026-12-03-first-reading'), () => 'live-new-candidates.csv', CODEX), 'first-reading live candidates'),
  C('2026-12-04-official-2-codex', () => [...official2(join(R, '2026-12-04-official-2/judging/verdicts.jsonl'), CODEX), ...official2(join(L, 'official/real-import/newer-rubric-verdicts.jsonl'), CODEX)], 'official benchmark v2 seed 2 and its real turns, Codex Sol, rubric af788036606f'),
  C('2026-12-04-official-2-opus-low', () => official2(join(R, '2026-12-04-official-2/judging/verdicts-claude-opus-low.jsonl'), 'claude-opus low'), 'official v2, Claude Opus low (agreement check)'),
  C('2026-12-04-official-3-codex', () => resolved(join(R, '2026-12-04-official-3/judging/verdicts.jsonl')), 'official benchmark v3, Codex Sol'),
  C('2026-12-04-real-segments-dev', () => resolved(join(R, '2026-12-04-real-segments-dev/verdicts.jsonl')), 'real-segment dev set (evaluation only), Codex Sol'),
  C('2026-12-04-v12-real-segments', () => ['gsm8k', 'oasst2', 'wildchat'].flatMap(s => csvPackets(join(R, '2026-12-04-v12-real-segments/judging', s), n => n.replace('.verdicts.jsonl', '.judge.csv'), CODEX)), 'real segments read by v12, Codex'),
  C('2026-12-05-one-judge', () => resolved(join(R, '2026-12-05-one-judge/verdicts.jsonl')), 'official v3 judged again by one judge (DeepSeek Flash, majority of 3 votes where flipped)'),
  C('2026-12-05-ceiling', () => [...resolved(join(R, '2026-12-05-ceiling/ceiling-verdicts.jsonl')).map(v => ({...v, judge: fromNote(v.note, DEEPSEEK), source: v.origin})), ...csvPackets(join(R, '2026-12-05-ceiling/packets'))], 'ceiling study (training labels judged), DeepSeek Flash'),
  C('2026-12-05-qa-formaliser', () => { const rows = new Map(jl(join(R, '2026-12-05-qa-formaliser/judge/packets.jsonl')).map(r => [r.n, r])); return jl(join(R, '2026-12-05-qa-formaliser/judge/verdicts.jsonl')).flatMap(v => rows.get(v.n) ? [{...rows.get(v.n), grade: v.grade, note: v.note, judge: fromNote(v.note, DEEPSEEK), source: 'qa-formaliser'}] : []) }, 'question-answer formaliser pilot, DeepSeek Flash'),
  C('2026-12-01-e7b', () => csvPackets(join(L, 'brainvss/e7b/judge'), undefined, CODEX), 'e7b readings, Codex'),
  C('2026-12-06-reranker', () => [...['c19', 'c20', 'c21', 'c22'].flatMap(c => resolved(join(L, 'brainvss/reranker', c, 'seg-verdicts.jsonl'))),
    ...resolved(join(L, 'brainvss/reranker/c19/a1-verdicts.jsonl')), ...resolved(join(L, 'brainvss/reranker/c19/off-verdicts.jsonl')), ...resolved(join(L, 'brainvss/reranker/c19/derived/verdicts-all.jsonl'))], 'first-reading selector fitting (seg-dev candidates), DeepSeek Flash'),
  C('2026-12-06-ensemble-chooser', () => [...resolved(join(L, 'brainvss/ensemble/seg-ens-verdicts.jsonl')), ...resolved(join(R, '2026-12-06-ensemble-chooser/verdicts-new.jsonl'))], 'ensemble chooser fitting and official reads, DeepSeek Flash'),
  C('2026-12-06-ensemble-c22', () => [...resolved(join(L, 'brainvss/ensemble-c22/seg-ens-verdicts.jsonl')), ...resolved(join(R, '2026-12-06-ensemble-c22/verdicts-new.jsonl'))], 'ensemble chooser c22, DeepSeek Flash'),
  C('2026-12-06-c20-c21', () => resolved(join(R, '2026-12-06-c20-c21/verdicts-scored.jsonl')), 'c20, c21 official reads, DeepSeek Flash'),
  C('2026-12-06-rvss-segmenter', () => resolved(join(R, '2026-12-06-rvss-segmenter/verdicts-scored.jsonl')), 'rVSS with segmenter, DeepSeek Flash'),
  C('2026-12-06-long-piece-cuts', () => resolved(join(R, '2026-12-06-long-piece-cuts/verdicts-new.jsonl')), 'long-piece cuts, DeepSeek Flash'),
  C('2026-12-06-c22-pretrained-seg', () => resolved(join(R, '2026-12-06-c22-pretrained-seg/verdicts-cut.jsonl')), 'c22 with pretrained segmenter, DeepSeek Flash'),
  C('2026-12-06-short-cuts-abbr', () => [...resolved(join(R, '2026-12-06-short-cuts-abbr/verdicts-abbr.jsonl')), ...resolved(join(R, '2026-12-06-short-cuts-abbr/verdicts-short.jsonl'))], 'short cuts and abbreviations, DeepSeek Flash'),
  C('2026-12-06-small-fixes-stack', () => resolved(join(R, '2026-12-06-small-fixes-stack/verdicts-new.jsonl')), 'small fixes stack, DeepSeek Flash'),
  C('2026-12-06-official-4-s230325456', () => resolved(join(R, '2026-12-06-official-4-s230325456/verdicts-new.jsonl')), 'official v4 seed 230325456: local Qwen, its rejections to DeepSeek Flash'),
  C('2026-12-06-noise-revisit', () => [...['r', 'off', 'seg-sel', 'seg-ens'].flatMap(d => resolved(join(R, '2026-12-06-noise-revisit/judge', d, 'verdicts.jsonl'))),
    ...resolved(join(L, 'brainvss/reranker/c23/seg-verdicts.jsonl')), ...resolved(join(L, 'brainvss/ensemble-c23/seg-ens-verdicts.jsonl'))], 'c23 (hybrid judge: local Qwen, its rejections once to DeepSeek Flash)'),
  C('2026-12-07-c24', () => [...ls(join(R, '2026-12-07-c24/judge'), /./u).flatMap(d => resolved(join(d, 'verdicts.jsonl'))),
    ...resolved(join(L, 'brainvss/reranker/c24/seg-verdicts.jsonl')), ...resolved(join(L, 'brainvss/ensemble-c24/seg-ens-verdicts.jsonl'))], 'c24 (hybrid judge)'),
  // raw packets of the runs above: only verdicts that no resolved file holds (a pair judged 3 times keeps its majority there)
  C('2026-12-06-packets-recovered', () => [
    ...ls(join(R, '2026-12-05-one-judge/packets'), /./u), ...ls(join(R, '2026-12-06-reranker/packets'), /./u), ...ls(join(R, '2026-12-06-ensemble-chooser/packets'), /./u),
    ...ls(join(R, '2026-12-06-ensemble-c22/packets'), /./u), ...ls(join(R, '2026-12-06-small-fixes-stack/packets'), /./u), ...ls(join(R, '2026-12-06-official-4-s230325456/packets'), /./u),
    join(R, '2026-12-06-c19-diagnosis/packets/a1'), join(R, '2026-12-06-c21-diagnosis/packets/b1'), join(R, '2026-12-06-link-question/packet'),
    ...['r', 'off', 'seg-sel', 'seg-ens'].map(d => join(R, '2026-12-06-noise-revisit/judge', d, 'ds')), ...ls(join(R, '2026-12-07-c24/judge'), /./u).map(d => join(d, 'ds')),
  ].filter(d => existsSync(join(d, 'index.jsonl'))).flatMap(indexPackets), 'DeepSeek packets whose verdict no resolved file kept', {packets: true}),
  union('2026-12-06-unions-recovered', [
    join(R, '2026-12-06-noise-revisit/scratch/verdicts-c23.jsonl'), join(R, '2026-12-06-noise-revisit/scratch/verdicts-r.jsonl'),
    ...ls(join(R, '2026-12-07-c24/scratch'), /^verdicts-.*\.jsonl$/u),
    ...['2026-12-06-c21-diagnosis', '2026-12-06-c22-pretrained-seg', '2026-12-06-ensemble-c22', '2026-12-06-ensemble-chooser', '2026-12-06-long-piece-cuts', '2026-12-06-short-cuts-abbr', '2026-12-06-small-fixes-stack'].flatMap(d => ls(join(R, d, 'scratch'), /^verdicts-.*\.jsonl$/u)),
    ...ls(join(L, 'official-v4/2026-12-06-official-4-s230325456'), /^verdicts-.*\.jsonl$/u),
  ], 'unions of the verdicts above that later runs assembled (scratch/verdicts-*.jsonl, .local-data/official-v4)'),
]
// the packets source may only fill pairs no other source holds: majority of its votes per pair
SOURCES.find(s => s.run === '2026-12-06-packets-recovered').packets = true

const NOT_MIGRATED = {
  'judge calibration (other models, prompt versions; circuits already judged in the store)': ['.local-data/brainvss/vibe-judge/calibration/*', '.local-data/brainvss/claude-judge/*', '.local-data/judge-audit-sonnet/*', 'eval-results/2026-12-06-local-judge/runs/*'],
  'blind comparisons of pipelines by slot (no circuit per verdict)': ['eval-results/2026-12-05-*/strict-judge/*'],
  'already in the store (published 2026-11-29/30)': ['.local-data/bulk-general/codex/step-*', 'eval-results/2026-11-29-bulk-general/pick-check'],
  'copies of eval-results folders': ['.local-data/brainvss/e1/snap-*', '.local-data/official/*/frozen*', '.local-data/spacy-official-review/2026-11-30-official-1'],
  'model answer cache, not verdicts': ['.local-data/local-judge/cache'],
  'semantic-goal layer, not syntax': ['eval-results/2026-12-04-semantic-goal-*'],
}

// ---- circuits for verdicts that hold only a core
const needSop = []
const raw = []
for (const s of SOURCES) {
  const list = await s.read()
  for (const v of list) {
    if (!v || typeof v.text !== 'string' || !v.grade) continue
    raw.push({v, s})
    if (typeof v.sop !== 'string' && typeof v.core === 'string') needSop.push(v)
  }
  console.error(`${s.run}: ${list.length} raw verdicts`)
}
if (needSop.length) {
  const texts = new Set(needSop.map(v => v.text)), index = new Map()
  const add = (text, sop) => { if (!texts.has(text) || typeof sop !== 'string') return; const k = text + '\0'; const list = index.get(k) ?? index.set(k, []).get(k); if (!list.some(x => x.sop === sop)) list.push({sop}) }
  const scan = file => { for (const r of jl(file)) { if (typeof r.text !== 'string') continue; add(r.text, r.sop); for (const s of r.readings ?? []) add(r.text, typeof s === 'string' ? s : s?.sop); for (const s of r.candidates ?? []) add(r.text, typeof s === 'string' ? s : s?.sop) } }
  const walk = (dir, depth = 0) => { if (!existsSync(dir) || depth > 4) return; for (const e of readdirSync(dir, {withFileTypes: true})) { const p = join(dir, e.name)
    if (e.isDirectory()) { if (!/^(snap-|frozen|cache|logs|model|runs$)/u.test(e.name)) walk(p, depth + 1) }
    else if (e.name.endsWith('.jsonl') && statSync(p).size < 2e9) scan(p)
    else if (/^\d{4}\.csv$/u.test(e.name)) for (const r of csvRows(p)) add(r.text, r.sop) } }
  for (const d of ['brainvss/reranker', 'brainvss/ensemble', 'brainvss/ensemble-c22', 'brainvss/ensemble-c23', 'brainvss/ensemble-c24', 'official-v4']) walk(join(L, d))
  for (const d of readdirSync(R).filter(d => d >= '2026-12-05' && !/semantic-goal/u.test(d))) walk(join(R, d))
  for (const v of needSop) {
    for (const c of index.get(v.text + '\0') ?? []) {
      c.core ??= coreOf(v.text, c.sop) ?? ''
      if (c.core === v.core) { v.sop = c.sop; break }
      c.normal ??= storeLine({text: v.text, sop: c.sop, grade: 'L8'}, {run: 'x'})?.core ?? ''
      if (c.normal === v.core) { v.sop = c.sop; break }
    }
  }
}

// ---- normalise, de-duplicate and write
const report = {date: new Date().toISOString(), dryRun, sources: {}, totals: {raw: raw.length, noCircuit: 0, notVerdict: 0, written: 0, duplicates: 0, conflicts: 0}, conflicts: [], notMigrated: NOT_MIGRATED}
const lines = new Map()   // run -> store lines
const packetVotes = new Map()   // text\0core -> [line] for the packets source
for (const {v, s} of raw) {
  if (typeof v.sop !== 'string') { report.totals.noCircuit++; (report.sources[s.run] ??= {what: s.what}).noCircuit = (report.sources[s.run].noCircuit ?? 0) + 1; continue }
  const line = storeLine({...v, judge: judgeName(v.judge, v.route)}, {run: s.run})
  if (!line) { report.totals.notVerdict++; continue }
  if (s.packets) { const k = line.text + '\0' + line.core; (packetVotes.get(k) ?? packetVotes.set(k, []).get(k)).push(line); continue }
  ;(lines.get(s.run) ?? lines.set(s.run, []).get(s.run)).push(line)
}
const held = new Set([...lines.values()].flat().map(l => l.text + '\0' + l.core))
const recovered = []
for (const [k, votes] of packetVotes) {
  if (held.has(k)) continue
  const acc = votes.filter(v => v.verdict === 'accepted').length
  recovered.push(acc * 2 > votes.length ? votes.find(v => v.verdict === 'accepted') : votes.find(v => v.verdict === 'rejected') ?? votes[0])
}
lines.set('2026-12-06-packets-recovered', recovered)
const all = [...lines.values()].flat()
const store = readStore({texts: new Set(all.map(l => l.text))})
console.error(`store: ${store.rows} lines of these texts`)
const published = []
// A verdict of the one-judge era (2026-12-05 on: DeepSeek Flash, then local Qwen with DeepSeek for its rejections) that
// disagrees with a verdict of the earlier protocol (Codex, Claude) judged the circuit again under the new rules: it
// supersedes that line (README of the store: "judged again because the judges' rules changed").
const OLD_PROTOCOL = /^(gpt-|codex|claude)/u
function supersede(line, before) {
  if (line.run < '2026-12-05' || OLD_PROTOCOL.test(line.judge)) return null
  const old = before.filter(o => o.verdict !== line.verdict)
  return old.length && old.every(o => OLD_PROTOCOL.test(o.judge ?? '')) ? old[old.length - 1].file : null
}
for (const s of SOURCES) {
  const list = lines.get(s.run) ?? []
  const r = writeVerdicts(list, {run: s.run, store, dryRun, supersede})
  report.sources[s.run] = {...report.sources[s.run], what: s.what, lines: list.length, written: r.written, duplicates: r.duplicates, conflicts: r.conflicts.length, file: r.file}
  report.totals.written += r.written; report.totals.duplicates += r.duplicates; report.totals.conflicts += r.conflicts.length
  for (const c of r.conflicts) report.conflicts.push(c)
  // what this source added; with the duplicates of a source, its accepted circuits are offered again (publishing is idempotent)
  for (const l of list) published.push(l)
  console.error(`${s.run}: ${list.length} verdicts, ${r.written} written, ${r.duplicates} duplicates, ${r.conflicts.length} conflicts`)
}
const short = j => /qwen/u.test(j ?? '') && !/deepseek/u.test(j) ? 'qwen' : /deepseek/u.test(j ?? '') ? 'deepseek' : /gpt|codex/u.test(j ?? '') ? 'codex' : /claude/u.test(j ?? '') ? 'claude' : j
report.conflictKinds = {}
for (const c of report.conflicts) { const k = [...new Set(c.before.map(b => short(b.judge)))].join('+') + ' -> ' + short(c.now.judge) + (c.now.supersedes ? ' (supersedes)' : ''); report.conflictKinds[k] = (report.conflictKinds[k] ?? 0) + 1 }
const offered = new Map()
for (const l of published) if (l.verdict === 'accepted' && !conflicted(l) && !offered.has(l.text + '\0' + l.core)) offered.set(l.text + '\0' + l.core, l)
report.variants = publishVariants([...offered.values()], {dryRun})
function conflicted(l) { return store.history.get(l.text + '\0' + l.core)?.some(o => o.verdict === 'rejected') }
console.error('variants: ' + JSON.stringify(report.variants))
if (named.report) writeFileSync(named.report, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({totals: report.totals, conflictKinds: report.conflictKinds, variants: report.variants}))
