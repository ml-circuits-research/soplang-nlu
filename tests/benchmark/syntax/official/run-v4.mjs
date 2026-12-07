// Official benchmark v4 (owner decision 2026-12-06): a FRESH random draw at every run, the four supported strategies
// read the same draw, one judge, L10 published at the end.
//   node --max-old-space-size=8000 tests/benchmark/syntax/official/run-v4.mjs <step> [--seed S] [--date D] [--run dir]
// Steps (each can be run again; it keeps what exists):
//   prepare  draw 10% (SOP_V4_SHARE, default 0.1) of the NLU messages (webmeet-dataset/nlu, long texts left out) and the same share of the held-out real turns
//            (the eval-only pool of v2: eval-results/2026-12-04-official-2/real/sample.jsonl), with a new seed (random
//            when --seed is not given); cut the turns into pieces as v3 (readerInput segments, literal blocks left out,
//            at most 12 pieces per turn, a seeded choice when more). Writes nlu.csv, pieces.csv, read.csv, build.json.
//   read     the four strategies (spacy, rvss, brainvss, combvss) read every distinct text of read.csv, one strategy at a
//            time, in CPU shards (read-v4.mjs) -> readers/<strategy>.<i>-of-<k>.jsonl
//   judge    the (text, circuit core) pairs without a verdict in the verdict store go to DeepSeek
//            deepseek-v4-1-flash-1017 through Vibe (effort low, rules tests/benchmark/syntax/rules.md, 50 rows per call,
//            3 calls at a time, < /dev/null): first pass packets/p1; a new verdict that flips the expected acceptance is
//            judged twice more (packets/r2, r3; majority kept). Refuses when the estimate is above --max-usd (25).
//            Writes verdicts-new.jsonl (the run's new verdicts, in git) and cost.json.
//   score    score-v3.mjs with --verdicts <store + this run's new verdicts> -> results.md, results.json
//   publish  every one-judge accepted circuit of an NLU message (all runs' verdicts) that is no variant yet becomes a
//            variant (sop2, sop3; the label stays primary) in webmeet-dataset/nlu; published.json. Real pieces are
//            evaluation only: their accepted circuits stay in the verdict store. Check and commit the dataset after it
//            (cd ../webmeet-dataset && node tools/layers.mjs check).
//   report   README.md of the run: the four columns, the frozen v3 one-judge numbers beside them, speed, cost, publish;
//            text after the line <!-- notes --> is kept when it is written again
//   all      prepare, read, judge, score, publish, report
// The verdict store (one judge, last file wins; v4 runs only fill pairs it lacks): see BASE_VERDICTS below.
// Expected acceptance, for the 3 votes: an NLU circuit is expected accepted when it is a variant of the NLU label; a real
// piece circuit is expected to have the acceptance of the same strategy's official v3 reading of the text (REFERENCE);
// a pair with no expectation keeps its single verdict.
import {spawn, spawnSync} from 'node:child_process'
import {randomInt} from 'node:crypto'
import {appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {basename, join, resolve} from 'node:path'
import {coreOf, readerInput, wordsOf} from '../../../../lib/syntax.mjs'
import {nluMessages, drawShare, addNluVariant} from './official-lib.mjs'
import {packageRoot, readCsv, readJsonl, readLabels, writeLabels, writeCsv, isVariant, labelLine} from '../lib.mjs'

export const STRATEGIES = ['spacy', 'rvss', 'brainvss', 'combvss']
const SHARE = Number(process.env.SOP_V4_SHARE ?? 0.1), CAP = 12
const SHARDS = {spacy: 8, rvss: 12, brainvss: 12, combvss: 12}
const results = join(packageRoot, 'eval-results'), dataset = resolve(packageRoot, '../webmeet-dataset'), nluDir = join(dataset, 'nlu')
const REAL_POOL = join(results, '2026-12-04-official-2/real/sample.jsonl')
const V3 = join(results, '2026-12-04-official-3')
// the v3 reading of the same strategy, for the expected acceptance of a real piece
const REFERENCE = {spacy: 'spacy-lab', rvss: 'rvss-d22seg', brainvss: 'brainvss-c22-cut', combvss: 'brainvss-c22-ens-paren-line'}
// one-judge verdict files in git, in order (a later file wins), then the latest local union if present
const BASE_VERDICTS = ['2026-12-06-short-cuts-abbr/verdicts-abbr.jsonl', '2026-12-05-one-judge/verdicts.jsonl', '2026-12-06-c20-c21/verdicts-scored.jsonl',
  '2026-12-06-rvss-segmenter/verdicts-scored.jsonl', '2026-12-06-long-piece-cuts/verdicts-new.jsonl', '2026-12-06-c22-pretrained-seg/verdicts-cut.jsonl',
  '2026-12-06-short-cuts-abbr/verdicts-short.jsonl', '2026-12-06-ensemble-chooser/verdicts-new.jsonl', '2026-12-06-ensemble-c22/verdicts-new.jsonl',
  '2026-12-06-small-fixes-stack/verdicts-new.jsonl', '2026-12-06-small-fixes-stack/scratch/verdicts-scored.jsonl']
const JUDGE = {model: 'deepseek-v4-1-flash-1017', effort: 'low', rows: 50, parallel: 3}
const JUDGE_LABEL = 'deepseek-v4-1-flash-1017 low (vibe), rules.md'
// $ per circuit judgement, measured on the one-judge runs (eval-results/2026-12-05-one-judge: $9.5 for about 15,700)
const USD_PER_JUDGEMENT = 0.0007

const args = process.argv.slice(2), named = {}, words = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else words.push(args[i]) }
const step = words[0]
if (!['prepare', 'read', 'judge', 'score', 'publish', 'report', 'all'].includes(step)) {
  console.error('Usage: node --max-old-space-size=8000 run-v4.mjs <prepare|read|judge|score|publish|report|all> [--seed S] [--date D] [--run dir] [--readers a,b] [--max-usd 25]')
  process.exit(2)
}
const log = (...a) => console.log(...a)
const jl = f => existsSync(f) ? readJsonl(f) : []
const key = (t, c) => t + '\0' + c, acc = g => ['L8', 'L9', 'L10'].includes(g)
const table = file => { const [h, ...b] = readCsv(readFileSync(file, 'utf8')); return b.filter(r => r.length > 1).map(r => Object.fromEntries(h.map((x, k) => [x, r[k]]))) }
const writeJson = (f, o) => writeFileSync(f, JSON.stringify(o, null, 1) + '\n')

