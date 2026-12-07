// The parts of the official benchmark that need no process and no judge: the messages of webmeet-dataset/syntax/eval/nlu/, the
// seeded draw, the readings of a message (1-3 circuits), the circuit of one message inside a joined text, the
// two-reading combination and the scores. run-official.mjs uses them; tests/official-benchmark.test.mjs tests them.
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync, existsSync, statSync} from 'node:fs'
import {join, relative} from 'node:path'
import {readCsv, normalForm, GOAL_LEVELS, addVariant, labelLine, isVariant} from '../lib.mjs'
import {wordsOf, validateSyntax} from '../../../../lib/syntax.mjs'
import {concatCircuits, subCircuit, circuitWires, crossingAt} from '../longtext/gold-cuts.mjs'

/** The most readings a reader may give for one message (owner, 2026-11-29). */
export const MAX_READINGS = 3
/** The three parts of a run: the 10% sample, the joined texts built from 10% of it, the 100 held-out long texts. */
export const PARTS = ['sample', 'concat', 'long']

/**
 * The short messages of nlu/ (every folder but long-texts), in folder and file order, with the ids of the first NLU
 * benchmark ($SOP_NLU_RUNS/2026-11-29-nlu-benchmark/make-sample.mjs): nlu/<source>/<file>#k, k counting the rows of
 * the file from 1. [{id, text, source}]
 */
export function nluMessages(nluDir) {
  const messages = [], seen = new Set()
  for (const source of readdirSync(nluDir, {withFileTypes: true}).filter(e => e.isDirectory() && e.name !== 'long-texts').map(e => e.name).sort()) {
    for (const file of readdirSync(join(nluDir, source)).filter(f => /^\d+\.csv$/u.test(f)).sort()) {
      const [header, ...rows] = readCsv(readFileSync(join(nluDir, source, file), 'utf8'))
      if (header[0] !== 'text' || header[1] !== 'sop') throw new Error(`${source}/${file}: unexpected columns`)
      rows.filter(r => r.length > 1 || r[0]).forEach(([text], k) => {
        if (seen.has(text)) return
        seen.add(text)
        messages.push({id: `nlu/${source}/${file}#${k + 1}`, text, source})
      })
    }
  }
  return messages
}

/**
 * The rows of the 100 held-out long texts (nlu/long-texts/<source>/NNNN.csv), with the ids make-texts.mjs rows gives:
 * nlu/long-texts/<source>/<file>#k, k counting every record of the file from 1; and the texts they belong to (a
 * document of documents.jsonl is one text of many rows, any other row is a text of its own).
 * @returns {rows: [{id, text, unit}], units: [{unit, kind, rows: [id]}]}
 */
export function longTexts(nluDir) {
  const dir = join(nluDir, 'long-texts'), rows = []
  const walk = d => readdirSync(d).sort().flatMap(e => { const p = join(d, e); return statSync(p).isDirectory() ? walk(p) : e.endsWith('.csv') ? [p] : [] })
  for (const file of walk(dir)) {
    const rel = relative(dir, file)
    const [, ...records] = readCsv(readFileSync(file, 'utf8'))
    records.forEach((r, k) => { if ((r[0] ?? '').trim()) rows.push({id: `nlu/long-texts/${rel}#${k + 1}`, text: r[0], unit: null}) })
  }
  const byText = new Map(rows.map(row => [row.text, row])), units = []
  for (const source of readdirSync(dir).sort()) {
    const docs = join(dir, source, 'documents.jsonl')
    if (!existsSync(docs)) continue
    for (const line of readFileSync(docs, 'utf8').split('\n').filter(Boolean)) {
      const doc = JSON.parse(line), ids = []
      for (const p of doc.paragraphs ?? []) { const row = byText.get(p.text); if (row && !row.unit) { row.unit = doc.doc; ids.push(row.id) } }
      if (ids.length) units.push({unit: doc.doc, kind: 'document', rows: ids})
    }
  }
  for (const row of rows) if (!row.unit) { row.unit = row.id; units.push({unit: row.id, kind: 'paragraph', rows: [row.id]}) }
  return {rows, units}
}

