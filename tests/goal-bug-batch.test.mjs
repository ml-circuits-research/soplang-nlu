// Bug batch of 2026-12-09 (docs/results/2026-12-09-agy-bug-batch; bugs B2-B16 of semantic-goal-agy-proposal.md section
// 3): each fix as a minimal pair, its switch (strategies/goal-rules/switches.mjs) off and on. Syntax circuits as
// brainVSS wrote them (one hand-made: a verb slot of two words, B6).
import test from "node:test"
import assert from "node:assert/strict"
import {stubReader} from "./fixtures/semantic-goal/seed.mjs"
import {createGoalSession, goalsOf, readerMessagesOf} from "../lib/goal-session.mjs"
import {goalRules} from "../strategies/goal-rules/index.mjs"
import {examples, piecesOf} from "../strategies/goal-rules/pieces.mjs"
import {validateGoals} from "../lib/semantic-goal.mjs"
import {distanceOf} from "../strategies/goal-rules/references.mjs"

process.env.SOP_GOAL_NOUNKIND = "off"
const SYNTAX = new Map(Object.entries({
"Can you recommend a book about Rome?": `@x0 syntax.clause form=interrogative auxiliary="Can" verb="recommend" subject=$x1 complement=$x2
@x1 syntax.nominal head="you"
@x2 syntax.nominal dependent="a" head="book"
@x3 syntax.relation marker="about" from=$x2 to=$x4
@x4 syntax.nominal head="Rome"`,
"Try the book SPQR.": `@x0 syntax.clause form=imperative verb="Try" complement=$x1
@x1 syntax.nominal dependent="the" head="book"
@x3 syntax.nominal head="SPQR"
@x2 syntax.relation from=$x1 to=$x3`,
"Thanks, that's great!": `@x0 syntax.clause form=declarative discourse="Thanks" verb="'s" modifier="great" subject=$x1
@x1 syntax.nominal head="that"`,
"Book a table for 3 people.": `@x0 syntax.clause form=imperative verb="Book" complement=$x1
@x1 syntax.nominal dependent="a" head="table"
@x2 syntax.relation marker="for" from=$x1 to=$x3
@x3 syntax.nominal dependent="3" head="people"`,
"We met for 2 hours.": `@x0 syntax.nominal head="We"
@x1 syntax.clause form=declarative verb="met" subject=$x0
@x2 syntax.relation marker="for" from=$x1 to=$x3
@x3 syntax.nominal dependent="2" head="hours"`,
"Hi": `@x0 syntax.clause form=fragment discourse="Hi"`,
"You are welcome to ask anything.": `@x0 syntax.nominal head="You"
@x1 syntax.clause form=declarative verb="are" modifier="welcome" subject=$x0
@x2 syntax.relation marker="to" from=$x1 to=$x3
@x3 syntax.clause form=nonfinite verb="ask" complement=$x4
@x4 syntax.nominal head="anything"`,
"Don't hesitate to ask.": `@x0 syntax.clause form=imperative auxiliary="Do" negation="n't" verb="hesitate"
@x1 syntax.relation marker="to" from=$x0 to=$x2
@x2 syntax.clause form=nonfinite verb="ask"`,
"Plan a trip.": `@x0 syntax.clause form=imperative verb="Plan" complement=$x1
@x1 syntax.nominal dependent="a" head="trip"`,
"There are pros and cons.": `@x0 syntax.nominal head="There"
@x1 syntax.clause form=declarative verb="are" subject=$x0 complement=$x3
@x2 syntax.nominal head="pros"
@x3 syntax.coordination conjunction="and" conjunct=$x2 conjunct=$x4
@x4 syntax.nominal head="cons"`,
"Anna is a teacher and a writer.": `@x0 syntax.nominal head="Anna"
@x1 syntax.clause form=declarative verb="is" subject=$x0 complement=$x3
@x2 syntax.nominal dependent="a" head="teacher"
@x3 syntax.coordination conjunction="and" conjunct=$x2 conjunct=$x4
@x4 syntax.nominal dependent="a" head="writer"`,
"I will call you once the meeting ends.": `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative auxiliary="will" verb="call" subject=$x0 complement=$x2
@x2 syntax.nominal head="you"
@x3 syntax.relation marker="once" from=$x1 to=$x5
@x4 syntax.nominal dependent="the" head="meeting"
@x5 syntax.clause form=declarative verb="ends" subject=$x4`,
"I made a sketch in p5.js yesterday.": `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="made" modifier="yesterday" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="a" head="sketch"
@x3 syntax.relation marker="in" from=$x1 to=$x4
@x4 syntax.nominal head="p5.js"`,
"Write plain words, i.e. no jargon.": `@x0 syntax.clause form=imperative verb="Write" complement=$x2
@x1 syntax.nominal dependent="plain" head="words"
@x2 syntax.coordination conjunction="i" conjunct=$x1 conjunct=$x3
@x3 syntax.nominal dependent="e" dependent="no" head="jargon"`,
"My sister lives in Rome.": `@x0 syntax.nominal dependent="My" head="sister"
@x1 syntax.clause form=declarative verb="lives" subject=$x0
@x2 syntax.relation marker="in" from=$x1 to=$x3
@x3 syntax.nominal head="Rome"`,
"Where does my sister work?": `@x0 syntax.clause form=interrogative modifier="Where" auxiliary="does" verb="work" subject=$x1
@x1 syntax.nominal dependent="my" head="sister"`,
"Anna Smith wrote a book.": `@x0 syntax.nominal dependent="Anna" head="Smith"
@x1 syntax.clause form=declarative verb="wrote" subject=$x0 complement=$x2
@x2 syntax.nominal dependent="a" head="book"`,
"Anna lives in Paris.": `@x0 syntax.nominal head="Anna"
@x1 syntax.clause form=declarative verb="lives" subject=$x0
@x2 syntax.relation marker="in" from=$x1 to=$x3
@x3 syntax.nominal head="Paris"`,
"Please be advised that the office is closed.": `@x0 syntax.clause form=imperative discourse="Please" auxiliary="be" verb="advised"
@x1 syntax.relation marker="that" from=$x0 to=$x3
@x2 syntax.nominal dependent="the" head="office"
@x3 syntax.clause form=declarative auxiliary="is" verb="closed" subject=$x2`,
  "Please be advised the office is closed.": `@x0 syntax.clause form=imperative discourse="Please" verb="be advised" complement=$x2
@x1 syntax.nominal dependent="the" head="office"
@x2 syntax.clause form=declarative auxiliary="is" verb="closed" subject=$x1`,
}))
const reader = stubReader(SYNTAX)
/** The goals of a row with the bug switches all off or all on (one switch: name=on|off). */
async function read(context, input, on, name) {
  const key = name ? "SOP_GOAL_" + name.toUpperCase() : "SOP_GOAL_BUGS"
  const old = process.env[key]
  process.env[key] = on ? "on" : "off"
  try { return (await goalsOf({context, input, strategy: goalRules, reader})).goals.map(g => g.sop).join("\n") }
  finally { if (old === undefined) delete process.env[key]; else process.env[key] = old }
}
const pair = async (context, input, name) => [await read(context, input, false, name), await read(context, input, true, name)]