// ---- the run folder: --run, else eval-results/<date>-official-4-s<seed>; prepare without --seed draws a new seed
let runDir = named.run ? resolve(named.run) : null
if (!runDir) {
  let seed = named.seed
  if (!seed && (step === 'prepare' || step === 'all')) seed = String(randomInt(1, 1e9))
  if (!seed) { console.error('Give --run <dir> or --seed <s>'); process.exit(2) }
  runDir = join(results, `${named.date ?? new Date().toISOString().slice(0, 10)}-official-4-s${seed}`)
}
const runName = basename(runDir), local = join(packageRoot, '.local-data/official-v4', runName)
mkdirSync(runDir, {recursive: true}); mkdirSync(local, {recursive: true})
const readers = named.readers ? named.readers.split(',') : STRATEGIES

// mulberry32, the seeded generator of v3's build.mjs (the choice of pieces in a capped turn)
function random(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

function prepare() {
  if (existsSync(join(runDir, 'build.json'))) { log(`prepare: ${runName} exists, kept`); return }
  const seed = Number(/-s(\d+)$/u.exec(runName)?.[1] ?? named.seed)
  if (!Number.isFinite(seed)) throw Error('prepare: the run folder must end in -s<seed>')
  const all = nluMessages(nluDir), nlu = drawShare(all, SHARE, `official-4\0nlu\0${seed}`)
  writeFileSync(join(runDir, 'nlu.csv'), writeCsv(['n', 'text', 'id'], nlu.map((r, k) => [k + 1, r.text, r.id])))
  const pool = readJsonl(REAL_POOL), turns = drawShare(pool, SHARE, `official-4\0real\0${seed}`), next = random(seed)
  const rows = [], counts = {seed, share: SHARE, nluPool: all.length, nlu: nlu.length, realPool: pool.length, turns: turns.length, literal: 0, noWords: 0, pieces: 0, cappedTurns: 0, turnsWithoutPieces: 0}
  for (const turn of turns) {
    const pieces = []
    for (const s of readerInput(turn.text, {segments: true}).segments) {
      const text = turn.text.slice(s.start, s.end).trim()
      if (s.literal) { counts.literal++; continue }
      if (!wordsOf(text).length) { counts.noWords++; continue }
      pieces.push(text)
    }
    counts.pieces += pieces.length
    if (!pieces.length) counts.turnsWithoutPieces++
    let keep = pieces.map((_, i) => i)
    if (pieces.length > CAP) {
      counts.cappedTurns++
      for (let i = keep.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [keep[i], keep[j]] = [keep[j], keep[i]] }
      keep = keep.slice(0, CAP).sort((a, b) => a - b)
    }
    for (const i of keep) rows.push([rows.length + 1, pieces[i], turn.source, turn.id, i + 1, pieces.length, pieces.length > CAP ? 1 : 0])
  }
  counts.kept = rows.length
  counts.distinctKept = new Set(rows.map(r => r[1])).size
  const texts = [...new Set([...nlu.map(r => r.text), ...rows.map(r => r[1])])]
  counts.distinctRead = texts.length
  // overlap with the frozen v3 draw (information only)
  const v3nlu = new Set(table(join(V3, 'nlu.csv')).map(r => r.text)), v3turns = new Set(table(join(V3, 'pieces.csv')).map(r => r.turn))
  counts.overlapV3 = {nlu: nlu.filter(r => v3nlu.has(r.text)).length, turns: turns.filter(t => v3turns.has(t.id)).length}
  writeFileSync(join(runDir, 'read.csv'), writeCsv(['n', 'text'], texts.map((t, k) => [k + 1, t])))
  writeFileSync(join(runDir, 'pieces.csv'), writeCsv(['n', 'text', 'source', 'turn', 'index', 'pieces', 'capped'], rows))
  writeJson(join(runDir, 'build.json'), counts)
  log('prepare: ' + JSON.stringify(counts))
}

// ---- read: one strategy at a time, its shards in parallel; waits on the exact child processes
async function read() {
  const total = table(join(runDir, 'read.csv')).length
  for (const name of readers) {
    const shards = Number(named.shards ?? SHARDS[name])
    mkdirSync(join(runDir, 'readers'), {recursive: true})
    const files = readdirSync(join(runDir, 'readers')).filter(f => f.startsWith(name + '.') && f.endsWith(`-of-${shards}.jsonl`))
    const have = files.reduce((a, f) => a + readFileSync(join(runDir, 'readers', f), 'utf8').split('\n').filter(Boolean).length, 0)
    if (have >= total) { log(`read: ${name} complete (${have})`); continue }
    log(`read: ${name}, ${shards} shards, ${total - have} texts left`)
    const t0 = Date.now()
    mkdirSync(join(local, 'logs'), {recursive: true})
    await Promise.all(Array.from({length: shards}, (_, i) => new Promise((ok, no) => {
      const out = join(local, 'logs', `read.${name}.${i}.log`)
      const child = spawn(process.execPath, [join(import.meta.dirname, 'read-v4.mjs'), runDir, name, `${i}/${shards}`], {stdio: ['ignore', 'pipe', 'pipe']})
      const append = d => appendFileSync(out, d)
      child.stdout.on('data', append); child.stderr.on('data', append)
      child.on('exit', code => code === 0 ? ok() : no(Error(`read ${name} shard ${i} ended with ${code}; see ${out}`)))
    })))
    log(`read: ${name} done in ${((Date.now() - t0) / 60000).toFixed(1)} min`)
  }
}

// ---- verdicts
function store({withRuns = true, exclude = null} = {}) {
  const m = new Map(), sources = {}
  for (const f of BASE_VERDICTS) for (const v of jl(join(results, f))) { m.set(key(v.text, v.core), v); sources[f] = (sources[f] ?? 0) + 1 }
  if (withRuns) for (const d of readdirSync(results).filter(d => /-official-4-s\d+$/u.test(d) && d !== exclude).sort()) {
    for (const v of jl(join(results, d, 'verdicts-new.jsonl'))) if (!m.has(key(v.text, v.core))) { m.set(key(v.text, v.core), v); sources[d] = (sources[d] ?? 0) + 1 }
  }
  return {map: m, sources}
}
const writeStore = (file, map) => writeFileSync(file, [...map.values()].map(v => JSON.stringify(v)).join('\n') + '\n')
const score3 = (extra) => {
  const r = spawnSync(process.execPath, ['--max-old-space-size=8000', join(import.meta.dirname, 'score-v3.mjs'), runDir, '--readers', readers.join(','), ...extra], {encoding: 'utf8', maxBuffer: 1 << 28})
  if (r.status !== 0) throw Error('score-v3 failed: ' + r.stderr)
  return r.stdout
}
function pass(dir) {   // key -> {grade, note}
  const m = new Map()
  if (!existsSync(dir)) return m
  const idx = new Map(jl(join(dir, 'index.jsonl')).map(r => [r.file + ' ' + r.n, r]))
  for (const f of readdirSync(dir).filter(f => /^\d{4}\.verdicts\.jsonl$/u.test(f))) for (const v of jl(join(dir, f))) {
    const r = idx.get(f.replace('.verdicts.jsonl', '.csv') + ' ' + v.n); if (r && v.grade) m.set(key(r.text, r.core), {grade: v.grade, note: v.note})
  }
  return m
}
function packets(dir, pairs, seed) {
  if (existsSync(join(dir, 'index.jsonl'))) return
  const file = join(local, `pairs-${basename(dir)}.jsonl`)
  writeFileSync(file, pairs.map(p => JSON.stringify(p)).join('\n') + '\n')
  const r = spawnSync(process.execPath, [join(results, '2026-12-05-one-judge/make-packets.mjs'), dir, '--pairs', file, '--seed', String(seed)], {encoding: 'utf8'})
  if (r.status !== 0) throw Error(r.stderr)
  log(r.stdout.trim())
}
async function judgeDir(dir) {
  const todo = readdirSync(dir).filter(f => /^\d{4}\.csv$/u.test(f)).sort()
  const left = todo.filter(f => {
    const v = join(dir, f.replace('.csv', '.verdicts.jsonl')), rows = table(join(dir, f)).length
    return !existsSync(v) || readFileSync(v, 'utf8').split('\n').filter(Boolean).length < rows
  })
  log(`judge: ${basename(dir)}: ${left.length} of ${todo.length} files to judge`)
  let at = 0
  const worker = async () => { while (at < left.length) { const f = left[at++]; await new Promise(ok => {
    const child = spawn(process.execPath, [join(packageRoot, 'tests/benchmark/syntax/codex/judge-batch.mjs'), join(dir, f), '--mode', 'verdict', '--engine', 'vibe',
      '--model', JUDGE.model, '--effort', JUDGE.effort, '--rows', String(JUDGE.rows)], {stdio: ['ignore', 'pipe', 'pipe']})   // stdin closed: never waits for input
    const append = d => appendFileSync(join(dir, 'judge.log'), d)
    child.stdout.on('data', append); child.stderr.on('data', append); child.on('exit', ok)
  }) } }
  await Promise.all(Array.from({length: JUDGE.parallel}, worker))
}
function cost() {
  const by = {}
  for (const name of existsSync(join(runDir, 'packets')) ? readdirSync(join(runDir, 'packets')) : []) {
    const dir = join(runDir, 'packets', name), b = by[name] = {calls: 0, input: 0, cached: 0, output: 0}
    for (const f of readdirSync(dir).filter(f => f.endsWith('.verdicts.log'))) for (const l of readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean)) {
      let u; try { u = JSON.parse(l).cost?.usage ?? {} } catch { continue }
      b.calls++; b.input += u.input_tokens ?? 0; b.cached += u.cached_input_tokens ?? 0; b.output += u.output_tokens ?? 0
    }
    b.usd = +(((b.input - b.cached) * 0.30 + b.cached * 0.03 + b.output * 1.20) / 1e6).toFixed(2)
  }
  return {by, usd: +Object.values(by).reduce((a, b) => a + b.usd, 0).toFixed(2), prices: '$0.30 / $0.03 cached / $1.20 per million tokens'}
}

