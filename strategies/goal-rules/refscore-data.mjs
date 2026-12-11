// Training rows of the reference scorer (refscore.mjs; docs/results/2026-12-09-reference-scorer). The rules read each
// text from its cached brainVSS syntax (run-baseline.mjs read) with every other switch at its default and the scorer
// off; every pronoun decision they log (SOP_GOAL_REFSCORE_LOG=on) is matched to a gold answer:
//   corpus  the windows of refscore-corpus.mjs (GUM, LitBank, GAP; corpus-annotations/train only). An option is right
//           when the smallest gold mention holding its first word is an earlier mention of the pronoun's chain;
//           "outside the text" is right when the chain has no earlier mention in the window (GUM: also a pronoun that
//           is no mention, a non-referring "it"; LitBank annotates six entity types only, so such a pronoun is no row).
//           GAP: the name the source marks (A or B); "neither" is no row.
//   sg      the judged training rows of goalscore-rows.mjs (semantic-goal/train without texts/, gold, dev-b, eval
//           texts) with the accepted reference decisions of their `refs` column, matched by piece, word and n-th use.
//           refers=same: the options whose label or head word (base form) is the antecedent's; refers=outside with
//           where=outside, or refers=none: "outside the text". An antecedent in another sentence or message with no
//           word given is a weak row (weak: true): any option in another sentence of the text, or in an earlier
//           message, is right; trained on, never measured.
// Output, one line per decision: {src, group, word, rules, gold: [option indexes], weak?, options: [{features, cross}]};
// gold is empty when the right antecedent is none of the options (counted as wrong for every chooser).
//   node strategies/goal-rules/refscore-data.mjs corpus <gold.jsonl> <syntax-dir> <out.jsonl> [--part i/n]
//   node strategies/goal-rules/refscore-data.mjs sg <train.csv> <syntax-dir> <out.jsonl> [--part i/n]
// --show N prints the first N labelled decisions (piece, pronoun, the rules' choice, the right options) for checking.
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {createGoalSession, readerMessagesOf} from '../../lib/goal-session.mjs'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {rowKey} from '../../tests/benchmark/semantic-goal/sample.mjs'
import {SG_ROOT} from '../../lib/dataset-paths.mjs'
import {nounBase} from '../../lib/goal-words.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
import {stackOn} from './switches.mjs'
import {goalRules} from './index.mjs'

process.env.SOP_GOAL_REFSCORE_LOG = 'on'
process.env.SOP_GOAL_REFSCORE = 'off'
const args = process.argv.slice(2), named = {}, files = []
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) named[args[i].slice(2)] = args[++i]; else files.push(args[i]) }
const [mode, inFile, synDir, out] = files
if (!out) { console.error('usage: refscore-data.mjs corpus|sg <in> <syntax-dir> <out.jsonl> [--part i/n]'); process.exit(2) }
const [part, parts] = (named.part ?? '0/1').split('/').map(Number)

const cache = new Map()
for (const f of readdirSync(resolve(synDir)).filter(f => f.startsWith('syntax.brainvss.') && f.endsWith('.jsonl')))
  for (const line of readFileSync(join(resolve(synDir), f), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); cache.set(r.text, r) }
