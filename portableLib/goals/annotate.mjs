import {readerInput} from '../../lib/syntax.mjs'
import {loadTables} from '../brainvss/model/archive.mjs'
import {linear, softmax} from '../brainvss/model/math.mjs'
import {encodeSegment, transformer} from '../brainvss/model/segment.mjs'
import {PERSON_MIN, THING_MAX, nounKindOn} from '../../strategies/goal-rules/nounkind.mjs'
import {stackOn} from '../../strategies/goal-rules/switches.mjs'

const KINDS = ['person', 'animal', 'group', 'thing']
const round = value => Math.round(value * 1000) / 1000
const cachedModels = new Map(), inMemoryModels = new WeakMap()
const defaultURL = () => new URL('./goal-heads.zip', import.meta.url)

export async function createGoalAnnotator({goalModelURL = defaultURL()} = {}) {
  if (!nounKindOn()) return undefined
  const isURL = goalModelURL instanceof URL || typeof goalModelURL === 'string'
  const models = isURL ? cachedModels : inMemoryModels
  const key = isURL ? String(goalModelURL) : goalModelURL
  if (!models.has(key)) {
    const request = loadTables(goalModelURL)
    models.set(key, request)
    request.catch(() => models.delete(key))
  }
  const request = models.get(key)
  const {meta, tables} = await request
  const known = new Set(meta.segment.words), alone = new Map()
  function read(words, gaps, time = false) {
    const atoms = gaps.map(gap => Array.from(gap ?? '').slice(0, 3).join(''))
    const hidden = encodeSegment(words, atoms, tables, meta.segment)
    function head(name) {
      const prefix = name + '.'
      return transformer(hidden, tables, prefix, meta.heads[name]).map(row => softmax(linear(row, tables, prefix + 'kind')))
    }
    return {noun: head('noun'), ...(time && {time: head('time')})}
  }
  return async function annotatePieces(pieces) {
    for (const piece of pieces) {
      if (piece.attachment || !piece.text) continue
      const {words, gaps} = readerInput(piece.text)
      if (!words.length || words.length > 256) continue
      const {noun, time} = read(words, gaps, stackOn('timekind'))
      piece.nounkind = noun.map((row, i) => {
        const person = round(row[0]), word = words[i]
        if (process.env.SOP_GOAL_NOUNKIND_KNOWN === '1' && !known.has(word.toLowerCase())) return null
        if (person < PERSON_MIN || process.env.SOP_GOAL_NOUNKIND_ALONE === '0') return person
        if (!alone.has(word)) alone.set(word, round(read(['the', word], ['', '', '']).noun[1][0]))
        return alone.get(word) >= 0.5 ? person : (PERSON_MIN + THING_MAX) / 2
      })
      piece.nounkindKind = noun.map(row => {
        const top = row.indexOf(Math.max(...row))
        return [KINDS[top], round(row[top])]
      })
      if (time) {
        piece.timekind = time.map(row => round(row[1]))
        piece.physical = time.map(row => round(row[2]))
      }
    }
  }
}