// NLU label rule (owner, 2026-12-06): a reading whose core equals the NLU row's label or one of its variants (sop2,
// sop3, the published L10 included) is accepted as L9 with no judge call, also over an earlier judge verdict.
// Before the rule, DeepSeek had rejected 2 of 1,142 such circuits (0.18%; README of the first v4 run).
function labelL9(map, dir, files, nluFile, labels) {
  const nluTexts = new Set(table(nluFile).map(r => r.text)), seen = new Set()
  let n = 0
  for (const f of files) for (const r of readJsonl(join(dir, 'readers', f))) {
    if (!r.sop || !nluTexts.has(r.text)) continue
    const core = coreOf(r.text, r.sop), k = core && key(r.text, core)
    if (!core || seen.has(k) || !isVariant(labels, r.text, core)) continue
    seen.add(k); n++
    map.set(k, {text: r.text, core, sop: r.sop, grade: 'L9', note: 'NLU label or variant', judge: 'label'})
  }
  return n
}
const readerFiles = (dir, names) => readdirSync(join(dir, 'readers')).filter(f => names.some(n => f === n + '.jsonl' || f.startsWith(n + '.') && /\.\d+-of-\d+\.jsonl$/u.test(f)))

// Judging scheme (owner, 2026-12-06 evening), in order: (1) label/variant match -> L9, no model; an earlier verdict for
// the same (text, core) -> reused; (2) everything else -> the local Qwen judge (tests/benchmark/syntax/local-judge/
// judge.mjs, round 1, shuffled batches, one more client of 127.0.0.1:8090): accepted there -> accepted (route
// qwen-accept); (3) only Qwen's rejections -> DeepSeek once (route deepseek-accept / deepseek-reject). A pair that this
// run's DeepSeek packet p1 already holds keeps that verdict (route deepseek-*: the first v4 run was judged by DeepSeek
// alone before the scheme). No repeated votes.
const QWEN = {script: join(packageRoot, 'tests/benchmark/syntax/local-judge/judge.mjs'), width: 4, rows: 8, vote: 2}
async function judge() {
  const {map, sources} = store({exclude: runName})
  const labels = readLabels(nluDir)
  const labelPairs = labelL9(map, runDir, readerFiles(runDir, readers), join(runDir, 'nlu.csv'), labels)
  const base = join(local, 'verdicts-base.jsonl'); writeStore(base, map)
  log('judge: verdict store ' + map.size + ' pairs (' + labelPairs + ' NLU label/variant matches as L9) ' + JSON.stringify(sources))
  const pairsFile = join(local, 'pairs.jsonl')
  score3(['--verdicts', base, '--pairs', pairsFile, '--out', '../../.local-data/official-v4/' + runName + '/before'])
  const pairs = jl(pairsFile), fresh = pairs.filter(p => !p.grade)
  const p1 = join(runDir, 'packets/p1'), earlier = pass(p1)
  const toQwen = fresh.filter(p => !earlier.has(key(p.text, p.core)))
  const estimate = {pairs: pairs.length, labelMatches: labelPairs, reused: pairs.length - fresh.length - labelPairs, earlierThisRun: fresh.length - toQwen.length, toQwen: toQwen.length,
    usdHigh: +(toQwen.length * USD_PER_JUDGEMENT).toFixed(2)}
  writeJson(join(runDir, 'estimate.json'), estimate)
  log('judge: ' + JSON.stringify(estimate))
  const max = Number(named['max-usd'] ?? 25)
  if (estimate.usdHigh > max) { log(`judge: estimate above $${max}; stopped (give --max-usd to raise it)`); process.exitCode = 3; return false }
  // (2) the local Qwen judge
  const qdir = join(runDir, 'packets/qwen'), qout = join(qdir, 'verdicts.jsonl')
  if (toQwen.length) {
    mkdirSync(qdir, {recursive: true})
    const qin = join(local, 'qwen-in.jsonl'), ids = new Map(toQwen.map((p, i) => [`q${i + 1}`, p]))
    writeFileSync(qin, [...ids].map(([id, p]) => JSON.stringify({id, text: p.text, sop: p.sop})).join('\n') + '\n')
    writeFileSync(join(qdir, 'index.jsonl'), [...ids].map(([id, p]) => JSON.stringify({id, text: p.text, core: p.core})).join('\n') + '\n')
    log(`judge: local Qwen judges ${toQwen.length} circuits`)
    await new Promise((ok, no) => {
      const child = spawn(process.execPath, [QWEN.script, qin, '--out', qout, '--width', String(QWEN.width), '--rows', String(QWEN.rows), '--vote', String(QWEN.vote)], {stdio: ['ignore', 'pipe', 'pipe']})
      const append = d => appendFileSync(join(qdir, 'judge.log'), d)
      child.stdout.on('data', append); child.stderr.on('data', append)
      child.on('exit', code => code === 0 ? ok() : no(Error('local judge ended with ' + code)))
    })
  }
  const qidx = new Map(jl(join(qdir, 'index.jsonl')).map(r => [r.id, r])), qwen = new Map()
  for (const v of jl(qout)) { const r = qidx.get(v.id); if (r) qwen.set(key(r.text, r.core), v) }
  // (3) DeepSeek once, only for Qwen's rejections
  const rejected = toQwen.filter(p => { const v = qwen.get(key(p.text, p.core)); return v && !acc(v.grade) })
  const d1 = join(runDir, 'packets/d1')
  if (rejected.length) { packets(d1, rejected, 20261207); await judgeDir(d1) }
  const deep = new Map([...earlier, ...pass(d1)])
  const out = [], routes = {label: labelPairs, reused: estimate.reused, 'qwen-accept': 0, 'deepseek-accept': 0, 'deepseek-reject': 0, open: 0}
  for (const p of fresh) {
    const k = key(p.text, p.core), q = qwen.get(k), d = deep.get(k)
    let v = null
    if (d && (!q || !acc(q.grade))) v = {grade: d.grade, note: d.note, route: acc(d.grade) ? 'deepseek-accept' : 'deepseek-reject', judge: JUDGE_LABEL, qwen: q ? {grade: q.grade, pWrong: q.pWrong} : null}
    else if (q && acc(q.grade)) v = {grade: 'L8', note: 'accepted by the local judge', route: 'qwen-accept', judge: 'local qwen4-35b-a3b, local-judge round 1', qwen: {grade: q.grade, pWrong: q.pWrong}}
    if (!v) { routes.open++; continue }
    routes[v.route]++
    out.push({text: p.text, core: p.core, sop: p.sop, ...v, readers: p.readers, batch: runName})
  }
  writeFileSync(join(runDir, 'verdicts-new.jsonl'), out.map(v => JSON.stringify(v)).join('\n') + (out.length ? '\n' : ''))
  const c = cost()
  writeJson(join(runDir, 'cost.json'), {...c, routes})
  log('judge: routes ' + JSON.stringify(routes) + `; DeepSeek cost $${c.usd}`)
  return routes.open === 0
}

