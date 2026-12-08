// Measure the rules baseline (strategies/goal-rules) on a semantic-goal benchmark with a real syntax reader.
//   node tests/benchmark/semantic-goal/run-baseline.mjs read  <rows> <out-dir> --reader spacy|brainvss|combvss [--part i/n]
//   node tests/benchmark/semantic-goal/run-baseline.mjs goals <rows> <out-dir> --reader spacy|brainvss|combvss
//   node tests/benchmark/semantic-goal/run-baseline.mjs score <rows.csv> <out-dir> --reader spacy|brainvss|combvss
// brainvss is the default syntax strategy of the package (owner decision 2026-12-07); --reader still defaults to spacy
// here so that runs written before keep their meaning. Each reader reads with its own installed model (brainvss:
// $SOP_NLU_LOCAL_DATA/brainvss/model/current; combvss: its combvss-current link) unless SOP_NLU_BRAINVSS_MODEL is set. Until
// 2026-12-07 brainvss was pinned to v11-ka-c9-slim here, and combvss read brainVSS's `current`; syntax files read before
// keep those readings (a piece already in syntax.<reader>.*.jsonl is not read again).
// <rows>: the benchmark CSV (context, input, goal1 … goalN) or the sample JSONL of sample.mjs (context, input).
// read:  every piece the session will send to the reader (the pieces of each context message and of the input, as
//        goal-rules cuts them; attachments are not read) is read once on the CPU and kept in
//        <out>/syntax.<reader>.<i>.jsonl {text, sop, error}. --part i/n reads every n-th piece (at most 4 processes).
// goals: one session per row: the context messages are sent first with their roles, then the input as a request; the
//        reader answers from the syntax files. Writes <out>/baseline.<reader>.jsonl {context, input, goals, kinds,
//        error, decisions, stats} (decisions: the logged decision points of the input; stats: the strategy's counters).
//        Also <out>/judge-input.<reader>.jsonl {context, input, goals} for judge.mjs.
// score: compares with the written circuits of the CSV: goals whose goalCore equals a written circuit, the Smatch-style
//        overlap (overlap.mjs), the judge's verdicts (<out>/verdicts.<reader>*.jsonl), undecided linking words and
//        decision points. Writes <out>/results.<reader>.json and prints the tables.
// Hints: with SOP_NLU_SEGMENTER_HINTS=<hints.pt> the read phase keeps the segmenter's semantic-goal hints of each piece
// (strategies/syntactic-segmenter/hints.py) in the syntax file; the goals phase gives them to the rules, which use them
// as SOP_GOAL_HINTS says (strategies/goal-rules/hints.mjs: off, with, alone).
// Environment of the readers: as webmeet-dataset/tools/real-turns/read-segments.mjs (CPU only, one thread each).
import {appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {join, resolve} from 'node:path'
import {readCsv} from '../syntax/lib.mjs'
import {goalCore, goalSchema, isLinkingWord, parseGoalCircuit} from '../../../lib/semantic-goal.mjs'
import {createGoalSession, messagesOf, readerMessagesOf} from '../../../lib/goal-session.mjs'
import {stackOn} from '../../../strategies/goal-rules/switches.mjs'
import {goalRules} from '../../../strategies/goal-rules/index.mjs'
import {overlap} from './overlap.mjs'
import {readVerdicts, goalKey, rowKey} from './judge.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [phase, rowsFile, outArg] = files
const readerName = named.reader ?? 'spacy'
// --tag names the output files of the goals phase (baseline.<tag>.jsonl) when one reader's syntax is run under several rule versions.
const tag = named.tag ?? readerName
const out = resolve(outArg ?? '.')
mkdirSync(out, {recursive: true})

/** Rows: [{context, input, goals}] from the benchmark CSV or the sample JSONL. */
function readRows(file) {
  if (file.endsWith('.jsonl')) return readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => ({context: r.context ?? '', input: r.input, goals: []}))
  const [header, ...body] = readCsv(readFileSync(file, 'utf8'))
  return body.filter(r => r.length > 1).map(r => ({context: r[header.indexOf('context')], input: r[header.indexOf('input')],
    goals: r.filter((cell, k) => header[k].startsWith('goal') && cell.trim())}))
}
const rows = readRows(resolve(rowsFile))
const syntaxFiles = () => readdirSync(out).filter(f => f.startsWith(`syntax.${readerName}.`) && f.endsWith('.jsonl')).map(f => join(out, f))
const readSyntax = () => {
  const cache = new Map()
  for (const f of syntaxFiles()) for (const line of readFileSync(f, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); cache.set(r.text, r) }
  return cache
}

