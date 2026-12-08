// The engine of train-ask.mjs: the pworker workflow workflows/pworker/sg-ask.md (one task per syntax line: ask, ask again
// in the reverse order, fill, judge the touched wires, record) in one Pworker library instance. Its host operations
// (`sg.ask-*`) are this file's client-side runner: they read the answers (ask-lib.mjs parseAsk, agreed, fill), run the
// checks and write the verdicts to the store (buffered; nothing with dryRun).
import {join} from 'node:path'
import {mkdirSync, writeFileSync, existsSync, readFileSync} from 'node:fs'
import {Pworker, loadTask} from '../../../../../external/Ploinky-Worker/lib/pworker/task.mjs'
import {LOCAL_DATA} from '../../../../lib/local-paths.mjs'
import {appendJudged, goalRecord, readJudged, goalKey} from '../judged-store.mjs'
import {ASK_PREFIX, ASK_QUESTION, agreed, answerWords, askItem, fill, parseAsk} from '../ask-lib.mjs'
import {JUDGE_RULES_NAME, judgeItem, ownIds, parseJudge, writePrompts} from './packs.mjs'
import {PACKED_JUDGE, batchingConfig, flowClient, judgeFor, withTracker} from './engine.mjs'
import {mergeEngines} from '../../llm-engine.mjs'

const flowDir = new URL('../../../../workflows/pworker/', import.meta.url).pathname
export const ASK_PROMPTS = join(LOCAL_DATA, 'semantic-goal/train-ask/prompts')
export const ASK_PURPOSE = 'sop:semantic-train-ask'
/** The rules of the verdicts of this route: today's judge rules, on the touched wires only (the other wires are the rules' own, not judged here). */
export const ASK_JUDGE_RULES = `${JUDGE_RULES_NAME} touched-wires`
export const ASK_JUDGE = `${PACKED_JUDGE}, touched wires only`

/** Writes the prompts of the workflow: the judge's (packs.mjs) and the questions' (ask.txt, ask.q.txt). */
export function writeAskPrompts(dir = ASK_PROMPTS) {
  writePrompts(dir)
  for (const [name, text] of [['ask.txt', ASK_PREFIX], ['ask.q.txt', ASK_QUESTION]]) {
    const f = join(dir, name)
    if (!existsSync(f) || readFileSync(f, 'utf8') !== text) writeFileSync(f, text)
  }
  return dir
}

export class AskFlow {
  /** client: a model client (default: pworker's proxy, thinking off); home: pworker's home (a scratch home for fake runs). */
  constructor({run, source, dryRun = false, size = null, priority = '50', client = null, home = undefined, flushMs = 30000} = {}) {
    Object.assign(this, {run, source, dryRun, priority})
    // every answer is noted with the engine that answered (engine-tracker.mjs): the asking engine names the row's writer
    // (written_by goal-rules-<commit>+<engine>-ask) and the judging engine the verdicts
    this.client = withTracker(client ?? flowClient({purpose: ASK_PURPOSE, priority}))
    this.engine = (answer, item) => this.client.tracker.of(answer, item)
    this.items = new Map()
    this.pending = []
    this.answers = []
    this.counts = {rows: 0, questions: 0, byKind: {}, answered: 0, agreed: 0, differ: 0, unanswerable: 0, failed: 0,
      goalsChanged: 0, goalsChecked: 0, linesJudged: 0, goalsFailedChecks: 0, checkFindings: {}, inferredRoles: 0, judged: 0, accepted: 0, rejected: 0, refs: 0, refsAgreeRules: 0,
      // the pronouns the rules linked with an uncertain choice, checked blind: the answer agrees, differs (the rules were wrong:
      // the best examples), or the two orders did not agree
      checks: {asked: 0, agree: 0, differ: 0, unsettled: 0}}
    writeAskPrompts()
    this.ready = (async () => {
      this.task = await loadTask(join(flowDir, 'sg-ask.md'))
      this.known = new Set(dryRun ? [] : readJudged({kind: 'goal'}).map(goalKey))
      this.worker = new Pworker({client: this.client, config: batchingConfig(size, {batched: ['small', 'tiny']}), ...(home ? {home} : {}),
        hostOps: {run: (op, args) => this.op(op, args)}})
    })()
    this.flusher = dryRun ? null : setInterval(() => this.flush(), flushMs)
  }
  write(records) { if (this.dryRun) this.answers.push(...records); else this.pending.push(...records) }
  flush() { if (this.dryRun || !this.pending.length) return 0; return appendJudged(this.run, this.pending.splice(0), this.known) }
  async close() { clearInterval(this.flusher); this.flush(); await this.worker?.settle?.() }
  stats() { return {batch: this.worker?.batchStats, check: this.worker?.checkStats} }

