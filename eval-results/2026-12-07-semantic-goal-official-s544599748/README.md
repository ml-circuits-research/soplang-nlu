[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Official semantic-goal benchmark, seed 544599748

# Official semantic-goal benchmark, seed 544599748 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../docs/semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 13, real-pending-eval 23, official-2 real turns 142; by kind long 12, short 152, context 14.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 152 | 12 | 14 |
| **Wires plausible** | 86.7% (1,788 of 2,062) | 86.5% (1,488 of 1,720) | 86.9% (225 of 259) | 90.4% (75 of 83) |
| Goals accepted (every wire and the goal as a whole) | 71.1% (366 of 515) | 70.8% (293 of 414) | 73.1% (57 of 78) | 69.6% (16 of 23) |
| References right | 59% (124 of 210) | 59.1% (107 of 181) | 57.9% (11 of 19) | 60% (6 of 10) |
| Pronouns right | 54.9% (89 of 162) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 13 rows; query = task) | 80.6% (25 of 31 paired goals) | | | |
| Rules ms per turn (syntax read from the cache) | 1.64 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | 1894 (429 pieces read now, 0 from the cache; model v24-ka-c24-slim) | | | |

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 2 | 1 | 0 | 1 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 29 | 6 | 19 | 4 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 299 | 258 | 33 | 8 |
| `deepseek`: not accepted by Qwen, judged once by DeepSeek (final) | 181 | 146 | 25 | 10 |
| `form`: not a valid circuit: rejected with no LLM | 4 | 3 | 1 | 0 |

DeepSeek accepted 36 of the 181 goals the local Qwen judge had not accepted.

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): 103 calls, $0.6818 (1127654 input tokens, 289280 cached, 351266 output; $0.30 / $0.03 cached / $1.20 per million tokens).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| role on a task wire | 32 | «• 50 high covenant houses…»: the water-users list is data worked on, not a beneficiary; «ideas for integrating»: "for" names the purpose, not a beneficiary; «integrating ... with a tour»: the tour is the second thing integrated, not an instrument |
| role on a info wire | 27 | «tell the accuracy in %»: percent is a unit, not a location; «one of which is peppers»: pepper is one of the options, not a property of it; «one of which is peppers»: pepper is itself a topping; theme is reversed |
| type on a task wire | 25 | «Oo! Interesting yeah»: a reaction, not a task about "oo"; «you are a mathematician»: a state of the assistant, not a task; «you had a binge watching episode»: a past event told, not something to do |
| missing on a info wire | 20 | «You can’t make it predict 2 same results»: the prohibition's negative is dropped; «in %»: the wire states nothing at all; «* This is point 1»: info wire holds no concept and drops the example text |
| role on a query wire | 17 | «twice as much as the blue pen»: "twice" is a comparison, the blue pen its standard; «for determining this»: the determining is the formula's purpose, not a beneficiary; «Is heating using microwave same as»: the goal's content is the comparison, not "use" |
| reference on a query wire | 16 | «3 of the apples off of the ground»: they are among the fallen apples, not the 5 hanging; «this»: the thing meant is the first question's count; «same as heating with gas»: "same" compares the two heatings, not microwave |
| type on a constraint wire | 13 | «Start every sentence with the letter A»: sentences are things, not a rule in force; «Answer "My answer is yes." or "My answer»: a request to answer now, not a standing rule; «"engages"»: a quoted keyword is a word to include, not a constraint |
| missing on a query wire | 12 | «What did Tom Kenny before»: no concept for the action asked; "before" relation also lost; «1/2-inch diameter»: the measure 1/2 inch is dropped, only "inch diameter" kept; «The Seven Stages of Enlightenment»: the work is named, the title is dropped |
| type on a info wire | 12 | «8 more got in»: the goal is the question, not a statement of the problem; «and visit London, Paris, and Rome»: an imperative request, not a statement of fact; «The poem should ... include the word "Ne»: a rule for the poem, not a stated fact |
| invented on a task wire | 11 | «b)»: question label is not a thing of the goal; «d)»: question label is not a thing of the goal; «Hello Open Assistant»: the request is to tell what a Singleton is |
| missing on a task wire | 11 |  |
| reference on a info wire | 9 |  |
| grammar on a task wire | 9 |  |
| reference on a task wire | 8 |  |
| invented on a info wire | 7 |  |

By cause alone: role 80, type 63, missing 45, reference 34, invented 28, grammar 18, link 5, form 1. Goals wrong as a whole: split 34, none 4, merged 1.

Words of the input named by more than one rejection: missing «can't» 3, reference «it» 3, invented «500 by 500» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| info | 181 | 70.7% | 87.2% |
| task | 153 | 64.1% | 85.8% |
| constraint | 70 | 81.4% | 90.4% |
| query | 49 | 73.5% | 86.9% |
| attachment | 28 | 96.4% | 100% |
| opinion | 10 | 30% | 74% |
| profile | 9 | 33.3% | 64.7% |
| expressive | 7 | 100% | 100% |
| acknowledgement | 3 | 66.7% | 100% |
| intention | 2 | 100% | 100% |
| desire | 2 | 100% | 100% |
| suggestion | 1 | 100% | 100% |

## Published

391 accepted goal circuits added to the column `accepted_goals` of 154 rows (123 new rows in `official-eval/`), in 11 files of webmeet-dataset/semantic-goal; 2 accepted circuits were labels already. Every row is evaluation only.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `annotations/semantic-goal/judged/2026-12-07-semantic-goal-official-s544599748.jsonl` | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->

## Notes

- First run of the benchmark. The steps were run one by one (`prepare`, `read`, `judge`, `score`, `publish`, `report`); `judge` was started twice because of a bug in the first version (fixed before any verdict was written).
- Pool: 1,780 rows after 106 turns of the syntax pool were left out for their source (ARC 100, fixtures 6), 99 duplicates (benchmark-1 rows drawn from the same turns and sessions), 6 texts with contact details or credentials, none for the training side.
- The 391 published circuits are more than the 366 accepted goals of this run: publish takes every accepted verdict in the store for the drawn rows under the current judge rules, including the steps 1-3 verdicts of benchmark-1 rows read with combVSS syntax.
- Few goals reached the `label` route (2) because no earlier accepted goals had been published; from the next run on, a goal written the same way again is matched in `accepted_goals` with no LLM.
- DeepSeek accepted 36 of the 181 goals the local Qwen judge had not accepted (20%); its acceptances count as accepted.
- brainVSS read all 429 pieces anew (no reading of model c24 was cached for these texts); the cache is now in `.local-data/semantic-goal/official/syntax/v24-ka-c24-slim/` for the next runs.
