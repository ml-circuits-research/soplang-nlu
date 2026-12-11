// Where the gold goals are lost (2026-12-11, audit X1/X4/X6): for each gold goal with no matched prediction, the stage
// that loses it, and how much lower-ranked syntax readings would give back.
//   node tests/benchmark/semantic-goal/goal-loss.mjs read [--part i/n]          the gold pieces read with readings=3
//   node tests/benchmark/semantic-goal/goal-loss.mjs analyse --out <dir> [--gold <rows.csv>]   classes, candidate recall, oracle
//        (the gold: gold-metrics.mjs loadGold, the converted gold by default)
// Evaluation only: the gold set (webmeet-dataset/semantic-goal/eval/gold) is never trained on and no rule is written
// from its texts. No LLM.
//
// read: every piece already read for the gold (semantic-goal/gold/syntax/<model>/syntax.brainvss.*.jsonl, the pieces
//   gold-metrics.mjs reads) is read again by brainVSS with readings=3 (SOP_NLU_BRAINVSS_READINGS=3; delta 1, the
//   package default: a lower reading is kept only within 1 nat of the best beam score, or when it is the greedy one)
//   into semantic-goal/gold/syntax-k3/<model>/syntax.k3.<i>.jsonl {text, sops, error}. CPU only, one thread each.
// analyse: the rules (strategies/goal-rules, hints off, as gold-metrics) run on the gold turns:
//   k1     reading 0 of every piece (must equal gold-metrics' predictions; checked)
//   oracle for each piece of the input with more than one reading, in order, the reading whose goals match the
//          gold best (matched goals, then exact cores) is kept (greedy coordinate ascent: k=3 oracle)
//   union  every gold goal matched in any of the tried assignments (goal-level candidate recall of k=3)
//   Each missing gold goal of k1 gets a class (see classify below). Writes <out>/loss.json and <out>/lost-goals.jsonl.
import {appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync} from 'node:fs'
import {basename, join, resolve} from 'node:path'
import {LOCAL_DATA} from '../../../lib/local-paths.mjs'

const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const phase = files[0]
const model = basename(process.env.SOP_NLU_BRAINVSS_MODEL ?? realpathSync(join(LOCAL_DATA, 'brainvss/model/current')))
const k1Dir = join(LOCAL_DATA, 'semantic-goal/gold/syntax', model), k3Dir = join(LOCAL_DATA, 'semantic-goal/gold/syntax-k3', model)
const jsonl = f => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const readDir = (dir, prefix) => {
  const m = new Map()
  if (existsSync(dir)) for (const f of readdirSync(dir).filter(f => f.startsWith(prefix) && f.endsWith('.jsonl'))) for (const r of jsonl(join(dir, f))) m.set(r.text, r)
  return m
}

if (phase === 'read') {
  mkdirSync(k3Dir, {recursive: true})
  Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
    SOP_STATIONS: 'webmeet-2026-11-27', SOP_NLU_BRAINVSS_READINGS: '3',
    SOP_NLU_BRAINVSS_PYTHON: join(process.env.HOME, 'nlp-venv/bin/python')})
  const {createReader} = await import('../../../lib/index.mjs')
  const {brainvss} = await import('../../../strategies/brainvss/index.mjs')
  const texts = [...readDir(k1Dir, 'syntax.brainvss.').keys()]
  const [part, parts] = (named.part ?? '0/1').split('/').map(Number)
  const done = readDir(k3Dir, 'syntax.k3.'), target = join(k3Dir, `syntax.k3.${part}.jsonl`)
  let reader = null, read = 0
  for (const [k, text] of texts.entries()) {
    if (k % parts !== part || done.has(text)) continue
    reader ??= await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 300000, readings: 3})
    const {candidates = [], error} = await reader.propose(text)
    if (error && /timed out|worker exited/iu.test(error)) { await reader.close(); reader = null }
    appendFileSync(target, JSON.stringify({text, sops: candidates.map(c => c.sop), error: error ?? null}) + '\n')
    read++
  }
  await reader?.close()
  console.log(`${read} pieces read (part ${part}/${parts} of ${texts.length})`)
}

if (phase === 'analyse') await analyse()

