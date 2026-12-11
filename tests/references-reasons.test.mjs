// A pronoun candidate built without a list of reasons (the group of two persons, a clause said before "that") must not
// crash bindPronoun when a later filter excludes or demotes it (2026-12-10 bug, external-fails case mintaka-7ffb3a16:
// "their" in "the Vietnamese general that led North Vietnam in their attack" -> "Cannot read properties of undefined
// (reading 'push')", and the turn got no goal).
import test from "node:test"
import assert from "node:assert/strict"
import {createGoalSession} from "../lib/goal-session.mjs"
import {goalRules} from "../strategies/goal-rules/index.mjs"

const input = "Who was the Vietnamese general that led North Vietnam in their attack of Saigon in 1975?"
const syntax = `@x0 syntax.nominal head="Who"
@x1 syntax.clause form=interrogative verb="was" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="the" dependent="Vietnamese" head="general"
@x3 syntax.relation marker="that" from=$x2 to=$x4
@x4 syntax.clause form=declarative verb="led" complement=$x5
@x5 syntax.nominal dependent="North" head="Vietnam"
@x6 syntax.relation marker="in" from=$x4 to=$x7
@x7 syntax.nominal dependent="their" head="attack"
@x8 syntax.relation marker="of" from=$x7 to=$x9
@x9 syntax.nominal head="Saigon"
@x10 syntax.relation marker="in" from=$x4 to=$x11
@x11 syntax.nominal head="1975"`

test("bindPronoun: a candidate with no reasons excluded as a cycle does not crash", async () => {
  const reader = {async propose() { return {candidates: [{sop: syntax}], error: null} }, async close() {}}
  const session = await createGoalSession({strategy: goalRules, reader})
  const {goals, error} = await session.send({role: "request", text: input})
  assert.equal(error ?? null, null)
  assert.ok(goals.length > 0)
  assert.ok(goals.some(g => /concept="general"/u.test(g.sop)))
})

test("bindPronoun: 'he' with only a thing before it (the person filter writes its reasons)", async () => {
  const syn = new Map([["The box fell.", `@x0 syntax.nominal dependent="The" head="box"\n@x1 syntax.clause form=declarative verb="fell" subject=$x0`],
    ["Then he left.", `@x0 syntax.nominal head="he"\n@x1 syntax.clause form=declarative modifier="Then" verb="left" subject=$x0`]])
  const reader = {async propose(t) { return {candidates: [{sop: syn.get(t)}], error: null} }, async close() {}}
  const session = await createGoalSession({strategy: goalRules, reader})
  await session.send({role: "request", text: "The box fell."})
  const {goals, error} = await session.send({role: "request", text: "Then he left."})
  assert.equal(error ?? null, null)
  assert.ok(goals.some(g => /concept="leave"/u.test(g.sop)))
})
