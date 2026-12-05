// The qa-formaliser as a label pipeline: every question is asked of every engine; a circuit is kept only when the
// engines agree on every item, or when a narrow repair question settles the items in dispute.
//
// For each question (clauses, noun phrases, coordination, ties) and each text:
// 1. Every engine answers the same input (the settled answers of the questions before).
// 2. The answers are cut into units: a clause, a part with no verb or a word said to the listener; a noun phrase;
//    a group; the answer of one tie item. A unit is unanimous when every engine gave it, and no code check flags it.
// 3. Units that are not unanimous are joined into regions by the words they cover (two units that share a word are in
//    the same region). Each engine's units in a region are one choice. A choice from an engine that a code check
//    flags in that region is left out (checks: "to" as an auxiliary or a verb; a quantity phrase "half as many X"
//    split; a linking word of several words with different answers per word; a tie answer the assembler cannot use).
// 4. The repair question lists only the regions, with the choices as letters (and X: none is right). It is asked of
//    every engine; a region is settled when at least two engines pick the same letter (both, with two engines).
// 5. A text is dropped when a region has no usable choice, when no two engines agree on a repair, when an engine gave
//    no answer, or when the final circuit is invalid or keeps a problem.
// Status of a kept text: `unanimous` (no region at any question) or `repaired` (every region settled by the repair).
import {start, prompt, blocks, READ, assemble, tieItems, setClauses, setNps, setCoords, SHOW, QUESTION_RULES} from './core.mjs'
import {ask, pool} from './lib.mjs'
import {STAGES, defaultEffort} from './formalise.mjs'

const q = s => JSON.stringify(s)
const norm = s => (s ?? '').toLowerCase().replace(/\s+/gu, ' ').trim()
const range = (a, b) => Array.from({length: b - a + 1}, (_, k) => a + k)

/** The units of one engine's answer to one question. Each: {id (key=value), words: [token], desc, data}. */
export function units(stage, a) {
  const w = i => q(a.words[i])
  if (stage === 'clauses') {
    const out = []
    for (const c of a.clauses ?? []) {
      if (c.verb) out.push({id: `C@${c.verb} aux=${c.aux.join(',')} neg=${c.neg.join(',')} form=${c.form}`, words: [c.verb, ...c.aux, ...c.neg],
        desc: `a clause: verb ${c.verb} ${w(c.verb)}${c.aux.length ? `, helping verb ${c.aux.map(i => `${i} ${w(i)}`).join(' ')}` : ''}${c.neg.length ? `, negation ${c.neg.map(i => `${i} ${w(i)}`).join(' ')}` : ''} (${c.form})`,
        data: {verb: c.verb, aux: c.aux, neg: c.neg, form: c.form}})
      else out.push({id: `F@${c.first}-${c.last}`, words: range(c.first, c.last), desc: `a part with no verb: words ${c.first}-${c.last} ${q(a.words.slice(c.first, c.last + 1).join(' '))}`, data: {first: c.first, last: c.last}})
    }
    for (const i of a.discourse ?? []) out.push({id: `D@${i}`, words: [i], desc: `word ${i} ${w(i)} is said to the listener`, data: {discourse: i}})
    return out
  }
  if (stage === 'nps') return (a.nps ?? []).map(x => ({id: `N@${x.words.join(',')} head=${x.head.join('-')}`, words: x.words,
    desc: `noun phrase ${q(x.words.map(i => a.words[i]).join(' '))} (words ${x.words.join(',')}, head ${q(a.words.slice(x.head[0], x.head[1] + 1).join(' '))})`, data: {words: x.words, head: x.head}}))
  if (stage === 'coords') return (a.coords ?? []).map(k => ({id: `K@${k.joins.join(',')} word=${k.word.join(',')}`, words: [...k.word, ...k.joins],
    desc: `a group: ${k.word.length ? k.word.map(i => w(i)).join(' ') : 'no word'} joins ${k.joins.join(' + ')}`, data: {word: k.word, joins: k.joins}}))
  return tieItems(a).map(it => ({id: `${it.label}=${norm(a.ties?.[it.label])}`, words: [it.label], desc: (a.ties?.[it.label] ?? '').trim() || '(no answer)', data: {label: it.label, answer: a.ties?.[it.label]}}))
}

// Linking words of several words (function words only): every free word of one of them must be a marker, all with
// the same from and to.
const PHRASES = ['as well as', 'such as', 'such that', 'so that', 'in which', 'of which', 'rather than', 'in order to', 'because of',
  'instead of', 'due to', 'according to', 'next to', 'in front of', 'even though', 'as soon as', 'as if', 'as though']
