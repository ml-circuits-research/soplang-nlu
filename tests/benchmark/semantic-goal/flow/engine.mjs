// The engine of train-flow.mjs: the pworker workflows workflows/pworker/sg-goal.md (one task per row: its goal circuits)
// and sg-reference.md (one task per reference decision) run in one Pworker library instance. Their model phases are
// pworker batched phases with compact line answers (one line per request) and a `validate` block each; pworker packs
// the ready requests of a phase into one call (fixed size `size`, or its own calibration with `calibrate: true`).
// Their host operations (`sg.*`) are this file's client-side runner: they read the answers, write the verdicts to the
// store and run our checkers.
// Verdicts go to the store (judged-store.mjs) buffered, written every `flushMs` and at close. With dryRun nothing is
// written (store, batch folder): the verdicts stay in memory (the quality check, compare-flow.mjs).
import {appendFileSync, existsSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
import {Pworker, loadTask} from '../../../../../external/Ploinky-Worker/lib/pworker/task.mjs'
import {createPworkerClient} from '../../../../../external/Ploinky-Worker/lib/client.mjs'
import {goalCore, parseGoalCircuit} from '../../../../lib/semantic-goal.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'
import {appendJudged, goalRecord, readJudged, refRecord, goalKey, refKey, finalGoals, LOCAL_JUDGE} from '../judged-store.mjs'
import {REF_RULES} from '../judge-rules.mjs'
import {REF_FIX_RULES, QWEN_FIX_JUDGE, allFindings, candidatesOf, completeness, findingsOf, fixEntry, formFindings, gapLine, inferredOf, rulesAnswers} from '../fix-rejected.mjs'
import {QWEN, engineLabel, engineOfLabel, mergeEngines, modelFor, roleOfKind} from '../../llm-engine.mjs'
import {httpFetch} from '../../../../../external/Ploinky-Worker/lib/http-fetch.mjs'
import {BODY_FIELD, engineTracker, trackingClient, upstreamInBody} from './engine-tracker.mjs'
import {case30Finding, shownReplyStandIns} from '../../../../lib/train-filter.mjs'
import {droppedFinding, droppedWords} from '../../../../lib/content-cover.mjs'
import {JUDGE_RULES_NAME, chooseItem, judgeItem, wireItem, ownIds, parseAbsorbed, parseChoose, parseJudge, parseRewrite, parseRight, parseWhere, rewriteItem, rightItem, whereItem, writePrompts} from './packs.mjs'

const flowDir = new URL('../../../../workflows/pworker/', import.meta.url).pathname
export const PROMPTS = join(LOCAL_DATA, 'semantic-goal/train-flow/prompts', JUDGE_RULES_NAME.replace('judge-rules ', ''))
export const PACKED_JUDGE = `${LOCAL_JUDGE}, batched, one line per request`
export const PACKED_FIX_JUDGE = `${QWEN_FIX_JUDGE}, batched`
/** The rewrites that passed the checks, one line per rewrite (in a run's or batch's folder); FIX_FILE_LEGACY is the name
 * of earlier runs (only a name: the writer of each rewrite is in its `engine`), still read on resume. */
export const FIX_FILE = 'fix-goals.jsonl', FIX_FILE_LEGACY = 'fix-goals.qwen.jsonl'
/** Outcomes of a goal that are not final: the judge or the writer gave no usable answer (an engine outage, an answer
 * that could not be read). Such a goal is not counted as judged and is asked again in a later run. */
export const RETRYABLE = new Set(['noAnswer', 'unjudged'])
/** Whether the findings of a goal name its goal wire's type as wrong (the judge's `g1 wrong type`, the DeepSeek
 * filter's `g1: type «...»`): only then may a rewrite change the type of the goal. */
export const typeFound = (findings, id) => (findings ?? []).some(f => new RegExp(`^${id.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?: wrong|:) type\\b`, 'u').test(String(f).replace(/^form:\s*/u, '')))
const coreOf = sop => { try { return goalCore(sop) } catch { return null } }

/** A Pworker client through the pworker proxy with thinking off (a phase's `request` cannot carry reasoning_effort).
 * Every answer is noted with the engine that answered (engine-tracker.mjs; client.tracker.of(answer, item)): the transport
 * copies x-pworker-upstream into the answer's body. Under node --test the library's own transport is kept (it never
 * reaches a real server there). Retries: the library's phases call with waitForCapacity (up to 8 tries on 5xx). */
export function flowClient({purpose = PURPOSE.goal, priority = 'low', tracker = engineTracker(), job = process.env.PWORKER_JOB ?? null, strict = false} = {}) {
  const add = o => virtualModel({...o, extraBody: {reasoning_effort: 'none', ...(o.extraBody ?? {})}}, process.env, {strict})
  const wrap = c => ({...c, chat: o => c.chat(add(o)), json: o => c.json(add(o)), with: t => wrap(c.with(t))})
  const transport = process.env.NODE_TEST_CONTEXT && !process.env.PWORKER_URL ? {} :   // a test reaches a model only through its own stub (PWORKER_URL)
    {fetchImpl: upstreamInBody(httpFetch), autostart: !process.env.NODE_TEST_CONTEXT && process.env.PWORKER_AUTOSTART !== '0'}
  // the tracker inside the virtual-model wrapper: it sees the virtual model each call asks for (calls per model)
  return wrap(withTracker(createPworkerClient({purpose, priority, client: 'train-flow', ...(job ? {job} : {}), ...transport}), tracker))
}
/** The virtual model a workflow call asks for (llm-engine.mjs modelFor), by its phase's taskKind: goal-judge and ref-judge
 * -> judge (judge), goal-write -> writer (writer), ask -> fast (fast); the phase of tier medium-retry (sg-goal.md
 * rewriteAgain: the one retry after the checks failed) -> writer-retry (writer-strong). The call then goes to the
 * upstream of SOP_LLM_URL (/u/<name>, default qwen) with that model instead of the tier; a call with no known kind keeps
 * its tier. */
export function virtualModel(o, env = process.env, {strict = false} = {}) {
  const role = o.tier === 'medium-retry' ? 'writer-retry' : roleOfKind(o.taskKind)
  // strict (the cloud runs): a call without a virtual model would go to a tier of the local Qwen: refused
  if (!role && strict) throw new Error(`no virtual model for task kind ${o.taskKind ?? '(none)'} (tier ${o.tier ?? '-'}): cloud runs never call the Qwen tiers`)
  if (!role) return o
  const {tier, ...rest} = o
  const upstream = /\/u\/([^/]+)/u.exec(env.SOP_LLM_URL ?? '')?.[1] ?? 'qwen'
  return {...rest, upstream, model: modelFor(role, env)}
}
/** A client (pworker's, a fake or a replay) whose answers are noted in `tracker` (its `tracker` field). */
export function withTracker(c, tracker = engineTracker()) {
  if (c.tracker) return c
  return {...trackingClient(c, tracker), tracker, ...(c.calls ? {calls: c.calls} : {}), ...(c.has ? {has: c.has} : {}), ...(c.saved ? {saved: c.saved} : {})}
}
/** A client whose model calls are counted per virtual model in `sizes` ({calls, items}; a batched call carries batchSize items). */
export function countingClient(c, sizes) {
  const note = o => {
    const k = o.tier === 'medium-retry' ? 'writer-strong' : ({'writer-retry': 'writer-strong'})[roleOfKind(o.taskKind)] ?? roleOfKind(o.taskKind) ?? o.tier ?? '?'
    const e = sizes[k] ??= {calls: 0, items: 0}
    e.calls++; e.items += o.batchSize ?? 1
  }
  return {...c, chat: o => { note(o); return c.chat(o) }, json: o => { note(o); return c.json(o) }, ...(typeof c.with === 'function' ? {with: t => countingClient(c.with(t), sizes)} : {})}
}
/** The store's judge name for the engine that answered (the old Qwen name for qwen). */
export const judgeFor = (label, engine) => engineLabel(label, engine ?? QWEN)
/** One purpose per workflow type: pworker's fair share is per purpose (owner 2026-12-07). */
export const PURPOSE = {goal: 'sop:semantic-train-goal', ref: 'sop:semantic-train-ref'}

/** The batching of the three tiers of the workflows (judge: small, rewrite: medium, reference questions: tiny); the model limits keep a call
 * inside the 16384-token context of a Qwen slot with its instructions (judge 3.1k tokens, rewrite 10k, references 0.2k). size null (the
 * default): pworker calibrates the size of each phase (its `calibrate` block); a number: that many requests per call, calibration off. */
export function batchingConfig(size, {affinity = false, cache = null, batched = ['small', 'tiny'], cloud = false} = {}) {
  // cloud (owner 2026-12-08): the phases go to pworker's virtual models (judge, writer, writer-strong; virtualModel), whose
  // engines have large contexts: every model phase is batched, about 10 requests a call (size, default 10), no Qwen limits;
  // pworker runs several such calls at once per engine.
  if (cloud) return {batching: Object.fromEntries(['small', 'medium', 'medium-retry', 'repair', 'hard', 'tiny'].map(t => [t, {enabled: true, maxItems: size ?? 10, maxInputChars: 2_000_000, maxWaitMs: 5000}])),
    taskExecution: {...(cache ? {request: {cache}} : {})}}
  // Client-side configuration of this worker only (the pworker home configuration is not touched): the tiers' model and its
  // limits (llama-server: 16 slots of 16384 tokens), so a batch is bounded by tokens and pworker's calibration picks the size;
  // an explicit size (--batch) disables the calibration.
  // The rewrite (tier medium) is not batched: its instructions alone are ~10k tokens (41.7k characters, mostly circuits, which
  // pworker's token estimate counts as 16k), so one row's request already fills most of a slot.
  const model = 'qwen4-35b-a3b', tiers = ['small', 'medium', 'tiny']
  return {
    tiers: Object.fromEntries(batched.map(t => [t, [{upstream: 'qwen', model}]])),
    providers: {qwen: {modelLimits: {[model]: {contextTokens: 16384, maxOutputTokens: 8192, charsPerToken: 4}}}},
    batching: Object.fromEntries(batched.map(t => [t, {enabled: true, ...(size ? {maxItems: size} : {})}])),
    taskExecution: {...(cache ? {request: {cache}} : {}), ...(affinity ? {slotAffinity: Object.fromEntries(tiers.map(t => [t, {slots: 16, spread: 4}]))} : {})},
  }
}

export class Flow {
  /** rounds: repair rounds after a judge rejects a rewrite (the writer gets the judge's findings per wire; owner 2026-12-08);
   * cloud: batching for the virtual models (batchingConfig); client: a model client (tests); rewriteIncomplete: false keeps a goal the
   * judge accepted even when the completeness check finds gaps (rewrite-rejected.mjs: only rejected goals are rewritten);
   * reader: async row -> [goal circuits], for a row without circuits (phase begin, sg.read); onStore: called with each row's
   * item when its workflow ends (phase store, sg.store); hard: a goal still rejected after the repair rounds goes once to
   * the hard-case judge (virtual model judge-strong). */
  constructor({run, source, dir = null, dryRun = false, size = null, priority = 'low', flushMs = 30000, affinity = false, cache = null, batched = undefined, rounds = 2, cloud = false, client = null, rewriteIncomplete = true, reader = null, onStore = null, hard = true} = {}) {
    Object.assign(this, {run, source, dir, dryRun, rounds, rewriteIncomplete, reader, onStore, hard})
    this.client = client ? withTracker(client) : flowClient({priority, strict: cloud}); this.priority = priority
    this.engine = (answer, item) => this.client.tracker.of(answer, item)
    this.items = new Map()
    this.callSizes = {} // per virtual model: {calls, items} of the model calls the workflows sent (items: requests packed in a call)
    this.phaseOf = new Map() // task id -> the phase it is in (a failed task is asked again from there)
    this.pending = []
    this.known = {goal: new Set(), ref: new Set()}
    this.answers = []
    this.counts = {rows: 0, goals: 0, decisions: 0, failed: 0, failures: {}, retries: 0, retried: {}, recovered: 0, resumed: {rows: 0, refs: 0},
      judged: {accepted: 0, rejected: 0, unjudged: 0, stored: 0},
      fixes: {refs: {rejected: 0, asked: 0, qwenAnswered: 0, qwenAgree: 0, sameAsRules: 0, confirmed: 0, byClass: {}, alreadyStored: 0},
        goals: {toRewrite: 0, incompleteAccepted: 0, goalLevel: 0, answered: 0, formRetried: 0, formBad: 0, incomplete: 0, unchanged: 0, typeChanged: 0, case30: 0, dropped: 0, formOk: 0, withInferred: 0, inferredRoles: 0, noAnswer: 0, judged: 0, accepted: 0,
        acceptedByRound: Array(rounds + 1).fill(0), repairs: 0, checkedOut: 0, hardJudged: 0, hardAccepted: 0, rewriteUnjudged: 0, hardUnjudged: 0, repairNoAnswer: 0, hardAfterFailedRepair: 0}}, wiresJudged: 0, readRows: 0, stored: 0}
    writePrompts(PROMPTS)
    this.ready = (async () => {
      this.tasks = {goal: await loadTask(join(flowDir, 'sg-goal.md')), ref: await loadTask(join(flowDir, 'sg-reference.md'))}
      this.worker = new Pworker({client: countingClient(this.client, this.callSizes), config: batchingConfig(size, {affinity, cache, batched, cloud}), hostOps: {run: (op, args) => this.op(op, args)},
        onProgress: e => { if (e.phase) this.phaseOf.set(e.id, e.phase) },
        // every batched reply, raw, with the engine that answered: <run folder>/batch-answers.jsonl (why batches split; re-parsed offline)
        onBatchAnswer: dir && !dryRun ? a => appendFileSync(join(dir, 'batch-answers.jsonl'), JSON.stringify({t: new Date().toISOString(), engine: a.body?.[BODY_FIELD] ?? null,
          phase: a.phase, size: a.size, ids: a.ids, problem: a.problem, missing: a.missing ?? null, invalid: a.invalid ?? null, cached: a.cached, text: a.text}) + '\n') : null})
      this.storedGoals = finalGoals(JUDGE_RULES_NAME)
      // verdicts of strong judges (DeepSeek, Opus, Codex: not the local Qwen, not the engines pworker routes the loops to) under the same rules: the known answers of the calibration
      this.strong = new Map()
      for (const r of readJudged({kind: 'goal'})) if (r.rules === JUDGE_RULES_NAME && r.core && !/qwen|\(pworker\b/iu.test(r.judge ?? '') && ['accepted', 'rejected'].includes(r.verdict))
        this.strong.set(JSON.stringify([r.context ?? '', r.input, r.core]), r)
      const refs = readJudged({kind: 'reference'})
      this.storedRefs = new Map(refs.filter(r => r.rules === REF_RULES).map(r => [refKey(r), r]))
      this.storedFixes = new Map(refs.filter(r => r.rules === REF_FIX_RULES).map(r => [refKey(r), r]))
      for (const r of refs) this.known.ref.add(refKey(r))
      for (const e of this.storedGoals.values()) for (const r of [e.first, e.appeal].filter(Boolean)) this.known.goal.add(goalKey(r))
      // rewrites that passed the checks in an earlier run of this batch: original core -> fix
      this.doneFixes = new Map()
      for (const ff of dir && !dryRun ? [FIX_FILE_LEGACY, FIX_FILE].map(f => join(dir, f)).filter(f => existsSync(f)) : []) for (const l of readFileSync(ff, 'utf8').split('\n').filter(Boolean)) {
        const r = JSON.parse(l)
        for (const x of r.fixes ?? []) this.doneFixes.set(JSON.stringify([r.context ?? '', r.input, coreOf(x.original)]), x)
      }
    })()
    this.flusher = dryRun ? null : setInterval(() => this.flush(), flushMs)
  }

  write(records) { if (this.dryRun) this.answers.push(...records); else this.pending.push(...records) }
  flush() {
    if (this.dryRun || !this.pending.length) return 0
    const recs = this.pending.splice(0)
    const goals = recs.filter(r => r.kind === 'goal'), refs = recs.filter(r => r.kind === 'reference')
    return (goals.length ? appendJudged(this.run, goals, this.known.goal) : 0) + (refs.length ? appendJudged(this.run, refs, this.known.ref) : 0)
  }
  async close() { clearInterval(this.flusher); this.flush(); await this.worker?.settle?.() }
  meta(extra = {}) { return {rules: JUDGE_RULES_NAME, date: this.run.slice(0, 10), run: this.run, source: this.source, judge: PACKED_JUDGE, ...extra} }
  /** meta() with the judge that answered (engine-tracker.mjs). */
  metaBy(engine, extra = {}) { return this.meta({judge: judgeFor(PACKED_JUDGE, engine), ...extra}) }
  stats() { return {batch: this.worker?.batchStats, check: this.worker?.checkStats} }
  stored(row, sop) { return this.dryRun ? null : this.storedGoals.get(JSON.stringify([row.context ?? '', row.input, coreOf(sop)]))?.final ?? null }
  refKeyOf(row, d, rules) { return refKey({context: row.context, input: row.input, decision: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen ?? null, rules}) }

  /** Runs the goals and reference decisions of the rows through the workflows; resolves when all are done. */
  async runRows(rows, syntax) {
    await this.ready
    const ids = []
    const opts = {currentWorkingDirectory: PROMPTS}, tags = kind => ({tags: {purpose: PURPOSE[kind], priority: this.priority}})
    for (const row of rows) {
      // goals of the row: one task; its first phase (begin, sg.read) reads the row when it has no circuits, runs the program
      // checks and builds the judge's request
      if (row.goals?.length || row.rejected?.length || this.reader) {
        const id = `row${this.items.size}`
        this.items.set(id, {kind: 'row', row, goals: [], ask: []})
        this.counts.rows++
        ids.push(this.worker.enqueue(this.tasks.goal, {item: id}, {id, ...opts, ...tags('goal')}))
      }
      for (const d of row.decisions ?? []) {
        if (!['reference', 'definite', 'one-anaphora', 'fragment'].includes(d.kind) || (d.kind === 'fragment' && !d.count) || !d.piece || !row.pieces?.includes(d.piece)) continue
        const id = `ref${this.items.size}`
        this.items.set(id, {kind: 'ref', row, d, syntax})
        this.counts.decisions++
        const state = {item: id, whereItem: whereItem(row, d), rightItem: rightItem(row, d)}
        this.items.get(id).sent = {where: state.whereItem, right: state.rightItem}
        if (!this.dryRun && this.storedRefs.has(this.refKeyOf(row, d, REF_RULES))) {
          this.counts.resumed.refs++
          ids.push(this.worker.enqueue(this.tasks.ref, {}, {id, ...opts, ...tags('ref'), checkpoint: {phase: 'record', state: {...state, whereAnswer: '', rightAnswer: ''}, steps: 0}}))
        } else ids.push(this.worker.enqueue(this.tasks.ref, state, {id, ...opts, ...tags('ref')}))
      }
    }
    const results = await this.retried((await this.worker.flush()).filter(r => ids.includes(r.id)), opts, tags)
    for (const r of results) {
      const it = this.items.get(r.id)
      it.result = r
      if (!r.ok) { this.counts.failed++; const why = String(r.error).slice(0, 60); this.counts.failures[why] = (this.counts.failures[why] ?? 0) + 1 }
    }
    return results
  }

  /** A task that failed (Qwen unreachable, a transport error, an answer still invalid when asked alone) is asked again from the
   * phase where it failed, with the state it had there: phases already done (and verdicts already recorded) are not repeated.
   * Up to `tries` more attempts, a pause between rounds; every retry is counted (counts.retries, by reason in counts.retried) and a
   * task that still fails stays in counts.failed with its reason. */
  async retried(results, opts, tags, tries = 3) {
    const byId = new Map(results.map(r => [r.id, r]))
    for (let round = 1; round <= tries; round++) {
      const failed = [...byId.values()].filter(r => !r.ok && this.phaseOf.has(r.id) && r.state)
      if (!failed.length) break
      await new Promise(res => setTimeout(res, 5000 * round))
      const again = new Map()
      for (const r of failed) {
        const base = r.id.replace(/~\d+$/u, ''), id = `${base}~${round}`, kind = this.items.get(base)?.kind === 'ref' ? 'ref' : 'goal'
        const why = String(r.error).slice(0, 60)
        this.counts.retries++; this.counts.retried[why] = (this.counts.retried[why] ?? 0) + 1
        const state = {...r.state}; delete state.currentWorkingDirectory
        this.worker.enqueue(this.tasks[kind], {}, {id, ...opts, ...tags(kind), checkpoint: {phase: this.phaseOf.get(r.id), state, steps: r.steps ?? 0}})
        again.set(id, base)
      }
      for (const r of (await this.worker.flush()).filter(x => again.has(x.id))) {
        const base = again.get(r.id)
        if (r.ok) this.counts.recovered++
        else if (this.phaseOf.has(r.id)) this.phaseOf.set(base, this.phaseOf.get(r.id)) // the next round starts where this one failed
        byId.set(base, {...r, id: base, retryId: r.id})
      }
    }
    return [...byId.values()]
  }

  /** The known answer of a judge request (pworker's calibration scores accuracy with it): when every goal asked has a verdict of a
   * strong judge (not the local Qwen) under the same rules, the line that judge's verdicts make ({gold}); else {}. */
  gold(row, ask) {
    const parts = []
    for (const g of ask) {
      const s = this.strong.get(JSON.stringify([row.context ?? '', row.input, g.core]))
      if (!s) return {}
      // the comparable form of the judge's `### normalize`: per goal ok (accepted) or wrong (a wrong wire or a wrong goal)
      if (s.verdict === 'accepted') parts.push('ok')
      else if (s.verdict === 'rejected') parts.push('wrong')
      else return {}
    }
    return {gold: parts.join(' | ')}
  }

  // ---- host operations of the workflows
  async op(op, args) {
    const it = this.items.get(args.item)
    if (!it) throw new Error(`unknown item ${args.item}`)
    switch (op) {
      case 'sg.read': return this.read(it)
      case 'sg.record-judge': return this.recordJudge(it, args.answer)
      case 'sg.record-hard': return this.recordHard(it, args.answer)
      case 'sg.store': return this.store(it)
      case 'sg.check': return this.check(it, Number(args.attempt), args.answer)
      case 'sg.merge-repair': return this.mergeRepair(it, args.answers)
      case 'sg.record-rewrite': return this.recordRewrite(it, args.answer)
      case 'sg.record-probe': return this.recordProbe(it, args.where, args.right)
      case 'sg.ref-fix': return this.refFix(it, args.forward, args.reverse)
      default: throw new Error(`unknown host operation ${op}`)
    }
  }

  /** Phase begin: the row's goals (read by `reader` when the row has none), the program checks on goals not judged yet (a
   * failing goal goes to rewrite without a judge call, with the findings), the judge's request. */
  async read(it) {
    const {row} = it
    if (!row.goals?.length && !row.rejected?.length && this.reader) {
      row.goals = await this.reader(row) ?? []
      this.counts.readRows++
    }
    const seen = new Set(), goals = []
    // row.rejected: goals already rejected by another judge ({sop, cause}): rewritten without judging (rewrite-rejected.mjs)
    const preset = new Map((row.rejected ?? []).map(x => [x.sop, x.cause]))
    for (const sop of [...(row.goals ?? []), ...preset.keys()]) {
      const core = coreOf(sop); if (!core || seen.has(core)) continue
      seen.add(core); goals.push({sop, core, ids: ownIds(sop), ...(preset.has(sop) ? {preset: preset.get(sop)} : {})})
    }
    it.goals = goals
    this.counts.goals += goals.length
    for (const g of goals) {
      if (g.preset || !g.ids.length || this.stored(row, g.sop)) continue
      // the form check (not completeness: an incomplete goal is the judge's to weigh), case 30, dropped content words
      const form = formFindings(g.sop), c30 = form.length ? null : case30Finding(row.context, row.input, g.sop)
      const found = form.length ? form.map(f => typeof f === 'string' ? f : JSON.stringify(f)) : c30 ? [c30]
        : [droppedFinding({context: row.context, input: row.input, ...this.rowGoals(it, g, g.sop), absorbed: []})].filter(Boolean)
      if (found.length) { g.preset = found.join('; '); g.checkedOut = true; this.counts.fixes.goals.checkedOut++ }
    }
    it.ask = goals.filter(g => g.ids.length && !g.preset && !this.stored(row, g.sop))
    const judge = judgeItem(row, it.ask.map(g => ({goal: g.sop, ids: g.ids})))
    it.sent = {judge}
    if (!it.ask.length) { this.counts.resumed.rows++; return {askCount: 0} }
    return {askCount: it.ask.length, judgeItem: judge, ids: it.ask.map(g => g.ids), ...this.gold(row, it.ask)}
  }

  /** The request of hardJudge for the goals still rejected after the repair rounds (their newest rewrite), or {}. */
  hardRequest(it) {
    const set = (it.hardPending ?? []).splice(0)
    if (!set.length) return {}
    it.hardSet = set.map(g => ({g, goal: g.rounds.at(-1).rewrite})).map(x => ({...x, ids: ownIds(x.goal)})).filter(x => x.ids.length)
    if (!it.hardSet.length) return {}
    const item = judgeItem(it.row, it.hardSet.map(x => ({goal: x.goal, ids: x.ids})))
    it.sent = {...(it.sent ?? {}), hard: item}
    return {hardCount: it.hardSet.length, hardItem: item, hardIds: it.hardSet.map(x => x.ids)}
  }

  /** Phase recordHard: the hard-case judge's verdicts; an accepted rewrite becomes the goal's accepted rewrite. */
  recordHard(it, answer) {
    const c = this.counts.fixes.goals, parsed = parseJudge(answer, it.hardSet.map(x => x.ids)), judge = this.engine(answer, it.sent?.hard)
    let accepted = 0
    it.hardSet.forEach((x, k) => {
      const v = parsed?.[k]
      if (!v) { c.hardUnjudged++; return }
      const rec = goalRecord({context: it.row.context, input: it.row.input, goal: x.goal, ...v}, this.metaBy(judge, {source: `${this.source} hard-case judge`}))
      this.write([rec])
      this.counts.wiresJudged += x.ids.length
      c.hardJudged++
      x.g.rounds.push({round: 'hard', rewrite: x.goal, writer: x.g.rounds.at(-1).writer, verdict: rec.verdict, judge: engineOfLabel(rec.judge) ?? QWEN, note: rec.note})
      x.g.rewriteVerdict = rec
      if (rec.verdict === 'accepted') { accepted++; c.hardAccepted++; x.g.acceptedRound = 'hard' }
    })
    return {judged: it.hardSet.length, accepted}
  }

  /** Phase store: the row's outcome to the caller (onStore), once. */
  async store(it) {
    if (it.storedOnce) return {goals: it.goals.length}
    it.storedOnce = true
    this.counts.stored++
    await this.onStore?.(it)
    return {goals: it.goals.length}
  }

  recordJudge(it, answer) {
    const {row} = it, parsed = it.ask.length ? parseJudge(answer, it.ask.map(g => g.ids)) : []
    const meta = it.ask.length ? this.metaBy(this.engine(answer, it.sent?.judge)) : this.meta()
    const c = this.counts.judged, fx = this.counts.fixes.goals
    it.rewrite = []; it.passed = []
    for (const g of it.goals) {
      g.round = 0; g.rounds = []
      if (g.preset) {
        fx.toRewrite++
        g.findings = [`${g.preset} (${g.checkedOut || /case 30/u.test(g.preset) ? 'program check' : 'DeepSeek judge'})`, ...completeness(g.sop, {all: true}).map(gapLine)]
        it.rewrite.push(g); continue
      }
      let rec = this.stored(row, g.sop)
      if (rec) c.stored++
      else if (!g.ids.length) { rec = goalRecord({context: row.context, input: row.input, goal: g.sop, wires: [], goalOk: false, goalCause: 'form'}, this.meta()); this.write([rec]) }
      else {
        const v = parsed?.[it.ask.indexOf(g)]
        // no verdict for this goal in a valid answer: not judged (never counted as judged; asked again in a later run)
        if (!v) { c.unjudged++; g.verdict = null; g.problem = 'unjudged'; continue }
        rec = goalRecord({context: row.context, input: row.input, goal: g.sop, ...v}, meta)
        this.write([rec])
        this.counts.wiresJudged += g.ids.length
      }
      g.verdict = rec
      c[rec.verdict === 'accepted' ? 'accepted' : rec.verdict === 'rejected' ? 'rejected' : 'unjudged']++
      const gaps = rec.verdict === 'accepted' && this.rewriteIncomplete ? completeness(g.sop) : []
      const wireLevel = rec.verdict === 'rejected' && rec.goal_ok !== false && (rec.wires ?? []).some(w => w.ok === false)
      if (rec.verdict === 'accepted' && gaps.length) { fx.incompleteAccepted++; g.findings = gaps.map(gapLine); g.incomplete = true }
      else if (wireLevel) g.findings = [...findingsOf({first: rec}), ...completeness(g.sop, {all: true}).map(gapLine)]
      else if (rec.verdict === 'rejected') fx.goalLevel++
      if (!g.findings) continue
      fx.toRewrite++
      const done = this.doneFixes?.get(JSON.stringify([row.context ?? '', row.input, g.core]))
      if (done) { g.fix = done; g.rewriteText = done.rewrite; g.resumed = true; it.passed.push(g) }
      else it.rewrite.push(g)
    }
    const verdicts = it.goals.map(g => g.verdict?.verdict ?? 'unjudged')
    if (it.rewrite.length) { const item = rewriteItem(row, it.rewrite.map(g => ({sop: g.sop, findings: g.findings}))); it.sent.rewrite = item; return {verdicts, rewriteCount: it.rewrite.length, rewriteItem: item} }
    return {verdicts, ...this.toJudge(it)}
  }

  /** The rewrites that passed the checks and have no verdict yet: the request of judgeRewrite. */
  toJudge(it) {
    // a rewrite already judged (the same circuit written again) keeps its verdict; a rejected one goes to the hard-case judge
    const todo = it.passed.filter(g => {
      const r = this.stored(it.row, g.rewriteText); if (!r) return true
      g.rewriteVerdict = r
      if (r.verdict === 'rejected' && this.hard && !(g.rounds ?? []).some(e => e.round === 'hard')) {
        ;(g.rounds ??= []).push({round: g.round ?? 0, rewrite: g.rewriteText, writer: g.fix?.engine ?? null, verdict: r.verdict, judge: engineOfLabel(r.judge) ?? QWEN, note: r.note, stored: true})
        ;(it.hardPending ??= []).push(g)
      }
      return false
    })
    it.judgeSet = todo.map(g => ({...g, rwIds: ownIds(g.rewriteText)})).filter(g => g.rwIds.length)
    if (!it.judgeSet.length) return {judgeCount: 0, ...this.hardRequest(it)}
    const item = judgeItem(it.row, it.judgeSet.map(g => ({goal: g.rewriteText, ids: g.rwIds})))
    it.sent = {...(it.sent ?? {}), judgeRewrite: item}
    return {judgeCount: it.judgeSet.length, judgeItem: item, ids: it.judgeSet.map(g => g.rwIds)}
  }

  /** Phase mergeRepair: the children's answers (one whole circuit per wire repaired) merged per goal: each child gives its
   * own wire (and the wires it added); a failed child leaves its wire as it was; then the checks of `check`. */
  mergeRepair(it, answers) {
    const list = typeof answers === 'string' ? JSON.parse(answers) : answers
    const lines = sop => new Map(String(sop).split('\n').filter(l => /^@\S+/u.test(l.trim())).map(l => [/^@(\S+)/u.exec(l.trim())[1], l.trim()]))
    const merged = new Map(it.rewrite.map(g => [g, {base: lines(g.retryInfo.rewrite), engines: [], absorbed: [], answered: 0}]))
    it.repairWires.forEach((w, k) => {
      const a = list?.[k]; if (a == null) return
      const got = parseRewrite(a, 1)?.get(0); if (!got) return
      const m = merged.get(w.g), child = lines(got)
      m.answered++
      m.engines.push(this.engine(a, w.text))
      m.absorbed.push(...(parseAbsorbed(a).get(0) ?? []))
      if (w.wire === 'GOAL') { m.base = child; return }
      if (child.has(w.wire)) m.base.set(w.wire, child.get(w.wire)); else m.base.delete(w.wire)
      for (const [id, l] of child) if (!m.base.has(id) && !lines(w.g.retryInfo.rewrite).has(id)) m.base.set(id, l)
    })
    // a goal none of whose children answered (an engine outage): no rewrite to check (it would come back 'unchanged');
    // it stays unanswered and is asked again in a later run
    for (const g of it.rewrite) if (!merged.get(g).answered) { g.problem = 'noAnswer'; this.counts.fixes.goals.repairNoAnswer++ }
    it.rewrite = it.rewrite.filter(g => merged.get(g).answered)
    const answer = Object.fromEntries(it.rewrite.map((g, k) => [String(k + 1), [...merged.get(g).base.values()].join('\n')]))
    answer.absorbed = Object.fromEntries(it.rewrite.map((g, k) => [String(k + 1), merged.get(g).absorbed]))
    const writer = mergeEngines(...it.rewrite.flatMap(g => merged.get(g).engines).filter(Boolean)) || null
    return this.check(it, 1, answer, writer)
  }

  check(it, attempt, answer, writerOf = null) {
    const c = this.counts.fixes.goals, set = attempt === 1 ? it.rewrite : it.retry
    const got = parseRewrite(answer, set.length), absorbed = parseAbsorbed(answer)
    const writer = writerOf ?? this.engine(answer, attempt === 1 ? it.sent?.rewrite : it.sent?.retry)   // the engine that wrote these rewrites
    if (!got) c.noAnswer += set.length
    if (attempt === 1 && got) c.answered += set.length
    const retry = []
    set.forEach((g, k) => {
      const rw = got?.get(k)
      if (!rw) { g.problem = 'noAnswer'; return }
      g.problem = null
      g.absorbed = absorbed.get(k) ?? []
      // the program checks before any judge call: form and completeness, case 30, dropped content words; a failing rewrite goes
      // straight back once (rewriteAgain, writer-strong) with the findings
      if (attempt === 1) { const form = this.programChecks(it, g, rw); if (form.length) { g.retryInfo = {rewrite: rw, form, label: "the program checks' findings on it (fix them; no judge has seen it)"}; retry.push(g); return } }
      const why = this.finalCheck(g, rw, it.row, writer, it)
      if (why) { g.problem = why; g.lastRewrite = rw; this.stillRejected(it, g); return }
      g.rewriteText = rw
      it.passed.push(g)
    })
    if (attempt === 1 && retry.length) {
      c.formRetried += retry.length
      it.retry = retry
      const item = rewriteItem(it.row, retry.map(g => ({sop: g.sop, findings: g.findings, retry: g.retryInfo})))
      it.sent = {...(it.sent ?? {}), retry: item}
      return {retryCount: retry.length, retryItem: item}
    }
    return this.toJudge(it)
  }

  /** A goal whose repair failed the checks is still rejected (its newest judged rewrite): once to the hard-case judge. */
  stillRejected(it, g) {
    if (!this.hard || !(g.rounds ?? []).length || g.rounds.at(-1).verdict !== 'rejected' || g.rounds.some(e => e.round === 'hard')) return
    if (!(it.hardPending ??= []).includes(g)) { it.hardPending.push(g); this.counts.fixes.goals.hardAfterFailedRepair++ }
  }
  /** The goals of the row with a rewrite in place of goal g, and its index (the dropped content word check reads them all). */
  rowGoals(it, g, rw) {
    const all = it.row.allGoals ?? it.goals.map(x => x.sop), i = all.indexOf(g.sop)
    return i < 0 ? {goals: [...all, rw], goal: all.length} : {goals: all.map((s, k) => k === i ? rw : s), goal: i}
  }
  /** The program checks of a rewrite before the judge: [findings] (form and completeness, case 30, dropped content words). */
  programChecks(it, g, rw) {
    const form = allFindings(rw); if (form.length) return form
    const c30 = case30Finding(it.row.context, it.row.input, rw); if (c30) return [c30]
    const d = droppedFinding({context: it.row.context, input: it.row.input, ...this.rowGoals(it, g, rw), absorbed: g.absorbed ?? []}); if (d) return [d]
    return []
  }
  /** The checks of fix-rejected.mjs after the retry: null when the rewrite passes, else the reason (counted). */
  finalCheck(g, rw, row, writer = QWEN, it = null) {
    const c = this.counts.fixes.goals
    if (formFindings(rw).length) { c.formBad++; return 'form' }
    if (completeness(rw).length) { c.incomplete++; return 'incomplete' }
    if (shownReplyStandIns(row.context, row.input, rw).length) { c.case30++; return 'case30' }
    if (it && droppedWords({context: row.context, input: row.input, ...this.rowGoals(it, g, rw), absorbed: g.absorbed ?? []}).length) { c.dropped++; return 'dropped' }
    if (coreOf(rw) === g.core) { c.unchanged++; return 'unchanged' }
    let o, n
    try { [o, n] = [parseGoalCircuit(g.sop)[0], parseGoalCircuit(rw)[0]] } catch { c.formBad++; return 'form' }
    // the goal stays the same goal: its type changes only when a judge found the type of the goal wire wrong
    // (the findings of the first judgment or the filter, and in a repair round the judge's findings on the rewrite)
    if (o.type !== n.type && !typeFound([...(g.findings ?? []), ...(g.retryInfo?.form ?? [])], o.id)) { c.typeChanged++; return 'type changed' }
    c.formOk++
    const inferred = inferredOf(rw)
    if (inferred.length) { c.withInferred++; c.inferredRoles += inferred.length }
    g.fix = {original: g.sop, rewrite: rw, engine: mergeEngines(writer), findings: g.findings, inferred, round: g.round ?? 0, ...(g.absorbed?.length ? {absorbed: g.absorbed} : {}), ...(g.incomplete ? {incomplete: true} : {})}
    if (!this.dryRun && this.dir) appendFileSync(join(this.dir, FIX_FILE), JSON.stringify({context: row.context ?? '', input: row.input, goals: [rw], fixes: [g.fix]}) + '\n')
    return null
  }

  recordRewrite(it, answer) {
    const c = this.counts.fixes.goals, parsed = parseJudge(answer, it.judgeSet.map(g => g.rwIds)), judge = this.engine(answer, it.sent?.judgeRewrite)
    let accepted = 0
    const repair = []
    it.judgeSet.forEach((g, k) => {
      const v = parsed?.[k]
      // no verdict on this rewrite: not judged (not counted as rejected; the goal is asked again in a later run)
      if (!v) { const orig = it.goals.find(x => x.core === g.core) ?? g; orig.problem = 'unjudged'; c.rewriteUnjudged++; return }
      const rec = goalRecord({context: it.row.context, input: it.row.input, goal: g.rewriteText, ...v}, this.metaBy(judge, {source: `${this.source} rewrite ${g.fix?.engine ?? QWEN}`}))
      this.write([rec])
      const orig = it.goals.find(x => x.core === g.core) ?? g
      orig.rewriteVerdict = rec
      this.counts.wiresJudged += g.rwIds.length
      ;(orig.rounds ??= []).push({round: orig.round ?? 0, rewrite: g.rewriteText, writer: g.fix?.engine ?? null, verdict: rec.verdict, judge: engineOfLabel(rec.judge) ?? QWEN, note: rec.note})
      c.judged++
      if (rec.verdict === 'accepted') { accepted++; c.accepted++; c.acceptedByRound[orig.round ?? 0]++; orig.acceptedRound = orig.round ?? 0 }
      // a repair round: the writer gets the original, its rewrite and the judge's findings per wire (owner 2026-12-08)
      else if (rec.verdict === 'rejected' && (orig.round ?? 0) < this.rounds) {
        orig.round = (orig.round ?? 0) + 1
        orig.retryInfo = {rewrite: g.rewriteText, form: [...findingsOf({first: rec}), ...(rec.goal_ok === false ? [`GOAL wrong ${rec.goal_cause ?? 'other'} (the judge: the goal as a whole)`] : [])], label: "the judge's findings on it (fix exactly these wires; keep the wires the judge did not name)"}
        // one repair per wrong wire (the children of the repair fork); a goal wrong as a whole: one repair of the goal
        const wrong = (rec.wires ?? []).filter(w => w.ok === false).map(w => ({wire: w.id, cause: `${w.cause ?? 'other'}${w.words ? ` «${w.words}»` : ''}${w.why ? ' ' + w.why : ''}`}))
        orig.repairWires = rec.goal_ok === false || !wrong.length ? [{wire: 'GOAL', cause: rec.goal_cause ?? rec.note ?? 'wrong'}] : wrong
        repair.push(orig)
      }
      else if (rec.verdict === 'rejected' && this.hard) (it.hardPending ??= []).push(orig)
    })
    if (repair.length) {
      c.repairs += repair.length
      it.rewrite = repair; it.passed = []
      // the repair fork: one child per wrong wire (phase repairWire), joined in mergeRepair
      it.repairWires = repair.flatMap(g => g.repairWires.map(w => ({g, ...w, text: wireItem(it.row, {sop: g.sop, rewrite: g.retryInfo.rewrite, ...w})})))
      return {judged: it.judgeSet.length, accepted, repairCount: it.repairWires.length, repairWires: it.repairWires.map(w => ({wireItem: w.text}))}
    }
    return {judged: it.judgeSet.length, accepted, ...this.hardRequest(it)}
  }

  recordProbe(it, whereAnswer, rightAnswer) {
    const {row, d} = it
    let rec = this.dryRun ? null : this.storedRefs.get(this.refKeyOf(row, d, REF_RULES))
    if (!rec) {
      const w = parseWhere(whereAnswer), r = parseRight(rightAnswer)
      if (w === null || r === null) return {verdict: 'incomplete', fixable: false}
      rec = refRecord({context: row.context, input: row.input, kind: d.kind, word: d.word ?? null, piece: d.piece, chosen: d.chosen, at: d.at,
        count: d.count, where: w.where, means: w.means, right: r.right, why: r.why},
        this.metaBy(mergeEngines(this.engine(whereAnswer, it.sent?.where), this.engine(rightAnswer, it.sent?.right)), {rules: REF_RULES}))
      this.write([rec])
    }
    it.verdict = rec; it.where = rec.where
    if (rec.verdict !== 'rejected' || d.kind !== 'reference') return {verdict: rec.verdict, fixable: false}
    const f = this.counts.fixes.refs
    f.rejected++
    const fx = this.dryRun ? null : this.storedFixes.get(this.refKeyOf(row, d, REF_FIX_RULES))
    if (fx) { f.alreadyStored++; it.fixRecord = fx; return {verdict: rec.verdict, fixable: false} }
    f.asked++
    it.cands = candidatesOf(row, d, it.syntax)
    it.orders = {forward: it.cands, reverse: [...it.cands].reverse()}
    it.sent = {...(it.sent ?? {}), forward: chooseItem(row, d, it.orders.forward), reverse: chooseItem(row, d, it.orders.reverse)}
    return {verdict: rec.verdict, fixable: true, forwardItem: it.sent.forward, reverseItem: it.sent.reverse, candidates: it.cands.length}
  }

  refFix(it, forward, reverse) {
    const {row, d, cands} = it, f = this.counts.fixes.refs
    const c1 = parseChoose(forward, it.orders.forward), c2 = parseChoose(reverse, it.orders.reverse)
    if (c1 === null || c2 === null) return {confirmed: false, note: 'no answer'}
    f.qwenAnswered++
    const engine = mergeEngines(this.engine(forward, it.sent?.forward), this.engine(reverse, it.sent?.reverse))
    const rec = {kind: 'reference', context: row.context ?? '', input: row.input, piece: d.piece, word: d.word ?? null, decision: d.kind, chosen: d.chosen ?? null,
      chosen_at: d.at ?? null, count: d.count ?? null, where: null, means: null, verdict: 'rejected', note: null, judge: judgeFor(PACKED_FIX_JUDGE, engine), rules: REF_FIX_RULES,
      run: this.run, source: `reference fix of ${this.run}`, fix: {qwen: [c1, c2].map(c => typeof c === 'number' ? cands[c].label : c), deepseek: null, candidates: cands.length, engine}}
    let confirmed = false
    if (c1 !== c2) rec.note = 'Qwen chose differently in the two orders'
    else {
      f.qwenAgree++
      if (rulesAnswers(d, cands).has(c1)) { f.sameAsRules++; rec.note = "Qwen chose the rules' choice, which the probe rejected" }
      else {
        confirmed = true; f.confirmed++
        const e = fixEntry(c1, cands)
        f.byClass[e.refers] = (f.byClass[e.refers] ?? 0) + 1
        Object.assign(rec, {verdict: 'accepted', where: e.where, means: e.means, note: 'confirmed'})
        rec.fix = {...rec.fix, ...e}
      }
    }
    it.fixRecord = rec
    this.write([rec])
    return {confirmed, note: rec.note}
  }
}
