// Rule fixes of 2026-12-08, group 3 (docs/results/2026-12-08-goal-rules-roles-missing): grammar words not kept as
// content ("a little" is a degree, not manner="a"; "follow up" is one phrasal noun) and common nouns in a text written
// in title case or capitals not read as names ("My Kids Knew"). Syntax circuits as brainVSS wrote them.
import test from "node:test"
import assert from "node:assert/strict"
import {stubReader} from "./fixtures/semantic-goal/seed.mjs"
import {createGoalSession} from "../lib/goal-session.mjs"
import {goalRules} from "../strategies/goal-rules/index.mjs"

process.env.SOP_GOAL_NOUNKIND = "off"
const SYNTAX = new Map([
  ["I am a little tired.", `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="am" modifier="a" modifier="little" modifier="tired" subject=$x0`],
  ["I wake up feeling a little tired every morning.", `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="wake" modifier="up" subject=$x0
@x3 syntax.clause form=nonfinite verb="feeling" modifier="a" modifier="little" modifier="tired"
@x5 syntax.nominal dependent="every" head="morning"
@x2 syntax.relation from=$x1 to=$x3
@x4 syntax.relation from=$x3 to=$x5`],
  ["I Found A Will In My Husband's Files.", `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="Found" subject=$x0 complement=$x2
@x2 syntax.nominal head="A Will"
@x3 syntax.relation marker="In" from=$x1 to=$x6
@x4 syntax.nominal dependent="My" head="Husband"
@x5 syntax.relation marker="'s" from=$x6 to=$x4
@x6 syntax.nominal head="Files"`],
  ["My Kids Knew.", `@x0 syntax.nominal dependent="My" head="Kids"
@x1 syntax.clause form=declarative verb="Knew" subject=$x0`],
])
const reader = stubReader(SYNTAX)
async function one(text) {
  const session = await createGoalSession({strategy: goalRules, reader})
  return (await session.send(text)).goals.map(g => g.sop)
}

test("a little before a describing word is a low degree, not a manner a", async () => {
  assert.equal((await one("I am a little tired."))[0], '@g1 semantic-goal.profile concept="tired" tense=present degree=low theme=user')
  const g = (await one("I wake up feeling a little tired every morning."))[0]
  assert.match(g, /semantic-goal.info concept="tired" degree=low/u)
  assert.doesNotMatch(g, /manner="a"|concept="little"/u)
})

test("in a text written in title case, a known noun after a possessive is a common noun, not a name", async () => {
  const g = (await one("I Found A Will In My Husband's Files. My Kids Knew.")).join("\n")
  assert.match(g, /concept="kid" quantity=several possessor=user/u)
  assert.match(g, /concept="husband" possessor=user/u)
  assert.doesNotMatch(g, /name="Kids"/u)
})