/** The first share of the list in an order fixed by the key and the text of each item; the list's order is kept. */
export function drawShare(list, share, key) {
  const place = item => createHash('sha256').update(key + '\0' + item.text).digest('hex')
  const count = Math.round(list.length * share)
  const chosen = new Set(list.map((item, at) => ({at, p: place(item)})).sort((a, b) => a.p < b.p ? -1 : a.p > b.p ? 1 : a.at - b.at).slice(0, count).map(x => x.at))
  return list.filter((_, at) => chosen.has(at))
}

/** The circuits a reader's row gives, in its order of preference: `readings` (1-3 circuits) or else `sop`. */
export const sopsOfRow = row => !row ? [] : Array.isArray(row.readings) && row.readings.length ? row.readings.filter(Boolean) : row.sop ? [row.sop] : []

/**
 * The readings of one message: its valid circuits, each once (by core), at most MAX_READINGS, in the reader's order.
 * An invalid circuit is no reading. [{sop (normal form), core}]
 */
export function readingsOf(text, sops) {
  const readings = [], seen = new Set()
  for (const sop of sops) {
    const normal = sop ? normalForm(text, sop) : null
    if (!normal?.core || seen.has(normal.core)) continue
    seen.add(normal.core)
    readings.push({sop: normal.sop, core: normal.core})
    if (readings.length === MAX_READINGS) break
  }
  return readings
}

/**
 * The circuit of every message of a joined text, from a reader's reading of the whole text: `parts` [{a, b, sop}] in
 * word positions of the joined text (a streaming reader's parts), or one `sop` for the whole text. A message's
 * circuit is the sub-circuit of the parts around it (gold-cuts.mjs subCircuit), checked on the message's own text.
 *   status 'ok'       the message has its circuit
 *   status 'merged'   a wire or a reference crosses the message's start or end (a junction merge): no circuit alone
 *   status 'invalid'  a part around the message has no valid circuit
 *   status 'error'    the reader failed on the text
 * @param joined {text, messages: [{text (as given to the dataset), a, b}]}
 * @param record the reader's line for the text: {parts} or {sop}, or {error}
 * @returns [{text, sop | null, status}]
 */
export function messagesOfJoined(joined, record) {
  const none = status => joined.messages.map(m => ({text: m.text, sop: null, status}))
  if (!record || record.error && !record.parts && !record.sop) return none('error')
  const W = wordsOf(joined.text)
  const parts = record.parts ?? (record.sop ? [{a: 0, b: W.length, sop: record.sop}] : null)
  if (!parts?.length) return none('error')
  const textOf = (a, b) => joined.text.slice(W[a].start, W[b - 1].end)
  const ok = parts.map(p => !!p.sop && p.b > p.a && validateSyntax(textOf(p.a, p.b), p.sop).valid)
  return joined.messages.map(m => {
    const around = parts.map((p, i) => i).filter(i => parts[i].b > m.a && parts[i].a < m.b)
    if (!around.length || !around.every(i => ok[i])) return {text: m.text, sop: null, status: 'invalid'}
    const A = parts[around[0]].a, B = parts[around.at(-1)].b
    const sub = subCircuit(textOf(A, B), concatCircuits(around.map(i => ({sop: parts[i].sop}))), m.a - A, m.b - A)
    if (sub === null) return {text: m.text, sop: null, status: 'merged'}
    return normalForm(m.text, sub)?.core ? {text: m.text, sop: sub, status: 'ok'} : {text: m.text, sop: null, status: 'invalid'}
  })
}

/**
 * The linked spans of a joined text: every maximal run of two or more consecutive messages whose circuits a reader
 * tied together by wires or references crossing the junctions between them (the messages messagesOfJoined calls
 * 'merged'). Each span is one item for the judge: its text (the messages joined exactly as in the joined text) and
 * the reader's sub-circuit for it, wire ids renamed (w1, w2, ...), checked by validateSyntax on the span's text.
 * A junction inside a part with no valid circuit is not counted as crossed (its messages are 'invalid').
 * @returns [{first, last (message indexes), texts: [message text], text, sop | null, core | null}]
 *   sop null: the span has no valid sub-circuit of its own (its messages stay 'merged', not accepted)
 */
