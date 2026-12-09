// The learned goal scorers (strategies/goal-rules/goalscore.mjs; docs/results/2026-12-09-learned-goal-split-type):
// features name function words only, the type scorer chooses only among the types allowed for the mood, and with the
// switches off the rules' own choices stay.
import test from "node:test"
import assert from "node:assert/strict"
import {mkdtempSync, writeFileSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"

process.env.SOP_GOAL_NOUNKIND = "off"
// a toy model: a request piece that ends with "?" is a query; every type outside the allowed list scores high
const dir = mkdtempSync(join(tmpdir(), "goalscore-"))
writeFileSync(join(dir, "model.json"), JSON.stringify({seg: {}, type: {"end=?": {query: 9, opinion: 50}}}))
process.env.SOP_GOAL_GOALSCORE_MODEL = join(dir, "model.json")
const {goalsOf} = await import("../lib/goal-session.mjs")
const {goalRules} = await import("../strategies/goal-rules/index.mjs")
const {allowedTypes, fw, pieceFeatures, scoreTypes, segDecide, setFlip} = await import("../strategies/goal-rules/goalscore.mjs")

const TEXT = "Write a poem about the sea?"
const SOP = `@x0 syntax.clause form=imperative verb="Write" complement=$x1
@x1 syntax.nominal dependent="a" head="poem"
@x2 syntax.relation marker="about" from=$x1 to=$x3
@x3 syntax.nominal dependent="the" head="sea"`
const reader = {propose: async () => ({candidates: [{sop: SOP}]})}
const strategy = {...goalRules, piecesOf: text => [{text}]}

test("features: function words as themselves, other words as their part of speech", () => {
  assert.equal(fw("the"), "the")
  assert.equal(fw("Please"), "please")
  assert.match(fw("poem"), /^#/u)
  const f = pieceFeatures("Write a poem about the sea?")
  assert.ok(f.includes("end=?"))
  assert.ok(!f.some(x => /poem|sea/u.test(x)))
})

test("allowed types by mood; a suggestion keeps its own list; other kinds no choice", () => {
  assert.deepEqual(allowedTypes("request", "task"), ["task", "query", "constraint"])
  assert.deepEqual(allowedTypes("question", "query"), ["query", "task"])
  assert.deepEqual(allowedTypes("request", "suggestion"), ["suggestion", "query", "task"])
  assert.equal(allowedTypes("statement", "agreement"), null)
  const s = scoreTypes(["end=?"], ["task", "query", "constraint"], {"end=?": {query: 9, opinion: 50}})
  assert.deepEqual(s.map(x => x.type), ["task", "query", "constraint"])
})

test("segDecide: the rules' choice unless flipped or the scorer is on", () => {
  const memory = {stats: {}, turns: [{}]}
  assert.equal(segDecide(memory, "piece-goal", [], true), true)
  setFlip(1)
  assert.equal(segDecide(memory, "piece-goal", [], true), false)
  setFlip(null)
  assert.equal(segDecide(memory, "piece-goal", [], false), false)
})

test("switch goaltype: off keeps the rules' type, on the scorer's choice among the allowed types", async () => {
  process.env.SOP_GOAL_GOALTYPE = "off"
  const off = await goalsOf({context: "", input: TEXT, strategy, reader})
  process.env.SOP_GOAL_GOALTYPE = "on"
  const on = await goalsOf({context: "", input: TEXT, strategy, reader})
  delete process.env.SOP_GOAL_GOALTYPE
  assert.match(off.goals[0].sop, /^@g1 semantic-goal\.task/u)
  assert.match(on.goals[0].sop, /^@g1 semantic-goal\.query/u)
})
