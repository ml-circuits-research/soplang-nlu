[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Official semantic-goal benchmark, seed 2564769330

# Official semantic-goal benchmark, seed 2564769330 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 7, real-pending-eval 21, official-2 real turns 150; by kind short 159, context 13, long 6.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 159 | 6 | 13 |
| **Wires plausible** | 88.4% (1,630 of 1,844) | 88.3% (1,439 of 1,630) | 92% (127 of 138) | 84.2% (64 of 76) |
| Goals accepted (every wire and the goal as a whole) | 74.8% (376 of 503) | 73.6% (323 of 439) | 84.8% (39 of 46) | 77.8% (14 of 18) |
| References right | 64.4% (116 of 180) | 71.6% (101 of 141) | 32% (8 of 25) | 50% (7 of 14) |
| Pronouns right | 59.5% (72 of 121) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 7 rows; query = task) | 100% (16 of 16 paired goals) | | | |
| Rules ms per turn (syntax read from the cache) | 0.84 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | 1149 (244 pieces read now, 164 from the cache; model v24-ka-c24-slim) | | | |

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 91 | 91 | 0 | 0 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 62 | 52 | 2 | 8 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 231 | 188 | 35 | 8 |
| `deepseek`: not accepted by Qwen, judged once by DeepSeek (final) | 119 | 108 | 9 | 2 |

DeepSeek accepted 27 of the 119 goals the local Qwen judge had not accepted.

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): 76 calls, $0.4088 (810967 input tokens, 234496 cached, 190921 output; $0.30 / $0.03 cached / $1.20 per million tokens).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| role on a info wire | 38 | «making a positive impression on each oth»: "on each other" is not a location; «he's made $250»: John is the agent, the 250 the theme; «details about two individuals»: they are what the details are about, not a time |
| reference on a info wire | 26 | «has started at a job he works every day»: theme is the job, not the days; «advising on effective communication tech»: theme is the techniques, not the enhancing; «each other»: it means the two individuals, not "all others" |
| type on a info wire | 18 | «Write long online chat between Celestine»: the goal is a request, not a reported fact; «and visit London, Paris, and Rome»: an imperative request, not a statement of fact; «I need a rap that tells professionals»: this is a task to produce a rap, not an info fact |
| reference on a query wire | 14 | «their understanding»: "their" is the two individuals, not the strategies; «they deny bullying»: the ones denying are the girls, not the aides; «stating that they were merely playing»: the girls state it, not the aides |
| missing on a info wire | 14 | «Suppose you are a mathematician and poet»: the hypothetical premise is dropped; «seen or ridden on public transportation»: what those things are is never stated; «a certain type of bacteria»: plural bacteria written as plain word loses several |
| role on a query wire | 11 | «ate half the cake»: half is the amount eaten, not a property of the cake; «the time traveller's dilemma»: title word, not a property of the dilemma; «the same strategy for the third year»: the third year is a time, not a beneficiary |
| role on a task wire | 11 | «You'll be provided with details»: the user provides them; the assistant receives them; «Prove the square root of 2 is irrational»: the thing described is the root, not the assistant; «in JSON format»: a format is manner, not a location |
| missing on a query wire | 8 | «how tall are all 4 buildings put togethe»: the asked height tall is not stated; «without change»: polarity=negative dropped; «without change»: polarity=negative dropped |
| missing on a task wire | 8 | «vs weight training»: the comparison standard is dropped, only one side kept; «a mathematician and poet»: second role of "and" is dropped: "poet" has no wire; «Implement a function to find B_n»: the request "implement a function" is dropped; "let" is the definition |
| invented on a info wire | 7 | «on each other»: there is no thing "other" with quantity all; «two individuals caught»: the number is exact; "around" is not stated; «i.e.»: "i.e." is a linking phrase, the input means no such thing |
| grammar on a info wire | 6 |  |
| type on a task wire | 6 |  |
| invented on a query wire | 6 |  |
| reference on a task wire | 5 |  |
| missing on a constraint wire | 5 |  |

By cause alone: role 61, reference 47, missing 36, type 35, invented 16, grammar 12, link 5, form 2. Goals wrong as a whole: split 40, none 4, merged 3.

Words of the input named by more than one rejection: invented «i.e.» 2, role «word for word» 2, missing «without change» 2, reference «half that fast» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| task | 149 | 70.5% | 88.3% |
| info | 128 | 68% | 84.3% |
| constraint | 82 | 85.4% | 95.2% |
| query | 74 | 77% | 90.5% |
| attachment | 48 | 93.8% | 100% |
| profile | 6 | 83.3% | 95.2% |
| expressive | 6 | 50% | 71.4% |
| opinion | 4 | 0% | 56.3% |
| desire | 4 | 75% | 80% |
| suggestion | 1 | 0% | 25% |
| agreement | 1 | 100% | 100% |

## Published

320 accepted goal circuits added to the column `accepted_goals` of 119 rows (93 new rows in `eval/<source>/`, origin official-eval), in 11 files of webmeet-dataset/semantic-goal; 105 accepted circuits were labels already. Every row is evaluation only.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-semantic-goal-official-s2564769330) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