export function mergedSpans(joined, record) {
  if (!record || record.error && !record.parts && !record.sop) return []
  const W = wordsOf(joined.text)
  const parts = record.parts ?? (record.sop ? [{a: 0, b: W.length, sop: record.sop}] : null)
  if (!parts?.length) return []
  const textOf = (a, b) => joined.text.slice(W[a].start, W[b - 1].end)
  const models = parts.map(p => !!p.sop && p.b > p.a ? circuitWires(textOf(p.a, p.b), p.sop) : {valid: false})
  const ms = joined.messages
  const crossed = ms.slice(1).map((m, i) => {
    const at = m.a, p = parts.findIndex(q => q.a < at && at < q.b)
    return p >= 0 && models[p].valid && crossingAt(models[p], at - parts[p].a).length > 0
  })
  const spans = []
  for (let i = 0; i < ms.length; i++) {
    if (!crossed[i]) continue
    let j = i
    while (crossed[j]) j++
    const A = ms[i].a, B = ms[j].b, text = textOf(A, B)
    const around = parts.map((p, k) => k).filter(k => parts[k].b > A && parts[k].a < B)
    let sop = null
    if (around.every(k => models[k].valid)) {
      const PA = parts[around[0]].a, PB = parts[around.at(-1)].b
      const sub = subCircuit(textOf(PA, PB), concatCircuits(around.map(k => ({sop: parts[k].sop}))), A - PA, B - PA)
      if (sub) { const renamed = concatCircuits([{sop: sub}]); if (validateSyntax(text, renamed).valid) sop = renamed }
    }
    spans.push({first: i, last: j, texts: ms.slice(i, j + 1).map(m => m.text), text, sop, core: sop ? normalForm(text, sop)?.core ?? null : null})
    i = j
  }
  return spans
}

/**
 * The readings of a combination of readers (the two-reading rule, generalised): the first reading of each reader in
 * the order named, then the second ones, each circuit once, at most MAX_READINGS. With two readers of one reading each:
 * one reading when they write the same circuit (core), both otherwise.
 * @param lists [[{sop, core}]] the readings of each reader
 */
export function combineReadings(lists) {
  const readings = [], seen = new Set()
  for (let rank = 0; rank < MAX_READINGS; rank++) for (const list of lists) {
    const reading = list[rank]
    if (!reading || seen.has(reading.core) || readings.length === MAX_READINGS) continue
    seen.add(reading.core)
    readings.push(reading)
  }
  return readings
}

const REJECTED = new Set(['L1', 'L2', 'L3', 'L4', 'L5', 'L6'])
/** The level label of a message accepted because the judge accepted the linked span it belongs to (mergedSpans). */
export const LINKED = 'linked'
/**
 * The outcome of one message: the level of each reading and what they make together.
 *   accepted  one reading is acceptable (L8, L9 or L10); `level` is the best of them: L9, then L10, then L8; or, with
 *             no such reading, the judge accepted a linked span the message belongs to: level 'linked' ("accepted as
 *             part of a linked span")
 *   waiting   no reading is acceptable yet and one (or a span) still waits for a judge
 *   rejected  every reading and span is rejected (L1-L6)
 *   merged    no reading: the message's circuit crosses a junction of a joined text and its span has no valid circuit
 *   L0        no reading at all
 * @param levels the level of each reading, in the reader's order
 * @param spanLevels the level the judge gave each linked span the message belongs to (one per reader)
 */
export function outcomeOf(levels, status = 'ok', spanLevels = []) {
  const best = ['L9', 'L10', 'L8'].find(level => levels.includes(level))
  if (best) return {outcome: 'accepted', level: best}
  if (spanLevels.some(level => GOAL_LEVELS.includes(level))) return {outcome: 'accepted', level: LINKED}
  const all = [...levels, ...spanLevels]
  if (all.includes('waiting')) return {outcome: 'waiting'}
  if (all.some(level => REJECTED.has(level))) return {outcome: 'rejected'}
  return {outcome: status === 'merged' ? 'merged' : 'L0'}
}

