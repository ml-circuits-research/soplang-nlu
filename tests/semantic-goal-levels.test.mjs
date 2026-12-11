// Three levels of a judged goal (tests/benchmark/semantic-goal/levels.mjs; owner direction 2026-12-09).
import test from "node:test"
import assert from "node:assert/strict"
import {existsSync, readdirSync, readFileSync} from "node:fs"
import {join} from "node:path"
import {executableOf, levelCounts, levelOf, turnMeasures, wordsInCircuit} from "./benchmark/semantic-goal/levels.mjs"
import {clauseCoverage, validateGoals} from "../lib/semantic-goal.mjs"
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

// Levels v2 (owner, 2026-12-11): a wrong type on an inner wire costs normal and keeps flexible
test("a wrong inner-wire type keeps flexible in levels v2, falls below in v1; a wrong @g1 type stays below", () => {
  const sop = '@g1 semantic-goal.constraint concept="use" agent=assistant theme=$t1\n@t1 semantic-goal.query concept="tone" property="formal"'
  const inner = {verdict: "rejected", sop, wires: [wire("g1"), wire("t1", "type")]}
  assert.deepEqual(levelOf(inner), {level: "flexible", reason: "wire: type (inner wire)"})
  assert.equal(levelOf(inner, {version: 1}).level, "below")
  assert.equal(levelOf({verdict: "rejected", sop, wires: [wire("g1", "type"), wire("t1")]}).level, "below")
  assert.equal(levelOf({verdict: "rejected", sop, goal_cause: "type", wires: [wire("g1"), wire("t1", "type")]}).level, "below")
  assert.equal(levelOf({verdict: "rejected", sop, goal_cause: "none", wires: [wire("g1"), wire("t1", "type")]}).level, "below")
  assert.equal(levelOf({verdict: "rejected", sop, wires: [{ok: false, cause: "type"}]}).level, "below")
  assert.equal(executableOf(inner).executable, false)
  assert.equal(levelCounts([inner]).levelsVersion, 2)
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
  const c = levelCounts(records, {version: 1})
  assert.equal(c.goals, 1024)
  assert.equal(c.perfectPct, 33.6)
  assert.ok(Math.abs(c.normalPct - 53.0) <= 0.2, `normal ${c.normalPct}`)
  assert.equal(c.flexiblePct, 86.9)
  assert.equal(c.unknown, 1)
  // levels v2 (2026-12-11): goals whose only wrong type is on an inner wire rise from below to flexible; normal and
  // perfect do not move
  const v2 = levelCounts(records)
  assert.equal(v2.normal, c.normal); assert.equal(v2.perfect, c.perfect); assert.ok(v2.flexible > c.flexible)
})

// Evaluation audit M2/M3 (2026-12-11)
test("leaving a rejected goal out raises the levels but not the whole-turn measures", () => {
  const input = "Send the report to Alice and call the doctor."
  const a = '@g1 semantic-goal.task concept="send" agent=assistant theme=$q1 destination="Alice"\n@q1 semantic-goal.query concept="report"'
  const b = '@g1 semantic-goal.task concept="call" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="doctor"'
  const accepted = {verdict: "accepted", sop: a, wires: []}, rejected = {verdict: "rejected", sop: b, wires: [wire("q1", "reference")]}
  assert.equal(levelCounts([accepted, rejected]).normalPct, 50)
  assert.equal(levelCounts([accepted]).normalPct, 100)
  const both = validateGoals({input, goals: [a, b]}).coverage, omitted = validateGoals({input, goals: [a]}).coverage
  assert.equal(both.missing, 0)
  assert.ok(omitted.missing >= 2, JSON.stringify(omitted))
  const T = (levels, coverage) => turnMeasures([{levels, coverage}])
  assert.equal(T(["perfect", "flexible"], both).completeTurns.normal, 0)
  assert.equal(T(["perfect"], omitted).completeTurns.normal, 0, "omission is no complete turn")
  assert.equal(T(["perfect"], omitted).allGoalsAt.normal, 1, "what the levels alone say")
  assert.ok(T(["perfect"], omitted).wholeMessage.recallPct < 100)
  assert.equal(T(["perfect", "perfect"], both).completeTurns.perfect, 1)
  const syntax = ['@x0 syntax.clause form=imperative verb="Send" complement=$x1\n@x1 syntax.nominal dependent="the" head="report"\n@x2 syntax.clause form=imperative verb="call" complement=$x3\n@x3 syntax.nominal dependent="the" head="doctor"']
  assert.deepEqual(clauseCoverage({goals: [a], syntax}), {clauses: 2, covered: 1, uncovered: ["call"]})
})
test("executable: accepted, or wrong only in grammar words; a role swap is normal but not executable", () => {
  const sop = '@g1 semantic-goal.task concept="send" agent=assistant theme="report" recipient="Alice"'
  assert.equal(executableOf({verdict: "accepted", sop, wires: []}).executable, true)
  assert.equal(executableOf({verdict: "rejected", sop, wires: [wire("g1", "grammar")]}).executable, true)
  const swapped = {verdict: "rejected", sop, wires: [wire("g1", "role")]}
  assert.equal(levelOf(swapped).level, "normal")
  assert.equal(executableOf(swapped).executable, false)
  assert.equal(executableOf({verdict: "rejected", sop, wires: [wire("g1", "link")]}).executable, false)
  assert.equal(executableOf({verdict: "incomplete", sop, wires: []}).executable, false)
  assert.equal(levelCounts([swapped]).executable, 0)
})