if (phase === 'read') {
  const trf = join(homedir(), 'models/sop-nlu-trf'), python = join(homedir(), 'nlp-venv/bin/python')
  Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
    SOP_STATIONS: 'webmeet-2026-11-27', SOP_NLU_BRAINVSS_READINGS: '1',
    SOP_NLU_BRAINVSS_PYTHON: python,
    SOP_NLU_SYNTAX_PYTHON: join(trf, 'python-trf-one'),
    SOP_NLU_SYNTAX_MODEL: join(trf, 'venv/lib/python3.12/site-packages/en_core_web_trf/en_core_web_trf-3.8.0')})
  const {createReader} = await import('../../../lib/index.mjs')
  const strategy = (await import(`../../../strategies/${readerName}/index.mjs`))[readerName]
  const [part, parts] = (named.part ?? '0/1').split('/').map(Number)
  const pieces = [...new Set(rows.flatMap(r => [...messagesOf(r.context), {text: r.input}].flatMap(m => goalRules.piecesOf(m.text)).filter(p => !p.attachment).map(p => p.text)))]
  const cache = readSyntax(), target = join(out, `syntax.${readerName}.${part}.jsonl`)
  let reader = null, read = 0
  for (const [k, text] of pieces.entries()) {
    if (k % parts !== part || cache.has(text)) continue
    reader ??= await createReader({strategy, device: 'cpu', timeoutMs: 300000})
    const {candidates = [], error, hints} = await reader.propose(text)
    if (error && /timed out|worker exited/iu.test(error)) { await reader.close(); reader = null }
    // hints: the syntacticSegmenter's semantic-goal hints of the same pass (SOP_NLU_SEGMENTER_HINTS=<hints.pt>)
    appendFileSync(target, JSON.stringify({text, sop: candidates[0]?.sop ?? null, error: error ?? null, ...(hints ? {hints} : {})}) + '\n')
    read++
  }
  await reader?.close()
  console.log(`${read} pieces read (part ${part}/${parts} of ${pieces.length})`)
}

