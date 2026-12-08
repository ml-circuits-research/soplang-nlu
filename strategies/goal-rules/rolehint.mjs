// Role hints learned from the human labels of the public corpora (2026-12-08; strategies/syntactic-segmenter/
// rolehint.py, docs/semantic-goal/corpus-role-labels.md, docs/results/2026-12-08-corpus-labels-hints). The rules may not
// name nouns, so after "on", "in", "at", "over", "by", "for", "with" … they cannot tell a time ("on Monday") from a place
// ("on the island") or a topic ("feedback on the portfolio") when the tables leave several roles open (linking.sop
// `may=`). The head gives, per word, the kind of value the word belongs to (time, location, topic, theme, person, …),
// learned from the slot spans of TOPv2, SMCalFlow, SGD, MASSIVE and the other corpora.
//
// How the rules use it (behind the flag; default off):
//   SOP_GOAL_ROLEHINT        unset or 'off': not used; 'on': the head is read for every piece (lib/goal-session.mjs);
//   SOP_GOAL_ROLEHINT_PARTS  which uses are on, comma-separated (default 'link,time'):
//     link  the role of a linking word whose table row leaves several roles (`may=`): the candidate the head's kind
//           of the thing's head word supports most is taken when its score is at least LINK_MIN (else the first, as
//           before). The candidates stay the table's: the head only chooses among them;
//     time  a second complement of a verb ("call me next Friday") whose head word the head reads as a time
//           (p >= TIME_MIN) is the time;
//   SOP_GOAL_ROLEHINT_PERSON 'off': the head never moves a choice to a role it supports only by its class `person`
//           (beneficiary, accompanier, recipient, agent); the noun kind head of the rules decides those (clauses.mjs
//           kindFacts). The class `person` is learned from slot spans labelled accompanier or recipient, so after
//           "with" or "to" it says person for things too ("comes with arthritis", "move to Borneo");
//   SOP_GOAL_ROLEHINT_HEAD   the head (default local-data .../syntactic-segmenter/rolehint/r1/rolehint.pt).
// The thresholds are fixed numbers, not fitted on the benchmark.
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname, join} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
import {readerInput} from '../../lib/syntax.mjs'

export const LINK_MIN = 0.6, TIME_MIN = 0.8
export const ROLE_CLASSES = ['time', 'duration', 'frequency', 'location', 'source', 'destination', 'topic', 'theme', 'person',
  'instrument', 'quantity', 'cause', 'exception']
// Which head kinds support a candidate role of linking.sop. A thing that is neither a time, a place nor a person and is
// marked `theme` in the corpora (a named or described thing) supports `topic`: after a word whose row allows topic
// ("on", "over"), such a thing is what is talked about. Roles with no corpus kind (manner, purpose, standard) get no
// support: the head never chooses them, and never moves a choice away from them below LINK_MIN.
const SUPPORT = {
  time: ['time'], duration: ['duration'], frequency: ['frequency'],
  location: ['location', 'source', 'destination'], destination: ['destination'], source: ['source'],
  topic: ['topic', 'theme'], theme: ['theme'],
  beneficiary: ['person'], accompanier: ['person'], recipient: ['person'], agent: ['person'],
  instrument: ['instrument'], cause: ['cause'], exception: ['exception'],
}
export const roleHintOn = () => ['on'].includes(process.env.SOP_GOAL_ROLEHINT)
const partOn = part => roleHintOn() && (process.env.SOP_GOAL_ROLEHINT_PARTS ?? 'link,time').split(',').includes(part)

const HERE = dirname(fileURLToPath(import.meta.url))
const HEAD = () => process.env.SOP_GOAL_ROLEHINT_HEAD ?? join(LOCAL_DATA, 'syntactic-segmenter/rolehint/r1/rolehint.pt')
const TRUNK = () => process.env.SOP_GOAL_NOUNKIND_TRUNK ?? join(LOCAL_DATA, 'brainvss/model/combvss-current')
const python = () => process.env.SOP_NLU_BRAINVSS_PYTHON ?? (existsSync(join(homedir(), 'nlp-venv/bin/python')) ? join(homedir(), 'nlp-venv/bin/python') : 'python3')

