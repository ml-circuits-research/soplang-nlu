// Goal segmentation (strategies/goal-rules, switches segfragment, segreaction, segcrash, segmaterial, segoptions;
// docs/results/2026-12-09-goal-segmentation): how many goals a turn holds.
import test from "node:test"
import assert from "node:assert/strict"

process.env.SOP_GOAL_NOUNKIND = "off"
const {goalsOf} = await import("../lib/goal-session.mjs")
const {goalRules, piecesOf} = await import("../strategies/goal-rules/index.mjs")

const withSwitch = async (value, fn) => {
  const old = process.env.SOP_GOAL_GOALSEG
  process.env.SOP_GOAL_GOALSEG = value
  try { return await fn() } finally { if (old === undefined) delete process.env.SOP_GOAL_GOALSEG; else process.env.SOP_GOAL_GOALSEG = old }
}
const cut = text => piecesOf(text).map(p => (p.attachment ? "ATT " : "") + p.text)

test("a colon with no space after it introduces material", () => withSwitch("on", () => {
  const text = "Rewrite in more professional english:Dear colleagues,\n\nFaculty are asked to innovate. The faculty are requested to be engaged.\nProjects must show the effort of students.\nThe subject will be discussed tomorrow."
  const pieces = cut(text)
  assert.equal(pieces[0], "Rewrite in more professional english")
  assert.ok(pieces[1].startsWith("ATT Dear colleagues"))
}))

test("a colon inside a word pair or a link is no cut", () => withSwitch("on", () => {
  assert.ok(cut("Can you open http://example.com at 10:30 for me?").every(p => !p.startsWith("ATT")))
}))

test("a template pasted with its indentation keeps its instructions", () => withSwitch("on", () => {
  const pad = " ".repeat(28)
  const text = `\n${pad}Please follow these guidelines:\n${pad}\n${pad}Do not use the word "description".\n${pad}Write each prompt in one line.\n${pad}Do not place a comma between [ar] and [v].`
  const pieces = cut(text)
  assert.ok(pieces.some(p => p.startsWith('Do not use the word "description".')), pieces.join(" | "))
  assert.ok(pieces.every(p => !p.startsWith("ATT")), pieces.join(" | "))
}))

test("code found line by line is one attachment, the question before it stays", () => withSwitch("on", () => {
  const text = "is it possible to make this faster?\nimport os\nimport shutil\nfrom PIL import ImageOps\n\n# Set the size\nsize = (1080, 1920)\n\nfor f in os.listdir(path):\n    name = f.rsplit('.', 1)[0]"
  const pieces = cut(text)
  assert.equal(pieces[0], "is it possible to make this faster?")
  assert.equal(pieces.filter(p => p.startsWith("ATT")).length, 1, pieces.join(" | "))
}))

test("answer options labelled with letters after a colon are one attachment", () => withSwitch("on", () => {
  const pieces = cut("A car is to a traffic light what the sun is to:\n\nA. a solar eclipse.\nB. a solar panel.\nC. a star.\n\nWhat is the best answer?")
  assert.ok(pieces.some(p => p.startsWith("ATT A. a solar eclipse.")), pieces.join(" | "))
  assert.ok(pieces.includes("What is the best answer?"))
}))

test("a long text before a short closing instruction is material", () => withSwitch("on", () => {
  const story = "The old man walked to the river every morning. He carried a small basket and a long wooden stick. " +
    "The children of the village watched him from the bridge and laughed at his slow steps. Nobody knew what he looked for in the water, " +
    "and he never told anyone. One day he came back with a golden fish in his basket and the whole village gathered around him."
  const pieces = cut(story + "\nCorrect the grammar")
  assert.ok(pieces[0].startsWith("ATT The old man"))
  assert.equal(pieces.at(-1), "Correct the grammar")
}))

