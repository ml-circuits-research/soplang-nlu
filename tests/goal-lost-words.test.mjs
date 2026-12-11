// Lost words of 2026-12-09 (docs/results/2026-12-09-lost-words): each fix as a minimal pair, its switch
// (strategies/goal-rules/switches.mjs, group lost) off and on. Syntax circuits as brainVSS wrote them.
import test from "node:test"
import assert from "node:assert/strict"
import {stubReader} from "./fixtures/semantic-goal/seed.mjs"
import {goalsOf} from "../lib/goal-session.mjs"
import {goalRules} from "../strategies/goal-rules/index.mjs"

process.env.SOP_GOAL_NOUNKIND = "off"
const SYNTAX = new Map(Object.entries({
"Write a Python program that takes a sequence of points and returns the shortest path.": `@x0 syntax.clause form=imperative verb="Write" complement=$x1
@x1 syntax.nominal dependent="a" dependent="Python" head="program"
@x2 syntax.relation marker="that" from=$x1 to=$x7
@x3 syntax.clause form=declarative verb="takes" complement=$x4
@x4 syntax.nominal dependent="a" head="sequence"
@x5 syntax.relation marker="of" from=$x4 to=$x6
@x6 syntax.nominal head="points"
@x7 syntax.coordination conjunction="and" conjunct=$x3 conjunct=$x8
@x8 syntax.clause form=declarative verb="returns" complement=$x9
@x9 syntax.nominal dependent="the" dependent="shortest" head="path"`,
"Thanks for the answer.": `@x0 syntax.clause form=fragment discourse="Thanks"
@x1 syntax.relation marker="for" from=$x0 to=$x2
@x2 syntax.nominal dependent="the" head="answer"`,
"Are there any good courses or books which can help me?": `@x4 syntax.clause form=interrogative verb="Are" subject=$x5 complement=$x7
@x5 syntax.nominal head="there"
@x6 syntax.nominal dependent="any" dependent="good" head="courses"
@x7 syntax.coordination conjunction="or" conjunct=$x6 conjunct=$x8
@x8 syntax.nominal head="books"
@x9 syntax.relation marker="which" from=$x7 to=$x10
@x10 syntax.clause form=declarative auxiliary="can" verb="help" complement=$x11
@x11 syntax.nominal head="me"`,
"Which statement about Agile is true?": `@x0 syntax.nominal dependent="Which" head="statement"
@x1 syntax.relation marker="about" from=$x0 to=$x2
@x2 syntax.nominal head="Agile"
@x3 syntax.clause form=interrogative verb="is" modifier="true" subject=$x0`,
}))
const reader = stubReader(SYNTAX)
async function read(input, name, on) {
  const key = "SOP_GOAL_" + name.toUpperCase(), old = process.env[key]
  process.env[key] = on ? "on" : "off"
  try { return (await goalsOf({context: "", input, strategy: goalRules, reader})).goals.map(g => g.sop).join("\n") }
  finally { if (old === undefined) delete process.env[key]; else process.env[key] = old }
}
const pair = async (input, name) => [await read(input, name, false), await read(input, name, true)]

test("relcoord: a relative clause of coordinated clauses hangs on the thing", async () => {
  const [off, on] = await pair("Write a Python program that takes a sequence of points and returns the shortest path.", "relcoord")
  // Since the guard fix of 2026-12-11 (meaning conservation B1) the clauses are kept with the switch off too, as a topic
  // of the program (the linking word "that" read by the fallback); before, the false cycle dropped them.
  assert.match(off, /concept="return"/u)
  assert.doesNotMatch(off, /property=\$/u)
  assert.match(on, /concept="program"[^\n]* property=\$/u)
  assert.match(on, /concept="take"/u)
  assert.match(on, /concept="return"/u)
  assert.match(on, /concept="path"/u)
})

test("thanksfor: the thing after 'for' is the topic of the thanks", async () => {
  const [off, on] = await pair("Thanks for the answer.", "thanksfor")
  assert.doesNotMatch(off, /concept="answer"/u)
  assert.match(on, /semantic-goal.expressive concept="thanks" topic=\$\w+\n@\w+ semantic-goal.\w+ concept="answer"/u)
  assert.doesNotMatch(on, /concept="reply"/u)
})

test("coordrel: a clause hanging on things joined by 'or' holds for each", async () => {
  const [off, on] = await pair("Are there any good courses or books which can help me?", "coordrel")
  assert.doesNotMatch(off, /concept="help"/u)
  assert.match(on, /concept="course".*property=\$/u)
  assert.match(on, /concept="book".*property=\$/u)
  assert.match(on, /concept="help"/u)
})

test("copulamod: a describing word said of the asked thing is its property", async () => {
  const [off, on] = await pair("Which statement about Agile is true?", "copulamod")
  assert.doesNotMatch(off, /"true"/u)
  assert.match(on, /concept="statement" property="true"/u)
})

// 2026-12-11 missing words: particular (focus=particular, on by default)
const PARTICULAR = stubReader(new Map([["I like pasta, especially carbonara.", `@x0 syntax.clause form=declarative subject=$x1 verb="like" complement=$x2
@x1 syntax.nominal head="I"
@x2 syntax.nominal head="pasta"
@x3 syntax.relation from=$x2 to=$x4
@x4 syntax.nominal dependent="especially" head="carbonara"`]]))
test("particular: especially is the particularizing focus; off, the word stays as before", async () => {
  const run = async v => { process.env.SOP_GOAL_PARTICULAR = v; try { return (await goalsOf({context: "", input: "I like pasta, especially carbonara.", strategy: goalRules, reader: PARTICULAR})).goals.map(g => g.sop).join("\n") } finally { delete process.env.SOP_GOAL_PARTICULAR } }
  assert.ok(!/focus=particular/.test(await run("off")))
  assert.ok(/focus=particular/.test(await run("on")))
})