function score() {
  const {map} = store({exclude: runName})
  for (const v of jl(join(runDir, 'verdicts-new.jsonl'))) if (!map.has(key(v.text, v.core))) map.set(key(v.text, v.core), v)
  const labels = readLabels(nluDir)
  // the frozen v3 sample scored with the same rule, for the comparison of the report (same store, same labels)
  const v3map = new Map(map)
  labelL9(v3map, V3, readerFiles(V3, Object.values(REFERENCE)), join(V3, 'nlu.csv'), labels)
  const v3file = join(local, 'verdicts-v3.jsonl'); writeStore(v3file, v3map)
  const r = spawnSync(process.execPath, ['--max-old-space-size=8000', join(import.meta.dirname, 'score-v3.mjs'), V3, '--readers', Object.values(REFERENCE).join(','), '--verdicts', v3file, '--out', '../../.local-data/official-v4/' + runName + '/v3-same-rule'], {encoding: 'utf8', maxBuffer: 1 << 28})
  if (r.status !== 0) throw Error('score-v3 on v3 failed: ' + r.stderr)
  labelL9(map, runDir, readerFiles(runDir, readers), join(runDir, 'nlu.csv'), labels)
  const file = join(local, 'verdicts-scored.jsonl'); writeStore(file, map)
  log(score3(['--verdicts', file, '--out', 'results']))
}

