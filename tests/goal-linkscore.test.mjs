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
writeFileSync(join(dir, "model.json"), JSON.stringify({weights: {"with|h=friends": {accompanier: 5, standard: 50}, "of|h=cake": {unit: 9}, "through|h=logs": {instrument: 9}}}))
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
  const s = scoreRoles(["with|h=friends"], ["instrument", "accompanier", "manner"], {"with|h=friends": {accompanier: 5, standard: 50}})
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
  assert.doesNotMatch(on.goals.map(g => g.sop).join("\n"), /standard=/u)
})

// linkroles (2026-12-09, docs/results/2026-12-09-linking-roles-table): the roles the links answers give often, added
// to may= behind the switch; "of" + unit turns the host into the measured thing; "through" + a means keeps the relation
const UNIT_TEXT = "I ate two slices of cake through the logs"
const UNIT_SOP = `@x0 syntax.clause form=declarative verb="ate" subject=$x1 complement=$x2
@x1 syntax.nominal head="I"
@x2 syntax.nominal dependent="two" head="slices"
@x3 syntax.relation marker="of" from=$x2 to=$x4
@x4 syntax.nominal head="cake"
@x5 syntax.relation marker="through" from=$x0 to=$x6
@x6 syntax.nominal dependent="the" head="logs"`
test("linkroles: of + unit (8 ounces of milk form), through + instrument keeps relation=through", async () => {
  const unitReader = {propose: async () => ({candidates: [{sop: UNIT_SOP}]})}
  process.env.SOP_GOAL_LINKSCORE = "on"
  process.env.SOP_GOAL_LINKROLES = "off"
  const off = (await goalsOf({context: "", input: UNIT_TEXT, strategy, reader: unitReader})).goals.map(g => g.sop).join("\n")
  process.env.SOP_GOAL_LINKROLES = "on"
  const on = (await goalsOf({context: "", input: UNIT_TEXT, strategy, reader: unitReader})).goals.map(g => g.sop).join("\n")
  delete process.env.SOP_GOAL_LINKSCORE; delete process.env.SOP_GOAL_LINKROLES
  assert.match(off, /concept="slice" quantity=2 possessor="cake"/u)
  assert.doesNotMatch(off, /relation=through/u)
  assert.match(on, /concept="cake" quantity=2 unit="slice"/u)
  assert.match(on, /instrument=\$q1[\s\S]*concept="log" quantity=several relation=through/u)
})
