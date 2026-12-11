// Cycles in goal circuits (2026-12-09 bug, docs/semantic-goal/experiments.md): goalCore must not loop on a link back
// to a wire above (a wish's desire wire "@w1 theme=$g1" given to its request with other given links), and a pronoun
// must not be bound to a thing that holds it ("their" in "the trade laws … to sell their products").
import test from "node:test"
import assert from "node:assert/strict"
import {goalCore} from "../lib/semantic-goal.mjs"
import {reaches} from "../strategies/goal-rules/references.mjs"
import {node, put} from "../strategies/goal-rules/decisions.mjs"

test("goalCore: a link back to a wire above with several values of one key", () => {
  const sop = `@g1 semantic-goal.task concept="product" quantity=several given=$w1 given=$g2
@w1 semantic-goal.desire concept="want" agent=user theme=$g1 purpose=$i1
@i1 semantic-goal.info concept="sell" agent=user theme=$g1 theme=$i2
@i2 semantic-goal.info concept="villager" quantity=several
@g2 semantic-goal.profile concept="own" agent=user theme=$i1`
  assert.equal(typeof goalCore(sop), "string")
})

test("goalCore: a cycle through a possessor", () => {
  const sop = `@g1 semantic-goal.info concept="understand" theme=$q1
@q1 semantic-goal.query concept="law" topic=$q2 topic=$i1
@q2 semantic-goal.query concept="company" property=$i1
@i1 semantic-goal.info concept="sell" theme=$q4 theme=$q2
@q4 semantic-goal.query concept="product" possessor=$q1`
  assert.equal(typeof goalCore(sop), "string")
})

test("reaches: a thing that holds the pronoun, directly or through a binding", () => {
  const ref = node("ref", {word: "their"}), product = node("thing", {concept: "product"}), sell = node("event", {concept: "sell"})
  const law = node("thing", {concept: "law"})
  put(product, "possessor", {node: ref}); put(sell, "theme", {node: product}); put(law, "purpose", {node: sell})
  assert.equal(reaches(law, ref), true)
  const other = node("thing", {concept: "consumer"})
  assert.equal(reaches(other, ref), false)
  const alias = node("ref", {word: "it"}); alias.target = {node: law}
  assert.equal(reaches(alias, ref), true)
})

// 2026-12-11 (switch relgap, settled case 2): the gap of a relative clause points back to the thing that holds the clause.
import {checkForm, checkComplete, ownCore, linkedGoals, parseGoalCircuit, reachable} from "../lib/semantic-goal.mjs"
const RELGAP = `@q1 semantic-goal.query concept="consultancy" property=$q2
@q2 semantic-goal.info concept="support" tense=present aspect=perfect agent=$q1 theme="X"`
const RELGAP_GOAL = `@g1 semantic-goal.query concept="book" property=$i1
@i1 semantic-goal.info concept="write" tense=past agent="Tolkien" theme=$g1`

test("a relative clause whose gap points back to its thing: the checkers and the core do not loop", () => {
  for (const sop of [`@g1 semantic-goal.info concept="ask" agent=user theme=$q1\n${RELGAP}`, RELGAP_GOAL]) {
    assert.deepEqual(checkForm(sop).filter(f => f.code === "goal-referred"), [])
    assert.equal(typeof goalCore(sop), "string")
    assert.equal(typeof ownCore(sop), "string")
    assert.ok(Array.isArray(checkComplete(sop)))
    assert.ok(Array.isArray(linkedGoals(sop)))
    const wires = parseGoalCircuit(sop)
    assert.equal(reachable(wires, wires[0].id).size, wires.length)
  }
})

test("a back link to the goal outside a property clause is still goal-referred", () => {
  assert.ok(checkForm(`@g1 semantic-goal.query concept="book" topic=$i1\n@i1 semantic-goal.info concept="write" theme=$g1`).some(f => f.code === "goal-referred"))
})

test("relgap: the gap of a relative clause is the role of the thing (reader on a stored case)", async () => {
  const {loadCases, readCase} = await import("./benchmark/semantic-goal/external-fails/read-case.mjs")
  const c = loadCases().find(x => x.id === "mintaka-c34aac93"), old = process.env.SOP_GOAL_RELGAP
  try {
    process.env.SOP_GOAL_RELGAP = "on"
    const on = (await readCase(c)).goals.join("\n")
    assert.match(on, /concept="write" tense=past agent=\$q1/)
    assert.deepEqual((await readCase(c)).goals.flatMap(g => checkForm(g)), [])
    process.env.SOP_GOAL_RELGAP = "off"
    assert.doesNotMatch((await readCase(c)).goals.join("\n"), /concept="write" tense=past agent=/)
  } finally { if (old === undefined) delete process.env.SOP_GOAL_RELGAP; else process.env.SOP_GOAL_RELGAP = old }
})
