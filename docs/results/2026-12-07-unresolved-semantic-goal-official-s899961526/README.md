[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Official semantic-goal benchmark, seed 899961526

# Official semantic-goal benchmark, seed 899961526 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 12, real-pending-eval 21, official-2 real turns 145; by kind short 147, long 10, context 21.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 147 | 10 | 21 |
| **Wires plausible** | 81% (1,621 of 2,000) | 81.6% (1,339 of 1,640) | 75.8% (179 of 236) | 83.1% (103 of 124) |
| Goals accepted (every wire and the goal as a whole) | 58.8% (322 of 548) | 59.2% (251 of 424) | 55.7% (49 of 88) | 61.1% (22 of 36) |
| References right | 60.4% (99 of 164) | 64.4% (87 of 135) | 30.8% (4 of 13) | 50% (8 of 16) |
| Pronouns right | 56.3% (63 of 112) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 12 rows; query = task) | 65.2% (15 of 23 paired goals) | | | |
| Incomplete wires (checker, no LLM; all wires of the goals, copies included) | 3.2% (98 of 3,063; missing-doer 60, fragment 11, no-content 12, missing-object 21, no-verb 1, undecided-reference 1) | | | |
| Rules ms per turn (syntax read from the cache) | 1.08 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | - (0 pieces read now, 439 from the cache; model v24-ka-c24-slim) | | | |

Judge rules: `judge-rules ce7ef15a1c83` (with the rule of complete wires, 2026-12-07: not comparable with runs judged under judge-rules c0e2561f51ee). DeepSeek route: skipped: Qwen only (--max-usd 0).

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 259 | 206 | 38 | 15 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 241 | 188 | 36 | 17 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 47 | 29 | 14 | 4 |
| `form`: not a valid circuit: rejected with no LLM | 1 | 1 | 0 | 0 |
| `open`: no verdict (a judge did not answer, or the DeepSeek cap was reached) | 4 | 4 | 0 | 0 |

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): skipped: Qwen only (--max-usd 0).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| reference on a query wire | 67 | «The result is 40»: result is stated as 40, not asked; the query should be the original number; «the visuals of the video»: the input says visuals, not visual; «Have you ever found yourself daydreaming»: agent should be user not assistant |
| type on a info wire | 48 | «Here are 10 more question»: "Here are" is a presentation phrase, not a factual statement to keep in mind; «would be appreciated»: conditional wish, not a present-tense fact; «the background»: this is a thing, not an info statement |
| form on a info wire | 34 | «30»: concept value must be a word, not a number; «20»: location value must be a word, not a number; «Multiply it by 2 and add 10»: the multiplication/addition instruction is missing |
| missing on a info wire | 31 | «nothing scary»: no content word; fragment, needs concept for scary thing; «to understand»: no agent; humans is the understood agent; «twice as much»: no content word; "twice" is a modifier, not a concept |
| form on a query wire | 31 | «Slide Best Practices for MVP Development»: slide title is not a user request; should be attachment; «Budget Definition»: slide title is not a user query; «truly»: truly is an adverb, not a base-form concept word |
| type on a task wire | 26 | «Multiply it by 2 and add 10»: imperative steps are constraints, not a task request; «make sure that the visuals of the video »: this is a role constraint, not a task; «your task is to change the background»: this is a constraint/rule, not a task |
| role on a info wire | 20 | «just in our own minds»: manner="confident" misreads "confident" as manner; «earns $600»: $600 is the amount earned, not a recipient; «run on the corporate administrative netw»: agent should be the systems, not the assistant |
| form on a task wire | 14 | «every 5 seconds»: concept should be "second" as quantity value not concept; «every 15 words»: concept should be "word" as quantity value not concept; «Peter and Jack»: agent="Peter" agent="Jack" should be two roles or one plural |
| reference on a info wire | 14 | «allows us to feel more powerful»: allow is from imagining, not from Reason 2; «Imagining ourselves engaged…»: refers to the earlier imagining, not a new one; «succeed»: no user statement about succeeding; attachment content |
| missing on a query wire | 13 | «how it went»: query wire holds no content word; fragment; «central»: no head word; should be "system" with property "central"; «circumscribing the triangle»: circumscribe is transitive; needs agent (the circle) |
| type on a query wire | 11 |  |
| role on a task wire | 9 |  |
| missing on a task wire | 8 |  |
| reference on a task wire | 7 |  |
| type on a constraint wire | 7 |  |

By cause alone: type 99, reference 92, form 86, missing 58, role 41, invented 1, other 1, link 1. Goals wrong as a whole: split 29, none 16, merged 3.

Words of the input named by more than one rejection: reference «our environment» 2, reference «prioritize» 2, reference «his home» 2, role «let you know» 2, type «all capital letters» 2, type «all about» 2, missing «having dyed hair» 2, type «calculate the probability» 2, reference «210» 2, form «challenging simple laws» 2, form «already at play» 2, form «alternative» 2, type «compiling c++ code» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| task | 163 | 51.9% | 78% |
| info | 148 | 54.4% | 80.1% |
| constraint | 99 | 73.7% | 90.9% |
| query | 67 | 57.6% | 78.8% |
| attachment | 44 | 77.3% | 90.9% |
| opinion | 10 | 20% | 65.9% |
| profile | 7 | 66.7% | 80% |
| desire | 6 | 50% | 79.2% |
| expressive | 3 | 66.7% | 75% |
| intention | 2 | 50% | 75% |
| suggestion | 2 | 0% | 66.7% |
| acknowledgement | 1 | 100% | 100% |

## Published

61 accepted goal circuits added to the column `accepted_goals` of 39 rows (8 new rows in `eval/<source>/`, origin official-eval), in 11 files of webmeet-dataset/semantic-goal; 22 accepted circuits were labels already. Every row is evaluation only.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-unresolved-semantic-goal-official-s899961526) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