const QUANTITY = new Set(['half', 'twice', 'thrice', 'times', 'third', 'quarter'])

/** The words (or tie labels) where a code check finds this engine's answer unusable. */
export function flagged(stage, a) {
  const bad = new Set(), low = i => (a.words[i] ?? '').toLowerCase()
  if (stage === 'clauses') for (const c of a.clauses ?? []) if (c.verb && (low(c.verb) === 'to' || c.aux.some(i => low(i) === 'to'))) [c.verb, ...c.aux, ...c.neg].forEach(i => bad.add(i))
  if (stage === 'nps') {
    for (let j = 2; j < a.words.length - 1; j++) {
      if (low(j) !== 'as' || !['many', 'much'].includes(low(j + 1)) || !QUANTITY.has(low(j - 1))) continue
      const np = (a.nps ?? []).find(x => x.words.includes(j))
      if (!np || !np.words.includes(j - 1) || !np.words.includes(j + 1)) [j - 1, j, j + 1].forEach(i => bad.add(i))
    }
  }
  if (stage === 'ties') {
    const free = new Set(tieItems(a).filter(it => it.label[0] === 'w').map(it => +it.label.slice(1)))
    for (const phrase of PHRASES) {
      const p = phrase.split(' ')
      for (let i = 1; i + p.length - 1 < a.words.length; i++) {
        if (!p.every((x, k) => low(i + k) === x) || !p.every((_, k) => free.has(i + k))) continue
        const answers = p.map((_, k) => norm(a.ties?.['w' + (i + k)]))
        if (!answers.every(x => x.startsWith('marker') && x === answers[0])) p.forEach((_, k) => bad.add('w' + (i + k)))
      }
    }
    for (const pr of assemble(structuredClone(a)).problems) if (pr.label && pr.label !== '-') bad.add(pr.label)
  }
  return bad
}

/** Compares the engines' answers for one text: the unanimous units and the regions in dispute with their choices. */
export function dispute(stage, copies) {
  const all = copies.map(c => units(stage, c)), bad = copies.map(c => flagged(stage, c))
  const ok = (e, u) => !u.words.some(x => bad[e].has(x))
  const unanimous = all[0].filter(u => all.every((us, e) => ok(e, us.find(v => v.id === u.id) ?? {words: []}) && us.some(v => v.id === u.id)))
  const agreed = new Set(unanimous.map(u => u.id))
  // regions: union-find over the words of the disputed units and of the flagged words
  const parent = new Map(), find = x => { while (parent.get(x) !== x) x = parent.get(x); return x }
  const add = x => { if (!parent.has(x)) parent.set(x, x) }, join = (x, y) => { add(x); add(y); parent.set(find(x), find(y)) }
  for (const us of all) for (const u of us) if (!agreed.has(u.id)) { u.words.forEach(add); u.words.forEach(x => join(x, u.words[0])) }
  for (const b of bad) for (const x of b) add(x)
  const groups = new Map()
  for (const x of parent.keys()) { const r = find(x); (groups.get(r) ?? groups.set(r, []).get(r)).push(x) }
  const regions = [...groups.values()].map(words => {
    const set = new Set(words), choices = [], seen = new Map()
    copies.forEach((_, e) => {
      if (words.some(x => bad[e].has(x))) return
      const mine = all[e].filter(u => !agreed.has(u.id) && u.words.some(x => set.has(x)))
      const key = mine.map(u => u.id).sort().join(' | ')
      if (seen.has(key)) { seen.get(key).engines.push(e); return }
      const choice = {key, units: mine, engines: [e]}
      seen.set(key, choice); choices.push(choice)
    })
    return {words: words.sort((x, y) => String(x).localeCompare(String(y), 'en', {numeric: true})), choices}
  })
  return {unanimous, regions, flags: bad.map(b => [...b])}
}

/** Rebuilds the analysis of one question from settled units (unanimous plus chosen). */
export function rebuild(stage, base, settled) {
  const a = structuredClone(base)
  if (stage === 'clauses') return setClauses(a, settled.filter(u => !('discourse' in u.data)).map(u => u.data), settled.filter(u => 'discourse' in u.data).map(u => u.data.discourse))
  if (stage === 'nps') return setNps(a, settled.map(u => u.data))
  if (stage === 'coords') return setCoords(a, settled.map(u => u.data))
  a.ties = Object.fromEntries(settled.map(u => [u.data.label, u.data.answer]))
  return a
}