async function analyse() {
  delete process.env.SOP_GOAL_HINTS; delete process.env.SOP_NLU_SEGMENTER_HINTS
  process.env.SOP_GOAL_GOALSCORE_LOG = 'on'   // keeps the segmentation and type decisions in memory (no change of choice)
  const {createGoalSession, readerMessagesOf} = await import('../../../lib/goal-session.mjs')
  const {goalRules} = await import('../../../strategies/goal-rules/index.mjs')
  const {stackOn} = await import('../../../strategies/goal-rules/switches.mjs')
  const {setFlip} = await import('../../../strategies/goal-rules/goalscore.mjs')
  const {nodesOf} = await import('../../../strategies/goal-rules/references.mjs')
  const {parseCircuit} = await import('../../../lib/syntax.mjs')
  const {baseForms} = await import('../../../lib/goal-words.mjs')
  const {describe, match, loadGold, score} = await import('./gold-metrics.mjs')
  const out = resolve(named.out ?? join(LOCAL_DATA, 'semantic-goal/gold/goal-loss'))
  mkdirSync(out, {recursive: true})
  const k1 = readDir(k1Dir, 'syntax.brainvss.'), k3 = readDir(k3Dir, 'syntax.k3.')
  // the readings of a piece: k3 when read, else the cached first reading alone
  const readingsOf = text => k3.get(text)?.sops?.length ? k3.get(text).sops : k1.get(text)?.sop ? [k1.get(text).sop] : []
  const gold = loadGold(named.gold ? resolve(named.gold) : undefined)

  /** One session over the row; pick(text) -> the circuit given for a piece (null: not read). */
  async function readRow(row, pick) {
    const reader = {async propose(text) { const sop = pick(text); return sop ? {candidates: [{sop}], error: null} : {candidates: [], error: 'not read'} }}
    const session = await createGoalSession({strategy: goalRules, reader})
    try {
      for (const message of readerMessagesOf(row.context, stackOn('contextmerge'))) await session.send(message)
      const turn = session.memory.turns?.length ?? 0
      const {goals} = await session.send({role: 'request', text: row.input})
      return {sops: goals.map(g => g.sop), memory: session.memory, turn}
    } finally { await session.close() }
  }
  const cachedPick = text => k1.get(text)?.sop ?? null
  const goldOf = row => row.goals.map(x => ({alts: [x.main, ...x.variants].map(describe).filter(Boolean)})).filter(x => x.alts.length)
  /** Matched gold indices and exact pairs of a prediction. */
  function matchOf(g, sops) {
    const p = sops.map(describe), pairs = match(g, p)
    const exact = pairs.filter(([gi, pi]) => p[pi]?.core && g[gi].alts.some(a => [...a.cores].some(c => p[pi].cores.has(c)))).length
    return {p, pairs, matched: new Set(pairs.map(x => x[0])), exact, value: pairs.length * 100 + exact - (p.length - pairs.length) * 0.01}
  }

  // ---- words, base forms, where a head word stands
  const wordList = text => (text.match(/[\p{L}\p{N}'’-]+/gu) ?? [])
  // a head of several words ("deal-with", a name "john_smith"): every word in the text
  const holds = (text, h) => { const toks = h.split(/[\s_-]+/u).filter(Boolean); if (!toks.length) return false
    const forms = new Set(wordList(text).flatMap(w => [...baseForms(w)].map(x => String(x).toLowerCase())))
    return toks.every(t => forms.has(t)) }
  const plainHead = h => h && !/^(either|unresolved|topic|whole|theme):/u.test(h) && h !== 'attachment' && h !== '?' ? h : null
  /** Where a head word stands in a syntax circuit: 'clause-verb', 'nominal-head', 'other' or null. */
  function placement(sop, h) {
    if (!sop) return null
    let wires; try { wires = parseCircuit(sop) } catch { return null }
    // the verb of a phrasal verb ("deal-with": "deal"), the last word of a name or a noun of several words
    const last = h.includes('-') ? h.split('-')[0] : h.split(/[\s_]+/u).filter(Boolean).at(-1)
    let best = null
    for (const w of wires) for (const [k, raw] of w.slots) {
      if (!raw.startsWith('"')) continue
      let v; try { v = JSON.parse(raw) } catch { v = raw }
      const forms = new Set(wordList(String(v)).flatMap(x => [...baseForms(x)].map(y => String(y).toLowerCase())))
      if (!forms.has(last)) continue
      const where = w.type === 'syntax.clause' && k === 'verb' ? 'clause-verb' : w.type === 'syntax.nominal' && k === 'head' ? 'nominal-head' : 'other:' + w.type.replace('syntax.', '') + '.' + k
      if (where === 'clause-verb') return where
      if (where === 'nominal-head' || !best) best = where
    }
    return best
  }

  // wrappers (form.md case 7, light and stance verbs): a goal headed by one of these over the gold's head word
  const WRAP = new Set(['be', 'have', 'do', 'want', 'need', 'like', 'would-like', 'ask', 'help', 'can', 'let', 'try', 'make', 'get', 'give', 'go',
    'wish', 'hope', 'know', 'think', 'mean', 'use', 'please', 'tell', 'show', 'make-sure', 'start', 'feel', 'look', 'see', 'find'])
  const editDistance = (x, y) => { const d = Array.from({length: x.length + 1}, (_, i) => [i, ...Array(y.length).fill(0)]); for (let j = 1; j <= y.length; j++) d[0][j] = j
    for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); return d[x.length][y.length] }
  const rows = [], lost = [], counts = {}
  const tot = {turns: 0, gold: 0, k1: 0, k3r0: 0, oracle: 0, union: 0, flipUnion: 0, flipOracle: 0, both: 0, exactK1: 0, exactOracle: 0,
    piecesInput: 0, piecesMulti: 0, sessions: 0, r0Differs: 0, turnsCompleteK1: 0, turnsCompleteOracle: 0}
  const t0 = Date.now()
  for (const row of gold) {
    const g = goldOf(row)
    tot.turns++; tot.gold += g.length
    const base = await readRow(row, cachedPick); tot.sessions++
    const m1 = matchOf(g, base.sops)
    tot.k1 += m1.matched.size; tot.exactK1 += m1.exact
    if (m1.matched.size === g.length && m1.p.length === g.length) tot.turnsCompleteK1++
    // k=3: reading 0 of every piece, then the oracle by coordinate ascent over the input's pieces
    const inputPieces = goalRules.piecesOf(row.input).filter(p => !p.attachment).map(p => p.text)
    tot.piecesInput += inputPieces.length
    const choice = new Map()
    const pickK = text => { const r = readingsOf(text); return r[choice.get(text) ?? 0] ?? null }
    for (const t of inputPieces) if (k3.get(t)?.sops?.[0] && k1.get(t)?.sop && k3.get(t).sops[0] !== k1.get(t).sop) tot.r0Differs++
    const r0 = await readRow(row, pickK); tot.sessions++
    let mBest = matchOf(g, r0.sops)
    tot.k3r0 += mBest.matched.size
    const union = new Set([...mBest.matched]), multi = inputPieces.filter(t => readingsOf(t).length > 1)
    tot.piecesMulti += multi.length
    for (const t of multi) {
      let keep = choice.get(t) ?? 0
      for (let r = 1; r < readingsOf(t).length; r++) {
        choice.set(t, r)
        const m = matchOf(g, (await readRow(row, pickK)).sops); tot.sessions++
        m.matched.forEach(i => union.add(i))
        if (m.value > mBest.value) { mBest = m; keep = r }
      }
      choice.set(t, keep)
    }
    tot.oracle += mBest.matched.size; tot.union += union.size; tot.exactOracle += mBest.exact
    if (mBest.matched.size === g.length && mBest.p.length === g.length) tot.turnsCompleteOracle++
    // the segmentation decisions of the input (goalscore.mjs segDecide): each flipped alone, on the cached readings
    const segs = (base.memory.segLog ?? []).filter(d => d.turn === base.turn)
    const flipUnion = new Set(m1.matched), flipGain = []
    let flipBest = m1
    for (const d of segs) {
      setFlip(d.i)
      let m
      try { m = matchOf(g, (await readRow(row, cachedPick)).sops) } finally { setFlip(null) }
      tot.sessions++
      m.matched.forEach(i => flipUnion.add(i))
      const gained = [...m.matched].filter(i => !m1.matched.has(i))
      if (gained.length) flipGain.push({point: d.point, rule: d.rule, gained, lostOthers: [...m1.matched].filter(i => !m.matched.has(i)).length})
      if (m.value > flipBest.value) flipBest = m
    }
    tot.flipUnion += flipUnion.size; tot.flipOracle += flipBest.matched.size
    const bothUnion = new Set([...union, ...flipUnion]); tot.both += bothUnion.size

    // ---- class of each gold goal lost by the current system (cached readings)
    const mem = base.memory, turn = base.turn
    const units = mem.turns.at(-1).units ?? []
    const unitNodes = units.map(u => ({u, nodes: u.node ? nodesOf(u.node) : []}))
    const typeLog = (mem.typeLog ?? []).filter(d => d.turn === turn)
    const usedP = new Set(m1.pairs.map(x => x[1]))
    for (let gi = 0; gi < g.length; gi++) {
      if (m1.matched.has(gi)) continue
      const alts = g[gi].alts, main = alts[0], heads = [...new Set(alts.map(a => a.head))]
      const sameHead = (p, a) => p.head === a.head || (plainHead(a.head) && plainHead(p.head) && [...baseForms(p.head)].map(String).includes(a.head))
      const info = {id: row.id, kind: row.kind, gold: row.goals[gi].main, head: main.head, type: main.type, family: main.family,
        recoveredK3: union.has(gi), recoveredOracle: mBest.matched.has(gi), recoveredFlip: flipUnion.has(gi),
        flips: flipGain.filter(f => f.gained.includes(gi)).map(f => f.point)}
      const spur = m1.p.map((p, pi) => ({p, pi})).filter(x => x.p && !usedP.has(x.pi))
      const anyP = m1.p.map((p, pi) => ({p, pi})).filter(x => x.p)
      const sameHeadOtherFamily = anyP.find(x => alts.some(a => sameHead(x.p, a)) && !alts.some(a => a.family === x.p.family))
      // the word a head stands for: a concept or name, or the thing of a "what is X" topic, or the first of alternatives
      const wordOf = hd => hd?.replace(/^(topic|whole|theme):/u, '').replace(/^either:/u, '').split('|')[0]
      const words = [...new Set(heads.map(wordOf).filter(x => plainHead(x)))]
      const h = words[0] ?? null
      const pieceOf = h ? inputPieces.find(t => words.some(x => holds(t, x))) : null
      const inInput = h ? words.some(x => holds(row.input, x)) : false
      const allPieces = goalRules.piecesOf(row.input)
      const inAttachment = h && !pieceOf ? allPieces.find(p => p.attachment && words.some(x => holds(p.text, x))) : null
      if (inAttachment) { info.attachmentCue = inAttachment.cue ?? null; info.attachmentWords = wordList(inAttachment.text).length; info.attachmentStart = inAttachment.text.slice(0, 120) }
      // a spurious predicted goal for the same clause: the gold head is among its words, or its head among the gold's
      const strong = spur.find(x => alts.some(a => (plainHead(wordOf(a.head)) && x.p.concepts.has(wordOf(a.head))) || (plainHead(x.p.head) && a.concepts.has(x.p.head))))
      const sop0 = pieceOf ? k1.get(pieceOf)?.sop ?? null : null
      const where = sop0 ? words.map(x => placement(sop0, x)).find(Boolean) ?? null : null
      if (pieceOf) {
        info.syntax = where; info.piece = pieceOf.slice(0, 160)
        info.lowerReadings = readingsOf(pieceOf).slice(1).map(sop => words.map(x => placement(sop, x)).find(Boolean) ?? null)
      }
      let cls, step
      if (sameHeadOtherFamily) {
        cls = 'd-type'; step = `same head, other act family: gold ${main.type}, predicted ${sameHeadOtherFamily.p.type}`
        const tl = typeLog.find(d => alts.some(a => a.head === d.head))
        info.typeCandidates = tl ? tl.types : null; info.typeInCandidates = tl ? alts.some(a => tl.types.includes(a.type)) : null
        info.pred = sameHeadOtherFamily.p.sop
      } else if (main.type === 'attachment') {
        const att = spur.find(x => x.p.type === 'attachment')
        if (att) { cls = 'd-attach'; step = 'gold attachment, predicted attachment under another head word'; info.pred = att.p.sop }
        else { cls = 'a'; step = allPieces.some(p => p.attachment) ? 'gold attachment: the cutter cuts another span as the attachment' : 'gold attachment: the cutter finds no attachment' }
      } else if (inAttachment) { cls = 'a'; step = `inside an attachment (not read; cue ${inAttachment.cue ?? '?'})` }
      else if (/^topic:/u.test(main.head) && strong) { cls = 'd-form'; step = `"what is X" (form.md case 1): predicted head "${strong.p.head}"`; info.pred = strong.p.sop }
      else if (strong) {
        const ph = strong.p.head, gh = wordOf(main.head)
        info.pred = strong.p.sop
        if (ph.startsWith('either:') && ph.split(/[:|]/u).includes(gh)) { cls = 'd-art'; step = `"or" between requests: one goal with either (form.md case 33, 2026-12-11), the gold has one goal per alternative` }
        else if (ph.startsWith(gh + '-') || gh.startsWith(ph + '-')) { cls = 'd-form'; step = `phrasal verb (form.md case 3): gold "${gh}", predicted "${ph}"` }
        else if (WRAP.has(ph) && alts.some(a => strong.p.concepts.has(wordOf(a.head)))) { cls = 'd-wrap'; step = `predicted wrapper head "${ph}" over the gold head` }
        else if (WRAP.has(gh) && alts.some(a => a.concepts.has(ph))) { cls = 'd-wrap'; step = `gold wrapper head "${gh}" over the predicted head` }
        else if (main.type === 'attachment' || strong.p.type === 'attachment') { cls = 'd-attach'; step = `attachment written differently: gold ${main.type} "${gh}", predicted ${strong.p.type} "${ph}"` }
        else if (where === 'clause-verb' || where === 'nominal-head') { cls = 'c'; step = `wrong head word: syntax has the gold head (${where}), the rules head the goal with another word` }
        else { cls = 'b'; step = `wrong head word: syntax has the gold head only as ${where ?? 'nothing'}` }
      } else if (!h) { cls = 'd-form'; step = `structural head "${main.head}", no overlapping prediction` }
      else if (!inInput) {
        const latin = (row.input.match(/\p{Script=Latin}/gu) ?? []).length, letters = (row.input.match(/\p{L}/gu) ?? []).length
        const near = wordList(row.input).some(w => w.length > 2 && editDistance(w.toLowerCase(), h) <= (h.length > 5 ? 2 : 1))
        if (letters && latin < 0.5 * letters) { cls = 'e'; step = 'input not in English (heads translated by the gold)' }
        else if (near) { cls = 'spell'; step = 'misspelled in the input (the gold writes it corrected)' }
        else if (main.type === 'attachment') { cls = 'd-attach'; step = 'attachment named by a word not in the input' }
        else { cls = 'e?'; step = 'head not said in the input (inferred or paraphrased by the gold)' }
      }
      else if (!pieceOf) { cls = 'a'; step = 'not in any piece the cutter gives' }
      else {
        const mergedInto = anyP.find(x => alts.some(a => plainHead(wordOf(a.head)) && x.p.concepts.has(wordOf(a.head))))
        const hold = un => un.nodes.some(n => words.some(x => String(n.concept ?? '').toLowerCase() === x || (n.names ?? []).map(s => String(s).toLowerCase()).join('_') === x))
        const holder = unitNodes.find(hold)
        const own = holder && words.includes(String(holder.u.node?.concept ?? '').toLowerCase())
        if (!sop0) { cls = 'b'; step = 'piece not read (no syntax circuit)' }
        else if (mergedInto) {
          cls = 'c'; info.pred = mergedInto.p.sop
          step = own ? 'merged: its own clause unit, joined to another goal in pass 3 (links.mjs)' : 'merged: pass 1 made it an argument of another clause (clauses.mjs)'
          if (where !== 'clause-verb' && !own) { cls = 'b'; step = `merged: syntax has it as ${where ?? 'nothing'}, not a clause of its own` }
        } else if (holder) {
          cls = 'c'
          step = holder.u.kind === 'dropped' ? 'pass 1 marked the unit dropped (clauses.mjs)'
            : !own ? 'inside a unit, left out by the writer or a later pass (write.mjs / references.mjs)'
            : holder.u.node.isGoal ? 'a goal of its own, written under another head (write.mjs)' : `unit of kind ${holder.u.kind} not made a goal (links.mjs: piece-goal, filler or marker)`
        } else if (where === 'clause-verb' || where === 'nominal-head') { cls = 'c'; step = `syntax has it (${where}); pass 1 makes no node of it (clauses.mjs)` }
        else { cls = 'b'; step = where ? `syntax has it only as ${where}` : 'word not placed in the syntax' }
      }
      const stepKey = step.replace(/"[^"]*"/gu, '"…"')
      counts[cls] ??= {n: 0, steps: {}}; counts[cls].n++; counts[cls].steps[stepKey] = (counts[cls].steps[stepKey] ?? 0) + 1
      lost.push({...info, cls, step, input: row.input.slice(0, 400), context: (row.context ?? '').slice(-300), predicted: base.sops})
    }
    rows.push({id: row.id, kind: row.kind, gold: g.length, k1: m1.matched.size, k3r0: matchOf(g, r0.sops).matched.size, oracle: mBest.matched.size, union: union.size,
      flipUnion: flipUnion.size, flipOracle: flipBest.matched.size, multiPieces: multi.length,
      predicted: base.sops, spurious: m1.p.map((p, i) => i).filter(i => !usedP.has(i))})
    if (tot.turns % 50 === 0) console.error(`${tot.turns} turns, ${tot.sessions} sessions, ${Math.round((Date.now() - t0) / 1000)} s`)
  }
  // the same predictions through gold-metrics' scorer (check: must equal gold-metrics.mjs on HEAD)
  const pc = (a, b) => +(100 * a / b).toFixed(1)
  const res = {model, seconds: Math.round((Date.now() - t0) / 1000), totals: tot,
    recall: {k1: pc(tot.k1, tot.gold), k3Reading0: pc(tot.k3r0, tot.gold), k3Oracle: pc(tot.oracle, tot.gold), k3Union: pc(tot.union, tot.gold),
      segFlipOracle: pc(tot.flipOracle, tot.gold), segFlipUnion: pc(tot.flipUnion, tot.gold), k3OrFlipUnion: pc(tot.both, tot.gold)},
    completeTurns: {k1: pc(tot.turnsCompleteK1, tot.turns), k3Oracle: pc(tot.turnsCompleteOracle, tot.turns)},
    exact: {k1: pc(tot.exactK1, tot.gold), k3Oracle: pc(tot.exactOracle, tot.gold)},
    lost: lost.length, classes: counts}
  writeFileSync(join(out, 'loss.json'), JSON.stringify(res, null, 1) + '\n')
  writeFileSync(join(out, 'lost-goals.jsonl'), lost.map(x => JSON.stringify(x)).join('\n') + '\n')
  writeFileSync(join(out, 'turns.jsonl'), rows.map(x => JSON.stringify(x)).join('\n') + '\n')
  console.log(JSON.stringify({recall: res.recall, completeTurns: res.completeTurns, exact: res.exact, lost: res.lost,
    classes: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, v.n])), sessions: tot.sessions, r0Differs: tot.r0Differs, seconds: res.seconds}))
  process.exit(0)
}

