// lib/goal-session.mjs, 2026-12-11 (evaluation audit): the goals of a request come back with a status and the content
// no goal holds (P0 item 5), and a context can be given with explicit roles (bug B10).
import test from "node:test"
import assert from "node:assert/strict"
import {createGoalSession, diagnose} from "../lib/goal-session.mjs"

const SOP = {
  complete: '@g1 semantic-goal.task concept="send" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="report"',
  invalid: '@g1 semantic-goal.task concept="send" colour="red"',
  linking: '@g1 semantic-goal.task concept="send" agent=assistant theme=$q1 for=$q2\n@q1 semantic-goal.query concept="report"\n@q2 semantic-goal.query concept="boss"',
  pronoun: '@g1 semantic-goal.task concept="fix" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="it"',
  partial: '@g1 semantic-goal.task concept="send" agent=assistant'
}

test("each goal gets complete, partial, ambiguous or invalid; what no goal holds is returned as unresolved", () => {
  const r = diagnose(Object.values(SOP).map(sop => ({kind: "task", sop})), "", "Send the report for the boss, fix it and buy milk.")
  assert.deepEqual(r.goals.map(g => g.status), ["complete", "invalid", "ambiguous", "ambiguous", "partial"])
  assert.ok(r.goals.every(g => g.kind === "task" && typeof g.sop === "string" && Array.isArray(g.issues)), "the public format is kept, fields added")
  assert.deepEqual(r.unresolved.map(u => u.word), ["buy", "milk"])
  assert.deepEqual(r.coverage, {contentWords: 6, missing: 2, covered: 4})
})

// A strategy that returns fixed goals and records the roles it was sent.
const stubStrategy = (goals, seen = []) => ({name: "stub", piecesOf: text => [{text, attachment: true}],
  read: (memory, {role, pieces}) => { seen.push({role, text: pieces.map(p => p.text).join(" ")}); return role === "request" ? goals.map(sop => ({kind: "task", sop})) : [] }})
const noReader = {async propose() { return {candidates: [], error: "none"} }}

test("a session's request answer carries the diagnostics; a response carries no goals", async () => {
  process.env.SOP_GOAL_NOUNKIND = "off"
  const session = await createGoalSession({strategy: stubStrategy([SOP.complete]), reader: noReader})
  assert.deepEqual((await session.send({role: "response", text: "Here is the report."})).goals, [])
  const r = await session.send({role: "request", text: "Send the report and call the doctor."})
  assert.equal(r.goals[0].status, "complete")
  assert.deepEqual(r.unresolved.map(u => u.word), ["call", "doctor"])
})
