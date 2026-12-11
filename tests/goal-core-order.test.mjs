// M1 of the evaluation audit (2026-12-11): the canonical form keeps the order of ordered operands (lib/semantic-goal.mjs
// ORDERED_OPERANDS, CORE_VERSION 2), and a stored verdict of another order or of an old core is not reused.
import test from "node:test"
import assert from "node:assert/strict"
import {CORE_VERSION, ORDERED_OPERANDS, goalCore, ownCore} from "../lib/semantic-goal.mjs"
import {coreOfRecord, finalGoals} from "./benchmark/semantic-goal/judged-store.mjs"

const A = '@g1 semantic-goal.query concept="subtract" theme=12 theme=37'
const B = '@g1 semantic-goal.query concept="subtract" theme=37 theme=12'

test("the operands of subtract and divide keep their order; add and multiply stay sets", () => {
  assert.equal(CORE_VERSION, 2)
  assert.deepEqual(Object.keys(ORDERED_OPERANDS).sort(), ["divide", "subtract"])
  assert.notEqual(goalCore(A), goalCore(B))
  assert.equal(goalCore(A), '@w1 semantic-goal.query concept="subtract" theme#1=12 theme#2=37')
  assert.notEqual(goalCore(A.replace("subtract", "divide")), goalCore(B.replace("subtract", "divide")))
  assert.equal(goalCore(A.replace("subtract", "add")), goalCore(B.replace("subtract", "add")))
  assert.equal(goalCore(A.replace("subtract", "multiply")), goalCore(B.replace("subtract", "multiply")))
  // nested operations: the order of the operations and of their operands both count
  const nested = (x, y) => `@g1 semantic-goal.query concept="subtract" theme=$i1 theme=${y}\n@i1 semantic-goal.info concept="divide" theme=${x} theme=3`
  assert.notEqual(goalCore(nested(9, 5)), goalCore(nested(5, 9)))
  assert.equal(ownCore(A), goalCore(A))
})

test("cores of circuits without ordered operands are those of version 1", () => {
  // the words of a name keep their order (as before); other repeated values are sorted (as before)
  assert.equal(goalCore('@g1 semantic-goal.query concept="book" name="William" name="Shakespeare"'), '@w1 semantic-goal.query concept="book" name="William" name="Shakespeare"')
  assert.equal(goalCore('@g1 semantic-goal.query concept="fruit" property="sweet" property="red"'), goalCore('@g1 semantic-goal.query concept="fruit" property="red" property="sweet"'))
  assert.ok(!goalCore('@g1 semantic-goal.query concept="subtract" theme=12').includes("#"), "one operand needs no position")
})

test("a verdict of one order is not the verdict of the other; an old core is computed again", () => {
  // the audit's probe: a record carrying a core of version 1 (sorted operands, no core_version)
  const v1Core = '@w1 semantic-goal.query concept="subtract" theme=12 theme=37'
  const record = {kind: "goal", context: "", input: "Subtract 37 from 12.", sop: B, core: v1Core, verdict: "accepted", rules: "r", judge: "A", date: "2026-12-11", wires: []}
  assert.equal(coreOfRecord(record), goalCore(B))
  const m = finalGoals("r", [record])
  assert.equal(m.get(JSON.stringify(["", record.input, goalCore(A)])), undefined)
  assert.equal(m.get(JSON.stringify(["", record.input, goalCore(B)])).final.verdict, "accepted")
  // a core of the current version is used as given
  assert.equal(coreOfRecord({sop: B, core: "X", core_version: CORE_VERSION}), "X")
})