let missing = 0
const reader = {async propose(text) {
  const hit = cache.get(text)
  if (!hit) { missing++; return {candidates: [], error: 'not read'} }
  return hit.sop ? {candidates: [{sop: hit.sop}], error: null} : {candidates: [], error: hit.error ?? 'no circuit'}
}}
async function readRow(context, input) {
  const session = await createGoalSession({strategy: goalRules, reader})
  try {
    for (const message of readerMessagesOf(context, stackOn('contextmerge'))) await session.send(message)
    const before = session.memory?.parts?.length ?? 0
    await session.send({role: 'request', text: input})
    const m = session.memory
    return {memory: m, turn: m.parts[before]?.turn ?? -1}
  } finally { await session.close() }
}
const lower = s => String(s ?? '').toLowerCase()
const base = t => nounBase(lower(t)).lemma
const stats = {texts: 0, read: 0, errors: 0, decisions: 0, labelled: 0, goldOut: 0, goldCand: 0, notAmong: 0, rulesRight: 0}
const bump = k => { stats[k] = (stats[k] ?? 0) + 1 }
const lines = []
const SHOW = Number(named.show ?? 0); let shown = 0
const emit = (src, group, ex, gold, weak = false) => {
  if (weak) { stats.weak = (stats.weak ?? 0) + 1; lines.push(JSON.stringify({src, group, word: lower(ex.word), rules: ex.rules, gold, weak: true, options: ex.options.map(o => ({features: o.features, ...(o.cross ? {cross: o.cross} : {})}))})); return }
  stats.labelled++
  if (!gold.length) stats.notAmong++
  else if (ex.options[gold[0]].out) stats.goldOut++
  else stats.goldCand++
  if (gold.includes(ex.rules)) stats.rulesRight++
  if (shown < SHOW) { shown++; console.log(JSON.stringify({src, piece: ex.piece, word: ex.word, rules: ex.options[ex.rules]?.label ?? 'outside', gold: gold.map(i => ex.options[i].out ? 'outside' : ex.options[i].label), options: ex.options.map(o => o.out ? 'outside' : o.label)})) }
  lines.push(JSON.stringify({src, group, word: lower(ex.word), rules: ex.rules, gold, options: ex.options.map(o => ({features: o.features, ...(o.cross ? {cross: o.cross} : {})}))}))
}
/** Character offset of each part of the turn in the input text (parts are pieces of it, in order). */
function partOffsets(memory, turn, text) {
  const offs = new Map(); let cursor = 0
  for (const p of memory.parts) {
    if (p.turn !== turn) continue
    let at = text.indexOf(p.text, cursor)
    if (at < 0) at = text.indexOf(p.text)
    if (at >= 0) { offs.set(p.index, at); cursor = at + p.text.length }
  }
  return offs
}
const charAt = (memory, offs, partIndex, position) => {
  const o = offs.get(partIndex), p = memory.parts[partIndex]
  if (o === undefined || !p || position === null || position === undefined) return null
  const w = wordsOf(p.text)[Math.floor(position)]
  return w ? o + w.start : null
}
const smallest = (mentions, c) => mentions.filter(m => m.s <= c && c < m.e).sort((a, b) => (a.e - a.s) - (b.e - b.s))[0] ?? null
// the head word of a candidate phrase: from its first word, the first word that begins as the label's last word ("mind"
// in "Her mind", so that the phrase is not taken for the pronoun before it); the first word when none does
function headChar(memory, offs, partIndex, position, label) {
  const p = memory.parts[partIndex]
  if (!p || position === null || position === undefined) return null
  const words = wordsOf(p.text), w0 = Math.floor(position), key = lower(String(label ?? '').split(/\s+/u).at(-1)).slice(0, 4)
  if (key) for (let j = w0; j < Math.min(words.length, w0 + 9); j++) if (lower(words[j].text).startsWith(key)) return charAt(memory, offs, partIndex, j)
  return charAt(memory, offs, partIndex, position)
}

