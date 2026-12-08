// Rule fixes of 2026-12-08 (docs/results/2026-12-08-goal-rules-roles-missing): the role of a linking word decided by
// the action or thing it hangs on and by what follows (lexicon en.goal linking.sop, verbs.sop express=yes, the noun kind
// head), and things joined by "and" kept whole. Training-like texts with the syntax circuits brainVSS wrote for them.
// No rule names a content word.
import test from "node:test"
import assert from "node:assert/strict"
import {stubReader} from "./fixtures/semantic-goal/seed.mjs"
import {createGoalSession} from "../lib/goal-session.mjs"
import {goalRules} from "../strategies/goal-rules/index.mjs"

process.env.SOP_GOAL_NOUNKIND = "off"
const SYNTAX = new Map([
  ["Write an essay on climate change.", `@x0 syntax.clause form=imperative verb="Write" complement=$x1
@x1 syntax.nominal dependent="an" head="essay"
@x2 syntax.relation marker="on" from=$x1 to=$x3
@x3 syntax.nominal dependent="climate" head="change"`],
  ["Explain it in simple terms.", `@x0 syntax.clause form=imperative verb="Explain" complement=$x1
@x1 syntax.nominal head="it"
@x2 syntax.relation marker="in" from=$x0 to=$x3
@x3 syntax.nominal dependent="simple" head="terms"`],
  ["What is the difference between tea and coffee?", `@x0 syntax.nominal head="What"
@x1 syntax.clause form=interrogative verb="is" complement=$x0 subject=$x2
@x2 syntax.nominal dependent="the" head="difference"
@x3 syntax.relation marker="between" from=$x2 to=$x5
@x4 syntax.nominal head="tea"
@x5 syntax.coordination conjunction="and" conjunct=$x4 conjunct=$x6
@x6 syntax.nominal head="coffee"`],
  ["Sort the list based on their price.", `@x0 syntax.clause form=imperative verb="Sort" complement=$x1
@x1 syntax.nominal dependent="the" head="list"
@x2 syntax.relation marker="based on" from=$x0 to=$x3
@x3 syntax.nominal dependent="their" head="price"`],
  ["She was chatting with her sister.", `@x0 syntax.nominal head="She"
@x1 syntax.clause form=declarative auxiliary="was" verb="chatting" subject=$x0
@x2 syntax.relation marker="with" from=$x1 to=$x3
@x3 syntax.nominal dependent="her" head="sister"`],
  ["Give me ideas for a birthday party.", `@x0 syntax.clause form=imperative verb="Give" complement=$x1 complement=$x2
@x1 syntax.nominal head="me"
@x2 syntax.nominal head="ideas"
@x3 syntax.relation marker="for" from=$x2 to=$x4
@x4 syntax.nominal dependent="a" dependent="birthday" head="party"`],
  ["I bought a present for my mother.", `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="bought" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="a" head="present"
@x3 syntax.relation marker="for" from=$x2 to=$x4
@x4 syntax.nominal dependent="my" head="mother"`],
  ["What is the tone and intent of this message?", `@x0 syntax.nominal head="What"
@x1 syntax.clause form=interrogative verb="is" complement=$x0 subject=$x3
@x2 syntax.nominal dependent="the" head="tone"
@x3 syntax.coordination conjunction="and" conjunct=$x2 conjunct=$x4
@x4 syntax.nominal head="intent"
@x5 syntax.relation marker="of" from=$x3 to=$x6
@x6 syntax.nominal dependent="this" head="message"`],
  ["Also nouns and verbs.", `@x0 syntax.clause form=fragment modifier="Also" complement=$x2
@x1 syntax.nominal head="nouns"
@x2 syntax.coordination conjunction="and" conjunct=$x1 conjunct=$x3
@x3 syntax.nominal head="verbs"`],
  ["Please list my notes and drafts.", `@x0 syntax.clause form=imperative discourse="Please" verb="list" complement=$x2
@x1 syntax.nominal dependent="my" head="notes"
@x2 syntax.coordination conjunction="and" conjunct=$x1 conjunct=$x3
@x3 syntax.nominal head="drafts"`],
  ["Answer in order to help me.", `@x0 syntax.clause form=imperative verb="Answer"
@x1 syntax.relation marker="in order to" from=$x0 to=$x2
@x2 syntax.clause form=nonfinite verb="help" complement=$x3
@x3 syntax.nominal head="me"`]
])
const reader = stubReader(SYNTAX)
async function goals(text) {
  const session = await createGoalSession({strategy: goalRules, reader})
  return (await session.send(text)).goals.map(g => g.sop)
}
/** The goals of one piece read with the noun kind head's kinds given per word (no head process is started). */
function withKinds(text, kinds) {
  const saved = process.env.SOP_GOAL_NOUNKIND
  process.env.SOP_GOAL_NOUNKIND = "on"
  try {
    const memory = {}
    return goalRules.read(memory, {role: "request", turn: 0, pieces: [{text, sop: SYNTAX.get(text), nounkindKind: kinds}]}).map(g => g.sop)
  } finally { process.env.SOP_GOAL_NOUNKIND = saved }
}