test("with the switch off the old cuts stay", () => withSwitch("off", () => {
  const pieces = cut("Rewrite in more professional english:Dear colleagues,\n\nFaculty are asked to innovate. The faculty are requested to be engaged.")
  assert.ok(pieces.every(p => !p.startsWith("ATT")))
}))

// Syntax circuits as brainVSS read them (goal-segmentation dev set, training rows)
const SOP = {
  "What if Sam made his own CLU?": `@x0 syntax.nominal head="What"
@x1 syntax.relation marker="if" from=$x5 to=$x3
@x2 syntax.nominal head="Sam"
@x3 syntax.clause form=declarative verb="made" subject=$x2 complement=$x4
@x4 syntax.nominal dependent="his" dependent="own" head="CLU"
@x5 syntax.clause form=fragment complement=$x0`,
  "Nice!": `@x0 syntax.clause form=fragment modifier="Nice"`,
  "But can you make it shorter?": `@x0 syntax.clause form=interrogative discourse="But" auxiliary="can" verb="make" modifier="shorter" subject=$x1 complement=$x2
@x1 syntax.nominal head="you"
@x2 syntax.nominal head="it"`,
  "Thank you, can you provide more information?": `@x1 syntax.clause form=fragment discourse="Thank" discourse="you"
@x2 syntax.clause form=interrogative auxiliary="can" verb="provide" subject=$x3 complement=$x4
@x3 syntax.nominal head="you"
@x4 syntax.nominal dependent="more" head="information"
@x0 syntax.relation from=$x2 to=$x1`
}
const reader = {propose: async text => SOP[text] ? {candidates: [{sop: SOP[text]}]} : {candidates: [], error: "not read"}}
const goals = async input => (await goalsOf({context: "", input, strategy: goalRules, reader})).goals.map(g => g.sop.split("\n")[0])

test("a fragment that holds a clause is that clause's goal", async () => {
  assert.deepEqual(await withSwitch("off", () => goals("What if Sam made his own CLU?")), [])
  const on = await withSwitch("on", () => goals("What if Sam made his own CLU?"))
  assert.equal(on.length, 1)
  assert.match(on[0], /semantic-goal\.query concept="make" .*mood=hypothetical/u)
})

test("a one-word reaction is an expressive goal", async () => {
  assert.equal((await withSwitch("off", () => goals("Nice! But can you make it shorter?"))).length, 1)
  const on = await withSwitch("on", () => goals("Nice! But can you make it shorter?"))
  assert.match(on[0], /semantic-goal\.expressive concept="nice"/u)
  assert.equal(on.length, 2)
})

test("thanks tied to the request after it is a goal of its own", async () => {
  const off = await withSwitch("off", () => goals("Thank you, can you provide more information?"))
  const on = await withSwitch("on", () => goals("Thank you, can you provide more information?"))
  assert.equal(off.length, 1)
  assert.equal(on.length, 2)
  assert.match(on[0], /semantic-goal\.expressive concept="thanks?"/u)
})

// Step 2 (switches segcoord, segfacts, group goalseg2): several goals inside one sentence.
const withSeg2 = async (value, fn) => {
  const old = process.env.SOP_GOAL_GOALSEG2
  process.env.SOP_GOAL_GOALSEG2 = value
  try { return await fn() } finally { if (old === undefined) delete process.env.SOP_GOAL_GOALSEG2; else process.env.SOP_GOAL_GOALSEG2 = old }
}
Object.assign(SOP, {
  "Will you explain to me what it is, and how that offers better performance?": `@x0 syntax.clause form=interrogative auxiliary="Will" verb="explain" subject=$x1
@x1 syntax.nominal head="you"
@x2 syntax.relation marker="to" from=$x0 to=$x3
@x3 syntax.nominal head="me"
@x4 syntax.nominal head="what"
@x5 syntax.nominal head="it"
@x7 syntax.clause form=declarative verb="is" subject=$x5 complement=$x4
@x8 syntax.coordination conjunction="and" conjunct=$x7 conjunct=$x9
@x9 syntax.clause form=declarative modifier="how" verb="offers" subject=$x10 complement=$x11
@x10 syntax.nominal head="that"
@x11 syntax.nominal dependent="better" head="performance"
@x6 syntax.relation from=$x0 to=$x8`,
  "Mila makes $10 an hour while Agnes makes $15 an hour.": `@x0 syntax.nominal head="Mila"
@x1 syntax.clause form=declarative verb="makes" subject=$x0 complement=$x2 complement=$x3
@x2 syntax.nominal dependent="$" head="10"
@x3 syntax.nominal dependent="an" head="hour"
@x4 syntax.relation marker="while" from=$x1 to=$x6
@x5 syntax.nominal head="Agnes"
@x6 syntax.clause form=declarative verb="makes" subject=$x5 complement=$x7 complement=$x8
@x7 syntax.nominal dependent="$" head="15"
@x8 syntax.nominal dependent="an" head="hour"`
})