test("B2: after a shown reply a reaction points at the thing the reply gives, not at an unseen reply", async () => {
  const [off, on] = await pair("Can you recommend a book about Rome?\n\nresponse: Try the book SPQR.", "Thanks, that's great!", "shownreply")
  assert.match(off, /concept="reply" possessor=assistant inferred=concept inferred=possessor/u)
  assert.doesNotMatch(on, /concept="reply"|inferred=/u)
  assert.match(on, /semantic-goal.expressive concept="thanks" topic=\$t1\n@t1 semantic-goal.query concept="book"/u)
  // with no reply text (an unseen reply) the reply to be found stays
  assert.match(await read("Can you recommend a book about Rome?", "Thanks, that's great!", true, "shownreply"), /concept="reply" possessor=assistant inferred=concept/u)
})

test("B3: a counted thing is a time only when the time class reads it so", async () => {
  async function direct(text, timekind, on) {
    process.env.SOP_GOAL_TIMEVALUE = on ? "on" : "off"
    // the time value only: the row's first role, not the linking-role scorer (with the noun kind head off here it
    // lacks the "living" fact that sends "for 3 people" to beneficiary by the table)
    process.env.SOP_GOAL_LINKSCORE = "off"
    try {
      const session = await createGoalSession({strategy: goalRules, reader})
      const goals = goalRules.read(session.memory, {role: "request", turn: 0, pieces: [{text, sop: SYNTAX.get(text), timekind, physical: timekind.map(() => 0)}]})
      return goals.map(g => g.sop).join("\n")
    } finally { delete process.env.SOP_GOAL_TIMEVALUE; delete process.env.SOP_GOAL_LINKSCORE }
  }
  const people = [0, 0, 0, 0, 0.1, 0.05]
  assert.match(await direct("Book a table for 3 people.", people, false), /duration=\$i1/u)
  assert.match(await direct("Book a table for 3 people.", people, true), /beneficiary=\$i1/u)
  const hours = [0, 0, 0, 0.9, 0.95]
  assert.match(await direct("We met for 2 hours.", hours, true), /duration=\$i1/u)
})

