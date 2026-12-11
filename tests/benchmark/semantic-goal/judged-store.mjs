// The verdict cache of the semantic-goal layer: webmeet-dataset/semantic-goal/verdicts/ (lib/verdict-cache.mjs gives the
// format: 16 files chosen by a hash of the input, one line per (input, context) with every judgment of it, right and
// wrong). Every goal circuit a judge read, accepted or rejected, and every reference decision a judge checked, is a
// judgment there; nothing of the kind is kept in side files of soplang-nlu. Read back, a judgment is a record:
//   kind "goal":      {kind, context, input, sop, core, verdict, grade, note, wires, goal_ok, goal_cause, judge, rules, date, run, source}
//   kind "reference": {kind, context, input, piece, word, decision, chosen, chosen_at, where, means, verdict, note,
//                      judge, rules, date, run, source}
// (`core` is computed again with goalCore; `judge` and `run` are given back by their full names.)
// A goal is the same when (context, input, sop, rules) are equal (goalKey); a reference when (context, input, decision,
// word, piece, chosen, rules) are (refKey): the keys of what was judged, used by the tools that look a verdict up by
// its goal. A judgment is the same when the judge is the same too (2026-12-11, evaluation audit M5): the key of the
// cache (verdictKey) adds the judge's identity, `judge_pool` (what was asked: the pworker lane or endpoint and the
// model, as local-wire-judge.mjs names it) or, for a judgment written before that field, `judge` (the engine that
// answered). A judgment already in the cache is never written again (appendJudged skips it); another judge's judgment
// of the same goal is written beside it. finalGoals takes the verdicts of every judge unless `judges` is given.
// Appeal (owner's judging scheme): a goal the local judge did not accept goes once to a second judge (DeepSeek); its
// judgment has `appeal: true`, comes after the first one, and counts: for a goal the newest judgment counts.
import {CORE_VERSION, goalCore} from '../../../lib/semantic-goal.mjs'
import {SG_VERDICTS} from '../../../lib/dataset-paths.mjs'
import {SHARDS, appendJudgments, readCache, judgeId, judgeName, splitRun, fullRun, newestIndex} from '../../../lib/verdict-cache.mjs'

export const storeDir = process.env.SEMANTIC_GOAL_JUDGED ?? SG_VERDICTS
export const LOCAL_JUDGE = 'qwen4-35b-a3b (local llama.cpp, thinking off, temperature 0)'

/** The identity of the judge of a record: what was asked (judge_pool), else the judge that answered (older records). */
export const judgeIdentity = r => r.judge_pool ?? (r.judge ? judgeName(r.judge) : null)
export const goalKey = r => JSON.stringify([r.context ?? '', r.input, r.sop, r.rules, ...(r.appeal ? ['appeal'] : [])])
export const refKey = r => JSON.stringify([r.context ?? '', r.input, r.decision, r.word ?? null, r.piece, r.chosen ?? null, r.rules])
const contentKeyOf = r => r.kind === 'reference' ? refKey(r) : goalKey(r)
/** The key of a judgment in the cache: what was judged and by whom (judgeIdentity). */
export const verdictKey = r => JSON.stringify([contentKeyOf(r), judgeIdentity(r)])
const keyOf = verdictKey

/** A judgment of the cache as a record (the shape the tools read). */
const recordOf = (line, j) => {
  const {kind, sop, judge, run, ...rest} = j
  const {core: _stale, core_version: _v, ...own} = rest   // a core is never trusted from the file: computed again
  return {kind, context: line.context ?? '', input: line.input, ...own, ...(kind === 'goal' ? {sop, core: safeCore(sop), core_version: CORE_VERSION} : {}), judge: judgeName(judge), run: fullRun(j)}
}
/** Every judgment of the cache as a record: [record], file by file, each line's judgments in their order. */
export function readJudged({kind, inputs = null} = {}) {
  const out = []
  readCache(storeDir, {shards: SHARDS['semantic-goal'], texts: inputs, visit: line => {
    for (const j of line.judgments) if (!kind || j.kind === kind) out.push(recordOf(line, j))
  }})
  return out
}

/** Adds records to the cache (run: the run's name; its date prefix goes to `date`); a record the cache already holds
 * (verdictKey: the same goal or reference judged by the same judge) is skipped. -> written count
 * known: a Set the caller keeps across calls; it may hold verdict keys, or (tools written before 2026-12-11) goal and
 * reference keys, which also skip a record whose goal is there, whatever judged it. */
export function appendJudged(run, records, known = null) {
  const seen = known ?? new Set(readJudged().map(keyOf))
  const entries = []
  for (const r of records) {
    const k = keyOf(r)
    if (seen.has(k) || known && known.has(contentKeyOf(r))) continue
    seen.add(k)
    const {context, input, core, core_version, judge, run: _r, date, ...rest} = r
    const {date: d, run: short} = splitRun(r.run ?? run, date)
    entries.push([{input, context: context ?? ''}, {...rest, judge: judgeId(judge), run: short, date: date ?? d}])
  }
  return appendJudgments(storeDir, entries, {shards: SHARDS['semantic-goal']}).written
}

const safeCore = sop => { try { return goalCore(sop) } catch { return null } }
/** The core of a record under the current canonicalizer: its `core` only when it was computed by this CORE_VERSION,
 * else computed again from its circuit (M1, 2026-12-11: a core of version 1 sorted the operands of subtract and divide,
 * so it must not match a core of version 2). */
export const coreOfRecord = r => r.core && r.core_version === CORE_VERSION ? r.core : r.sop ? safeCore(r.sop) : null