  /** items: [{row: {text, folder, …}, a: analyse() of ask-select.mjs}] -> the task results, when all are done. */
  async runRows(items) {
    await this.ready
    const ids = [], opts = {currentWorkingDirectory: ASK_PROMPTS, tags: {purpose: ASK_PURPOSE, priority: this.priority}}
    for (const {row, a} of items) {
      if (!a.questions.length) continue
      const id = `line${this.items.size}`
      this.items.set(id, {row, a, result: null})
      this.counts.rows++; this.counts.questions += a.questions.length
      for (const x of a.questions) { const k = x.chosen ? 'bound' : x.kind; this.counts.byKind[k] = (this.counts.byKind[k] ?? 0) + 1 }
      this.counts.checks.asked += a.questions.filter(x => x.chosen).length
      const state = {item: id, askItem: askItem(a.read.pieces, a.cands, a.questions, 'forward'), reverseItem: askItem(a.read.pieces, a.cands, a.questions, 'reverse'),
        qCount: a.questions.length, nCands: a.cands.length, words: a.questions.map(answerWords)}
      this.items.get(id).sent = {forward: state.askItem, reverse: state.reverseItem}
      ids.push(this.worker.enqueue(this.task, state, {id, ...opts}))
    }
    const results = (await this.worker.flush()).filter(r => ids.includes(r.id))
    for (const r of results) {
      const it = this.items.get(r.id)
      it.result = r
      if (!r.ok) this.counts.failed++
      else if (r.value?.unanswerable) this.counts.unanswerable++
    }
    return results
  }

  async op(op, args) {
    const it = this.items.get(args.item)
    if (!it) throw new Error(`unknown item ${args.item}`)
    if (op === 'sg.ask-fill') return this.fillOp(it, args.forward, args.reverse)
    if (op === 'sg.ask-record') return this.recordOp(it, args.answer)
    throw new Error(`unknown host operation ${op}`)
  }

  fillOp(it, forward, reverse) {
    const {a} = it, c = this.counts
    const f = parseAsk(forward, a.questions, a.cands, 'forward'), r = parseAsk(reverse, a.questions, a.cands, 'reverse')
    it.askEngine = mergeEngines(this.engine(forward, it.sent?.forward), this.engine(reverse, it.sent?.reverse))
    if (f && r) c.answered++
    const {ok, differ} = agreed(a.questions, f, r)
    c.agreed += ok.length; c.differ += differ.length
    it.agreed = ok; it.differ = differ.map(x => x.id)
    const filled = fill(a.read, a.cands, ok)
    it.refs = filled.refs
    c.refs += filled.refs.length; c.refsAgreeRules += filled.refs.filter(x => x.rules === 'agree').length
    const checked = filled.refs.filter(x => x.checked)
    c.checks.agree += checked.filter(x => x.rules === 'agree').length; c.checks.differ += checked.filter(x => x.rules === 'differ').length
    c.checks.unsettled += differ.filter(x => x.chosen).length
    it.checks = [...checked.map(x => ({word: x.word, piece: x.piece, rules: x.checked, answer: x.means ?? x.refers, verdict: x.rules})),
      ...differ.filter(x => x.chosen).map(x => ({word: x.word, piece: x.decision?.piece, rules: x.chosen, answer: null, verdict: 'unsettled'}))]
    it.changed = filled.goals
    c.goalsChanged += filled.goals.length
    it.toJudge = []
    for (const g of filled.goals) {
      if (g.findings.length) { c.goalsFailedChecks++; (it.failedChecks ??= []).push(g); for (const x of g.findings) { const k = (x.touched ? 'touched ' : 'rules\' gap ') + x.code; c.checkFindings[k] = (c.checkFindings[k] ?? 0) + 1 }; continue }
      c.goalsChecked++; c.inferredRoles += g.inferred
      const own = new Set(ownIds(g.sop)), ids = g.touched.filter(id => own.has(id))
      if (ids.length) it.toJudge.push({...g, ids})
    }
    if (!it.toJudge.length) return {judgeCount: 0, outcome: {agreed: ok.length, differ: differ.length, refs: filled.refs.length, judged: 0}}
    const row = {context: '', input: it.row.text}
    c.linesJudged++
    it.sent = {...(it.sent ?? {}), judge: judgeItem(row, it.toJudge.map(g => ({goal: g.sop, ids: g.ids})))}
    return {judgeCount: it.toJudge.length, judgeItem: it.sent.judge, ids: it.toJudge.map(g => g.ids)}
  }

