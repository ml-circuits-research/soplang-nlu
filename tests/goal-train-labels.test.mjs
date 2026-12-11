// Training data of the goal scorers, evaluation audit D1/D2 (2026-12-11): partial labels mask negatives on what they do
// not annotate (gold-metrics.mjs labelScore, used by goalscore-data.mjs), and the exports take goals through the
// per-goal filter (lib/train-filter.mjs usableGoals).
import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {labelScore} from "./benchmark/semantic-goal/gold-metrics.mjs"

const send = '@g1 semantic-goal.task concept="send" agent=assistant theme=$q1\n@q1 semantic-goal.query concept="report"'
const thanks = '@g1 semantic-goal.expressive concept="thank" agent=user recipient=assistant'
const report = '@g1 semantic-goal.query concept="report"'
const row = annotation => ({context: "", input: "Thanks! Send the report.", goals: [{main: send, variants: []}], ...(annotation ? {annotation} : {})})

test("on a partial row a goal over unannotated words is no negative; on a full row it is", () => {
  assert.deepEqual(labelScore(row("full"), [send, thanks]), {score: -1, matched: 1, spurious: 1, masked: 0, missing: 0})
  assert.deepEqual(labelScore(row("partial"), [send, thanks]), {score: 0, matched: 1, spurious: 1, masked: 1, missing: 0})
  assert.equal(labelScore(row(), [send, thanks]).score, 0, "a row with no mark is partial")
  // a wrong split of a labelled goal touches the labelled words: still a negative on a partial row
  assert.equal(labelScore(row("partial"), [send, report]).score, -1)
  // a missing labelled goal counts on both
  assert.equal(labelScore(row("partial"), [thanks]).score, -1)
  // on a full row the score is 2 x matched - predicted - accepted, as before
  const x = labelScore(row("full"), [send, thanks, report])
  assert.equal(x.score, 2 * x.matched - 3 - 1)
})

test("the goalscore and dev exports take goals through usableGoals and mark the annotation", () => {
  for (const f of ["../strategies/goal-rules/goalscore-rows.mjs", "./benchmark/semantic-goal/goal-seg-dev.mjs"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8")
    assert.match(src, /usableGoals\(r\)/u, f)
    assert.match(src, /annotation = use\.judged && use\.all && filtered\(r\) && missing === 0 \? 'full' : 'partial'/u, f)
  }
})