// Linking words written as keys (no longer allowed since 2026-12-04, form.md settled case 23; counted if a reader writes them).
const LINKING = {has: key => !goalSchema.slots[key] && isLinkingWord(key)}
/** The wires of a goal itself and its things (not the copies of linked goals). */
function ownWires(sop) {
  let wires
  try { wires = parseGoalCircuit(sop) } catch { return [] }
  if (!wires.length) return []
  const byId = new Map(wires.map(w => [w.id, w])), seen = new Set(), queue = [wires[0].id]
  while (queue.length) {
    const id = queue.shift()
    if (seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    for (const [k, raw] of byId.get(id).slots) if (raw.startsWith('$') && k !== 'given' && k !== 'depends') queue.push(raw.slice(1))
  }
  return wires.filter(w => seen.has(w.id))
}
const undecidedKeys = goals => goals.flatMap(sop => ownWires(sop).flatMap(w => w.slots.filter(([k]) => LINKING.has(k)).map(([k]) => k)))

if (phase === 'goals') {
  const cache = readSyntax(), missing = []
  const reader = {async propose(text) {
    const hit = cache.get(text)
    if (!hit) { missing.push(text); return {candidates: [], error: 'not read'} }
    const hints = hit.hints ? {hints: hit.hints} : {}
    return hit.sop ? {candidates: [{sop: hit.sop}], error: null, ...hints} : {candidates: [], error: hit.error ?? 'no circuit', ...hints}
  }}
  const results = []
  // The speed of the rules: the time of the sessions (the syntax comes from the files), per turn sent.
  const started = performance.now()
  let turns = 0
  for (const row of rows) {
    turns += messagesOf(row.context).length + 1
    const session = await createGoalSession({strategy: goalRules, reader})
    let goals = [], error = null, decisions = [], stats = {}, pieces = []
    try {
      for (const message of readerMessagesOf(row.context, stackOn('contextmerge'))) await session.send(message)
      const turn = session.memory.turns?.length ?? 0
      ;({goals, error} = await session.send({role: 'request', text: row.input}))
      pieces = session.memory.parts.filter(p => p.turn === turn).map(p => p.text)
      decisions = (session.memory.decisions ?? []).filter(d => d.part !== null && session.memory.parts[d.part]?.turn === turn)
        .map(d => ({kind: d.kind, count: d.count, chosen: d.chosen ?? null, ...(d.word ? {word: d.word} : {}),
          // where the deciding word and the chosen thing stand: turn of the session (the input is the last) and piece
          piece: session.memory.parts[d.part]?.text, at: d.at === null || d.at === undefined ? null :
            {turn: session.memory.parts[d.at]?.turn, sameTurn: session.memory.parts[d.at]?.turn === turn, samePiece: d.at === d.part, piece: session.memory.parts[d.at]?.text}}))
      stats = session.memory.stats ?? {}
    } catch (e) { error = 'strategy failed: ' + e.message }
    await session.close()
    results.push({context: row.context, input: row.input, goals: goals.map(g => g.sop), kinds: goals.map(g => g.kind), error, decisions, stats, pieces})
  }
  writeFileSync(join(out, `baseline.${tag}.jsonl`), results.map(r => JSON.stringify(r)).join('\n') + '\n')
  writeFileSync(join(out, `judge-input.${tag}.jsonl`), results.filter(r => r.goals.length).map(r => JSON.stringify({context: r.context, input: r.input, goals: r.goals})).join('\n') + '\n')
  const ms = performance.now() - started
  console.log(`rules: ${turns} turns in ${ms.toFixed(0)} ms (${(ms / turns).toFixed(2)} ms per turn, syntax read from the files)`)
  console.log(`${results.length} rows, ${results.reduce((n, r) => n + r.goals.length, 0)} goals; strategy failures ${results.filter(r => r.error?.startsWith('strategy failed')).length}; pieces not read ${missing.length}`)
}

if (phase === 'score') {
  const baseline = new Map(readFileSync(join(out, `baseline.${readerName}.jsonl`), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => [r.context + '\0' + r.input, r]))
  const verdictFiles = name => readdirSync(out).filter(f => f.startsWith(name) && f.endsWith('.jsonl')).map(f => join(out, f))
  const judged = readVerdicts(...verdictFiles(`verdicts.${readerName}`))
  const per = [], tally = {rows: 0, written: 0, produced: 0, exact: 0, matched: 0, testTriples: 0, goldTriples: 0, judged: 0, accepted: 0, rowsJudged: 0, rowsComplete: 0, undecided: 0, roleKeys: 0, decisions: {}, failures: 0, causes: {}}
  const ROLE = new Set(['agent', 'theme', 'recipient', 'possessor', 'location', 'time', 'source', 'destination', 'beneficiary', 'instrument', 'manner', 'cause', 'purpose', 'condition', 'topic', 'duration', 'frequency', 'accompanier'])
  for (const row of rows) {
    const b = baseline.get(row.context + '\0' + row.input)
    if (!b) continue
    const cores = new Set(row.goals.map(g => { try { return goalCore(g) } catch { return null } }))
    const exact = b.goals.filter(g => { try { return cores.has(goalCore(g)) } catch { return false } }).length
    const score = overlap(b.goals, row.goals)
    const verdicts = b.goals.map(g => judged.goals.get(goalKey(b.context, b.input, g)) ?? null)
    const whole = judged.rows.get(rowKey(b.context, b.input, b.goals)) ?? null
    const keys = b.goals.flatMap(sop => ownWires(sop).flatMap(w => w.slots.map(([k]) => k)))
    const undecided = undecidedKeys(b.goals).length, roleKeys = keys.filter(k => ROLE.has(k) || LINKING.has(k)).length
    tally.rows++; tally.written += row.goals.length; tally.produced += b.goals.length; tally.exact += exact
    tally.matched += score.matched; tally.testTriples += score.testTriples; tally.goldTriples += score.goldTriples
    tally.judged += verdicts.filter(Boolean).length; tally.accepted += verdicts.filter(v => v?.verdict === 'accept').length
    if (whole) { tally.rowsJudged++; if (whole.verdict === 'complete') tally.rowsComplete++ }
    for (const v of verdicts) if (v?.cause) tally.causes[v.cause] = (tally.causes[v.cause] ?? 0) + 1
    tally.undecided += undecided; tally.roleKeys += roleKeys
    if (b.error?.startsWith('strategy failed')) tally.failures++
    for (const d of b.decisions) {
      tally.decisions[d.kind] ??= {decisions: 0, moreThanOne: 0}
      tally.decisions[d.kind].decisions++
      if (d.count > 1) tally.decisions[d.kind].moreThanOne++
    }
    per.push({input: row.input.slice(0, 80), context: !!row.context, written: row.goals.length, produced: b.goals.length, exact,
      precision: +score.precision.toFixed(3), recall: +score.recall.toFixed(3), f1: +score.f1.toFixed(3),
      accepted: verdicts.filter(v => v?.verdict === 'accept').length, judged: verdicts.filter(Boolean).length, complete: whole?.verdict ?? null,
      undecided, error: b.error})
  }
  const p = tally.testTriples ? tally.matched / tally.testTriples : 0, r = tally.goldTriples ? tally.matched / tally.goldTriples : 0
  const results = {reader: readerName, ...tally, precision: +p.toFixed(3), recall: +r.toFixed(3), f1: +(p + r ? 2 * p * r / (p + r) : 0).toFixed(3),
    meanRowF1: +(per.reduce((s, x) => s + x.f1, 0) / Math.max(1, per.length)).toFixed(3), undecidedShare: +(tally.undecided / Math.max(1, tally.roleKeys)).toFixed(3), rowsDetail: per}
  writeFileSync(join(out, `results.${readerName}.json`), JSON.stringify(results, null, 1) + '\n')
  const {rowsDetail, ...summary} = results
  console.log(JSON.stringify(summary, null, 1))
}