test("B4: an assistant's 'Don't hesitate to ask' is not a rule that stays in force", async () => {
  const [off, on] = await pair("Hi\n\nresponse: You are welcome to ask anything. Don't hesitate to ask.", "Plan a trip.", "standing")
  assert.match(off, /given=\$g2/u)
  assert.equal(on, '@g1 semantic-goal.task concept="plan" agent=assistant theme="trip"')
})

test("B5: 'be' keeps all its complements and conjuncts", async () => {
  const [off, on] = await pair("", "There are pros and cons.", "copulaall")
  assert.doesNotMatch(off, /"con"/u)
  assert.match(on, /concept="be" tense=present theme=\$i1 theme=\$i2/u)
  assert.match(on, /concept="con"/u)
  const [off2, on2] = await pair("", "Anna is a teacher and a writer.", "copulaall")
  assert.doesNotMatch(off2, /writer/u)
  assert.equal(on2, '@g1 semantic-goal.info concept="be" tense=present agent="Anna" theme="teacher" theme="writer"')
})

test("B6: a verb slot of two words keeps both words", async () => {
  const [off, on] = await pair("", "Please be advised the office is closed.", "verbwords")
  assert.match(off, /concept="be"/u)
  assert.match(on, /concept="advise"/u)
})

test("B7: a linking word missing from the table no longer drops its clause", async () => {
  const [off, on] = await pair("", "I will call you once the meeting ends.", "keeplinking")
  assert.doesNotMatch(off, /meeting/u)
  assert.match(on, /time=\$i1/u)
  assert.match(on, /concept="end" relation=after/u)
})

test("B8: a short last line is an instruction, not a heading", () => {
  const text = "Write a poem about the sea.\nNo markdown"
  process.env.SOP_GOAL_LASTLINE = "off"
  assert.equal(piecesOf(text).at(-1).heading, true)
  process.env.SOP_GOAL_LASTLINE = "on"
  assert.equal(piecesOf(text).at(-1).heading, undefined)
  // a short line with content after it is still a heading
  assert.equal(piecesOf("Rules\n\nWrite a poem about the sea.")[0].heading, true)
  delete process.env.SOP_GOAL_LASTLINE
})

test("B9: the piece after 'like' is an example only when it is set apart", () => {
  // the pieces as cutPieces gives them when nothing else (a colon, a line end) has cut the text
  const inline = "I want a name that sounds like - it should be short."
  const pieces = [{text: "I want a name that sounds like"}, {text: "it should be short."}]
  process.env.SOP_GOAL_EXAMPLELAYOUT = "off"
  assert.equal(examples(pieces, inline).at(-1).attachment, true)
  process.env.SOP_GOAL_EXAMPLELAYOUT = "on"
  assert.equal(examples(pieces, inline).at(-1).attachment, undefined)
  assert.equal(piecesOf("Write a tagline such as\n\nFresh food every day.").at(-1).attachment, true)
  delete process.env.SOP_GOAL_EXAMPLELAYOUT
})