  recordOp(it, answer) {
    const parsed = parseJudge(answer, it.toJudge.map(g => g.ids)), c = this.counts
    it.judgeEngine = this.engine(answer, it.sent?.judge)
    const meta = {rules: ASK_JUDGE_RULES, date: this.run.slice(0, 10), run: this.run, source: this.source, judge: judgeFor(ASK_JUDGE, it.judgeEngine)}
    it.toJudge.forEach((g, k) => {
      const v = parsed?.[k]
      if (!v) return
      const rec = goalRecord({context: '', input: it.row.text, goal: g.sop, ...v}, meta)
      this.write([rec])
      g.verdict = rec
      c.judged++
      if (rec.verdict === 'accepted') c.accepted++; else if (rec.verdict === 'rejected') c.rejected++
    })
    return {outcome: {judged: it.toJudge.length, accepted: it.toJudge.filter(g => g.verdict?.verdict === 'accepted').length}}
  }
}

/**
 * A fake model client for offline tests (no Qwen): answers the ask requests from the request text (the nearest thing
 * before the question's sentence; user for a doer in a sentence with "I", else assistant; a reversed list is answered
 * by the same thing, except about one question in six, to exercise the disagreement path) and the judge requests
 * (every wire ok, except one goal in five with its first wire `reference`). Batched (format lines) and single requests.
 */
export function fakeClient({log = null} = {}) {
  const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h }
  const answerAsk = (item, reverse) => {
    const things = [...item.matchAll(/^(\d+)\. «(.*)» \(sentence (\d+)\)$/gmu)].map(m => ({n: Number(m[1]), phrase: m[2], s: Number(m[3])}))
    const sentences = Object.fromEntries([...item.matchAll(/^\[sentence (\d+)\] (.*)$/gmu)].map(m => [Number(m[1]), m[2]]))
    const qs = item.slice(item.indexOf('QUESTIONS (')).split('\n').slice(1).filter(l => /^\d+\. /u.test(l))
    return qs.map(q => {
      const s = Number(/In sentence (\d+)/u.exec(q)?.[1] ?? 1), allows = /\(([^)]*)\)$/u.exec(q)?.[1] ?? ''
      // the same thing in both orders: chosen by phrase, numbered as listed
      const pool = things.filter(t => t.s <= s).sort((x, y) => x.s - y.s || x.phrase.localeCompare(y.phrase))
      let pick = pool.length ? pool[pool.length - 1] : null
      if (reverse && hash(q + item.slice(0, 200)) % 6 === 0) pick = pool.length > 1 ? pool[0] : null
      if (/user, assistant/u.test(allows)) return /\b(?:I|my|me)\b/u.test(sentences[s] ?? '') ? 'user' : pick && hash(q) % 3 === 0 ? String(pick.n) : 'assistant'
      if (!pick) return '0'
      if (/none/u.test(allows) && hash(q) % 11 === 0) return '0'
      return String(pick.n)
    }).join(' | ')
  }
  const answerJudge = item => item.split('\n').filter(l => /^--- goal \d+ \(wires to judge: /u.test(l)).map(l => {
    const ids = /wires to judge: ([^)]*)\)/u.exec(l)[1].split(' ')
    return hash(item + l) % 5 === 0 ? [ids[0] + ' reference', ...ids.slice(1).map(i => i + ' ok'), 'GOAL ok'].join(' ') : 'ok'
  }).join(' | ')
  const answer = (input, prompt) => input.includes('QUESTIONS (') ? answerAsk(input, prompt.includes('__REVERSE__') || isReverse(input)) : answerJudge(input)
  // a reverse list: its first thing has the highest number of a sentence later than the last thing's
  const isReverse = input => {
    const sentences = Object.fromEntries([...input.matchAll(/^\[sentence (\d+)\] (.*)$/gmu)].map(m => [Number(m[1]), m[2].toLowerCase()]))
    const t = [...input.matchAll(/^(\d+)\. «(.*)» \(sentence (\d+)\)$/gmu)].map(m => [Number(m[3]), (sentences[m[3]] ?? '').indexOf(m[2].split(' ').at(-1).toLowerCase())])
    for (let i = 1; i < t.length; i++) { const d = t[i][0] - t[i - 1][0] || t[i][1] - t[i - 1][1]; if (d) return d < 0 }
    return false
  }
  const calls = []
  const chat = async o => {
    const p = o.prompt ?? '', line = p.split('\n').find(l => l.startsWith('[{"id":'))
    calls.push({batch: !!line, size: line ? JSON.parse(line).length : 1, tier: o.tier})
    if (log) log(o)
    if (line) return {ok: true, status: 200, text: JSON.parse(line).map(r => `${r.id} ${answer(r.input, p)}`).join('\n'), finish: 'stop', usage: {in: p.length / 4, out: 20}}
    return {ok: true, status: 200, text: answer(p, p), finish: 'stop', usage: {in: p.length / 4, out: 10}}
  }
  return {chat, json: async o => ({ok: true, status: 200, json: null}), with() { return this }, calls}
}