// ---------- the repair question ----------
const NOTHING = {clauses: 'nothing of its own: these words make no clause, part or listener word beyond what is already agreed', nps: 'no noun phrase: these words stand outside noun phrases', coords: 'no group here', ties: '-'}
const REPAIR_EXAMPLE = {
  clauses: `T1
text: Please check whether the door is locked.
words: 1:Please 2:check 3:whether 4:the 5:door 6:is 7:locked
R1 words 6, 7 ("is", "locked")
  A: a clause: verb 7 "locked", helping verb 6 "is" (declarative)
  B: a clause: verb 6 "is" (declarative)
answer:
T1
R1 A`,
  nps: `T1
text: Bring the red box to the gate.
words: 1:Bring 2:the 3:red 4:box 5:to 6:the 7:gate
R1 words 2, 3, 4 ("the", "red", "box")
  A: noun phrase "the red box" (words 2,3,4, head "box")
  B: noun phrase "the red" (words 2,3, head "red"); noun phrase "box" (words 4, head "box")
answer:
T1
R1 A`,
  coords: `T1
text: She sings and he dances.
marked: [N1 She] <C1 sings> w3:and [N2 he] <C2 dances>
R1 groups of C1, C2
  A: a group: "and" joins C1 + C2
  B: no group here
answer:
T1
R1 A`,
  ties: `T1
text: Put the cup on the shelf.
marked: <C1 Put> [N1 the cup] w4:on [N2 the shelf]
R1 w4 "on"
  A: marker from=C1 to=N2
  B: modifier of=C1
answer:
T1
R1 A`,
}
function regionTitle(stage, a, region) {
  if (stage === 'ties') { const it = tieItems(a).find(x => x.label === region.words[0]); return `${region.words.join(', ')} ${it?.say ?? ''}`.trim() }
  const nums = region.words.filter(x => typeof x === 'number'), ids = region.words.filter(x => typeof x !== 'number')
  if (stage === 'coords') return `groups of ${ids.join(', ')}${nums.length ? ` (words ${nums.map(i => `${i} ${q(a.words[i])}`).join(', ')})` : ''}`
  return `words ${nums.join(', ')} (${nums.map(i => q(a.words[i])).join(', ')})`
}
const choiceText = (stage, c) => c.units.length ? c.units.map(u => u.desc).join('; ') : NOTHING[stage]
export function repairPrompt(stage, entries) {
  return `Engines disagree on some answers about these messages. For each disputed item, choose the right answer among the choices.
The question was: ${QUESTION_RULES[stage].command.split('\n')[0]}

${QUESTION_RULES[stage].rules}

For each message write its id line (T1, T2, ...) and then one line per item: R<k> <letter>. Write R<k> X when no choice is right.
Answer every item, in order, with no other text.

Worked example (the input, then the exact answer):

${REPAIR_EXAMPLE[stage]}

Now the messages.

${entries.map((x, i) => `T${i + 1}\n${SHOW[stage](x.base)}${x.agreed.length && stage !== 'ties' ? `\nalready agreed: ${x.agreed.map(u => u.desc).join('; ')}` : ''}\n${x.regions.map((r, k) => `R${k + 1} ${regionTitle(stage, x.base, r)}\n${r.choices.map((c, j) => `  ${String.fromCharCode(65 + j)}: ${choiceText(stage, c)}`).join('\n')}`).join('\n')}`).join('\n\n')}
`
}
function readRepair(lines, n) {
  const out = new Array(n).fill(null)
  for (const line of lines) { const m = /^R(\d+)\s*[:.)]?\s*\(?([A-Z])\b/u.exec(line); if (m && +m[1] >= 1 && +m[1] <= n && out[+m[1] - 1] === null) out[+m[1] - 1] = m[2] }
  return out
}

// ---------- the driver ----------
function batches(list, size, words, count) {
  const out = []; let cur = [], n = 0
  for (const x of list) { const k = count(x); if (cur.length && (cur.length >= size || n + k > words)) { out.push(cur); cur = []; n = 0 } cur.push(x); n += k }
  if (cur.length) out.push(cur)
  return out
}

/**
 * Runs the pipeline over texts. Options: cacheDir, models (2 or 3 engine routes), effort (per route by default),
 * budget (dollars of priced routes), size and words per call, width (calls at once per engine, or {model: width}),
 * maxRegions (a text with more regions at one question is dropped), log.
 * @returns [{text, status: 'unanimous'|'repaired'|'dropped', why, stage, sop, valid, problems, disputes: {stage: {regions, settled}}}]
 */