test("B10: a response's list continues the response; a user turn after a response stays a request", () => {
  const context = "Plan my week.\n\nresponse: Here is a plan:\n\n- Monday: gym\n- Tuesday: rest\n\nThanks. Make it shorter."
  assert.deepEqual(readerMessagesOf(context, false).map(m => m.role), ["request", "response", "request", "request"])
  assert.deepEqual(readerMessagesOf(context, true).map(m => m.role), ["request", "response", "request"])
  assert.match(readerMessagesOf(context, true)[1].text, /Tuesday: rest$/u)
  assert.deepEqual(readerMessagesOf("Hi\n\nresponse: Hello!\n\nWhat is a cat?", true).map(m => m.role), ["request", "response", "request"])
})

test("B11: a candidate of an earlier turn decays by turns, not by every sentence of the reply", () => {
  const memory = {parts: [{turn: 0}, ...Array.from({length: 10}, () => ({turn: 1})), {turn: 2}]}
  const ref = {part: 11, turn: 2}, cat = {part: 0, turn: 0}
  process.env.SOP_GOAL_TURNDECAY = "off"
  assert.equal(distanceOf(memory, ref, cat), 11)
  process.env.SOP_GOAL_TURNDECAY = "on"
  assert.equal(distanceOf(memory, ref, cat), 2)
  assert.equal(distanceOf(memory, ref, {part: 10, turn: 1}), 1)
  assert.equal(distanceOf(memory, ref, {part: 1, turn: 1}), 1 + 9 / 4)
  delete process.env.SOP_GOAL_TURNDECAY
})

test("B12: 'my sister' … 'my sister' is one person", async () => {
  const [off, on] = await pair("My sister lives in Rome.", "Where does my sister work?", "possessordef")
  assert.doesNotMatch(off, /given=/u)
  assert.match(on, /given=\$g2\n@q1 semantic-goal.query concept="sister" possessor=user\n@g2 semantic-goal.info concept="live"/u)
})

test("B13: 'Anna' after 'Anna Smith' is the same person", async () => {
  const [off, on] = await pair("Anna Smith wrote a book.", "Anna lives in Paris.", "namesubset")
  assert.match(off, /agent="Anna"/u)
  assert.match(on, /agent=\$q1 location="Paris"\n@q1 semantic-goal.query name="Anna" name="Smith"/u)
})

test("B14: grammar outcomes per goal; case 30 as a program check", () => {
  const input = "Do not add sugar. Add salt."
  const pooled = ['@g1 semantic-goal.task concept="add" agent=assistant theme="sugar"', '@g2 semantic-goal.task concept="add" agent=assistant theme="salt" polarity=negative']
  const codes = goals => validateGoals({input, goals}).findings.map(f => f.code)
  assert.ok(codes(pooled).includes("grammar-word-unaccounted-in-goal"))
  const right = ['@g1 semantic-goal.task concept="add" polarity=negative agent=assistant theme="sugar"', '@g2 semantic-goal.task concept="add" agent=assistant theme="salt"']
  assert.ok(!codes(right).some(c => c.startsWith("grammar")))
  const standIn = '@g1 semantic-goal.expressive concept="thanks" topic=$q1\n@q1 semantic-goal.query concept="reply" possessor=assistant'
  assert.ok(validateGoals({context: "Recommend a book.\n\nresponse: Try SPQR.", input: "Thanks!", goals: [standIn]}).findings.some(f => f.code === "shown-reply-stand-in"))
  assert.ok(!validateGoals({context: "Recommend a book.", input: "Thanks!", goals: [standIn]}).findings.some(f => f.code === "shown-reply-stand-in"))
})

test("B16: a dotted word is one word; i.e. becomes nothing", async () => {
  const [off, on] = await pair("", "I made a sketch in p5.js yesterday.", "dotted")
  assert.match(off, /concept="p5.j" quantity=several/u)
  // the role after "in" is the linking-role scorer's choice (location or manner); the word stays whole
  assert.match(on, /(?:location|manner)="p5.js"/u)
  const [off2, on2] = await pair("", "Write plain words, i.e. no jargon.", "dotted")
  assert.match(off2, /property="e"/u)
  assert.doesNotMatch(on2, /"e"|"i"/u)
})