if (mode === 'corpus') {
  const golds = readFileSync(resolve(inFile), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  for (const [k, g] of golds.entries()) {
    if (k % parts !== part) continue
    stats.texts++
    let r
    try { r = await readRow('', g.text) } catch { stats.errors++; continue }
    stats.read++
    const {memory, turn} = r
    const offs = partOffsets(memory, turn, g.text)
    for (const ex of memory.refExamples ?? []) {
      if (memory.parts[ex.part]?.turn !== turn) continue
      stats.decisions++
      const at = charAt(memory, offs, ex.part, ex.position)
      if (at === null) { bump('pronoun not placed'); continue }
      // an option that is an earlier pronoun counts as what that pronoun was bound to (o.at), so a chain that follows a
      // wrong earlier binding is not right
      const optAt = o => o.out || o.group || o.clause ? null : o.at ? headChar(memory, offs, o.at[0], o.at[1], o.label) : headChar(memory, offs, o.part, o.position, o.label)
      if (g.src === 'gap') {
        if (at !== g.gap.at) continue
        const right = g.gap.A.coref ? g.gap.A : g.gap.B.coref ? g.gap.B : null
        if (!right) { bump('gap neither'); continue }
        const other = right === g.gap.A ? g.gap.B : g.gap.A
        const nameIs = (o, nm) => { const l = lower(o.label).split(/\s+/u), n = lower(nm.text).split(/\s+/u); return l.length > 0 && l.every(w => n.includes(w)) }
        const gold = ex.options.map((o, i) => {
          if (o.out || o.group || o.clause) return -1
          const c = optAt(o)
          if (c !== null && c >= right.s && c < right.e) return i
          if (c !== null && c >= other.s && c < other.e) return -1
          return nameIs(o, right) && !nameIs(o, other) ? i : -1
        }).filter(i => i >= 0)
        emit('gap', g.id, ex, gold)
        continue
      }
      const pm = smallest(g.mentions, at)
      const outIndex = ex.options.length - 1
      if (!pm) { if (g.src === 'gum') emit(g.src, g.doc, ex, [outIndex]); else bump('litbank pronoun not a mention'); continue }
      const earlier = pm.chain === null ? [] : g.mentions.filter(m => m.chain === pm.chain && m.s < pm.s && m.e <= pm.s)
      // no earlier mention in the window: "outside the text", unless the chain was said before the window (cut off by
      // the window, not outside a real conversation's text: no row)
      if (!earlier.length && pm.before) { bump('antecedent before the window'); continue }
      if (!earlier.length) { emit(g.src, g.doc, ex, [outIndex]); continue }
      const gold = ex.options.map((o, i) => {
        // a group ("Mira and Theo"): right when the smallest mention holding all its members is of the chain
        if (o.group && o.groupAt?.length) {
          const cs = o.groupAt.map(([p, q]) => charAt(memory, offs, p, q))
          if (cs.some(c => c === null)) return -1
          const lo = Math.min(...cs), hi = Math.max(...cs)
          const m = g.mentions.filter(m => m.s <= lo && hi < m.e).sort((a, b) => (a.e - a.s) - (b.e - b.s))[0]
          return m && m.chain === pm.chain && m.s < pm.s ? i : -1
        }
        const c = optAt(o)
        if (c === null) return -1
        const m = smallest(g.mentions, c)
        return m && m.chain === pm.chain && m.s < pm.s ? i : -1
      }).filter(i => i >= 0)
      emit(g.src, g.doc, ex, gold)
    }
    if (stats.texts % 200 === 0) console.error(JSON.stringify(stats))
  }
} else if (mode === 'sg') {
  // the refs of the semantic-goal training rows, by row key
  const refsByKey = new Map()
  const csvFiles = dir => readdirSync(dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? csvFiles(join(dir, e.name)) : e.name.endsWith('.csv') ? [join(dir, e.name)] : [])
  for (const f of csvFiles(join(SG_ROOT, 'train'))) {
    const [h, ...b] = readCsv(readFileSync(f, 'utf8')); const ri = h.indexOf('refs'), ci = h.indexOf('context'), ii = h.indexOf('input')
    if (ri < 0) continue
    for (const r of b) { let refs = []; try { refs = JSON.parse(r[ri] || '[]') } catch {} ; refs = refs.filter(x => x.kind === 'reference'); if (refs.length) refsByKey.set(rowKey(r[ci] ?? '', r[ii] ?? ''), refs) }
  }
  const [h, ...body] = readCsv(readFileSync(resolve(inFile), 'utf8'))
  const ci = h.indexOf('context'), ii = h.indexOf('input')
  for (const [k, row] of body.entries()) {
    if (k % parts !== part || row.length < 2) continue
    const key = rowKey(row[ci] ?? '', row[ii] ?? ''), refs = refsByKey.get(key)
    if (!refs) continue
    stats.texts++
    let r
    try { r = await readRow(row[ci] ?? '', row[ii]) } catch { stats.errors++; continue }
    stats.read++
    const {memory, turn} = r
    for (const ex of memory.refExamples ?? []) {
      if (memory.parts[ex.part]?.turn !== turn) continue
      stats.decisions++
      const w = lower(ex.word), words = wordsOf(ex.piece ?? '')
      const n = words.slice(0, Math.floor(ex.position ?? 0) + 1).filter(x => lower(x.text) === w).length
      const ref = refs.find(x => x.piece === ex.piece && lower(x.word) === w && x.n === n)
      if (!ref) { bump('no ref answer'); continue }
      const outIndex = ex.options.length - 1
      if (ref.refers === 'none' || ref.refers === 'outside' && ref.where === 'outside') { emit('sg', key, ex, [outIndex]); continue }
      const answer = ref.refers === 'same' ? ref.antecedent : ref.means
      // No word given: the antecedent is in another sentence of the text (where=sentence) or in an earlier message
      // (where=message). A weak label: any option there is right; trained on, never measured (weak: true).
      if (!answer) {
        const inTurn = o => !o.out && o.part !== ex.part && (memory.parts[o.part]?.turn === turn)
        const before = o => !o.out && memory.parts[o.part] && memory.parts[o.part].turn !== turn
        const gold = ex.options.map((o, i) => (ref.where === 'sentence' ? inTurn(o) : ref.where === 'message' ? before(o) : false) ? i : -1).filter(i => i >= 0)
        if (!gold.length) { bump('outside, no word, no option there'); continue }
        emit('sg', key, ex, gold, true); continue
      }
      const aHead = base(String(answer).split(/[\s+]+/u).at(-1))
      const gold = ex.options.map((o, i) => !o.out && (lower(o.label) === lower(answer) || !o.group && !o.clause && base(String(o.label).split(/\s+/u).at(-1)) === aHead) ? i : -1).filter(i => i >= 0)
      emit('sg', key, ex, gold)
    }
    if (stats.texts % 200 === 0) console.error(JSON.stringify(stats))
  }
}
stats.missingPieces = missing
writeFileSync(out, lines.join('\n') + (lines.length ? '\n' : ''))
writeFileSync(out.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(stats, null, 1) + '\n')
console.log(JSON.stringify(stats))
process.exit(0)