function publish() {
  const {map} = store()
  const labels = readLabels(nluDir), nluTexts = new Set(nluMessages(nluDir).map(m => m.text))
  const changes = new Map(), counts = {acceptedNlu: 0, added: 0, same: 0, full: 0, unlabelled: 0, other: 0, acceptedNotNluKeptInStore: 0}
  for (const v of [...map.values()].sort((a, b) => a.text < b.text ? -1 : a.text > b.text ? 1 : a.core < b.core ? -1 : 1)) {
    if (!acc(v.grade) || !v.sop || v.route === 'qwen-accept' || v.judge === 'label') continue   // DeepSeek acceptances only
    if (!nluTexts.has(v.text)) { counts.acceptedNotNluKeptInStore++; continue }   // real pieces, dev texts: evaluation only, never published
    counts.acceptedNlu++
    const now = changes.has(v.text) ? labelLine(changes.get(v.text)) : labels.get(v.text)
    const source = 'one-judge' + (Array.isArray(v.readers) && v.readers.length ? ':' + v.readers.join('+') : '')
    const {change, how} = addNluVariant(v.text, now, {label: v.sop, source, accepted_by: 'judge'})
    if (how === 'same') counts.same++; else if (how === 'full') counts.full++; else if (how === 'unlabelled') counts.unlabelled++; else if (!change) counts.other++
    if (!change) continue
    changes.set(v.text, change); counts.added++
  }
  const written = changes.size ? writeLabels(labels, changes) : {rows: 0, files: [], missing: []}
  const report = {published: new Date().toISOString(), ...counts, messages: changes.size, rows: written.rows, files: written.files.length, missing: written.missing.length}
  writeJson(join(runDir, 'published.json'), report)
  log('publish: ' + JSON.stringify(report))
  if (written.files.length) log('Check and commit the dataset: (cd ../webmeet-dataset && node tools/layers.mjs check && git add nlu && git commit)')
}

