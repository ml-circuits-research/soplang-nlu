[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Official semantic-goal benchmark, seed 328991736

# Official semantic-goal benchmark, seed 328991736 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 9, real-pending-eval 26, official-2 real turns 143; by kind short 151, long 7, context 20.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 151 | 7 | 20 |
| **Wires plausible** | 88.6% (1,640 of 1,852) | 88.4% (1,429 of 1,617) | 87.1% (88 of 101) | 91.8% (123 of 134) |
| Goals accepted (every wire and the goal as a whole) | 75% (391 of 521) | 74.3% (335 of 451) | 82.4% (28 of 34) | 77.8% (28 of 36) |
| References right | 63.6% (119 of 187) | 67.3% (107 of 159) | 40% (2 of 5) | 43.5% (10 of 23) |
| Pronouns right | 63.8% (88 of 138) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 9 rows; query = task) | 92.9% (13 of 14 paired goals) | | | |
| Rules ms per turn (syntax read from the cache) | 1.42 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | 975 (321 pieces read now, 123 from the cache; model v24-ka-c24-slim) | | | |

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 55 | 49 | 4 | 2 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 45 | 29 | 10 | 6 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 275 | 242 | 14 | 19 |
| `deepseek`: not accepted by Qwen, judged once by DeepSeek (final) | 146 | 131 | 6 | 9 |
| `open`: no verdict (a judge did not answer, or the DeepSeek cap was reached) | 1 | 0 | 0 | 1 |

DeepSeek accepted 34 of the 146 goals the local Qwen judge had not accepted.

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): 84 calls, $0.5111 (896323 input tokens, 252544 cached, 258714 output; $0.30 / $0.03 cached / $1.20 per million tokens).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| role on a info wire | 28 | «then Zap does zip (line 1)»: theme should be zip, not the cited line; «as a down payment»: a down payment is a thing, not a manner; «a $50.00 balance»: the amount is a quantity, not a property |
| reference on a query wire | 21 | «how it went»: "it" is the attempt, not the explanation; «the three preceding ones»: the ones are numbers, not the sequence; «the nth number»: the number meant is of the sequence just defined |
| missing on a info wire | 19 | «Mark has 30 candies»: Mark is left out of the decision; «They decided to combine their candies to»: Mark left out of the combining; «someone»: no concept, the person is lost |
| role on a query wire | 18 | «a functionally complete operation»: "functionally modifies complete, it is no property of operation"; «the role of an English translator»: translator is the property, not the possessor; «Is the moon landing a propaganda»: description is the concept, subject the theme |
| role on a task wire | 17 | «and let you know how it went»: agent is the user, not the assistant; «Focus solely on providing»: solely is focus=only, not manner; «once or less»: "less" is a maximum, not a manner |
| missing on a query wire | 15 | «Your task: Create 4 distinct prompts for»: the request itself and its 4 prompts are not stated; «Mark has 30 candies»: Mark's candies are left out; «how it went»: the wire has no concept word |
| reference on a info wire | 11 | «make it challenging»: it means the proposal, not language; «about a mongoose that includes exactly o»: that clause describes the riddle, not the mongoose; «and the Veteran's Administration Hospita»: third hospital is the VA Hospital, not neurosurgery |
| type on a query wire | 10 | «the next paragraph»: quoted paragraph is handed-over text, so attachment; «Is there anything else I can help with?»: supplied text to repeat, not a question to answer; «Refrain from using commas»: it is a rule in force, not a named thing |
| type on a info wire | 8 | «more details would be appreciated»: a polite request for details, not a fact; «without using the letter e whatsoever in»: a hard rule, not a fact; "whatsoever" is emphasis; «then another linebreak»: it is part of the separate rule, not a fact |
| missing on a task wire | 8 | «into a numbered list»: the stated output format is dropped; «banana, watermelon, apple, strawberry, g»: the named items are lost; «list five specific examples of how polit»: the second request is absent |
| invented on a info wire | 6 |  |
| form on a info wire | 6 |  |
| grammar on a info wire | 6 |  |
| invented on a query wire | 6 |  |
| type on a task wire | 5 |  |

By cause alone: role 64, missing 43, reference 34, type 31, invented 15, grammar 14, form 8, link 3. Goals wrong as a whole: split 38, none 4, merged 1.

Words of the input named by more than one rejection: missing «without change» 4, reference «the request below» 2, role «word for word» 2, grammar «make sure» 2, reference «they say» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| task | 163 | 71.8% | 88.7% |
| info | 140 | 65% | 83.6% |
| constraint | 74 | 87.8% | 94.9% |
| query | 68 | 80.6% | 91.1% |
| attachment | 46 | 93.5% | 95.7% |
| desire | 8 | 62.5% | 93.8% |
| expressive | 6 | 66.7% | 75% |
| opinion | 5 | 40% | 71.4% |
| profile | 5 | 60% | 87.5% |
| agreement | 2 | 100% | 100% |
| intention | 2 | 100% | 100% |
| acknowledgement | 2 | 100% | 100% |
| disagreement | 1 | 100% | 100% |

## Published

355 accepted goal circuits added to the column `accepted_goals` of 135 rows (99 new rows in `eval/<source>/`, origin official-eval), in 10 files of webmeet-dataset/semantic-goal; 78 accepted circuits were labels already. Every row is evaluation only.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-semantic-goal-official-s328991736) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