test("on after a thing, or after a verb of writing, is the topic", async () => {
  assert.match((await goals("Write an essay on climate change."))[0], /concept="essay" topic=\$q1/u)
})

test("in after a verb of saying or writing is the manner", async () => {
  assert.match((await goals("Explain it in simple terms."))[0], /concept="explain" .*manner=\$i1/u)
})

test("between after a thing: the things compared are its theme, not a location", async () => {
  assert.equal((await goals("What is the difference between tea and coffee?"))[0], "@g1 semantic-goal.query concept=\"difference\" theme=\"tea\" theme=\"coffee\"")
})

test("a marker of several words is read whole: based on (source), in order to (purpose)", async () => {
  assert.match((await goals("Sort the list based on their price."))[0], /concept="sort" .*source=\$q2/u)
  assert.match((await goals("Answer in order to help me."))[0], /concept="answer" .*purpose=\$i1/u)
})

test("for and with by the noun kind head: a person is beneficiary or accompanier, a thing purpose", () => {
  const living = ["person", 0.95], thing = ["thing", 0.95]
  // words: She was chatting with her sister .
  assert.match(withKinds("She was chatting with her sister.", [living, thing, thing, thing, thing, living, thing])[0], /accompanier=\$q2/u)
  // words: Give me ideas for a birthday party .
  assert.match(withKinds("Give me ideas for a birthday party.", [thing, living, thing, thing, thing, thing, thing, thing])[0], /concept="idea" quantity=several purpose=\$i1/u)
  // words: I bought a present for my mother .
  assert.match(withKinds("I bought a present for my mother.", [living, thing, thing, thing, thing, thing, living, thing])[0], /concept="present" beneficiary=\$q1/u)
})

test("things joined by and: each is asked, with what is said once for all", async () => {
  assert.deepEqual(await goals("What is the tone and intent of this message?"), [
    "@g1 semantic-goal.query concept=\"tone\" possessor=$q1\n@q1 semantic-goal.query concept=\"message\"",
    "@g1 semantic-goal.query concept=\"intent\" possessor=$q1\n@q1 semantic-goal.query concept=\"message\""])
})

test("things joined by and said alone are one goal each, with the nuance said", async () => {
  assert.deepEqual(await goals("Also nouns and verbs."), [
    "@g1 semantic-goal.info concept=\"noun\" quantity=several focus=addition",
    "@g1 semantic-goal.info concept=\"verb\" quantity=several focus=addition"])
})

test("a later thing with no word of its own takes the possessor of the first", async () => {
  assert.match((await goals("Please list my notes and drafts."))[0], /@q2 semantic-goal.query concept="draft" quantity=several possessor=user/u)
})
