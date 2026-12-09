// Goal types (strategies/goal-rules, group switch types: typeasks, typething, typewish, typeabsolute, typebe,
// typerulemain, typefiller, typemarker, typewishrule, typerole; docs/results/2026-12-09-goal-types): the goals below
// the flexible level, a wrong type or a piece that is no goal. Syntax circuits as brainVSS read these made-up texts.
import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"

process.env.SOP_GOAL_NOUNKIND = "off"
const {goalsOf} = await import("../lib/goal-session.mjs")
const {goalRules, piecesOf} = await import("../strategies/goal-rules/index.mjs")

const withTypes = async (value, fn) => {
  const old = process.env.SOP_GOAL_TYPES
  process.env.SOP_GOAL_TYPES = value
  try { return await fn() } finally { if (old === undefined) delete process.env.SOP_GOAL_TYPES; else process.env.SOP_GOAL_TYPES = old }
}
const SOP = JSON.parse(readFileSync(new URL("./fixtures/goal-types-syntax.json", import.meta.url), "utf8"))
const reader = {propose: async text => SOP[text] ? {candidates: [{sop: SOP[text]}]} : {candidates: [], error: "not read"}}
const goals = async input => (await goalsOf({context: "", input, strategy: goalRules, reader})).goals.map(g => g.sop.split("\n")[0])
const both = async input => [await withTypes("off", () => goals(input)), await withTypes("on", () => goals(input))]

test("typeasks: a piece that opens with a question word asks without a question mark", async () => {
  const [off, on] = await both("how to bake bread at home")
  assert.match(off[0], /semantic-goal\.info concept="bake"/u)
  assert.match(on[0], /semantic-goal\.query concept="bake"/u)
})

test("typething: a thing that is the whole request asks for it", async () => {
  const [off, on] = await both("Python script for sorting a list")
  assert.match(off[0], /semantic-goal\.info concept="script"/u)
  assert.match(on[0], /semantic-goal\.query concept="script"/u)
})

test("typewish: would like is a wish like want", async () => {
  const [off, on] = await both("I would like to learn French.")
  assert.match(off[0], /semantic-goal\.task concept="like"/u)
  assert.match(on[0], /semantic-goal\.desire/u)
  const [, request] = await both("I'd like you to summarize this article for me.")
  assert.match(request[0], /semantic-goal\.task concept="summarize" agent=assistant/u)
})

test("typeabsolute: a nonfinite clause with its own subject states", async () => {
  const [off, on] = await both("Rate the cars from 1 to 5. 1 being the worst and 5 being the best.")
  assert.equal(off.filter(g => /semantic-goal\.task/u.test(g)).length, 3)
  assert.equal(on.filter(g => /semantic-goal\.task/u.test(g)).length, 1)
  assert.equal(on.filter(g => /semantic-goal\.info/u.test(g)).length, 2)
})

test("typebe: be with a describing word beside another request is a constraint", async () => {
  const [off, on] = await both("Explain photosynthesis. Be concise and friendly.")
  assert.match(off[1], /semantic-goal\.task concept="concise"/u)
  assert.match(on[1], /semantic-goal\.constraint concept="concise"/u)
  assert.match(on[0], /semantic-goal\.task concept="explain"/u)
})

test("typefiller: a hesitation sound is no goal", async () => {
  const [, on] = await both("Hmm. Can you tell me a joke?")
  assert.equal(on.length, 1)
  assert.match(on[0], /concept="tell"/u)
})

test("typemarker: a marker line in capitals is a heading of its own and no goal", async () => {
  const text = "—BEGIN STORY—\nThe dog ran to the park and found a ball.\n—END STORY—\nSummarize the story above."
  const pieces = await withTypes("on", () => piecesOf(text))
  assert.deepEqual(pieces.filter(p => p.marker).map(p => p.text), ["—BEGIN STORY—", "—END STORY—"])
  const inline = await withTypes("on", () => piecesOf("—BEGIN RESPONSE— I am a worker. —END RESPONSE— —BEGIN QUESTION— What is your job?"))
  assert.deepEqual(inline.map(p => p.text), ["—BEGIN RESPONSE—", "I am a worker.", "—END RESPONSE—", "—BEGIN QUESTION—", "What is your job?"])
  assert.equal((await withTypes("off", () => piecesOf(text))).length, 1)
})

test("typewishrule: a wish about the result is a constraint", async () => {
  const [off, on] = await both("Write a short poem about autumn. I want it to have a sad tone.")
  assert.match(off[1], /semantic-goal\.task concept="have"/u)
  assert.match(on[1], /semantic-goal\.constraint concept="have"/u)
})

test("typerole: a role given to the one addressed beside a request is a constraint", async () => {
  const [off, on] = await both("Imagine you are a pirate captain. Describe your ship.")
  assert.match(off[0], /semantic-goal\.task concept="imagine"/u)
  assert.match(on[0], /semantic-goal\.constraint concept="imagine"/u)
})