/**
 * A client that answers from saved model calls (pworker's audit file, purpose sop:semantic-train-ask): a batch is
 * recounted offline after a change of the questions or the filler, with no new model call. An asking request is
 * answered question by question (the same text, the same list of things in the same order, the same question text); a
 * judge request only when the same judge item was asked (else an answer that fails validation: the line is not judged).
 * has(pieces, cands, question): whether both orders of a question have a saved answer.
 */
export function replayClient(auditFile, {purpose = ASK_PURPOSE} = {}) {
  const records = readFileSync(auditFile, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => r.purpose === purpose && r.status === 200)
  const textOf = r => (r.request?.messages ?? []).map(m => m.content).join('\n')
  const answerOf = r => typeof r.response === 'string' ? r.response : r.response?.text ?? r.response?.content ?? ''
  const keyOf = item => { const a = item.indexOf('TEXT, cut in sentences:'), b = item.indexOf('QUESTIONS ('); return a < 0 || b < 0 ? null : item.slice(a, b).trim() }
  const questionLines = item => item.slice(item.indexOf('QUESTIONS (')).split('\n').slice(1).filter(l => /^\d+\. /u.test(l)).map(l => l.replace(/^\d+\. /u, ''))
  const asks = new Map(), judges = []
  // a batched request (pworker): a JSON list of {id, input}, answered one line per request: the id, then the answer
  const units = r => {
    const text = textOf(r), answer = answerOf(r).trim(), line = text.split('\n').find(l => l.startsWith('[{"id":'))
    if (!line) return [{text, answer}]
    let list; try { list = JSON.parse(line) } catch { return [] }
    const byId = new Map(answer.split('\n').map(l => /^\s*"?([\w-]+)"?\s*[:.)]?\s+(.*)$/u.exec(l)).filter(Boolean).map(m => [m[1], m[2].trim()]))
    return list.filter(x => byId.has(String(x.id))).map(x => ({text: x.input, answer: byId.get(String(x.id))}))
  }
  for (const {text, answer} of records.flatMap(units)) {
    if (text.includes('QUESTIONS (')) {
      const key = keyOf(text), qs = questionLines(text), parts = answer.split('|').map(x => x.trim())
      if (!key || parts.length !== qs.length) continue
      if (!asks.has(key)) asks.set(key, new Map())
      qs.forEach((q, i) => asks.get(key).set(q, parts[i]))
    } else judges.push({text, answer})
  }
  const answerAsk = item => { const m = asks.get(keyOf(item)); return questionLines(item).map(q => m?.get(q) ?? 'NO-SAVED-ANSWER').join(' | ') }
  const answerJudge = item => judges.find(j => j.text.includes(item.trim()))?.answer ?? 'NO-SAVED-ANSWER'
  const answer = input => input.includes('QUESTIONS (') ? answerAsk(input) : answerJudge(input)
  const calls = []
  const chat = async o => {
    const p = o.prompt ?? '', line = p.split('\n').find(l => l.startsWith('[{"id":'))
    calls.push({batch: !!line, size: line ? JSON.parse(line).length : 1, tier: o.tier})
    if (line) return {ok: true, status: 200, text: JSON.parse(line).map(r => `${r.id} ${answer(r.input)}`).join('\n'), finish: 'stop', usage: {in: 0, out: 0}}
    return {ok: true, status: 200, text: answer(p), finish: 'stop', usage: {in: 0, out: 0}}
  }
  const has = (pieces, cands, x) => ['forward', 'reverse'].every(order => {
    const item = askItem(pieces, cands, [x], order), m = asks.get(keyOf(item))
    return !!m?.has(questionLines(item)[0])
  })
  return {chat, json: async () => ({ok: true, status: 200, json: null}), with() { return this }, calls, has, saved: {asks: asks.size, judges: judges.length}}
}
