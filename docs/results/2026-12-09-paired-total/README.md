[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Paired total score, 2026-12-08 vs 2026-12-09

# Did the 2026-12-09 changes raise the total score? Paired on one draw (2026-12-09)

This page: the total semantic-goal score of the rules reader before and after the changes of 2026-12-09, measured on
the same draw, with the same judge engine and the same judge rules. Kind: Reference (measurement record).

**Short answer.** Yes. On the same 300 rows, the total goes up at all three levels:

- **flexible** (right type, a real goal): 86.9% → **89.3%** (+2.4). Rows better / worse: 33 / 12, p 0.002.
- **normal** (also no lost word, right references, nothing invented, not merged or split): 53.1% → **54.6%** (+1.5).
  Rows 33 / 23, p 0.23: not significant.
- **perfect** (the judge accepts every wire): 33.6% → **36.4%** (+2.8). Rows 37 / 19, p 0.02.

Goals below the flexible level fall from 134 to 109: wrong type 90 → 72, not a goal 43 → 33. References did not
improve: 54.1% → 53.6% right; pronouns 41.4% → 40.8%.

## How it was measured

| Part | What |
| --- | --- |
| Draw | The 2026-12-08 baseline draw (seed 126595970, 300 rows of the fresh pool). `draw.jsonl` and `build.json` were copied into a new run folder. |
| Yesterday | The baseline reading (rules at 2026-12-08) and its verdicts. Store: `local-data/soplang-nlu-judge-baseline-2026-12-08/verdicts-store`. 1,025 goals. |
| Today | The same draw read again by HEAD 3aa8889: every current default, `SOP_GOAL_NOUNKIND=on`, brainVSS `v24-ka-c24-slim`. 851 of 858 pieces came from the syntax cache; 7 were read again. The result is 1,021 distinct goals. |
| Verdict reuse | Today's goals were judged against a **copy** of the baseline store. A goal with the same context, input and circuit core keeps yesterday's verdict (613 goals). Only the 404 new or changed goals went to the judge. |
| Judge | pworker virtual model `judge-devin`. All 225 requests were answered by Devin SWE-2, in 23.5 min, at no cost. Flags: `--max-usd 0 --no-labels yes`. |
| Judge rules | `judge-rules ce7ef15a1c83`, the version the baseline was judged under. New option `run-official.mjs --rules <file>` (judge and score) passes another text of `judge-rules.md` to the judge and keys the store on its name. The file is `git show e27f194^:tests/benchmark/semantic-goal/judge-rules.md`. Its hash was checked: it gives `ce7ef15a1c83`; HEAD gives `a759f96b313b` (v2). |
| Levels | `levels.mjs`, from the per-wire verdicts. The paired script reproduces the baseline exactly (86.9 / 53.1 / 33.6 on 1,025 goals). |
| Paired test | Per row, the share of its goals at or above the level, yesterday vs today. Exact two-sided sign test on the rows that moved. A second count uses "goals at the level minus goals below it" and gives the same picture (flexible 36/14 p 0.003, normal 31/23 p 0.34, perfect 36/21 p 0.06). |

## Three levels by kind, same draw

| Kind | Goals (yesterday → today) | Flexible | Normal | Perfect |
| --- | --- | --- | --- | --- |
| All | 1,025 → 1,021 | 86.9 → **89.3** | 53.1 → **54.6** | 33.6 → **36.4** |
| Short | 277 → 276 | 87.4 → 90.9 | 54.2 → 56.2 | 34.7 → 37.3 |
| Long | 611 → 608 | 86.4 → 88.3 | 53.8 → 54.8 | 32.7 → 36.8 |
| With context | 137 → 137 | 88.3 → 90.5 | 47.4 → 50.4 | 35.0 → 32.8 |

The kind "with context" goes down at the perfect level (−3 goals of 137). That is too few goals to call.

## What changed

| Count | Value |
| --- | --- |
| Goals only in yesterday's reading | 412 |
| Goals only in today's reading | 408 |
| Rows with any changed goal | 148 of 300 |
| Levels of the 412 removed goals | perfect 76, normal 101, flexible 158, below 77 |
| Levels of the 408 new goals | perfect 104, normal 86, flexible 166, below 52 |

So 40% of the goals changed. The total moved only through those goals: the 613 unchanged goals keep the same verdict.

## What keeps goals below each level, both days

| Below flexible | 2026-12-08 | 2026-12-09 |
| --- | ---: | ---: |
| A wire with the wrong type | 89 | 72 |
| Not a goal of the text | 43 | 33 |
| Not a valid circuit | 1 | 4 |
| Wrong goal type | 1 | 0 |
| **Total** | **134** | **109** |

| Below normal (at flexible) | 2026-12-08 | 2026-12-09 |
| --- | ---: | ---: |
| Words missing that the circuit does not hold | 174 | 174 |
| Wrong reference | 127 | 138 |
| Goal split | 17 | 15 |
| Goal merged | 13 | 15 |
| Invented word | 16 | 13 |

**New defect.** The four invalid circuits of today come from two rows: "You are an international trade expert …" and
"I own a shop called sakiwistore …". Their links form a cycle, for example `@w1 … theme=$g1` together with
`@g1 … given=$w1`. As a result `goalCore` fails with "Maximum call stack size exceeded". The rules reader should never
write a cycle, and `goalCore` should reject one cleanly instead of overflowing the stack. This defect is reported only;
it is not fixed here.

## Judge rules v2

These numbers were **not** measured under judge rules v2 (`a759f96b313b`). The baseline store holds no v2 verdicts, so
both readings would have to be judged in full: about 2,040 goals, roughly 450 Devin requests and 2 hours of free-tier
quota. That is not cheap. Under v2, four type pairs count as right both ways, so v2 can only lift the "wrong type"
counts on both days. It cannot reverse the paired comparison above.

## Weak points

- **Judge variance on changed goals.** A goal whose inner wires changed is judged again, and the judge varies. One
  example: "Explain the Twitter joke …" has the same goal wire on both days but was judged normal, then flexible. This
  noise affects both directions alike. It is why the normal level is not significant.
- **One draw.** 300 rows; the context kind has 137 goals.
- **Same judge, different day.** Yesterday's verdicts came from Devin SWE-2 through the `judge` pool, today's through
  `judge-devin` (also Devin SWE-2 for all 225 requests).
- **References unchanged.** No change today targeted references; the judge said 53.6% right (54.1% yesterday).

## Reproduce

```sh
cd soplang-nlu; export PWORKER_HOME=<workspace>/.pworker-home
L=<workspace>/local-data/soplang-nlu-paired-2026-12-09   # store-v1 (copy of the baseline store), ld (local data: lexicon, local-judge cache), judge-rules-ce7ef15a1c83.md
N=$SOP_NLU_RUNS/2026-12-09-paired-semantic-goal-official-fresh-s126595970   # draw.jsonl, build.json copied from the 2026-12-08 run
SOP_GOAL_NOUNKIND=on node tests/benchmark/semantic-goal/run-official.mjs read --run $N
SOP_GOAL_NOUNKIND=on SEMANTIC_GOAL_JUDGED=$L/store-v1 SOP_NLU_LOCAL_DATA=$L/ld SOP_LLM_URL=http://127.0.0.1:18080/u/judge-devin \
  pworker job run --purpose semantic-goal-judge --name paired-v1-s126595970 -- \
  node tests/benchmark/semantic-goal/run-official.mjs judge --run $N --max-usd 0 --no-labels yes --rules $L/judge-rules-ce7ef15a1c83.md
SEMANTIC_GOAL_JUDGED=$L/store-v1 SOP_NLU_LOCAL_DATA=$L/ld node tests/benchmark/semantic-goal/run-official.mjs score --run $N --no-labels yes --rules $L/judge-rules-ce7ef15a1c83.md
node $L/paired.mjs <2026-12-08 run> <baseline store> $N $L/store-v1 'judge-rules ce7ef15a1c83' $N/paired-v1.json
node $L/changed.mjs <2026-12-08 run> <baseline store> $N $L/store-v1 'judge-rules ce7ef15a1c83'
```

| Data | Where |
| --- | --- |
| Run folder (reading, `results.json`, `paired-v1.json`) | `$SOP_NLU_RUNS/2026-12-09-paired-semantic-goal-official-fresh-s126595970` |
| Verdicts (baseline copy + 404 new goals) | `local-data/soplang-nlu-paired-2026-12-09/store-v1` |
| pworker job | `job-2c023d6fed2d` (`paired-v1-s126595970`) |

Up: [Results](../README.md).
