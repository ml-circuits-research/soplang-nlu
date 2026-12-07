// The store of judged semantic-goal circuits: webmeet-dataset/annotations/semantic-goal/judged/ (its README gives the
// format). Every goal circuit a judge read, accepted or rejected, and every reference decision a judge checked, is one
// line there; nothing of the kind is kept in side files of soplang-nlu.
//   records of kind "goal":      {kind, context, input, sop, core, verdict, grade, note, wires, goal_ok, goal_cause,
//                                 judge, rules, date, run, source}
//   records of kind "reference": {kind, context, input, piece, word, decision, chosen, chosen_at, where, means, verdict,
//                                 note, judge, rules, date, run, source}
// A goal is the same when (context, input, sop, rules) are equal; a reference when (context, input, decision, word,
// piece, chosen, rules) are. A line already in the store is never written again (appendJudged skips it).
// Appeal (owner's judging scheme): a goal the local judge did not accept goes once to a second judge (DeepSeek); its
// record has `appeal: true`, is kept beside the first verdict (its key differs by the flag) and is the final verdict.
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {goalCore} from '../../../lib/semantic-goal.mjs'

const here = dirname(fileURLToPath(import.meta.url))
export const storeDir = process.env.SEMANTIC_GOAL_JUDGED ?? resolve(here, '../../../../webmeet-dataset/annotations/semantic-goal/judged')
export const LOCAL_JUDGE = 'qwen4-35b-a3b (local llama.cpp, thinking off, temperature 0)'

export const goalKey = r => JSON.stringify([r.context ?? '', r.input, r.sop, r.rules, ...(r.appeal ? ['appeal'] : [])])
export const refKey = r => JSON.stringify([r.context ?? '', r.input, r.decision, r.word ?? null, r.piece, r.chosen ?? null, r.rules])
const keyOf = r => r.kind === 'reference' ? refKey(r) : goalKey(r)

/** Every line of the store: [record], in the order of the file names. */
export function readJudged({kind} = {}) {
  if (!existsSync(storeDir)) return []
  const out = []
  for (const f of readdirSync(storeDir).filter(f => f.endsWith('.jsonl')).sort())
    for (const line of readFileSync(join(storeDir, f), 'utf8').split('\n')) if (line.trim()) {
      const r = JSON.parse(line)
      if (!kind || r.kind === kind) out.push(r)
    }
  return out
}

/** Append records to the file of their run (<run>.jsonl); a record the store already holds is skipped. -> written count */
export function appendJudged(run, records, known = null) {
  mkdirSync(storeDir, {recursive: true})
  const seen = known ?? new Set(readJudged().map(keyOf))
  let written = 0
  for (const r of records) {
    const k = keyOf(r)
    if (seen.has(k)) continue
    seen.add(k)
    appendFileSync(join(storeDir, run + '.jsonl'), JSON.stringify(r) + '\n')
    written++
  }
  return written
}

const safeCore = sop => { try { return goalCore(sop) } catch { return null } }

/** A goal verdict of the wire judge (local-wire-judge.mjs) as a store record. */
export function goalRecord(v, {rules, date, run, source, judge = LOCAL_JUDGE, appeal = false}) {
  const judged = (v.wires ?? []).filter(w => w.ok !== null)
  const complete = judged.length === (v.wires ?? []).length && v.goalOk !== null && v.goalOk !== undefined
  const wrong = (v.wires ?? []).find(w => w.ok === false)
  const accepted = complete && judged.every(w => w.ok) && v.goalOk === true
  const verdict = accepted ? 'accepted' : wrong || v.goalOk === false ? 'rejected' : 'incomplete'
  const grade = accepted ? 'L8' : wrong ? wrong.cause ?? 'other' : v.goalOk === false ? 'goal-' + (v.goalCause ?? 'other') : null
  const note = accepted ? null : wrong ? `${wrong.id}: ${wrong.cause ?? 'other'}${wrong.words ? ` «${wrong.words}»` : ''}${wrong.why ? ' ' + wrong.why : ''}`
    : v.goalOk === false ? `goal ${v.goalCause ?? 'wrong'}` : 'the judge did not answer for every wire'
  return {kind: 'goal', context: v.context ?? '', input: v.input, sop: v.goal, core: safeCore(v.goal), verdict, grade, note,
    wires: v.wires ?? [], goal_ok: v.goalOk ?? null, goal_cause: v.goalCause ?? null, judge, rules, date, run, source, ...(appeal ? {appeal: true} : {})}
}