/** A goal verdict of the wire judge (local-wire-judge.mjs) as a store record. */
export function goalRecord(v, {rules, date, run, source, judge = LOCAL_JUDGE, pool = null, appeal = false}) {
  const judged = (v.wires ?? []).filter(w => w.ok !== null)
  const complete = judged.length === (v.wires ?? []).length && v.goalOk !== null && v.goalOk !== undefined
  const wrong = (v.wires ?? []).find(w => w.ok === false)
  const accepted = complete && judged.every(w => w.ok) && v.goalOk === true
  const verdict = accepted ? 'accepted' : wrong || v.goalOk === false ? 'rejected' : 'incomplete'
  const grade = accepted ? 'L8' : wrong ? wrong.cause ?? 'other' : v.goalOk === false ? 'goal-' + (v.goalCause ?? 'other') : null
  const note = accepted ? null : wrong ? `${wrong.id}: ${wrong.cause ?? 'other'}${wrong.words ? ` «${wrong.words}»` : ''}${wrong.why ? ' ' + wrong.why : ''}`
    : v.goalOk === false ? `goal ${v.goalCause ?? 'wrong'}` : 'the judge did not answer for every wire'
  return {kind: 'goal', context: v.context ?? '', input: v.input, sop: v.goal, core: safeCore(v.goal), core_version: CORE_VERSION, verdict, grade, note,
    wires: v.wires ?? [], goal_ok: v.goalOk ?? null, goal_cause: v.goalCause ?? null, judge, ...(pool ? {judge_pool: pool} : {}), rules, date, run, source, ...(appeal ? {appeal: true} : {})}
}

/** The verdict that counts for each goal under `rules` (and, when given, of the `judges`), by context, input and core: the newest judgment (the latest
 * date, then the later one; an appeal comes after the first verdict). Map key = JSON [context, input, core] ->
 * {first, appeal, final}: `first` the first verdict that is no appeal, `appeal` the first appeal, `final` the newest. */
export function finalGoals(rules, records = readJudged({kind: 'goal'}), {judges = null} = {}) {
  const m = new Map()
  for (const r of records) {
    // judges (optional): a Set of judge identities (judgeIdentity) whose verdicts alone count
    const core = r.rules === rules && (!judges || judges.has(judgeIdentity(r))) ? coreOfRecord(r) : null
    if (!core) continue
    const k = JSON.stringify([r.context ?? '', r.input, core])
    const e = m.get(k) ?? {first: null, appeal: null, all: []}
    if (r.appeal) e.appeal ??= r; else e.first ??= r
    e.all.push(r)
    m.set(k, e)
  }
  for (const e of m.values()) { e.final = e.all[newestIndex(e.all)]; delete e.all }
  return m
}

/** A reference probe (local-wire-judge.mjs refs) as a store record. */
export function refRecord(d, {rules, date, run, source, judge = LOCAL_JUDGE, pool = null}) {
  return {kind: 'reference', context: d.context ?? '', input: d.input, piece: d.piece, word: d.word ?? null, decision: d.kind,
    chosen: d.chosen ?? null, chosen_at: d.at ?? null, count: d.count ?? null, where: d.where ?? null, means: d.means ?? null,
    verdict: d.right === true ? 'accepted' : d.right === false ? 'rejected' : 'incomplete', note: d.why ?? null,
    judge, ...(pool ? {judge_pool: pool} : {}), rules, date, run, source}
}

/** The store records back in the shapes the measuring tools read: wires.<tag>.jsonl and refs.<tag>.jsonl lines. */
export const asWireVerdict = r => ({context: r.context, input: r.input, goal: r.sop, wires: r.wires, goalOk: r.goal_ok, goalCause: r.goal_cause})
export const asRefVerdict = r => ({context: r.context, input: r.input, kind: r.decision, word: r.word, piece: r.piece, chosen: r.chosen,
  at: r.chosen_at, count: r.count, where: r.where, means: r.means, right: r.verdict === 'accepted' ? true : r.verdict === 'rejected' ? false : null, why: r.note})

/** A verdict of the type-conversion judge (convert-types.mjs): the proposed circuit is the one judged; NEW accepts it,
 * OLD rejects it (the label keeps its type), UNSURE leaves it undecided. `conversion` says what was proposed. */
export const CONVERT_RULES = 'convert-types prompt v1'
export function conversionRecord(v, {date, run, judge = LOCAL_JUDGE}) {
  return {kind: 'goal', context: v.context ?? '', input: v.input, sop: v.sop, core: safeCore(v.sop), core_version: CORE_VERSION,
    verdict: v.verdict === 'new' ? 'accepted' : v.verdict === 'old' ? 'rejected' : 'incomplete',
    grade: v.verdict === 'new' ? 'L8' : v.verdict === 'old' ? 'type' : null, note: v.why ?? null, wires: null, goal_ok: null, goal_cause: null,
    judge, rules: CONVERT_RULES, date, run, source: `convert-types (rule: ${v.rule})`,
    conversion: {part: v.part, column: v.goal, old_sop: v.old, from: v.from, to: v.to, rule: v.rule, form: v.form ?? []}}
}
/** Back to the shape convert-types.mjs write reads. */
export const asConversion = r => ({part: r.conversion.part, context: r.context, input: r.input, goal: r.conversion.column, old: r.conversion.old_sop,
  sop: r.sop, from: r.conversion.from, to: r.conversion.to, rule: r.conversion.rule, form: r.conversion.form,
  verdict: r.verdict === 'accepted' ? 'new' : r.verdict === 'rejected' ? 'old' : 'unsure', why: r.note})