// cutter: the turns where a lost gold goal lies inside an attachment (lost-goals.jsonl of analyse, --out): their input
// attachments are read as text instead (each cut into sentences as the cutter cuts plain text), so the counterfactual
// gain of a cutter that kept those parts as the user's own text is measured. The new pieces are read by brainVSS
// (readings=1, as the cache) into syntax-k3/<model>/syntax.cutter.jsonl. Writes <out>/cutter.json.
if (phase === 'cutter') {
  const out = resolve(named.out ?? join(LOCAL_DATA, 'semantic-goal/gold/goal-loss'))
  delete process.env.SOP_GOAL_HINTS; delete process.env.SOP_NLU_SEGMENTER_HINTS
  const {createGoalSession, readerMessagesOf} = await import('../../../lib/goal-session.mjs')
  const {goalRules} = await import('../../../strategies/goal-rules/index.mjs')
  const {sentencesOf} = await import('../../../strategies/goal-rules/pieces.mjs')
  const {stackOn} = await import('../../../strategies/goal-rules/switches.mjs')
  const {describe, match, loadGold} = await import('./gold-metrics.mjs')
  const ids = new Set(jsonl(join(out, 'lost-goals.jsonl')).filter(x => x.cls === 'a' && x.attachmentCue).map(x => x.id))
  const rows = loadGold(named.gold ? resolve(named.gold) : undefined).filter(r => ids.has(r.id))
  const asText = input => goalRules.piecesOf(input).flatMap(p => p.attachment ? sentencesOf(p.text).map(text => ({text})) : [p])
  const k1 = readDir(k1Dir, 'syntax.brainvss.'), extraFile = join(k3Dir, 'syntax.cutter.jsonl'), extra = readDir(k3Dir, 'syntax.cutter')
  const need = [...new Set(rows.flatMap(r => asText(r.input).filter(p => !p.attachment).map(p => p.text)))].filter(t => !k1.has(t) && !extra.has(t))
  if (need.length) {
    Object.assign(process.env, {CUDA_VISIBLE_DEVICES: '', OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
      SOP_STATIONS: 'webmeet-2026-11-27', SOP_NLU_BRAINVSS_READINGS: '1', SOP_NLU_BRAINVSS_PYTHON: join(process.env.HOME, 'nlp-venv/bin/python')})
    const {createReader} = await import('../../../lib/index.mjs')
    const {brainvss} = await import('../../../strategies/brainvss/index.mjs')
    const reader = await createReader({strategy: brainvss, device: 'cpu', timeoutMs: 300000})
    for (const text of need) {
      const {candidates = [], error} = await reader.propose(text)
      const r = {text, sop: candidates[0]?.sop ?? null, error: error ?? null}
      appendFileSync(extraFile, JSON.stringify(r) + '\n'); extra.set(text, r)
    }
    await reader.close()
  }
  const sopOf = text => k1.get(text)?.sop ?? extra.get(text)?.sop ?? null
  const reader = {async propose(text) { const sop = sopOf(text); return sop ? {candidates: [{sop}], error: null} : {candidates: [], error: 'not read'} }}
  async function run(row, strategy) {
    const session = await createGoalSession({strategy, reader})
    for (const message of readerMessagesOf(row.context, stackOn('contextmerge'))) await session.send(message)
    const {goals} = await session.send({role: 'request', text: row.input})
    return goals.map(g => g.sop)
  }
  const tot = {turns: rows.length, gold: 0, before: 0, after: 0, predBefore: 0, predAfter: 0, piecesRead: need.length}, per = []
  for (const row of rows) {
    const g = row.goals.map(x => ({alts: [x.main, ...x.variants].map(describe).filter(Boolean)})).filter(x => x.alts.length)
    const before = await run(row, goalRules)
    // only the input is cut otherwise: the context messages keep the cutter's pieces
    let inInput = false
    const strategy = {...goalRules, piecesOf: text => inInput && text === row.input ? asText(text) : goalRules.piecesOf(text)}
    const session = await createGoalSession({strategy, reader})
    for (const message of readerMessagesOf(row.context, stackOn('contextmerge'))) await session.send(message)
    inInput = true
    const after = (await session.send({role: 'request', text: row.input})).goals.map(x => x.sop)
    const mb = match(g, before.map(describe)).length, ma = match(g, after.map(describe)).length
    tot.gold += g.length; tot.before += mb; tot.after += ma; tot.predBefore += before.length; tot.predAfter += after.length
    per.push({id: row.id, gold: g.length, before: mb, after: ma, predBefore: before.length, predAfter: after.length})
  }
  writeFileSync(join(out, 'cutter.json'), JSON.stringify({tot, per}, null, 1) + '\n')
  console.log(JSON.stringify(tot))
  process.exit(0)
}

