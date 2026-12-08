// How the rules use the syntacticSegmenter hints (strategies/goal-rules/hints.mjs, SOP_GOAL_HINTS=with), after the h4
// diagnosis of 2026-12-08 (docs/results/2026-12-08-segmenter-hints-h4): the act hint retypes only to the types of the
// table lexicon/en.goal/decisions.sop en.goal.hint (constraint, commitment) and never the only request of a text; an
// 'outside' reference hint leaves a same-sentence candidate that agrees with the pronoun as it is; the person hint
// 'group' adds no weight.
import test from 'node:test'
import assert from 'node:assert/strict'
import {actHint, refHint} from '../strategies/goal-rules/hints.mjs'

const withHints = fn => {
  const before = process.env.SOP_GOAL_HINTS
  process.env.SOP_GOAL_HINTS = 'with'
  try { return fn() } finally { if (before === undefined) delete process.env.SOP_GOAL_HINTS; else process.env.SOP_GOAL_HINTS = before }
}
const memoryWith = hint => ({stats: {}, parts: [{hints: [hint]}]})
const unit = {kind: 'clause'}, root = {part: 0, head: 0}

test('act hint: constraint is taken for a request when the text holds another request', () => withHints(() => {
  assert.equal(actHint(memoryWith({act: ['constraint', 0.97]}), unit, root, 'task', true), 'constraint')
}))

test('act hint: the only request of a text keeps its type', () => withHints(() => {
  const m = memoryWith({act: ['constraint', 0.97]})
  assert.equal(actHint(m, unit, root, 'task', false), 'task')
  assert.equal(m.stats.hints['act: only request kept'], 1)
}))

test('act hint: the rarer types (preference, opinion, declaration, expressive) are not taken', () => withHints(() => {
  for (const type of ['preference', 'opinion', 'declaration', 'expressive', 'answer', 'intention'])
    assert.equal(actHint(memoryWith({act: [type, 0.99]}), unit, root, 'info', true), 'info')
}))

test('act hint: commitment only for a statement', () => withHints(() => {
  assert.equal(actHint(memoryWith({act: ['commitment', 0.9]}), unit, root, 'info', true), 'commitment')
  assert.equal(actHint(memoryWith({act: ['commitment', 0.9]}), unit, root, 'task', true), 'task')
}))

const cand = (label, part, extra = {}) => ({label, weight: 100, value: {part, number: 'singular', ...extra.value}, person: !!extra.person})

test("ref hint 'outside': a same-sentence candidate that agrees keeps its weight", () => withHints(() => {
  // "Pam rode the roller coaster 2 times while Fred rode it 4 times."
  const ref = {part: 1, position: 0, word: 'it', number: 'singular', referent: 'thing'}
  const coaster = cand('coaster', 1), pam = cand('Pam', 1, {person: true}), earlier = cand('ride', 0)
  refHint({stats: {}, parts: [{}, {hints: [{ref: ['outside', 0.61], person: null}]}]}, ref, [earlier, coaster, pam])
  assert.equal(coaster.weight, 100)
  assert.equal(pam.weight, 10)        // a person does not agree with "it"
}))

test("person hint 'group': no weight for plural candidates", () => withHints(() => {
  const ref = {part: 1, position: 0, word: 'they', number: 'plural', referent: null}
  const family = cand('family', 0, {value: {number: 'plural'}}), sources = cand('source+guide', 1, {value: {group: [{}, {}], number: 'plural'}})
  refHint({stats: {}, parts: [{}, {hints: [{ref: ['outside', 0.3], person: ['group', 1]}]}]}, ref, [family, sources])
  assert.equal(family.weight, 100)
  assert.equal(sources.weight, 100)
}))
