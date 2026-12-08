// A learned person sign of common nouns for the pronoun rules (2026-12-08; docs/results/2026-12-08-nounkind-in-rules).
// The rules may not name nouns, so they cannot tell "actress" (a person) from "tragedy" (a thing) by themselves. The noun
// kind head of syntacticSegmenter (strategies/syntactic-segmenter/nounkind.py, 0.70 MB, person/animal/group/thing,
// trained on the human coreference labels of GUM, LitBank and GAP) gives per word p(person). Names stay with the rules
// (a name is person-like there); the head is read only at the head word of a common noun.
//   SOP_GOAL_NOUNKIND      unset or 'off': not used (the rules as before); 'on': the head is read for every piece of
//                          the session (lib/goal-session.mjs) and the rules use it (references.mjs, bindPronoun).
//   SOP_GOAL_NOUNKIND_HEAD the head (default local-data .../syntactic-segmenter/nounkind/n1/nounkind.pt);
//   SOP_GOAL_NOUNKIND_HINTS <hints.pt>, measurement only: the same process also gives that hint heads' hints of every
//                          piece that came without hints (the rules use them only with SOP_GOAL_HINTS).
// The head runs on the CPU in one Python process per Node process, started once and kept (preloaded); a piece is
// read once (cache by its words).
// Measured 2026-12-08 (results page): replay 55.6% -> 57.1%, later batches 58.9% -> 59.3%, fresh pool 3 more pronouns
// right of 9 that differ; on by default since 2026-12-08 (SOP_GOAL_NOUNKIND=off turns it off).
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname, join} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
import {readerInput} from '../../lib/syntax.mjs'
import {stackOn} from './switches.mjs'

// Fixed thresholds (not fitted): a person when p(person) >= PERSON_MIN; no person when p(person) <= THING_MAX; between
// them the head says nothing and the rules' own signs stay.
export const PERSON_MIN = Number(process.env.SOP_GOAL_NOUNKIND_MIN ?? 0.7), THING_MAX = 0.3
// SOP_GOAL_NOUNKIND_KNOWN=1 (measurement): the head is believed only at a word of the trunk's vocabulary (an unknown
// word is read from its letters and its context alone, and the context of a "he" makes it a person: "politeness")
const knownOnly = () => process.env.SOP_GOAL_NOUNKIND_KNOWN === '1'
export const nounKindOn = () => process.env.SOP_GOAL_NOUNKIND !== 'off'
// SOP_GOAL_NOUNKIND_PARTS (measurement): which uses of the sign are on, comma-separated (default DEFAULT_PARTS):
//   add         "he"/"she": a common noun the head calls a person has a person sign;
//   drop        "he"/"she": a common noun the head calls a thing loses the weak sign of a thing of the speaker;
//   it          "it": a common noun the head calls a person weighs PERSON_CUE less;
//   itdemote    "it": such a noun is demoted (taken only when nothing fits);
//   thingdemote "he"/"she": a doer the head calls a thing is demoted when a person is there (instead of weighing less).
export const DEFAULT_PARTS = 'add,drop,it'
export const nounPart = part => (process.env.SOP_GOAL_NOUNKIND_PARTS ?? DEFAULT_PARTS).split(',').includes(part)
const HERE = dirname(fileURLToPath(import.meta.url))
const HEAD = () => process.env.SOP_GOAL_NOUNKIND_HEAD ?? join(LOCAL_DATA, 'syntactic-segmenter/nounkind/n1/nounkind.pt')
// The time and physical classes (2026-12-08, rules stack switch `timekind`): a second small output of the same process
// (nounkind.py --time), p(time) and p(physical) per word. Fixed thresholds, not fitted on the benchmark.
const TIME_HEAD = () => process.env.SOP_GOAL_TIMEKIND_HEAD ?? join(LOCAL_DATA, 'syntactic-segmenter/timekind/t1/timekind.pt')
export const TIME_MIN = 0.8, PHYSICAL_MIN = 0.7
const TRUNK = () => process.env.SOP_GOAL_NOUNKIND_TRUNK ?? join(LOCAL_DATA, 'brainvss/model/combvss-current')
const python = () => process.env.SOP_NLU_BRAINVSS_PYTHON ?? (existsSync(join(homedir(), 'nlp-venv/bin/python')) ? join(homedir(), 'nlp-venv/bin/python') : 'python3')

