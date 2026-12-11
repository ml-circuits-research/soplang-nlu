// Three levels of a judged goal (tests/benchmark/semantic-goal/levels.mjs; owner direction 2026-12-09).
import test from "node:test"
import assert from "node:assert/strict"
import {existsSync, readdirSync, readFileSync} from "node:fs"
import {join} from "node:path"
import {levelCounts, levelOf, wordsInCircuit} from "./benchmark/semantic-goal/levels.mjs"
import {WORKSPACE} from "../lib/local-paths.mjs"

const wire = (id, cause = null, words = null) => ({id, ok: !cause, cause, words, why: null})
test("perfect, normal, flexible and below", () => {
  const sop = '@g1 semantic-goal.query concept="clock" property="grandfather"'
  assert.equal(levelOf({verdict: "accepted", sop, wires: [wire("g1")]}).level, "perfect")
  assert.equal(levelOf({verdict: "rejected", sop, wires: [wire("g1", "role")]}).level, "normal")
  assert.equal(levelOf({verdict: "rejected", sop, wires: [wire("g1", "missing", "the grandfather clock")]}).level, "normal")
  assert.equal(levelOf({verdict: "rejected", sop, wires: [wire("g1", "missing", "Norway")]}).level, "flexible")
  assert.equal(levelOf({verdict: "rejected", sop, wires: [wire("g1", "reference")]}).level, "flexible")
  assert.equal(levelOf({verdict: "rejected", sop, goal_cause: "merged", wires: [wire("g1")]}).level, "flexible")
  assert.equal(levelOf({verdict: "rejected", sop, wires: [wire("g1", "type")]}).level, "below")
  assert.equal(levelOf({verdict: "rejected", sop, goal_cause: "none", wires: [wire("g1")]}).level, "below")
})

// Evaluation audit M5 (2026-12-11)
test("an incomplete judgment is unknown, never normal, and counts at no level", () => {
  assert.equal(levelOf({verdict: "incomplete", wires: []}).level, "unknown")
  assert.equal(levelOf({verdict: null, wires: []}).level, "unknown")
  const c = levelCounts([{verdict: "accepted", wires: []}, {verdict: "incomplete", wires: [wire("g1"), {id: "q1", ok: null}]}])
  assert.equal(c.goals, 2); assert.equal(c.unknown, 1); assert.equal(c.normal, 1); assert.equal(c.flexible, 1)
})
test("missing words are looked for as words, not substrings; a meaning word by the value it leaves", () => {
  assert.equal(wordsInCircuit("not", '@g1 semantic-goal.task concept="notice"'), false)
  assert.equal(wordsInCircuit("not", '@g1 semantic-goal.task concept="send" polarity=negative'), true)
  assert.equal(wordsInCircuit("clock", '@g1 semantic-goal.query concept="clockwork"'), false)
  assert.equal(wordsInCircuit("the grandfather clock", '@g1 semantic-goal.query concept="clock" property="grandfather"'), true)
  assert.equal(wordsInCircuit("theme", '@g1 semantic-goal.task concept="send" theme="report"'), false, "keys are no words of the circuit")
  // the lost negation of "not to Alice" is not forgiven because "Alice" is there
  const sop = '@g1 semantic-goal.task concept="send" agent=assistant theme=$q1 destination="Alice"\n@q1 semantic-goal.query concept="report"'
  assert.equal(levelOf({verdict: "rejected", sop, wires: [wire("g1", "missing", "not to Alice")]}).level, "flexible")
})

// The 2026-12-08 baseline store (1,024 judged goals). The coordinator's offline count: perfect 33.6%, normal 53.0%,
// flexible 87.0%; this implementation gave normal 53.1% (544 goals, one more: words of 3 letters or more are looked
// up in the circuit's text). Since the audit fixes of 2026-12-11 the one incomplete judgment is unknown (flexible 87.0
// -> 86.9); words are looked up as words (7 missing wires no longer forgiven, 12 more forgiven: normal stays 544).
const STORE = join(WORKSPACE, "local-data", "soplang-nlu-judge-baseline-2026-12-08", "verdicts-store")
test("the 2026-12-08 baseline at three levels", {skip: !existsSync(STORE) && "baseline store not on this machine"}, () => {
  const records = readdirSync(STORE).flatMap(f => readFileSync(join(STORE, f), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)))
    .flatMap(r => r.judgments.filter(j => j.kind === "goal"))
  const c = levelCounts(records)
  assert.equal(c.goals, 1024)
  assert.equal(c.perfectPct, 33.6)
  assert.ok(Math.abs(c.normalPct - 53.0) <= 0.2, `normal ${c.normalPct}`)
  assert.equal(c.flexiblePct, 86.9)
  assert.equal(c.unknown, 1)
})
