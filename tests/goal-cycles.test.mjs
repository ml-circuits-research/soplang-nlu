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
