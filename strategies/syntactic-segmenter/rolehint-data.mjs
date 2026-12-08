// Role-hint data from the human labels of the public corpora (2026-12-08; docs/semantic-goal/corpus-role-labels.md has
// the mapping table and its reasons). Per word of a piece:
//   role  the kind of value the word belongs to, from the slot or argument span the corpus marked around it (ROLE_CLASSES:
//         time, duration, frequency, location, source, destination, topic, theme, person, instrument, quantity, cause,
//         exception). Words outside every span and the linking words and determiners inside a span get no label (-1):
//         the corpora mark only the slots of their own domain, so an unmarked word is not known to be "no role".
//   act   the corpus goal type of a one-goal one-piece turn on the turn's main word (hints-data-corpus.mjs rowPieces, the
//         same rule as the h6 heads), from webmeet-dataset corpus-annotations `goal_types`.
// Sources: corpus-annotations/train/<source>/ (`roles`, `goal_types`, mapped there by its tables) and MASSIVE en-US
// partition `train` (its `annot_utt` spans, mapped by MASSIVE_SLOTS below; the data file is read from the downloaded
// archive, never its code). Held out by source id: a dialogue (the source id before '#') or a single query goes to split
// `eval` when a hash of source and id falls in 1 of 10. Never read: corpus-annotations/eval, every held-out text of the
// dataset (labels.mjs loadExcluded, cutter/eval-texts.mjs), MASSIVE's test and dev partitions.
//
//   node rolehint-data.mjs build <out.jsonl> --massive <en-US.jsonl> [--cap 30000] [--cap-act 20000]
//   node rolehint-data.mjs sg <out.jsonl>        # role labels from our judged semantic-goal train rows (below)
//   node rolehint-data.mjs ca-eval <out.jsonl>   # role labels of corpus-annotations/eval (official test splits): measurement only
//
// sg: the roles of the goal circuits of webmeet-dataset semantic-goal/train/ that the DeepSeek filter accepted
// (lib/train-filter.mjs usableGoalsOf, and an `accepted` entry in ds_verdicts for that goal column). A role value that is
// a quoted word, or a wire with a concept or name (not marked inferred), labels the input word that says it (base forms,
// lib/goal-words.mjs baseForms) when exactly one word of the input says it; a role marked inferred labels nothing. Our
// role keys map to the classes as SG_ROLES says. Split by source id as hints-data.mjs (sha1 of the source id, 1 in 10
// held out), so the held-out rows are the same as the other hint heads'.
import {readFileSync, writeFileSync, readdirSync, existsSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {readCsv} from '../../tests/benchmark/syntax/lib.mjs'
import {readerInput, wordsOf} from '../../lib/syntax.mjs'
import {piecesOf} from '../goal-rules/pieces.mjs'
import {loadExcluded, norm} from './labels.mjs'
import {loadEvalTexts} from '../cutter/eval-texts.mjs'
import {DATASET, CA_TRAIN} from '../../lib/dataset-paths.mjs'
import {ACTS} from './hints-data.mjs'
import {rowPieces} from './hints-data-corpus.mjs'
import {parseGoalCircuit} from '../../lib/semantic-goal.mjs'
import {baseForms} from '../../lib/goal-words.mjs'
import {usableGoalsOf} from '../../lib/train-filter.mjs'
import {SG_TRAIN, SG_EVAL, CA_EVAL} from '../../lib/dataset-paths.mjs'

// our semantic-goal role keys -> class (agent is the doer, said as a subject, not after a linking word: left out;
// purpose, condition, manner, standard, concession: no corpus class)
export const SG_ROLES = {time: 'time', duration: 'duration', frequency: 'frequency', location: 'location', source: 'source', destination: 'destination',
  topic: 'topic', theme: 'theme', recipient: 'person', beneficiary: 'person', accompanier: 'person', instrument: 'instrument', cause: 'cause', exception: 'exception'}

export const ROLE_CLASSES = ['time', 'duration', 'frequency', 'location', 'source', 'destination', 'topic', 'theme', 'person',
  'instrument', 'quantity', 'cause', 'exception']
// corpus-annotations role key -> class (null: no label). property and most are no roles (a describing value, a
// superlative); agent, recipient, accompanier, beneficiary and possessor are persons in these corpora (the linking word
// decides which of them: the rules keep that), so they share the class `person`.
const FROM_ROLE = {time: 'time', duration: 'duration', frequency: 'frequency', location: 'location', source: 'source', destination: 'destination',
  theme: 'theme', agent: 'person', recipient: 'person', accompanier: 'person', beneficiary: 'person', possessor: 'person',
  instrument: 'instrument', quantity: 'quantity', cause: 'cause', exception: 'exception', property: null, most: null}
// Source slots whose role key the corpus-annotations tables give but whose value is a person or a topic by the slot's
// own name (a person who is the thing found: "name.person"; a news topic). Matched on the slot name, lower case.
const SLOT_CLASS = [[/(^|[._])(real_)?person$|name\.person|contact$|attendee/u, 'person'], [/news_?topic|(^|[._])topic$/u, 'topic']]
// MASSIVE slot -> class (its README names the slots; null: no clean role, left out)
export const MASSIVE_SLOTS = {date: 'time', time: 'time', timeofday: 'time', time_zone: null, general_frequency: 'frequency',
  place_name: 'location', house_place: 'location', business_name: 'theme', business_type: 'theme', person: 'person', relation: 'person',
  event_name: 'theme', media_type: 'theme', weather_descriptor: null, transport_type: 'instrument', food_type: 'theme', artist_name: 'theme',
  device_type: 'theme', definition_word: 'theme', currency_name: null, list_name: 'theme', news_topic: 'topic', music_genre: null,
  player_setting: null, radio_name: 'theme', song_name: 'theme', order_type: null, color_type: null, game_name: 'theme', personal_info: null,
  audiobook_name: 'theme', podcast_descriptor: null, meal_type: null, playlist_name: 'theme', podcast_name: 'theme', app_name: 'instrument',
  change_amount: 'quantity', music_descriptor: null, joke_type: null, email_folder: 'location', email_address: null, transport_agency: 'instrument',
  coffee_type: 'theme', ingredient: 'theme', cooking_type: null, movie_name: 'theme', movie_type: null, alarm_type: null, drink_type: 'theme',
  transport_name: 'instrument', transport_descriptor: null, audiobook_author: 'person', sport_type: null, music_album: 'theme', game_type: null}
// function words inside a span get no label (only linking words, determiners, possessive words)
const FUNCTION = new Set(['a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'some', 'any',
  'of', 'in', 'on', 'at', 'for', 'from', 'to', 'by', 'with', 'about', 'into', 'onto', 'over', 'within', 'during', 'until', 'till', 'since',
  'before', 'after', 'between', 'around', 'near', 'through', 'via', 'and', 'or', "'s", '’s', 'every', 'each', 'next', 'last'])

const sha = s => parseInt(createHash('sha1').update(s).digest('hex').slice(0, 8), 16)
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
export const heldOut = (src, sid) => sha(src + ':' + String(sid).split('#')[0]) % 10 === 0

export function classOf(role, slot) {
  const s = String(slot ?? '').toLowerCase()
  for (const [re, c] of SLOT_CLASS) if (re.test(s)) return c
  return FROM_ROLE[role] ?? null
}

/** the pieces of a text with role labels: spans [{start, end, cls}] in offsets of the text */
function rolePieces(input, spans) {
  const out = []
  let cursor = 0
  for (const p of piecesOf(input)) {
    const at = input.indexOf(p.text, cursor)
    if (at < 0) return []
    cursor = at + p.text.length
    if (p.attachment) continue
    const {words, gaps} = readerInput(p.text), ws = wordsOf(p.text)
    if (!words.length || words.length > 160 || ws.length !== words.length) continue
    const role = new Array(words.length).fill(-1), width = new Array(words.length).fill(Infinity)
    for (const sp of spans) {
      const k = ROLE_CLASSES.indexOf(sp.cls)
      if (k < 0) continue
      ws.forEach((w, i) => {
        const s = at + w.start, e = at + w.end
        if (s < sp.start || e > sp.end || FUNCTION.has(words[i].toLowerCase()) || !/[\p{L}\p{N}]/u.test(words[i])) return
        // nested spans: the innermost one
        if (sp.end - sp.start < width[i]) { role[i] = k; width[i] = sp.end - sp.start }
      })
    }
    out.push({text: p.text, words, gaps: gaps.map(g => g.slice(0, 3)), role, start: at})
  }
  return out
}

const SOURCES = dir => readdirSync(dir).filter(s => existsSync(join(dir, s))).sort()
function* rowsOf(dir) {
  for (const f of readdirSync(dir).filter(f => f.endsWith('.csv')).sort()) {
    const [h, ...rows] = readCsv(readFileSync(join(dir, f), 'utf8'))
    for (const r of rows) if (r.length > 1) yield Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))
  }
}
function syntaxReadings(wanted) {
  const out = new Map(), root = join(DATASET, 'syntax/train/general')
  for (const s of SOURCES(root)) for (const r of rowsOf(join(root, s))) {
    const n = norm(r.text ?? ''); if (wanted.has(n) && r.sop && !out.has(n)) out.set(n, r.sop)
  }
  return out
}
const oneGoalOnePiece = r => { try { return JSON.parse(r.goal_types || '[]').length === 1 && piecesOf(r.input).filter(p => !p.attachment).length === 1 } catch { return false } }