/** The final verdict of each goal under `rules`, by context, input and core: the appeal when there is one, else the first
 * verdict. Map key = JSON [context, input, core] -> {first, appeal, final}. */
export function finalGoals(rules, records = readJudged({kind: 'goal'})) {
  const m = new Map()
  for (const r of records) {
    if (r.rules !== rules || !r.core) continue
    const k = JSON.stringify([r.context ?? '', r.input, r.core])
    const e = m.get(k) ?? {first: null, appeal: null}
    if (r.appeal) e.appeal ??= r; else e.first ??= r
    e.final = e.appeal ?? e.first
    m.set(k, e)
  }
  return m
}

/** A reference probe (local-wire-judge.mjs refs) as a store record. */
export function refRecord(d, {rules, date, run, source, judge = LOCAL_JUDGE}) {
  return {kind: 'reference', context: d.context ?? '', input: d.input, piece: d.piece, word: d.word ?? null, decision: d.kind,
    chosen: d.chosen ?? null, chosen_at: d.at ?? null, count: d.count ?? null, where: d.where ?? null, means: d.means ?? null,
    verdict: d.right === true ? 'accepted' : d.right === false ? 'rejected' : 'incomplete', note: d.why ?? null,
    judge, rules, date, run, source}
}

/** The store records back in the shapes the measuring tools read: wires.<tag>.jsonl and refs.<tag>.jsonl lines. */
export const asWireVerdict = r => ({context: r.context, input: r.input, goal: r.sop, wires: r.wires, goalOk: r.goal_ok, goalCause: r.goal_cause})
export const asRefVerdict = r => ({context: r.context, input: r.input, kind: r.decision, word: r.word, piece: r.piece, chosen: r.chosen,
  at: r.chosen_at, count: r.count, where: r.where, means: r.means, right: r.verdict === 'accepted' ? true : r.verdict === 'rejected' ? false : null, why: r.note})

/** A verdict of the type-conversion judge (convert-types.mjs): the proposed circuit is the one judged; NEW accepts it,
 * OLD rejects it (the label keeps its type), UNSURE leaves it undecided. `conversion` says what was proposed. */
export const CONVERT_RULES = 'convert-types prompt v1'
export function conversionRecord(v, {date, run, judge = LOCAL_JUDGE}) {
  return {kind: 'goal', context: v.context ?? '', input: v.input, sop: v.sop, core: safeCore(v.sop),
    verdict: v.verdict === 'new' ? 'accepted' : v.verdict === 'old' ? 'rejected' : 'incomplete',
    grade: v.verdict === 'new' ? 'L8' : v.verdict === 'old' ? 'type' : null, note: v.why ?? null, wires: null, goal_ok: null, goal_cause: null,
    judge, rules: CONVERT_RULES, date, run, source: `convert-types (rule: ${v.rule})`,
    conversion: {part: v.part, column: v.goal, old_sop: v.old, from: v.from, to: v.to, rule: v.rule, form: v.form ?? []}}
}
/** Back to the shape convert-types.mjs write reads. */
export const asConversion = r => ({part: r.conversion.part, context: r.context, input: r.input, goal: r.conversion.column, old: r.conversion.old_sop,
  sop: r.sop, from: r.conversion.from, to: r.conversion.to, rule: r.conversion.rule, form: r.conversion.form,
  verdict: r.verdict === 'accepted' ? 'new' : r.verdict === 'rejected' ? 'old' : 'unsure', why: r.note})
