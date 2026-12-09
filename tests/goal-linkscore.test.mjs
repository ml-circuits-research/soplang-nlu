// The linking-role scorer (strategies/goal-rules/linkscore.mjs; docs/results/2026-12-09-linking-role-scorer): it only
// reorders the candidates a linking.sop row allows (may=), never adds a role, and with the switch off the first is kept.
import test from "node:test"
import assert from "node:assert/strict"
import {mkdtempSync, writeFileSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"

process.env.SOP_GOAL_NOUNKIND = "off"
// a toy model: "with" + a person-like head word ("friends") is the accompanier; any role outside the row scores high
const dir = mkdtempSync(join(tmpdir(), "linkscore-"))
writeFileSync(join(dir, "model.json"), JSON.stringify({weights: {"with|h=friends": {accompanier: 5, theme: 50}}}))
process.env.SOP_GOAL_LINKSCORE_MODEL = join(dir, "model.json")
const {goalsOf} = await import("../lib/goal-session.mjs")
const {goalRules} = await import("../strategies/goal-rules/index.mjs")
const {scoreRoles} = await import("../strategies/goal-rules/linkscore.mjs")

const TEXT = "I went to the park with friends."
const SOP = `@x0 syntax.clause form=declarative verb="went" subject=$x1
@x1 syntax.nominal head="I"
@x2 syntax.relation marker="to" from=$x0 to=$x3
@x3 syntax.nominal dependent="the" head="park"
@x4 syntax.relation marker="with" from=$x0 to=$x5
@x5 syntax.nominal head="friends"`
const reader = {propose: async () => ({candidates: [{sop: SOP}]})}
const strategy = {...goalRules, piecesOf: text => [{text}]}

test("scores only the candidates given", () => {
  const s = scoreRoles(["with|h=friends"], ["instrument", "accompanier", "manner"], {"with|h=friends": {accompanier: 5, theme: 50}})
  assert.deepEqual(s.map(x => x.role), ["instrument", "accompanier", "manner"])
  assert.ok(s[1].p > 0.9)
})

test("switch off: the first role of the row; on: the scorer's choice among the row's roles", async () => {
  process.env.SOP_GOAL_LINKSCORE = "off"
  const off = await goalsOf({context: "", input: TEXT, strategy, reader})
  process.env.SOP_GOAL_LINKSCORE = "on"
  const on = await goalsOf({context: "", input: TEXT, strategy, reader})
  delete process.env.SOP_GOAL_LINKSCORE
  assert.match(off.goals.map(g => g.sop).join("\n"), /instrument=/u)
  assert.match(on.goals.map(g => g.sop).join("\n"), /accompanier=/u)
  assert.doesNotMatch(on.goals.map(g => g.sop).join("\n"), /theme=\$\w+\s*$/mu)
})