test("asked things joined under one request verb are one goal each", async () => {
  const text = "Will you explain to me what it is, and how that offers better performance?"
  assert.equal((await withSeg2("off", () => goals(text))).length, 1)
  const on = await withSeg2("on", () => goals(text))
  assert.equal(on.length, 2)
  assert.ok(on.every(g => /concept="explain"/u.test(g)), on.join(" | "))
})

test("two facts joined by while are two statements", async () => {
  const text = "Mila makes $10 an hour while Agnes makes $15 an hour."
  assert.equal((await withSeg2("off", () => goals(text))).length, 1)
  const on = await withSeg2("on", () => goals(text))
  assert.equal(on.length, 2)
  assert.match(on[1], /concept="make" .*agent="Agnes"/u)
})

// Head words (switches headthanks, headwrap, headphrasal, group heads): the concept of the goal wire.
const withHeads = async (value, fn) => {
  const old = process.env.SOP_GOAL_HEADS
  process.env.SOP_GOAL_HEADS = value
  try { return await fn() } finally { if (old === undefined) delete process.env.SOP_GOAL_HEADS; else process.env.SOP_GOAL_HEADS = old }
}
Object.assign(SOP, {
  "Thank you.": `@x0 syntax.clause form=fragment discourse="Thank" discourse="you"`,
  "Can you come up with a title?": `@x0 syntax.clause form=interrogative auxiliary="Can" verb="come" modifier="up" subject=$x1
@x1 syntax.nominal head="you"
@x2 syntax.relation marker="with" from=$x0 to=$x3
@x3 syntax.nominal dependent="a" head="title"`,
  "I need to buy a new one.": `@x0 syntax.nominal head="I"
@x1 syntax.clause form=declarative verb="need" subject=$x0
@x2 syntax.relation marker="to" from=$x1 to=$x3
@x3 syntax.clause form=nonfinite verb="buy" complement=$x4
@x4 syntax.nominal dependent="a" dependent="new" head="one"`
})

test("thank you is the expression thanks", async () => {
  assert.match((await withHeads("off", () => goals("Thank you.")))[0], /concept="thank" agent=user/u)
  assert.match((await withHeads("on", () => goals("Thank you.")))[0], /semantic-goal\.expressive concept="thanks" agent=user/u)
})

test("a linking word right after the particle joins the phrasal verb", async () => {
  assert.match((await withHeads("off", () => goals("Can you come up with a title?")))[0], /concept="come-up"/u)
  assert.match((await withHeads("on", () => goals("Can you come up with a title?")))[0], /concept="come-up-with" .*theme=/u)
})

test("need to frames the clause inside", async () => {
  assert.match((await withHeads("off", () => goals("I need to buy a new one.")))[0], /concept="need"/u)
  assert.match((await withHeads("on", () => goals("I need to buy a new one.")))[0], /concept="buy" .*modality=necessity|concept="buy"/u)
})
