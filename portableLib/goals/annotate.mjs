import {readerInput} from '../../lib/syntax.mjs'
import {loadTables} from '../brainvss/model/archive.mjs'
import {linear, softmax} from '../brainvss/model/math.mjs'
import {encodeSegment, transformer} from '../brainvss/model/segment.mjs'
import {PERSON_MIN, THING_MAX, nounKindOn} from '../../strategies/goal-rules/nounkind.mjs'
import {roleHintOn} from '../../strategies/goal-rules/rolehint.mjs'
import {stackOn} from '../../strategies/goal-rules/switches.mjs'
import {classify, decodeHints, pointers} from './heads.mjs'

const KINDS = ['person', 'animal', 'group', 'thing']
const IMPLICIT_SPECIAL = ['absent', 'outside', 'user', 'assistant']
const NEUTRAL = new Map(Object.entries({he: 'they', she: 'they', it: 'they', him: 'them', his: 'their', her: 'their',
  hers: 'theirs', its: 'their', himself: 'themselves', herself: 'themselves', itself: 'themselves'}))
const round = value => Math.round(value * 1000) / 1000
const cachedModels = new Map(), inMemoryModels = new WeakMap()
const defaultURL = () => new URL('./goal-heads.zip', import.meta.url)

function maskWords(words) {
  return words.map(word => {
    const replacement = NEUTRAL.get(word.toLowerCase())
    if (!replacement) return word
    return /^\p{Lu}/u.test(word) ? replacement[0].toUpperCase() + replacement.slice(1) : replacement
  })
}

export async function createGoalAnnotator({goalModelURL = defaultURL()} = {}) {
  if (!nounKindOn() && !roleHintOn() && !stackOn('implicit') && !process.env.SOP_GOAL_NOUNKIND_HINTS) return undefined
  const isURL = goalModelURL instanceof URL || typeof goalModelURL === 'string'
  const models = isURL ? cachedModels : inMemoryModels
  const key = isURL ? String(goalModelURL) : goalModelURL
  if (!models.has(key)) {
    const request = loadTables(goalModelURL)
    models.set(key, request)
    request.catch(() => models.delete(key))
  }
  const {meta, tables} = await models.get(key)
  const known = new Set(meta.segment.words), alone = new Map()
  function encode(words, gaps) {
    const atoms = gaps.map(gap => Array.from(gap ?? '').slice(0, 3).join(''))
    return encodeSegment(words, atoms, tables, meta.segment)
  }
  const refine = (hidden, name) => transformer(hidden, tables, name + '.', meta.heads[name])
  const classifyRows = (hidden, layer) => hidden.map(row => softmax(linear(row, tables, layer)))
  function nouns(piece, words, hidden) {
    const noun = classifyRows(refine(hidden, 'noun'), 'noun.kind')
    piece.nounkind = noun.map((row, i) => {
      const person = round(row[0]), word = words[i]
      if (process.env.SOP_GOAL_NOUNKIND_KNOWN === '1' && !known.has(word.toLowerCase())) return null
      if (person < PERSON_MIN || process.env.SOP_GOAL_NOUNKIND_ALONE === '0') return person
      if (!alone.has(word)) {
        const context = refine(encode(['the', word], ['', '', '']), 'noun')
        alone.set(word, round(softmax(linear(context[1], tables, 'noun.kind'))[0]))
      }
      return alone.get(word) >= 0.5 ? person : (PERSON_MIN + THING_MAX) / 2
    })
    piece.nounkindKind = noun.map(row => classify(row, KINDS))
    if (stackOn('timekind')) {
      const time = classifyRows(refine(hidden, 'time'), 'time.kind')
      piece.timekind = time.map(row => round(row[1]))
      piece.physical = time.map(row => round(row[2]))
    }
  }
  return async function annotatePieces(pieces) {
    for (const piece of pieces) {
      if (piece.attachment || !piece.text) continue
      const {words, gaps} = readerInput(piece.text)
      if (!words.length || words.length > 256) continue
      const hidden = encode(words, gaps)
      if (nounKindOn()) {
        const masked = process.env.SOP_GOAL_NOUNKIND_MASK === 'they' ? encode(maskWords(words), gaps) : hidden
        nouns(piece, words, masked)
      }
      if (roleHintOn()) {
        const x = refine(hidden, 'role')
        piece.roleHint = {words, role: classifyRows(x, 'role.role').map(row => Array.from(row, round))}
      }
      if (stackOn('implicit')) {
        const x = refine(hidden, 'implicit'), {dk} = meta.heads.implicit
        const projected = x.map(row => linear(row, tables, 'implicit.ptr'))
        const [doer, obj] = [0, 1].map(k => x.map((_, i) => classify(
          pointers(projected, i, 2 * k * dk, dk, tables['implicit.special'][k], true), IMPLICIT_SPECIAL)))
        piece.implicitHint = {words, doer, obj, elided: round(softmax(linear(x[0], tables, 'implicit.elided'))[1])}
      }
      if (meta.heads.hints && !piece.hints?.length) piece.hints = [{words, ...decodeHints(hidden, tables, meta.heads.hints)}]
    }
  }
}
