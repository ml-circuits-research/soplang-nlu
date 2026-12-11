[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Paired total score, 2026-12-08 vs 2026-12-11

# Did the rules of 2026-12-09 to 2026-12-11 raise the total score? Paired on one draw (2026-12-11)

This page: the total semantic-goal score of the rules reader of 2026-12-08 against HEAD bab1da8 (all current defaults),
on the same draw, with the same judge engine and the same judge rules. Same method as the
[2026-12-09 page](../2026-12-09-paired-total/README.md). Kind: Reference (measurement record).

**Short answer.** Yes. On the same 300 rows, all three levels go up (2026-12-08 → now; the 2026-12-09 page in brackets):

- **flexible** (right type, a real goal): 87.0% → **90.3%** (+3.3). Rows better / worse: 33 / 15, p 0.013 (09-Dec: 89.3, p 0.002).
- **normal** (also no lost word, right references, nothing invented, not merged or split): 53.1% → **56.0%** (+2.9).
  Rows 48 / 31, p 0.07: not significant (09-Dec: 54.6, p 0.23).
- **perfect** (the judge accepts every wire): 33.6% → **37.2%** (+3.6). Rows 43 / 22, p 0.013 (09-Dec: 36.4, p 0.02).

Goals below flexible fall from 133 to 99: wrong type 89 → 70, not a goal 43 → 29, wrong goal type 1 → 0, no invalid circuit.
References did not improve: 54.1% → 53.8% right; pronouns 41.4% → 40.9%.

## How it was measured

| Part | What |
| --- | --- |
| Draw | The 2026-12-08 baseline draw (seed 126595970, 300 rows), copied into a new run folder. |
| Before | The baseline reading and its verdicts (`local-data/soplang-nlu-judge-baseline-2026-12-08/verdicts-store`). 1,024 goals (one goal of the baseline has no verdict and is left out, 1,025 on the 09-Dec page). |
| Now | The same draw read by HEAD with every default (`run-official.mjs read` only; 858 pieces from the syntax cache). 1,022 goals. |
| Verdict reuse | A copy of the 09-Dec paired store, plus 610 Devin verdicts under rules ce7ef15a1c83 for these texts, taken from the stores of the lost-retry, missing, relgap, role-error, refscore and other runs. 802 goals reused, **220 judged new**. |
| Judge | One pworker job, `judge-devin`, name `paired-total-2026-12-11` (`job-6718dfa60fb3`): 101 requests, all answered by Devin SWE-2, 11.1 min, cost $0. Judge rules `ce7ef15a1c83` through `--rules`. |
| Test | As on 09-Dec: per row, the share of goals at or above the level; exact sign test on rows that moved. |

## Three levels by kind

| Kind | Goals (before → now) | Flexible | Normal | Perfect |
| --- | --- | --- | --- | --- |
| All | 1,024 → 1,022 | 87.0 → **90.3** | 53.1 → **56.0** | 33.6 → **37.2** |
| Short | 277 → 276 | 87.4 → 90.2 | 54.2 → 59.1 | 34.7 → 38.4 |
| Long | 610 → 609 | 86.6 → 90.3 | 53.9 → 55.5 | 32.8 → 37.4 |
| With context | 137 → 137 | 88.3 → 90.5 | 47.4 → 51.8 | 35.0 → 33.6 |

Goals changed: 495 only before, 493 only now; 173 of 300 rows have a changed goal.

## What keeps goals below each level

| Below flexible | Before | Now |
| --- | ---: | ---: |
| A wire with the wrong type | 89 | 70 |
| Not a goal of the text | 43 | 29 |
| Wrong goal type | 1 | 0 |
| **Total** | **133** | **99** |

| Below normal (at flexible) | Before | Now |
| --- | ---: | ---: |
| Words missing that the circuit does not hold | 174 | 152 |
| Wrong reference | 127 | 149 |
| Goal split | 17 | 19 |
| Goal merged | 13 | 16 |
| Invented word | 16 | 15 |

Wrong references rise (127 → 149) and now are the largest block below normal after the missing words; the context kind
still loses 2 goals at perfect (too few to call).

## Weak points

Judge variance on changed goals (the judge is the same engine, a different day); one draw of 300 rows; the verdicts
come from several runs of Devin SWE-2 (some verdicts of other stores came from `devin-flash+devin-swe2`); judge rules
v1 (`ce7ef15a1c83`), not v2.

## Reproduce

```sh
cd soplang-nlu; export PWORKER_HOME=<workspace>/.pworker-home
L=<workspace>/local-data/soplang-nlu-paired-2026-12-11   # store (09-Dec store + merged verdicts), ld, merge.mjs, paired.mjs
N=$SOP_NLU_RUNS/2026-12-11-paired-semantic-goal-official-fresh-s126595970
node tests/benchmark/semantic-goal/run-official.mjs read --run $N
node $L/merge.mjs $N $L/store <stores with rules ce7ef15a1c83>
SEMANTIC_GOAL_JUDGED=$L/store SOP_NLU_LOCAL_DATA=$L/ld SOP_LLM_URL=http://127.0.0.1:18080/u/judge-devin \
  pworker job run --purpose semantic-goal-judge --name paired-total-2026-12-11 -- \
  node tests/benchmark/semantic-goal/run-official.mjs judge --run $N --max-usd 0 --no-labels yes --rules $L/judge-rules-ce7ef15a1c83.md
pworker job wait <job id>
node $L/paired.mjs <2026-12-08 judgebase run> <baseline store> $N $L/store 'judge-rules ce7ef15a1c83' $N/paired-v1.json
```

Up: [Results](../README.md).