let worker = null
function start() {
  const args = [join(HERE, '../syntactic-segmenter/rolehint.py'), 'serve', '--trunk', TRUNK(), '--head', HEAD(), '--threads', process.env.SOP_GOAL_ROLEHINT_THREADS ?? '2']
  const child = spawn(python(), args, {stdio: ['pipe', 'pipe', 'inherit']})
  const waiting = new Map(), w = {child, waiting, next: 1, cache: new Map()}
  let ready
  w.ready = new Promise((resolve, reject) => { ready = {resolve, reject} })
  child.on('error', e => ready.reject(e))
  child.on('exit', code => { ready.reject(new Error('rolehint worker exited ' + code)); for (const [, p] of waiting) p.reject(new Error('rolehint worker exited ' + code)); waiting.clear(); if (worker === w) worker = null })
  w.hold = on => { for (const x of [child, child.stdin, child.stdout]) on ? x.ref?.() : x.unref?.() }
  createInterface({input: child.stdout}).on('line', line => {
    const r = JSON.parse(line)
    if (r.ready) { ready.resolve(r); if (!waiting.size) w.hold(false); return }
    waiting.get(r.id)?.resolve(r); waiting.delete(r.id)
    if (!waiting.size) w.hold(false)
  })
  return w
}

async function readPiece(text) {
  worker ??= start()
  const w = worker
  await w.ready
  const {words, gaps} = readerInput(text)
  const key = JSON.stringify([words, gaps])
  if (!w.cache.has(key)) w.cache.set(key, new Promise((resolve, reject) => {
    const id = w.next++
    w.waiting.set(id, {resolve, reject}); w.hold(true)
    w.child.stdin.write(JSON.stringify({id, words, gaps}) + '\n')
  }))
  return w.cache.get(key)
}

// the head's reading of each piece text read in this process (the rules find a part's reading by its text)
const byText = new Map()   // text -> {role: [[p per class] per word], act}
/** Reads the session's pieces (no-op unless SOP_GOAL_ROLEHINT=on). */
export async function annotateRoleHints(pieces) {
  if (!roleHintOn()) return
  for (const piece of pieces) if (!piece.attachment && piece.text && !byText.has(piece.text)) byText.set(piece.text, await readPiece(piece.text))
}
export function closeRoleHint() { worker?.child.kill(); worker = null }

const at = (part, i) => i === undefined || i === null || i < 0 ? null : byText.get(part?.text)?.role?.[Math.round(i)] ?? null
const tally = (memory, name) => { const s = memory.stats.rolehint ??= {}; s[name] = (s[name] ?? 0) + 1 }

/** The word index of the head word of a nominal (the last word of its head; the first conjunct of a coordination). */
function headWordAt(ctx, wire) {
  if (wire?.type === 'syntax.coordination') {
    const first = wire.slots.find(([k]) => k === 'conjunct')?.[1]
    wire = first?.startsWith('$') ? ctx.byId.get(first.slice(1)) : null
  }
  if (wire?.type !== 'syntax.nominal') return null
  const place = (ctx.pos.get(wire.id) ?? []).filter(p => p.key === 'head').at(-1)
  const raw = wire.slots.filter(([k]) => k === 'head').at(-1)?.[1]
  if (!place || !raw) return null
  const n = JSON.parse(raw).split(/\s+/u).filter(Boolean).length
  return place.first + Math.max(0, n - 1)
}

/**
 * The role of a linking word after the hint (part `link`). decisionsBefore: memory.decisions.length before linkRole ran;
 * the role is changed only when linkRole decided among a row's open candidates (a `linking-role` decision was logged),
 * to the candidate whose support is highest and at least LINK_MIN. relationFor(role): the relation the word gives in
 * that role (clauses.mjs relationOf), written into out.
 */
export function hintedLinkRole(ctx, decisionsBefore, role, target, out, relationFor) {
  if (!partOn('link') || !role) return role
  const d = ctx.memory.decisions.length > decisionsBefore ? ctx.memory.decisions.at(-1) : null
  if (d?.kind !== 'linking-role' || d.count < 2) return role
  const p = at(ctx.part, headWordAt(ctx, target))
  if (!p) { tally(ctx.memory, 'link: no reading'); return role }
  const personOff = process.env.SOP_GOAL_ROLEHINT_PERSON === 'off'
  const score = r => personOff && (SUPPORT[r] ?? []).every(k => k === 'person') ? 0 : (SUPPORT[r] ?? []).reduce((s, k) => s + p[ROLE_CLASSES.indexOf(k)], 0)
  const best = [...new Set(d.labels)].map(r => [r, score(r)]).reduce((a, b) => b[1] > a[1] ? b : a)
  if (best[0] === role || best[1] < LINK_MIN) { tally(ctx.memory, 'link: kept'); return role }
  tally(ctx.memory, 'link: changed')
  d.hinted = best[0] + ' (role hint ' + best[1].toFixed(2) + ')'
  const relation = relationFor(best[0])
  if (relation) out.relation = relation; else delete out.relation
  return best[0]
}

/** Part `time`: a complement other than the first whose head word the head reads as a time. */
export function hintedTime(ctx, id, index) {
  if (!partOn('time') || index === 0) return false
  const p = at(ctx.part, headWordAt(ctx, ctx.byId.get(id)))
  const yes = !!p && p[0] >= TIME_MIN
  if (yes) tally(ctx.memory, 'time: complement')
  return yes
}
