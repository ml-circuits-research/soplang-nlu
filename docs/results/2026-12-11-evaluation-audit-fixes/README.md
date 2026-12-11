[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Evaluation audit fixes, 2026-12-11

# Evaluation audit fixes (2026-12-11): what the evaluator hid, and the numbers after the fix

This page records the evaluation part of the independent audit of 2026-12-11. The audit's sections 5 and 6 are the
evaluation (M1-M5) and the training data (D1, D2). Its P0 list adds item 5 (API diagnostics) and B10 (context format).
This page says what was fixed, with one example each, and gives the 2026-12-08 / 2026-12-11 paired draw under the old
and the new evaluator. Kind: Reference (measurement record).

**Short answer.**

- The three levels barely move under the corrected evaluator: now flexible 90.3 → 90.2, normal 56.0 → 56.2, perfect
  37.2 → 37.2.
- The new whole-turn measures show that the paired gain is mostly in goals, not in whole turns.
  - Content words held rise from 89.2% to 91.3% (rows 31 better / 17 worse, p 0.06).
  - Turns complete at normal (every goal normal and no content word left out) go from 33.7% to 34.3% only (12 / 10,
    p 0.83). By the levels alone they would go from 36.7% to 40.3%.
- Executable goals (actor, object, recipient, polarity, conditions, alternatives and order exact) go from 35.2% to
  38.4%. That is far below normal (56.2%): normal forgives 183 wrong roles.
- No stored verdict was invalidated for this draw, so nothing was judged again (no pworker job).

## What was fixed

| Item | Fixed | Example |
| --- | --- | --- |
| M1 canonical order | yes (4768a4f) | `subtract theme=12 theme=37` and `theme=37 theme=12` now have different cores: `theme#1=12 theme#2=37`. Order policy `ORDERED_OPERANDS`: subtract and divide are ordered; add and multiply are commutative; `name` is ordered as before; everything else is a set. `CORE_VERSION` 2. A core of another version is computed again (`coreOfRecord`). The audit probe's `wrongOperandVerdict` is now `undefined`. |
| M5 incomplete | yes (c0cfb71) | `levelOf({verdict: 'incomplete'})` is `unknown`, not normal. It is counted in the goals but at no level. |
| M5 substring | yes (c0cfb71) | `wordsInCircuit('not', concept="notice")` is false. Words are matched as whole value words. A grammar word with a meaning counts through the value it leaves ("not" → `polarity=negative`). Articles are skipped. "Send … not to Alice" with only Alice in the circuit stays flexible. |
| M5 judge in cache keys | yes (c0cfb71, a7a8e4d) | `verdictKey` = the goal or reference + the judge (`judge_pool`: endpoint, model, effort; for older records, the engine that answered). A second judge's verdict is stored beside the first. local-wire-judge skips only what the same judge judged. The LLM response cache key (v2) = judge identity + rules name + prompt, so rules v2 and v3 answers never mix. `goalKey` stays the key of the goal, for lookups by goal. |
| M5 overlap cache | yes (c0cfb71) | The cache is keyed by row and prediction. In one process, a perfect and then an empty prediction gave 100 for both; now 100 and 0. |
| M5 matching | yes (c0cfb71) | Maximum-weight bipartite matching (Hungarian): cardinality first, then score, then nearness. A variant can no longer take the only pair of another gold goal (test). On the gold set the matched count is unchanged (526). |
| M2 whole message | yes (ca0e6a8) | `validateGoals(...).coverage` and `clauseCoverage`. `turnMeasures` gives content-word and clause recall, complete turns per level, and `allGoalsAt`. The audit probe: two goals, one rejected, normal 50%; drop the rejected one and normal is 100%, but complete turns are 0 in both cases. |
| M4 denominators, identity | yes (ca0e6a8, faf0c9f) | Gold with two goals and one predicted: frame F1 100 on pairs, act type of all gold 50%. Gold "author Alice" against predicted "author Bob": references 100 by head, reference identity 0. |
| M3 executable | metric yes, proposal written (ca0e6a8, measures.md) | `executableOf`: the goal is accepted, or wrong only in `grammar`. A role swap is normal but not executable. The deterministic execution check (audit X8) is not done. |
| API diagnostics | yes (d47af50) | `session.send` returns `status` (complete, partial, ambiguous, invalid) and `issues` for each goal, and `unresolved` (content no goal holds) and `coverage`. For "Send the report for the boss, fix it and buy milk." with five test goals the statuses are complete, invalid, ambiguous (linking key), ambiguous (pronoun), partial, and "buy" and "milk" are unresolved. |
| B10 context | yes (22c8004) | A context can be a list `[{role, text}]` or its JSON. `contextMessages` is the one boundary for the dataset's text format, which can be ambiguous. The judge now decodes the context as the reader does. Who sends the text format: the dataset's `context` column (benchmarks, judge, gold and training rows). nlu-demo sends roles. |
| D2 filter | yes (e4d3b67) | goalscore-rows and goal-seg-dev take only goals that `usableGoals` allows. |
| D1 partial labels | yes (e4d3b67) | A column `annotation` marks each row `full` or `partial`. `labelScore` masks a spurious goal over unannotated words on partial rows. goalsplit and goaltype stay off, and nothing was retrained. |

## Paired draw: three levels, old and new evaluator

The same draw, readings and verdict stores as the
[2026-12-11 paired page](../2026-12-11-paired-total/README.md): seed 126595970, 300 rows, Devin verdicts under judge
rules `ce7ef15a1c83`, `--no-labels yes`. "Old" is that page (levels.mjs before c0cfb71). "New" is HEAD faf0c9f
(paired.mjs, and `run-official.mjs score` on copies of the two runs).

| Kind | Flexible 12-08 → 12-11, old | new | Normal, old | new | Perfect, old | new |
| --- | --- | --- | --- | --- | --- | --- |
| All | 87.0 → 90.3 | 86.9 → 90.2 | 53.1 → 56.0 | 53.1 → 56.2 | 33.6 → 37.2 | 33.6 → 37.2 |
| Short | 87.4 → 90.2 | 87.4 → 90.2 | 54.2 → 59.1 | 54.2 → 59.1 | 34.7 → 38.4 | 34.7 → 38.4 |
| Long | 86.6 → 90.3 | 86.4 → 90.1 | 53.9 → 55.5 | 53.8 → 55.7 | 32.8 → 37.4 | 32.8 → 37.4 |
| With context | 88.3 → 90.5 | 88.3 → 90.5 | 47.4 → 51.8 | 48.2 → 52.6 | 35.0 → 33.6 | 35.0 → 33.6 |

Under the new evaluator, rows better / worse: flexible 33 / 15 (p 0.013), normal 48 / 30 (p 0.054), perfect 43 / 22
(p 0.013). Each side has one incomplete judgment, now unknown. Normal moves because of the whole-word check: on the
2026-12-08 store, 7 "missing" wires are no longer forgiven and 12 more are forgiven.

## Paired draw: the new measures (new evaluator)

| Measure | 2026-12-08 reading | 2026-12-11 reading | Rows better / worse |
| --- | --- | --- | --- |
| Content words held (whole input) | 89.2% (4,688 of 5,253) | 91.3% (4,824 of 5,283) | 31 / 17 (p 0.06) |
| Clauses held | 91.1% | 92.2% | |
| Turns with every content word held | 66.3% | 65.3% | |
| Goals executable | 35.2% | 38.4% | |
| Complete turns, flexible | 56.3% | 57.3% | 13 / 10 (p 0.68) |
| **Complete turns, normal** | **33.7%** | **34.3%** | 12 / 10 (p 0.83) |
| Complete turns, perfect | 18.7% | 20.0% | 8 / 4 (p 0.39) |
| Complete turns, executable | 20.3% | 22.0% | 11 / 6 (p 0.33) |
| Every goal normal (levels alone, no coverage) | 36.7% | 40.3% | |

By kind (2026-12-11 reading):

| Kind | Content words held | Complete turns normal |
| --- | --- | --- |
| Short (162) | 84.2% | 38.3% |
| Long (65) | 94.1% | 13.8% |
| With context (73) | 94.5% | 43.8% |

Why goals are not executable (2026-12-11 reading, 1,022 goals): wire role 183, missing 173, reference 93, type 51,
not a goal 29, form 27, merged 21, link 21, split 20, invented 8. I read the content words that no goal holds in 7
short rows. They are real losses: "which starts with vowel and ends with consonant" (a relative clause), "Windows 98",
"June 27", "in toronto", "square number".

## Gold set (300 turns, 1,040 goals): old and new evaluator on the same predictions

The predictions are the HEAD rules on the cached brainVSS readings, in a clean worktree. The old evaluator is
gold-metrics at 01dfbde.

| Measure | Old | New |
| --- | --- | --- |
| Segmentation P / R / F1 | 47.2 / 50.6 / 48.8 | same (526 matched under both matchings) |
| Act type (matched pairs) | 96.8% of 526 | same; **of all gold goals 48.9%** |
| Frame roles F1 (matched pairs) | 58.7 | same; **of all gold goals P 26.6, R 32.7, F1 29.3** |
| References (matched, by head) | 55.2% of 455 | same; **same entity 52.5%**; of all 824 gold references 30.5% (same entity 29.0%) |
| Whole message: content words held | not measured | 92.8% (the gold goals themselves: 84.6%) |
| Complete turns | turns all exact 4.7% | all gold goals matched 35.7%, with right types 34.7%, all exact 4.7% |

## Invalidated verdicts

- **M1.** Stored goal verdicts with an ordered operator and two or more operands:
  - webmeet-dataset `semantic-goal/verdicts`: 141 of 51,356;
  - 2026-12-08 baseline store: 1 of 1,024;
  - 2026-12-11 paired store: 3 of 2,258;
  - train-filter store: 43; others: 1-10 each.
  - Their cores change (positions written). In no store does one (context, input) hold two orders.
  - No goal of the paired draw took its verdict from another order.
  - So no verdict was used wrongly, and none is re-judged. List: `m1-ordered-operand-verdicts.json`.
- **M5.** The judge identity changes which judgments are kept, not the stored verdicts. The two incomplete judgments
  are now unknown; they are not re-judged because they are not invalid. No re-judging and no pworker job.

## Training data (D1/D2), re-measured

| Measure (all training rows) | Audit | Now |
| --- | ---: | ---: |
| Rows read | 14,670 | 14,670 |
| Rows with `accepted_by` and an input | 13,535 | 13,535 |
| Goals in them | 19,450 | 19,450 |
| Allowed by `usableGoals` | 15,429 | 15,429 |
| … of them from routes the filter does not judge goal by goal | 6,708 | 6,708 |
| Blocked | 4,021 | 4,021 |
| Blocked: rejected | 2,763 | 2,763 |
| Blocked: rows made by asking (R6, never for training; the audit's "not-for-training") | 1,117 | 1,117 |
| Blocked: not judged | 141 | 141 |
| Blocked: stale hash | 0 | 0 |
| Goalscore sources: goals / blocked | 18,485 / 3,056 | 18,485 / 3,056 |

- **Goalscore export.** Its eval-text exclusion now runs. With the filter it has 7,452 rows and 13,641 goals; the old
  export had 8,366 rows and 16,579 goals. Of the new rows, 917 are `full` and 6,535 `partial`.
- **Dev selection.** 1,551 rows and 3,100 goals, as in the audit. 41 goals are blocked (35 rejected), as the audit
  found (19 + 22; 14 + 21). 19 rows lose every goal. dev-a has 764 rows and 1,509 goals; dev-b has 768 rows and 1,550
  goals. Almost all dev rows are `partial`: their Codex-written route is not judged goal by goal.
- **Smoke run.** goalscore-data on 25 rows: 60 spurious goals masked on 24 partial rows.

These exports were written to `local-data/soplang-nlu/semantic-goal/audit-2026-12-11/` (the old ones are untouched).

## Weak points

- **One draw of 300 rows.** The complete-turn changes are small and not significant.
- **Content-word coverage** uses the base-form check of `validateGoals`. A word held on the wrong wire counts as held.
- **Clause coverage** takes one content word per clause.
- **The gold set** is mostly adjudicated by models (audit 7.2). The gold goals hold fewer content words than the
  rules' goals (84.6% vs 92.8%): the labels are less literal, so recall against the input is not a ceiling.
- **Executable goals** rely on the judge's causes, which vary between runs (judge agreement page). The deterministic
  execution test is still to do.

## Reproduce

```sh
cd soplang-nlu; L=../local-data/soplang-nlu-paired-2026-12-11; X=../local-data/soplang-nlu-auditfix-2026-12-11; R=$SOP_NLU_RUNS
# levels, old method, new evaluator
node $L/paired.mjs $R/2026-12-08-judgebase-semantic-goal-official-fresh-s126595970 ../local-data/soplang-nlu-judge-baseline-2026-12-08/verdicts-store \
  $R/2026-12-11-paired-semantic-goal-official-fresh-s126595970 $L/store 'judge-rules ce7ef15a1c83' out.json
# the new measures (copies of the two runs: draw, build, baseline, read)
SEMANTIC_GOAL_JUDGED=../local-data/soplang-nlu-judge-baseline-2026-12-08/verdicts-store node tests/benchmark/semantic-goal/run-official.mjs score \
  --run $R/2026-12-11-auditfix-before-semantic-goal-official-fresh-s126595970 --no-labels yes --rules $L/judge-rules-ce7ef15a1c83.md
SEMANTIC_GOAL_JUDGED=$L/store node tests/benchmark/semantic-goal/run-official.mjs score \
  --run $R/2026-12-11-auditfix-now-semantic-goal-official-fresh-s126595970 --no-labels yes --rules $L/judge-rules-ce7ef15a1c83.md
node $X/turnpair.mjs <run A> <store A> <run B> <store B> 'judge-rules ce7ef15a1c83'   # sign tests on complete turns
node tests/benchmark/semantic-goal/gold-metrics.mjs --pred $X/gold-preds-head.jsonl   # old: the same at 01dfbde
node $X/collide.mjs <verdict stores>; node $X/invalidated.mjs <store> <rules> <run>   # M1
node strategies/goal-rules/goalscore-rows.mjs <out> --dev-b <out>/goal-seg/dev-b.csv; node tests/benchmark/semantic-goal/goal-seg-dev.mjs select <out>/goal-seg
```

Files here: `results-2026-12-08-reading.json`, `results-2026-12-11-reading.json` (run-official score, new
evaluator), `paired-levels-new-evaluator.json`, `gold-metrics-{old,new}-evaluator.json`,
`m1-ordered-operand-verdicts.json`.

Up: [Results](../README.md).
