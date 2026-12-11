// Evaluation audit of 2026-12-11, M5: the judge in the verdict cache key, the overlap cache of gold-metrics, matching
// with variants (levels: tests/semantic-goal-levels.test.mjs; canonical order: tests/goal-core-order.test.mjs).
import test from "node:test"
import assert from "node:assert/strict"
import {goalKey, judgeIdentity, verdictKey} from "./benchmark/semantic-goal/judged-store.mjs"
import {describe, match, score} from "./benchmark/semantic-goal/gold-metrics.mjs"

test("the judge is part of the key of a judgment; the goal key stays the goal's", () => {
  const record = {kind: "goal", context: "", input: "Subtract 37 from 12.", sop: '@g1 semantic-goal.query concept="subtract" theme=12 theme=37', rules: "r", judge: "A"}
  assert.notEqual(verdictKey(record), verdictKey({...record, judge: "B"}))
  assert.notEqual(verdictKey({...record, judge_pool: "host/u/judge-devin model=judge"}), verdictKey({...record, judge_pool: "host/u/qwen model=judge"}))
  // what was asked counts over the engine that answered (a pool falls back to another engine)
  assert.equal(verdictKey({...record, judge: "copilot", judge_pool: "P"}), verdictKey({...record, judge: "devin-swe2", judge_pool: "P"}))
  assert.equal(judgeIdentity({judge: "A"}), "A")
  assert.equal(goalKey(record), goalKey({...record, judge: "B"}), "goalKey names the goal judged, for lookups by goal")
})

const g = sop => ({alts: [describe(sop)]})
test("matching is of maximum cardinality first: a variant does not steal the only pair of another goal", () => {
  // gold 1 has main head "book" and a variant head "novel"; gold 2 has head "book". Predicted: "book" (very close to
  // gold 1's main) and "novel". The greedy matching paired gold 1 with "book" and left gold 2 and "novel" unmatched.
  const main1 = '@g1 semantic-goal.query concept="book" property="old" property="red" property="thick"'
  const gold = [{alts: [describe(main1), describe('@g1 semantic-goal.query concept="novel"')]}, g('@g1 semantic-goal.query concept="book" property="blue"')]
  const pred = [describe(main1), describe('@g1 semantic-goal.query concept="novel"')]
  assert.deepEqual(match(gold, pred), [[0, 1], [1, 0]])
  // with a free choice, the higher score wins
  assert.deepEqual(match([g(main1)], [describe('@g1 semantic-goal.query concept="book"'), describe(main1)]), [[0, 1]])
})

test("the overlap of a turn depends on the prediction too", () => {
  const sop = '@g1 semantic-goal.task concept="send" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="report"'
  const gold = [{id: "t1", kind: "short", context: "", input: "Send the report.", goals: [{main: sop, variants: []}]}]
  const perfect = score(gold, () => [sop]).all.overlapTurns.f1, empty = score(gold, () => []).all.overlapTurns.f1
  assert.equal(perfect, 100)
  assert.notEqual(empty, 100)
})

// M4 (2026-12-11): the audit's two probes
test("roles and types count the unmatched gold goals; a reference must be the same entity", () => {
  const a = '@g1 semantic-goal.task concept="send" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="report"'
  const b = '@g1 semantic-goal.task concept="call" agent=assistant recipient=$q1\n@q1 semantic-goal.query concept="doctor"'
  const one = score([{id: "t", kind: "short", context: "", input: "Send the report and call the doctor.", goals: [{main: a, variants: []}, {main: b, variants: []}]}], () => [a]).all
  assert.equal(one.segmentation.recall, 50)
  assert.equal(one.frameRoles.f1, 100, "on matched pairs only, as before")
  assert.equal(one.actType.accuracy, 100)
  assert.equal(one.ofAllGold.actType, 50)
  assert.ok(one.ofAllGold.frameRoles.recall < 100)
  assert.ok(one.wholeMessage.recall < one.wholeMessage.goldRecall, `${one.wholeMessage.recall} vs ${one.wholeMessage.goldRecall}`)
  assert.equal(one.completeTurns.allMatched, 0)
  const book = who => `@g1 semantic-goal.query concept="book" possessor=$q1\n@q1 semantic-goal.query concept="author" name="${who}"`
  const ab = score([{id: "t", kind: "short", context: "", input: "Find the book of the author Alice.", goals: [{main: book("Alice"), variants: []}]}], () => [book("Bob")]).all
  assert.equal(ab.references.accuracy, 100, "the head-only measure, kept")
  assert.equal(ab.referenceIdentity.accuracy, 0)
  assert.equal(ab.exact.goals, 0)
})
