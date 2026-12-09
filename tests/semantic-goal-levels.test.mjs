// Three levels of a judged goal (tests/benchmark/semantic-goal/levels.mjs; owner direction 2026-12-09).
import test from "node:test"
import assert from "node:assert/strict"
import {existsSync, readdirSync, readFileSync} from "node:fs"
import {join} from "node:path"
import {levelCounts, levelOf} from "./benchmark/semantic-goal/levels.mjs"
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

// The 2026-12-08 baseline store (1,024 judged goals). The coordinator's offline count: perfect 33.6%, normal 53.0%,
// flexible 87.0%; this implementation gives normal 53.1% (544 goals, one more: words of 3 letters or more are looked
// up in the circuit's text).
const STORE = join(WORKSPACE, "local-data", "soplang-nlu-judge-baseline-2026-12-08", "verdicts-store")
test("the 2026-12-08 baseline at three levels", {skip: !existsSync(STORE) && "baseline store not on this machine"}, () => {
  const records = readdirSync(STORE).flatMap(f => readFileSync(join(STORE, f), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)))
    .flatMap(r => r.judgments.filter(j => j.kind === "goal"))
  const c = levelCounts(records)
  assert.equal(c.goals, 1024)
  assert.equal(c.perfectPct, 33.6)
  assert.ok(Math.abs(c.normalPct - 53.0) <= 0.2, `normal ${c.normalPct}`)
  assert.equal(c.flexiblePct, 87.0)
})