// choices: candidate recall against selection at the rules' decide() points, on the goals matched to the gold
// (cached readings). linking-role: a gold triple (head, role, value) whose value comes right after a linking word of
// the input (up to two words between, as gold-metrics' linking roles) and whose (head, value) the prediction holds under
// some role: right, or wrong with the gold role among the candidates of a linking-role decision of that word.
// reference / definite / one-anaphora: a gold slot filled by a thing to be found (gold-metrics' references) whose
// predicted filler differs: whether the gold filler's head is among the candidates of the decision that chose the
// predicted filler. Writes <out>/choices.json.
if (phase === 'choices') {
  const out = resolve(named.out ?? join(LOCAL_DATA, 'semantic-goal/gold/goal-loss'))
  delete process.env.SOP_GOAL_HINTS; delete process.env.SOP_NLU_SEGMENTER_HINTS
  const {createGoalSession, readerMessagesOf} = await import('../../../lib/goal-session.mjs')
  const {goalRules} = await import('../../../strategies/goal-rules/index.mjs')
  const {stackOn} = await import('../../../strategies/goal-rules/switches.mjs')
  const {isLinkingWord, ROLE_KEYS} = await import('../../../lib/semantic-goal.mjs')
  const {describe, match, loadGold} = await import('./gold-metrics.mjs')
  const k1 = readDir(k1Dir, 'syntax.brainvss.')
  const reader = {async propose(text) { const sop = k1.get(text)?.sop; return sop ? {candidates: [{sop}], error: null} : {candidates: [], error: 'not read'} }}
  const low = s => String(s).toLowerCase()
  const t = {link: {gold: 0, held: 0, right: 0, wrong: 0, wrongInCand: 0, wrongNoDecision: 0}, ref: {gold: 0, right: 0, wrong: 0, wrongDecided: 0, wrongInCand: 0, noFiller: 0}}
  for (const row of loadGold(named.gold ? resolve(named.gold) : undefined)) {
    const s = await createGoalSession({strategy: goalRules, reader})
    for (const m of readerMessagesOf(row.context, stackOn('contextmerge'))) await s.send(m)
    const turn = s.memory.turns?.length ?? 0
    const {goals} = await s.send({role: 'request', text: row.input})
    const decisions = s.memory.decisions.filter(d => d.part !== null && s.memory.parts[d.part]?.turn === turn)
    const g = row.goals.map(x => ({alts: [x.main, ...x.variants].map(describe).filter(Boolean)})).filter(x => x.alts.length)
    const p = goals.map(x => describe(x.sop))
    const ws = (row.input.match(/[\p{L}\p{N}'-]+/gu) ?? []).map(low), after = new Map()
    ws.forEach((w, i) => { if (i && isLinkingWord(w) && !['and', 'or', 'but'].includes(w)) for (let k = i + 1; k <= i + 3 && k < ws.length; k++) if (!after.has(ws[k])) after.set(ws[k], w) })
    for (const [gi, pi] of match(g, p)) {
      const pr = p[pi], best = g[gi].alts.map(a => ({a, n: a.triples.filter(x => pr.triples.includes(x)).length})).sort((x, y) => y.n - x.n)[0].a
      const roles = new Map()
      for (const tr of pr.triples) { const [h, k, v] = tr.split('\u0001'); (roles.get(h + '\u0001' + v) ?? roles.set(h + '\u0001' + v, new Set()).get(h + '\u0001' + v)).add(k) }
      for (const tr of best.triples) {
        const [h, k, v] = tr.split('\u0001')
        if (!ROLE_KEYS.includes(k) || !after.has(v)) continue
        t.link.gold++
        const have = roles.get(h + '\u0001' + v)
        if (!have) continue
        t.link.held++
        if (have.has(k)) { t.link.right++; continue }
        t.link.wrong++
        const ds = decisions.filter(d => d.kind === 'linking-role' && low(d.word) === after.get(v))
        if (!ds.length) t.link.wrongNoDecision++
        else if (ds.some(d => d.labels.includes(k))) t.link.wrongInCand++
      }
      const fill = new Map(); for (const tr of pr.triples) { const [h, k, v] = tr.split('\u0001'); (fill.get(h + '\u0001' + k) ?? fill.set(h + '\u0001' + k, []).get(h + '\u0001' + k)).push(v) }
      for (const r of best.refs) {
        t.ref.gold++
        const got = fill.get(r.slot) ?? []
        if (got.includes(r.value)) { t.ref.right++; continue }
        if (!got.length) { t.ref.noFiller++; continue }
        t.ref.wrong++
        const ds = decisions.filter(d => ['reference', 'definite', 'one-anaphora'].includes(d.kind) && got.some(v => low(d.chosen ?? '') === v || v.endsWith(':' + low(d.chosen ?? ''))))
        if (ds.length) { t.ref.wrongDecided++; if (ds.some(d => d.labels.map(low).includes(r.value.split(/[_:]/u).pop()))) t.ref.wrongInCand++ }
      }
    }
  }
  writeFileSync(join(out, 'choices.json'), JSON.stringify(t, null, 1) + '\n')
  console.log(JSON.stringify(t))
  process.exit(0)
}