let worker = null
function start() {
  const args = [join(HERE, '../syntactic-segmenter/nounkind.py'), 'serve', '--trunk', TRUNK(), '--head', HEAD(), '--threads', process.env.SOP_GOAL_NOUNKIND_THREADS ?? '2']
  if (process.env.SOP_GOAL_NOUNKIND_HINTS) args.push('--hints', process.env.SOP_GOAL_NOUNKIND_HINTS)
  // SOP_GOAL_NOUNKIND_MASK=they: the head reads the piece with he/she/it... said as "they" (nounkind.py mask_words)
  if (process.env.SOP_GOAL_NOUNKIND_MASK) args.push('--mask', process.env.SOP_GOAL_NOUNKIND_MASK)
  // A person also needs p(person) >= 0.5 for the word read alone ("the <word>"): in its piece the head reads the context
  // more than the word, and a "he" or "she" near a noun makes it a person ("politeness", "feeling", "lip", "towel" in
  // the replay); read alone, those are things, and "girl", "lady", "husband" stay persons. SOP_GOAL_NOUNKIND_ALONE=0
  // (measurement) leaves this check out.
  if (process.env.SOP_GOAL_NOUNKIND_ALONE !== '0') args.push('--alone')
  if (stackOn('timekind')) args.push('--time', TIME_HEAD())
  const child = spawn(python(), args, {stdio: ['pipe', 'pipe', 'inherit']})
  const waiting = new Map(), w = {child, waiting, next: 1, cache: new Map()}
  let ready
  w.ready = new Promise((resolve, reject) => { ready = {resolve, reject} })
  child.on('error', e => ready.reject(e))
  child.on('exit', code => { ready.reject(new Error('nounkind worker exited ' + code + ' before it was ready')); for (const [, p] of waiting) p.reject(new Error('nounkind worker exited ' + code)); waiting.clear(); if (worker === w) worker = null })
  // the worker keeps the Node process alive only while a request waits (a script that is done may end)
  w.hold = on => { for (const x of [child, child.stdin, child.stdout]) on ? x.ref?.() : x.unref?.() }
  createInterface({input: child.stdout}).on('line', line => {
    const r = JSON.parse(line)
    if (r.ready) { ready.resolve(r); if (!waiting.size) w.hold(false); return }
    waiting.get(r.id)?.resolve(r); waiting.delete(r.id)
    if (!waiting.size) w.hold(false)
  })
  return w
}

/** p(person) per word of a piece ({person: [...], kind, hints?}), the words as lib/syntax.mjs readerInput gives them. */
export async function nounKindOf(text) {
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
  const r = await w.cache.get(key)
  return {words, ...r}
}

/** The session's pieces get the head's reading (piece.nounkind), and, with SOP_GOAL_NOUNKIND_HINTS, hints when they have
 * none. No-op unless SOP_GOAL_NOUNKIND=on or SOP_GOAL_NOUNKIND_HINTS is set. */
export async function annotatePieces(pieces) {
  if (!nounKindOn() && !process.env.SOP_GOAL_NOUNKIND_HINTS) return
  for (const piece of pieces) {
    if (piece.attachment || !piece.text) continue
    const r = await nounKindOf(piece.text)
    if (nounKindOn() && r.person?.length) piece.nounkind = r.person.map((p, i) => knownOnly() && !r.known[i] ? null :
      r.alone && p >= PERSON_MIN && !(r.alone[i] >= 0.5) ? (PERSON_MIN + THING_MAX) / 2 : p)
    if (nounKindOn() && r.kind?.length) piece.nounkindKind = r.kind
    if (r.time?.length) { piece.timekind = r.time; piece.physical = r.physical }
    if (process.env.SOP_GOAL_NOUNKIND_HINTS && !piece.hints?.length && r.hints) piece.hints = [r.hints]
  }
}

/** The kind the head gives the word at index i of a part (memory.parts[...]): 'living' (a person, an animal or a group:
 * one who can receive or take part), 'thing', or null (no reading, or p below `min`). */
export function kindAt(part, i, min = 0.6) {
  const k = nounKindOn() ? part?.nounkindKind?.[i ?? -1] : null
  if (!k || k[1] < min) return null
  // The person head read the word as a person only with others ("people with allergies", "children with autism": its
  // 'alone' check failed, annotatePieces set the middle value): a living reading of the kind head is not trusted.
  if (k[0] !== 'thing' && part?.nounkind?.[i] === (PERSON_MIN + THING_MAX) / 2) return null
  return k[0] === 'thing' ? 'thing' : 'living'
}

/** The time class at word i of a part: 'time' when p(time) >= TIME_MIN, else null (also when the switch is off). */
export function timeAt(part, i) {
  const p = stackOn('timekind') ? part?.timekind?.[i ?? -1] : undefined
  return p !== undefined && p !== null && p >= TIME_MIN ? 'time' : null
}
/** The physical class at word i of a part: true when p(physical) >= PHYSICAL_MIN (a place or a physical thing). */
export function physicalAt(part, i) {
  const p = stackOn('timekind') ? part?.physical?.[i ?? -1] : undefined
  return p !== undefined && p !== null && p >= PHYSICAL_MIN
}

/** Stop the worker (tests; a long-running process may keep it). */
export function closeNounKind() { worker?.child.kill(); worker = null }

/**
 * The head's sign at a candidate mention: 'person', 'thing' or null (no reading, a name, or not sure). memory.parts[part]
 * .nounkind holds p(person) per word (wordsOf = readerInput words); the mention's headAt is its head word.
 */
export function nounSign(memory, m) {
  // a common noun: a thing with a concept and no name ("everyone", "someone" have no concept: replay, "his" bound to
  // "everyone" instead of the name said before)
  if (!nounKindOn() || m.group || m.node?.kind !== 'thing' || m.node.names.length || !m.node.concept) return null
  const p = memory.parts[m.part]?.nounkind?.[m.headAt ?? -1]
  if (p === undefined || p === null) return null
  return p >= PERSON_MIN ? 'person' : p <= THING_MAX ? 'thing' : null
}
