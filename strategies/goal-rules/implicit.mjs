// Implicit parts from the implicit-parts head (2026-12-08; strategies/syntactic-segmenter/implicit.py, labels
// implicit-data.mjs, docs/results/2026-12-08-implicit-parts-head). After fill.mjs, an action that still lacks the doer
// or the object its verb needs (fill.mjs missingArguments, the checker's definition) asks the head, at the verb's word:
// who does it and what it is done to. The head answers a word of the piece, or the speaker (user), the one addressed
// (assistant), "outside this piece", or "none". The rules fill only a word of the same piece or user / assistant, and
// only when the head is sure (p >= MIN); "outside" and "none" leave the role open (never a guess; the refs-honest rule).
// A filled value is marked `inferred=<key>` (form.md, "Said or inferred").
//
//   SOP_GOAL_IMPLICIT          'on': the head is read for every piece (lib/goal-session.mjs); 'off' or unset: as the
//                              rules stack says (switches.mjs, SOP_GOAL_STACK)
//   SOP_GOAL_IMPLICIT_PARTS    comma-separated, default 'doer,obj': which roles may be filled
//   SOP_GOAL_IMPLICIT_SCOPE    'needed' (default): only a doer or object the verb needs (lexicon/en.valency);
//                              'any': also a doer or object the verb does not need (the head decides)
//   SOP_GOAL_IMPLICIT_MIN      the head's least probability (default 0.9 since the rules stack, 2026-12-08: the head's
//                              objects at p >= 0.9 were 87% right on held-out pieces, at 0.7 81%; a fixed number)
//   SOP_GOAL_IMPLICIT_FIT      'on' (default): the noun kind at the pointed word must fit: a doer of a verb whose doer
//                              is a person (verbs.sop agent=person) is not a word the noun kind head reads as a thing;
//                              an object is not a word the time class reads as a time; 'off': no such check
//   SOP_GOAL_IMPLICIT_GUARD    'same' (default), 'person', 'off': see fillImplicit
//   SOP_GOAL_IMPLICIT_HEAD     the head (default local-data .../syntactic-segmenter/implicit/i2/implicit.pt: i1 without the 13 TreeDST carry-over labels)
// No word is named here.
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname, join} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {LOCAL_DATA} from '../../lib/local-paths.mjs'
import {readerInput} from '../../lib/syntax.mjs'
import {baseForms, rowOf, tables} from '../../lib/goal-words.mjs'
import {count, has} from './decisions.mjs'
import {missingArguments} from './fill.mjs'
import {stackOn} from './switches.mjs'
import {kindAt, timeAt} from './nounkind.mjs'

export const implicitOn = () => stackOn('implicit')
const guard = () => process.env.SOP_GOAL_IMPLICIT_GUARD ?? 'same'   // 'same' | 'person' (both guards) | 'off'
const parts = () => (process.env.SOP_GOAL_IMPLICIT_PARTS ?? 'doer,obj').split(',')
const MIN = () => Number(process.env.SOP_GOAL_IMPLICIT_MIN ?? 0.9)
const HERE = dirname(fileURLToPath(import.meta.url))
const HEAD = () => process.env.SOP_GOAL_IMPLICIT_HEAD ?? join(LOCAL_DATA, 'syntactic-segmenter/implicit/i2/implicit.pt')
const TRUNK = () => process.env.SOP_GOAL_NOUNKIND_TRUNK ?? join(LOCAL_DATA, 'brainvss/model/combvss-current')
const python = () => process.env.SOP_NLU_BRAINVSS_PYTHON ?? (existsSync(join(homedir(), 'nlp-venv/bin/python')) ? join(homedir(), 'nlp-venv/bin/python') : 'python3')

let worker = null
function start() {
  const args = [join(HERE, '../syntactic-segmenter/implicit.py'), 'serve', '--trunk', TRUNK(), '--head', HEAD(), '--threads', process.env.SOP_GOAL_IMPLICIT_THREADS ?? '2']
  const child = spawn(python(), args, {stdio: ['pipe', 'pipe', 'inherit']})
  const waiting = new Map(), w = {child, waiting, next: 1, cache: new Map()}
  let ready
  w.ready = new Promise((resolve, reject) => { ready = {resolve, reject} })
  child.on('error', e => ready.reject(e))
  child.on('exit', code => { ready.reject(new Error('implicit worker exited ' + code)); for (const [, p] of waiting) p.reject(new Error('implicit worker exited ' + code)); waiting.clear(); if (worker === w) worker = null })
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
  return {words, ...(await w.cache.get(key))}
}

const byText = new Map()   // piece text -> {words, doer, obj, elided}
/** Reads the session's pieces (no-op unless SOP_GOAL_IMPLICIT=on). */
export async function annotateImplicit(pieces) {
  if (!implicitOn()) return
  for (const piece of pieces) if (!piece.attachment && piece.text && !byText.has(piece.text)) byText.set(piece.text, await readPiece(piece.text))
}
export function closeImplicit() { worker?.child.kill(); worker = null }