// the frozen official v3 numbers of the same strategies, one judge (eval-results/2026-12-04-official-3 with the
// verdict store above; combVSS = brainvss-c22-ens-paren-line, brainVSS = brainvss-c22-cut)
const V3_ONE_JUDGE = {
  nlu: {spacy: 92.1, rvss: 94.9, brainvss: 96.1, combvss: 97.0},
  realProse: {spacy: 86.9, rvss: 82.4, brainvss: 84.8, combvss: 87.4},
  real: {spacy: 85.7, rvss: 81.4, brainvss: 84.0, combvss: 86.6},
  realNonProse: {spacy: 61.8, rvss: 62.2, brainvss: 70.3, combvss: 71.0},
  turns: {spacy: 71.4, rvss: 63.6, brainvss: 67.8, combvss: 72.9}
}
const NAMES = {spacy: 'spaCy', rvss: 'rVSS', brainvss: 'brainVSS', combvss: 'combVSS'}
function report() {
  const res = JSON.parse(readFileSync(join(runDir, 'results.json'), 'utf8')), b = JSON.parse(readFileSync(join(runDir, 'build.json'), 'utf8'))
  const R = res.readers, names = readers.filter(n => R[n]), pc = c => c.n ? 100 * c.accepted / c.n : NaN
  const f = x => Number.isFinite(x) ? x.toFixed(1) + '%' : '-'
  const cellOf = c => `${f(pc(c))} (${c.accepted.toLocaleString('en')})${c.unjudged + c.unread ? ` [${c.unjudged + c.unread} open]` : ''}`
  const head = cols => ['| ' + cols.join(' | ') + ' |', '|' + cols.map((_, i) => i ? ' ---: |' : ' --- |').join('')]
  const lines = []
  const pub = existsSync(join(runDir, 'published.json')) ? JSON.parse(readFileSync(join(runDir, 'published.json'), 'utf8')) : null
  const c = existsSync(join(runDir, 'cost.json')) ? JSON.parse(readFileSync(join(runDir, 'cost.json'), 'utf8')) : null
  const speed = Object.fromEntries(names.map(n => { const ms = readdirSync(join(runDir, 'readers')).filter(x => x.startsWith(n + '.')).flatMap(x => readJsonl(join(runDir, 'readers', x)).map(r => r.ms)).sort((a, z) => a - z); return [n, ms[ms.length >> 1]] }))
  const t = R[names[0]]
  lines.push(`[Home](../../README.md) › [Validating circuits](../../docs/validation/README.md) › [Official benchmark](../../docs/validation/official-benchmark.md) › v4, seed ${b.seed}`, '',
    `# Official benchmark v4, seed ${b.seed} (${runName.slice(0, 10)})`, '',
    `This page: one run of official v4 (fresh random ${Math.round(SHARE * 100)}% draw, four strategies on the same draw, one judge). Kind: Reference (measurement record).`, '',
    `Draw: ${b.nlu.toLocaleString('en')} of ${b.nluPool.toLocaleString('en')} NLU messages; ${b.turns} of the ${b.realPool.toLocaleString('en')} held-out real turns (the eval-only pool), cut into ${b.kept.toLocaleString('en')} pieces (${b.distinctKept.toLocaleString('en')} distinct; ${b.cappedTurns} turns capped at 12 pieces); ${b.distinctRead.toLocaleString('en')} distinct texts read. Shared with the frozen v3 sample: ${b.overlapV3.nlu} NLU messages, ${b.overlapV3.turns} turns.`, '',
    '## Results (default single reading, one judge)', '', ...head(['Measure', ...names.map(n => NAMES[n])]))
  const row = (label, get) => lines.push(`| ${label} | ` + names.map(n => cellOf(get(R[n]))).join(' | ') + ' |')
  row(`NLU (${t.nlu.n.toLocaleString('en')})`, r => r.nlu)
  row(`**Normal text** (${t.realProse.n.toLocaleString('en')} real pieces)`, r => r.realProse)
  row(`Real pieces, all (${t.real.n.toLocaleString('en')})`, r => r.real)
  row(`Non-prose (${t.realNonProse.n})`, r => r.realNonProse)
  for (const k of Object.keys(t.realByLength)) row(`${k} words (${t.realByLength[k].n})`, r => r.realByLength[k])
  lines.push(`| Real turns, every piece accepted (${t.turns.notCapped}) | ` + names.map(n => { const x = R[n].turns; return `${f(100 * x.allAccepted / x.notCapped)} (${x.allAccepted})` }).join(' | ') + ' |')
  lines.push(`| Median ms per text (CPU, one thread, 8-12 shards) | ` + names.map(n => String(speed[n])).join(' | ') + ' |')
  const same = existsSync(join(local, 'v3-same-rule.json')) ? JSON.parse(readFileSync(join(local, 'v3-same-rule.json'), 'utf8')).readers : null
  lines.push('', '## Against the frozen v3 sample', '', '"v3 frozen": the one-judge numbers of 2026-12-06 (every circuit judged, labels included). "v3 same rule": the v3 sample scored now with the v4 rules (label/variant = L9, the same verdict store). The difference is v4 minus "v3 same rule".')
  const v4Of = (n, k) => k === 'turns' ? 100 * R[n].turns.allAccepted / R[n].turns.notCapped : pc(R[n][k])
  const v3Of = (n, k) => { const x = same?.[REFERENCE[n]]; return !x ? NaN : k === 'turns' ? 100 * x.turns.allAccepted / x.turns.notCapped : pc(x[k]) }
  for (const [k, label] of [['nlu', 'NLU'], ['realProse', 'Normal text'], ['real', 'Real pieces, all'], ['realNonProse', 'Non-prose'], ['turns', 'Real turns, every piece accepted']]) {
    lines.push('', `**${label}**`, '', ...head(['Strategy', 'v3 frozen', 'v3 same rule', 'v4', 'difference']))
    for (const n of names) { const d = v4Of(n, k) - v3Of(n, k); lines.push(`| ${NAMES[n]} | ${f(V3_ONE_JUDGE[k][n])} | ${f(v3Of(n, k))} | ${f(v4Of(n, k))} | ${Number.isFinite(d) ? (d >= 0 ? '+' : '') + d.toFixed(1) : '-'} |`) }
  }
  lines.push('', '## By source', '', ...head(['Source', ...names.map(n => NAMES[n])]))
  for (const s of Object.keys(t.nluBySource).sort()) row(`NLU ${s} (${t.nluBySource[s].n})`, r => r.nluBySource[s])
  for (const s of Object.keys(t.realBySource).sort()) row(`real ${s} (${t.realBySource[s].n})`, r => r.realBySource[s])
  lines.push('', '## Judging and publishing', '')
  if (c) { const r = c.routes ?? {}, calls = Object.values(c.by).reduce((a, x) => a + x.calls, 0)
    lines.push('Route of each distinct (text, circuit) pair (judging scheme of 2026-12-06 evening: label, reuse, local Qwen, DeepSeek only for Qwen\'s rejections):', '', '| Route | Pairs |', '| --- | ---: |',
      ...Object.entries(r).map(([k, n]) => `| ${k} | ${n.toLocaleString('en')} |`), '', `DeepSeek: ${calls} calls in this run, $${c.usd} (${c.prices}).`, '') }
  if (pub) lines.push(`Published to webmeet-dataset/nlu (all accumulated one-judge verdicts): ${pub.added.toLocaleString("en")} variants (L10) on ${pub.messages.toLocaleString("en")} messages in ${pub.files} files; ${pub.same} accepted circuits were already variants, ${pub.full} accepted circuits not added because their message already had 3 variants; ${pub.acceptedNotNluKeptInStore.toLocaleString('en')} accepted circuits of other texts (real pieces, dev texts) stay in the verdict store (evaluation only).`, '')
  lines.push('## Files', '', '| File | What it holds |', '| --- | --- |', '| `nlu.csv`, `pieces.csv`, `read.csv`, `build.json` | the draw |', '| `readers/` | the four strategies\' readings |',
    '| `packets/` | judge packets (index and verdicts; CSVs local only) |', '| `verdicts-new.jsonl` | this run\'s new verdicts (part of the verdict store of later runs) |',
    '| `results.md`, `results.json` | full score-v3 tables |', '| `estimate.json`, `cost.json`, `published.json` | budget, cost, publish counts |', '',
    `Made by \`node tests/benchmark/syntax/official/run-v4.mjs all\` (steps: prepare, read, judge, score, publish, report).`, '')
  const file = join(runDir, 'README.md'), old = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const notes = old.includes('<!-- notes -->') ? old.slice(old.indexOf('<!-- notes -->')) : '<!-- notes -->\n'
  writeFileSync(file, lines.join('\n') + '\n' + notes)
  log('report: ' + file)
}

if (step === 'prepare' || step === 'all') prepare()
if (step === 'read' || step === 'all') await read()
let judged = true
if (step === 'judge' || step === 'all') judged = await judge()
if (step === 'score' || (step === 'all' && judged)) score()
if (step === 'publish' || (step === 'all' && judged)) publish()
if (step === 'report' || (step === 'all' && judged)) report()