/** MASSIVE annot_utt -> {text, spans}: "wake me up at [time : nine am] on [date : friday]" */
export function massiveSpans(annot) {
  let text = '', spans = [], i = 0
  const re = /\[(\w+) : ([^\]]*)\]/gu
  for (const m of annot.matchAll(re)) {
    text += annot.slice(i, m.index)
    const start = text.length
    text += m[2]
    spans.push({slot: m[1], start, end: text.length})
    i = m.index + m[0].length
  }
  text += annot.slice(i)
  return {text, spans}
}

const lowerW = w => w.toLowerCase()
const unq = raw => { try { return JSON.parse(raw) } catch { return raw.slice(1, -1) } }
function filesUnder(dir) { const o = []; for (const f of readdirSync(dir, {withFileTypes: true})) { const p = join(dir, f.name); if (f.isDirectory()) o.push(...filesUnder(p)); else if (f.name.endsWith('.csv')) o.push(p) } return o.sort() }
/** the role labels our judged goals give the pieces of an input */
function sgPieces(input, goals) {
  const pieces = rolePieces(input, [])
  const all = pieces.flatMap((P, k) => P.words.map((w, i) => ({k, i, forms: baseForms(lowerW(w)), w: lowerW(w)})))
  const find = value => { const v = lowerW(value); const hit = all.filter(x => x.w === v || x.forms.has(v)); return hit.length === 1 ? hit[0] : null }
  const stats = {values: 0, labelled: 0}
  for (const wires of goals) {
    const byId = new Map(wires.map(w => [w.id, w]))
    for (const w of wires) {
      const inferred = new Set(w.slots.filter(([k]) => k === 'inferred').map(([, r]) => unq(r)))
      for (const [k, raw] of w.slots) {
        const cls = SG_ROLES[k]
        if (!cls || inferred.has(k)) continue
        let words = []
        if (raw.startsWith('"')) words = [unq(raw)]
        else if (raw.startsWith('$')) {
          const t = byId.get(raw.slice(1)); if (!t) continue
          const inf = new Set(t.slots.filter(([x]) => x === 'inferred').map(([, r]) => unq(r)))
          const c = t.slots.find(([x, r]) => x === 'concept' && r.startsWith('"'))
          const n = t.slots.filter(([x, r]) => x === 'name' && r.startsWith('"'))
          if (c && !inf.has('concept')) words = [unq(c[1])]
          else if (n.length && !inf.has('name')) words = n.flatMap(([, r]) => unq(r).split(/\s+/u))
        }
        for (const v of words) {
          if (!v || /\s/u.test(v)) continue
          stats.values++
          const x = find(v)
          if (!x) continue
          const P = pieces[x.k]
          if (FUNCTION.has(P.words[x.i].toLowerCase())) continue
          if (P.role[x.i] >= 0 && P.role[x.i] !== ROLE_CLASSES.indexOf(cls)) { P.role[x.i] = -2; continue }   // two roles: no label
          if (P.role[x.i] !== -2) { P.role[x.i] = ROLE_CLASSES.indexOf(cls); stats.labelled++ }
        }
      }
    }
  }
  for (const P of pieces) P.role = P.role.map(x => x === -2 ? -1 : x)
  return {pieces, stats}
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === 'sg') {
  const out = process.argv[3]
  const excluded = loadExcluded(), evalTexts = loadEvalTexts()
  for (const f of filesUnder(SG_EVAL)) { const [h, ...rows] = readCsv(readFileSync(f, 'utf8')); for (const r of rows) for (const c of ['input', 'context']) { const i = h.indexOf(c); if (i >= 0 && r[i]) { excluded.add(norm(r[i])); for (const p of piecesOf(r[i])) excluded.add(norm(p.text)) } } }
  const st = {rows: 0, rowsHeld: 0, rowsWithGoals: 0, values: 0, labelled: 0, written: {train: 0, eval: 0}, role: {train: {}, eval: {}}}
  const lines = []
  for (const f of filesUnder(SG_TRAIN)) {
    const [header, ...rows] = readCsv(readFileSync(f, 'utf8'))
    const ii = header.indexOf('input'), di = header.indexOf('ds_verdicts'), si = header.indexOf('source_id')
    if (ii < 0) continue
    for (const r of rows) {
      const input = r[ii]
      if (!input?.trim() || r.length < 2) continue
      st.rows++
      if (excluded.has(norm(input))) { st.rowsHeld++; continue }
      let ds = {}; try { ds = JSON.parse(r[di] || '{}') } catch {}
      const use = usableGoalsOf(header, r)
      const goals = []
      for (const col of use.cols) {
        if (ds?.[col]?.verdict !== 'accepted') continue
        try { goals.push(parseGoalCircuit(r[header.indexOf(col)])) } catch {}
      }
      if (!goals.length) continue
      st.rowsWithGoals++
      const sid = r[si] || input
      const split = parseInt(createHash('sha1').update(sid).digest('hex').slice(0, 8), 16) % 10 === 0 ? 'eval' : 'train'
      const {pieces, stats} = sgPieces(input, goals)
      st.values += stats.values; st.labelled += stats.labelled
      for (const P of pieces) {
        if (!P.role.some(x => x >= 0) || excluded.has(norm(P.text)) || evalTexts.excluded(P.text)) continue
        for (const x of P.role) if (x >= 0) st.role[split][ROLE_CLASSES[x]] = (st.role[split][ROLE_CLASSES[x]] ?? 0) + 1
        st.written[split]++
        lines.push(JSON.stringify({text: P.text, words: P.words, gaps: P.gaps, role: P.role, act: P.words.map(() => -1), src: 'sg/' + f.slice(SG_TRAIN.length + 1).split('/')[0], sid: String(sid).slice(0, 64), split}))
      }
    }
  }
  writeFileSync(out, lines.join('\n') + '\n')
  writeFileSync(out.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(st, null, 1) + '\n')
  console.log(JSON.stringify(st))
  process.exit(0)
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === 'ca-eval') {
  const out = process.argv[3], lines = [], st = {}
  for (const s of SOURCES(CA_EVAL)) {
    const c = st[s] = {rows: 0, pieces: 0, labels: 0}
    for (const r of rowsOf(join(CA_EVAL, s))) {
      c.rows++
      let roles = []; try { roles = JSON.parse(r.roles || '[]') } catch {}
      const spans = roles.map(x => ({start: x.start, end: x.end, cls: classOf(x.role, x.slot)})).filter(x => x.cls && x.start != null)
      if (!spans.length) continue
      for (const p of rolePieces(r.input, spans)) if (p.role.some(x => x >= 0)) {
        c.pieces++; c.labels += p.role.filter(x => x >= 0).length
        lines.push(JSON.stringify({text: p.text, words: p.words, gaps: p.gaps, role: p.role, act: p.words.map(() => -1), src: 'corpus-eval/' + s, sid: String(r.source_id).slice(0, 64), split: 'eval'}))
      }
    }
  }
  writeFileSync(out, lines.join('\n') + '\n')
  console.log(JSON.stringify(st))
  process.exit(0)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mode = process.argv[2]
  if (mode !== 'build') { console.error('usage: rolehint-data.mjs build <out.jsonl> --massive <en-US.jsonl> [--cap N] [--cap-act N]'); process.exit(1) }
  const out = process.argv[3], cap = Number(arg('--cap', 30000)), capAct = Number(arg('--cap-act', 20000))
  const excluded = loadExcluded(), evalTexts = loadEvalTexts()
  const held = t => excluded.has(norm(t)) || evalTexts.excluded(t)
  console.error('held-out texts loaded')
  const wanted = new Set()
  for (const s of SOURCES(CA_TRAIN)) for (const r of rowsOf(join(CA_TRAIN, s))) if (oneGoalOnePiece(r)) { wanted.add(norm(r.input)); for (const p of piecesOf(r.input)) wanted.add(norm(p.text)) }
  const readings = syntaxReadings(wanted)
  console.error(`one-goal one-piece texts ${wanted.size}, with a syntax reading ${readings.size}`)
  const lines = [], stats = {bySource: {}, role: {train: {}, eval: {}}, act: {train: {}, eval: {}}, skipped: {}}
  const add = (src, items) => {
    const st = stats.bySource[src]
    // cap: a fixed draw by hash; pieces with an act label are capped apart so the act head keeps its sources
    items.sort((a, b) => sha(a.sid + a.text) - sha(b.sid + b.text))
    let nRole = 0, nAct = 0
    for (const it of items) {
      const hasRole = it.role.some(x => x >= 0), hasAct = it.act.some(x => x >= 0)
      const takeRole = hasRole && nRole < cap, takeAct = hasAct && nAct < capAct
      if (!takeRole && !takeAct) continue
      if (!takeRole) it.role = it.role.map(() => -1)
      if (!takeAct) it.act = it.act.map(() => -1)
      nRole += takeRole; nAct += takeAct
      for (const x of it.role) if (x >= 0) { const c = stats.role[it.split]; c[ROLE_CLASSES[x]] = (c[ROLE_CLASSES[x]] ?? 0) + 1 }
      for (const x of it.act) if (x >= 0) { const c = stats.act[it.split]; c[ACTS[x]] = (c[ACTS[x]] ?? 0) + 1 }
      st.written[it.split]++
      lines.push(it)
    }
    st.rolePieces = nRole; st.actPieces = nAct
  }
  for (const s of SOURCES(CA_TRAIN)) {
    const st = stats.bySource['corpus/' + s] = {rows: 0, rowsHeld: 0, rowsWithRoles: 0, spans: 0, spansMapped: 0, written: {train: 0, eval: 0}}
    const items = []
    for (const r of rowsOf(join(CA_TRAIN, s))) {
      st.rows++
      if (held(r.input)) { st.rowsHeld++; continue }
      let roles = []; try { roles = JSON.parse(r.roles || '[]') } catch {}
      if (roles.length) st.rowsWithRoles++
      const spans = roles.map(x => ({start: x.start, end: x.end, cls: classOf(x.role, x.slot)}))
      st.spans += spans.length; st.spansMapped += spans.filter(x => x.cls).length
      const rp = rolePieces(r.input, spans.filter(x => x.cls && x.start != null))
      const ap = rowPieces(s, r, readings).filter(p => p.act.some(a => a >= 0))
      const split = heldOut(s, r.source_id) ? 'eval' : 'train'
      for (const p of rp) {
        if (held(p.text)) continue
        const a = ap.find(q => q.text === p.text)
        items.push({text: p.text, words: p.words, gaps: p.gaps, role: p.role, act: a ? a.act : p.words.map(() => -1), src: 'corpus/' + s, sid: String(r.source_id).slice(0, 64), split})
      }
      for (const a of ap) if (!rp.some(p => p.text === a.text) && !held(a.text))
        items.push({text: a.text, words: a.words, gaps: a.gaps, role: a.words.map(() => -1), act: a.act, src: 'corpus/' + s, sid: String(r.source_id).slice(0, 64), split})
    }
    add('corpus/' + s, items.filter(it => it.role.some(x => x >= 0) || it.act.some(x => x >= 0)))
    console.error(s, JSON.stringify(st))
  }
  // MASSIVE en-US train
  const mpath = arg('--massive')
  if (mpath) {
    const st = stats.bySource.massive = {rows: 0, rowsHeld: 0, rowsWithRoles: 0, spans: 0, spansMapped: 0, written: {train: 0, eval: 0}}
    const rows = readFileSync(mpath, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
    const notTrain = new Set(rows.filter(r => r.partition !== 'train').map(r => norm(r.utt)))
    const items = []
    for (const r of rows) {
      if (r.partition !== 'train') continue
      st.rows++
      if (held(r.utt) || notTrain.has(norm(r.utt))) { st.rowsHeld++; continue }
      const {text, spans} = massiveSpans(r.annot_utt)
      if (text !== r.utt) { stats.skipped.massiveTextMismatch = (stats.skipped.massiveTextMismatch ?? 0) + 1; continue }
      if (spans.length) st.rowsWithRoles++
      const mapped = spans.map(x => ({...x, cls: MASSIVE_SLOTS[x.slot] ?? null}))
      st.spans += spans.length; st.spansMapped += mapped.filter(x => x.cls).length
      const split = heldOut('massive', r.id) ? 'eval' : 'train'
      for (const p of rolePieces(text, mapped.filter(x => x.cls))) if (p.role.some(x => x >= 0))
        items.push({text: p.text, words: p.words, gaps: p.gaps, role: p.role, act: p.words.map(() => -1), src: 'massive', sid: 'massive:' + r.id, split})
    }
    add('massive', items)
    console.error('massive', JSON.stringify(st))
  }
  writeFileSync(out, lines.map(l => JSON.stringify(l)).join('\n') + '\n')
  stats.pieces = {train: lines.filter(l => l.split === 'train').length, eval: lines.filter(l => l.split === 'eval').length}
  stats.cap = cap; stats.capAct = capAct
  writeFileSync(out.replace(/\.jsonl$/u, '') + '.stats.json', JSON.stringify(stats, null, 1) + '\n')
  console.log(JSON.stringify({pieces: stats.pieces, role: stats.role, act: stats.act}))
}