/** An empty score of one reader on one part. */
export const emptyScore = () => ({messages: 0, readings: 0, accepted: 0, L8: 0, L9: 0, L10: 0, [LINKED]: 0, rejected: 0, L0: 0, merged: 0, waiting: 0,
  top1: 0, top1Waiting: 0, single: 0, singleAccepted: 0, singleWrong: 0, singleWaiting: 0, several: 0})

/**
 * Adds one message to a score: the levels of its readings, in order, the message's status in a joined text and the
 * levels of the linked spans it belongs to. A span counts as one reading of the message, after its own readings.
 */
export function addToScore(score, levels, status = 'ok', spanLevels = []) {
  const {outcome, level} = outcomeOf(levels, status, spanLevels)
  const all = [...levels, ...spanLevels]
  score.messages++
  score.readings += all.length
  if (outcome === 'accepted') { score.accepted++; score[level]++ } else score[outcome]++
  if (GOAL_LEVELS.includes(all[0])) score.top1++
  if (all[0] === 'waiting') score.top1Waiting++
  if (all.length === 1) {
    score.single++
    if (outcome === 'accepted') score.singleAccepted++
    else if (outcome === 'waiting') score.singleWaiting++
    else score.singleWrong++
  } else if (all.length > 1) score.several++
  return outcome
}

/** An empty count of the linked spans of one reader: spans, messages in them, and how the judge settled them. */
export const emptySpanScore = () => ({spans: 0, messages: 0, accepted: 0, acceptedMessages: 0, rejected: 0, rejectedMessages: 0,
  waiting: 0, waitingMessages: 0, noCircuit: 0, noCircuitMessages: 0})
/** Adds one linked span to a span count: its level (L8-L10 accepted, L1-L6 rejected, 'waiting', or null with no valid circuit). */
export function addSpanToScore(score, level, messages) {
  const kind = level === null ? 'noCircuit' : GOAL_LEVELS.includes(level) ? 'accepted' : level === 'waiting' ? 'waiting' : 'rejected'
  score.spans++; score.messages += messages
  score[kind]++; score[kind + 'Messages'] += messages
  return kind
}

/** The shares of a score: GOAL (one reading acceptable), its upper bound with every waiting reading accepted, top-1. */
export function sharesOf(score) {
  const of = (a, b) => b ? a / b : null
  return {goal: of(score.accepted, score.messages), atMost: of(score.accepted + score.waiting, score.messages), top1: of(score.top1, score.messages),
    meanReadings: of(score.readings, score.messages), singleShare: of(score.single, score.messages), singleWrongShare: of(score.singleWrong, score.single)}
}

/**
 * A circuit judged acceptable becomes a further variant of an nlu message (sop2, then sop3) by addVariant. The nlu labels
 * (accepted_by "codex": written by Codex and checked by a second Codex pass) count as judged here, so the label stays
 * primary and keeps its cells; addVariant alone would rank "codex" below a judge and replace it.
 * @param now the message's label line now (with its `extra`)
 * @param circuit {label, source, accepted_by}
 * @returns {change: {text, label, source, accepted_by, extra} for writeLabels, or null; how: addVariant's answer}
 */
export function addNluVariant(text, now, circuit) {
  if (!now) return {change: null, how: 'unlabelled'}
  const core = normalForm(text, circuit.label)?.core
  if (!core || isVariant(new Map([[text, now]]), text, core)) return {change: null, how: 'same'}
  const judged = by => by === 'codex' ? 'judge' : by
  const original = [now, ...now.extra ?? []]
  const asJudged = labelLine({text, label: now.label, source: now.source, accepted_by: judged(now.accepted_by),
    extra: (now.extra ?? []).map(e => ({label: e.label, source: e.source, accepted_by: judged(e.accepted_by)}))})
  const {line, how} = addVariant(text, asJudged, circuit)
  if (how !== 'variant' || !line) return {change: null, how}
  const keep = one => original.find(o => o.core === one.core) ?? one
  const cells = one => { const k = keep(one); return {label: k.label, source: k.source, accepted_by: k.accepted_by} }
  return {change: {text, ...cells(line), extra: (line.extra ?? []).map(cells)}, how}
}