const lower = s => (s ?? '').toLowerCase()
const says = (word, value) => { const w = lower(word), v = lower(value); return !!v && (w === v || baseForms(w).has(v)) }
const LINKS = new Set(['given', 'depends'])
const infer = (n, key, value) => { n.slots.push([key, value]); (n.inferred ??= new Set()).add(key) }

/** The word index of a node's head word in its piece (the first match at or after its position, else the first). */
function wordOf(words, n) {
  const value = n.concept ?? n.names?.at(-1) ?? (n.kind === 'ref' ? n.word : null)
  if (!value) return -1
  const last = lower(String(value)).split(/[\s-]+/u).at(-1)
  const hits = words.map((w, i) => says(w, last) ? i : -1).filter(i => i >= 0)
  return hits.find(i => i >= (n.position ?? 0)) ?? hits[0] ?? -1
}

/** The value the head's target word stands for: the speaker or the addressee for "I"/"you", else a node of the same
 * piece said at that word (a thing, or a pronoun the references bound), or null. */
const personOf = word => { const p = rowOf(lower(word), 'pronoun')?.attrs?.person; return Array.isArray(p) ? p[0] : p ?? null }
function valueAt(words, j, nodes, self) {
  const p = personOf(words[j])
  if (p === 'user') return {atom: 'user'}
  if (p === 'assistant') return {atom: 'assistant'}
  const hit = nodes.find(m => m !== self && (m.kind === 'thing' || m.kind === 'ref') && wordOf(words, m) === j)
  return hit ? {node: hit} : null
}

/** Fill the doers and objects still missing in the units of one text, from the head. Called after fill.mjs. */
export function fillImplicit(memory, text) {
  if (!implicitOn()) return
  const all = []
  for (const unit of text.units) {
    if (unit.kind === 'expressive' || unit.kind === 'attachment') continue
    const seen = new Set(), queue = [unit.node]
    while (queue.length) {
      const n = queue.shift()
      if (!n || seen.has(n)) continue
      seen.add(n); all.push(n)
      for (const [key, v] of n.slots) if (v.node && !LINKS.has(key)) queue.push(v.node)
    }
  }
  const parents = new Map()
  for (const n of all) for (const [key, v] of n.slots) if (v.node && !LINKS.has(key)) (parents.get(v.node) ?? parents.set(v.node, []).get(v.node)).push([n, key])
  const scope = process.env.SOP_GOAL_IMPLICIT_SCOPE ?? 'needed'
  for (const n of all) {
    if (n.kind !== 'event' || !n.concept) continue
    const part = memory.parts[n.part]
    const reading = byText.get(part?.text)
    if (!reading?.doer?.length) continue
    const i = wordOf(reading.words, n)
    if (i < 0) continue
    const missing = missingArguments(n, parents)
    const nodes = all.filter(m => m.part === n.part)
    const want = [
      ['doer', 'agent', reading.doer[i], missing.includes('subject') || scope === 'any' && !has(n, 'agent')],
      ['obj', 'theme', reading.obj[i], missing.includes('object') || scope === 'any' && !has(n, 'topic')],
    ]
    for (const [name, key, [target, p] = [], needed] of want) {
      if (!needed || !parts().includes(name) || has(n, key)) continue
      if (target === undefined || p < MIN()) { count(memory, `implicit ${name}: head not sure`); continue }
      if (target === 'absent' || target === 'outside') { count(memory, `implicit ${name}: ${target} (left open)`); continue }
      const value = target === 'user' || target === 'assistant' ? {atom: target} : valueAt(reading.words, target, nodes, n)
      if (!value) { count(memory, `implicit ${name}: no node at the word`); continue }
      // Guards (SOP_GOAL_IMPLICIT_GUARD): 'same' (default) a value the wire already holds in another role is not filled
      // again ("agent=$q1 theme=$q1"); 'person' also: the speaker or the addressee only when the piece says a word of
      // that person (its pronoun rows in lexicon/en.goal; the judge accepted the user as the doer of general questions,
      // "Is there a good way to compare credit cards?", so this guard costs gains); 'off' no guard.
      const same = v => n.slots.some(([, w]) => v.atom ? w.atom === v.atom : w.node === v.node || w.node?.target === v.node)
      if (guard() !== 'off' && same(value)) { count(memory, `implicit ${name}: guard (value already on the wire)`); continue }
      if (process.env.SOP_GOAL_IMPLICIT_FIT !== 'off' && value.node && typeof target === 'number') {
        const lemma = n.concept.split('-')[0], personVerb = (tables.verbs.get(lemma)?.attrs?.agent ?? []).includes('person')
        if (name === 'doer' && personVerb && kindAt(part, target) === 'thing') { count(memory, `implicit ${name}: fit (a thing as the doer of a person's verb)`); continue }
        if (name === 'obj' && timeAt(part, target) === 'time') { count(memory, `implicit ${name}: fit (a time as the object)`); continue }
      }
      if (guard() === 'person' && value.atom && !reading.words.some(w => personOf(w) === value.atom)) { count(memory, `implicit ${name}: guard (no ${value.atom} word in the piece)`); continue }
      infer(n, key, value)
      count(memory, `implicit ${name}: filled (${value.atom ?? 'word'})`)
    }
  }
}