export async function pipeline(texts, {cacheDir, models, effort = null, budget = 15, size = 8, words = 220, width = 4, maxRegions = 8, log = () => {}} = {}) {
  const W = m => typeof width === 'object' ? (width[m] ?? 2) : width
  const state = texts.map(t => ({analysis: start(t), status: 'unanimous', why: null, stage: null, disputes: {}}))
  const drop = (s, stage, why) => { s.status = 'dropped'; s.stage = stage; s.why = why }
  for (const stage of STAGES) {
    const alive = state.filter(s => s.status !== 'dropped')
    const started = Date.now()
    // 1. every engine answers the same input
    const copies = await Promise.all(models.map(async m => {
      const cs = alive.map(s => structuredClone(s.analysis)), answered = cs.map(() => false)
      const todo = stage === 'coords' ? cs.map((a, i) => i).filter(i => cs[i].nps.length + cs[i].clauses.length >= 2) : cs.map((_, i) => i)
      if (stage === 'coords') cs.forEach((a, i) => { if (!todo.includes(i)) { READ.coords(a, []); answered[i] = true } })
      const run = async group => {
        const answer = await ask(prompt(stage, group.map(i => cs[i])), {stage, cacheDir, model: m, effort: effort ?? defaultEffort(m), budget})
        const got = blocks(answer, group.length)
        group.forEach((i, j) => { if (got.has(j + 1)) { READ[stage](cs[i], got.get(j + 1)); answered[i] = true } })
      }
      const groups = batches(todo, size, words, i => cs[i].words.length - 1)
      await pool(groups.map(g => () => run(g)), W(m))
      const missing = todo.filter(i => !answered[i])
      if (missing.length) await pool(missing.map(i => () => run([i])), W(m))
      return {cs, answered}
    }))
    // 2-3. unanimous units and regions
    const toRepair = []
    alive.forEach((s, t) => {
      if (copies.some(c => !c.answered[t])) return drop(s, stage, 'an engine gave no answer')
      const d = dispute(stage, copies.map(c => c.cs[t]))
      s.disputes[stage] = {regions: d.regions.length, settled: 0}
      if (!d.regions.length) { s.analysis = rebuild(stage, s.analysis, d.unanimous); return }
      if (d.regions.some(r => !r.choices.length)) return drop(s, stage, 'a code check flags every engine on the same item')
      if (d.regions.length > maxRegions) return drop(s, stage, `more than ${maxRegions} regions in dispute`)
      toRepair.push({s, base: s.analysis, agreed: d.unanimous, regions: d.regions})
    })
    // 4. the repair question, asked of every engine
    if (toRepair.length) {
      const answers = await Promise.all(models.map(async m => {
        const got = new Map()
        const groups = batches(toRepair, size, words, x => x.base.words.length - 1 + 6 * x.regions.length)
        await pool(groups.map(g => async () => {
          const answer = await ask(repairPrompt(stage, g), {stage: 'repair-' + stage, cacheDir, model: m, effort: effort ?? defaultEffort(m), budget})
          const b = blocks(answer, g.length)
          g.forEach((x, j) => got.set(x, readRepair(b.get(j + 1) ?? [], x.regions.length)))
        }), W(m))
        return got
      }))
      const need = models.length >= 3 ? 2 : models.length
      for (const x of toRepair) {
        const settled = [...x.agreed]
        let failed = null
        x.regions.forEach((r, k) => {
          const votes = new Map()
          for (const got of answers) { const letter = got.get(x)?.[k]; const i = letter ? letter.charCodeAt(0) - 65 : -1; if (i >= 0 && i < r.choices.length) votes.set(i, (votes.get(i) ?? 0) + 1) }
          const best = [...votes.entries()].sort((p, o) => o[1] - p[1])[0]
          if (!best || best[1] < need) { failed ??= 'no two engines agree on a repair'; return }
          settled.push(...r.choices[best[0]].units); x.s.disputes[stage].settled++
        })
        if (failed) { drop(x.s, stage, failed); continue }
        x.s.analysis = rebuild(stage, x.base, settled); x.s.status = 'repaired'
      }
    }
    const n = alive.length, dropped = alive.filter(s => s.status === 'dropped').length
    log(`${stage}: ${n} texts, ${toRepair.length} sent to repair, ${dropped} dropped, ${((Date.now() - started) / 1000).toFixed(0)} s`)
  }
  return state.map((s, i) => {
    const out = {text: texts[i], status: s.status, why: s.why, stage: s.stage, disputes: s.disputes, sop: null, valid: false, problems: []}
    if (s.status === 'dropped') return out
    const r = assemble(s.analysis)
    Object.assign(out, {sop: r.sop, valid: r.valid, problems: r.problems})
    if (!r.valid) Object.assign(out, {status: 'dropped', stage: 'assemble', why: 'invalid circuit'})
    else if (r.problems.length) Object.assign(out, {status: 'dropped', stage: 'assemble', why: 'a problem left: ' + r.problems[0].why})
    return out
  })
}
