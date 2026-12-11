// The user's own content and material (switch ownlists, form.md settled case 39, docs/results/2026-12-11-own-lists):
// the user's own instructions, rules and lists are read item by item; material to be processed stays one attachment.
// The examples are written for this test (no gold or evaluation text).
import test from "node:test"
import assert from "node:assert/strict"

const {piecesOf} = await import("../strategies/goal-rules/pieces.mjs")

const withOwn = (value, fn) => {
  const old = process.env.SOP_GOAL_OWNLISTS
  process.env.SOP_GOAL_OWNLISTS = value
  try { return fn() } finally { if (old === undefined) delete process.env.SOP_GOAL_OWNLISTS; else process.env.SOP_GOAL_OWNLISTS = old }
}
const cut = text => piecesOf(text).map(p => (p.attachment ? "ATT " : "") + p.text)

test("an instruction list after a colon is read item by item, markers dropped", () => withOwn("on", () => {
  const text = "Thanks! Please change the plan as follows:\n- Add a second day in Rome\n- Move the museum visit to the morning\n- Keep the budget under 500 euros"
  assert.deepEqual(cut(text).slice(-3), ["Add a second day in Rome", "Move the museum visit to the morning", "Keep the budget under 500 euros"])
  assert.ok(withOwn("off", () => cut(text)).some(p => p.startsWith("ATT ")))
}))

test("inline numbered rules inside brackets; the words after the bracket stay the message", () => withOwn("on", () => {
  const pieces = cut("[ Rules: 1. Be polite 2. Don't use emojis 3. Answer in English 4. The user's name is Dan ] Hello there")
  for (const item of ["Be polite", "Don't use emojis", "Answer in English", "The user's name is Dan", "Hello there"]) assert.ok(pieces.includes(item), item)
  assert.ok(!pieces.some(p => p.startsWith("ATT ")))
}))

test("rules after a role given to the assistant are read, also when said as statements", () => withOwn("on", () => {
  const pieces = cut("You are a strict grader. Answer with one word: \"pass\" or \"fail\".\n\n\"pass\" means the essay meets the bar.\n\nRules:\n- The essay must cite two sources.\n- Spelling errors do not count.\n- A missing title is a fail.")
  assert.ok(pieces.includes("The essay must cite two sources."))
  assert.ok(pieces.includes("A missing title is a fail."))
}))

test("material to be processed stays whole", () => withOwn("on", () => {
  for (const text of [
    "Improve the following text:\nThe meeting was long. Nobody listened. We left early and went home.",
    "Translate this into French: Open the door. Close the window. Always be kind.",
    "Check the grammar of this list:\n- He go to school\n- She have a cat",
    "I am getting this error when I run the build:\nfatal: not a repository\nerror: cannot open the file",
    "Write a short summary of the following. Keep the key points: Use the stairs. Do not run. Always hold the rail.",
    "make this concise: I did the training. I learned to listen. My goal is to help people.",
  ]) assert.ok(cut(text).some(p => p.startsWith("ATT ")), text)
}))

test("a list of noun phrases stays one attachment, the theme of the request", () => withOwn("on", () => {
  assert.deepEqual(cut("I need to buy these: 1. Apples 2. Pears 3. Milk").filter(p => p.startsWith("ATT ")).length, 1)
  const pieces = cut("Make a soup with the following ingredients: carrots, onions, red lentils. Please add the cooking time.")
  assert.ok(pieces.includes("ATT carrots, onions, red lentils."))
  assert.ok(pieces.includes("Please add the cooking time."))
}))

test("a script, a quotation and a story in the past are material", () => withOwn("on", () => {
  for (const text of [
    "Continue the scene: Okay, let's go.\n\nAnna: Where are we?\n\nBen: Nowhere yet.\n\nAnna: Then drive.",
    "Write a reply to my friend that says: “Hello! Long time no see. Please call me when you can. I miss you.”",
    "Here is my story: The king was old. He had three sons. Always the youngest was kind. Never did he lie.",
  ]) assert.ok(cut(text).some(p => p.startsWith("ATT ")), text)
}))

test("switch off: the list stays one attachment", () => withOwn("off", () => {
  assert.ok(cut("Do the following:\n1. Read the file\n2. Count the lines\n3. Print the result").some(p => p.startsWith("ATT ")))
}))
