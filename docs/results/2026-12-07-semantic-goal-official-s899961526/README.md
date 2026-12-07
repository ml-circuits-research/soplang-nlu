[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Official semantic-goal benchmark, seed 899961526

# Official semantic-goal benchmark, seed 899961526 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../docs/semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 12, real-pending-eval 21, official-2 real turns 145; by kind short 147, long 10, context 21.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 147 | 10 | 21 |
| **Wires plausible** | 77.9% (1,569 of 2,014) | 78.6% (1,295 of 1,647) | 74.1% (177 of 239) | 75.8% (97 of 128) |
| Goals accepted (every wire and the goal as a whole) | 51.1% (281 of 550) | 52.6% (224 of 426) | 44.3% (39 of 88) | 50% (18 of 36) |
| References right | 60.4% (99 of 164) | 64.4% (87 of 135) | 30.8% (4 of 13) | 50% (8 of 16) |
| Pronouns right | 56.3% (63 of 112) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 12 rows; query = task) | 68.2% (15 of 22 paired goals) | | | |
| Incomplete wires (checker, no LLM; all wires of the goals, copies included) | 6.4% (195 of 3,063; missing-doer 57, undecided-reference 16, fragment 17, no-verb 66, no-content 26, missing-object 21) | | | |
| Rules ms per turn (syntax read from the cache) | 1.49 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | 2533 (259 pieces read now, 180 from the cache; model v24-ka-c24-slim) | | | |

Judge rules: `judge-rules 42a873d10aca` (with the rule of complete wires, 2026-12-07: not comparable with runs judged under judge-rules c0e2561f51ee). DeepSeek route: skipped: Qwen only (--max-usd 0).

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 61 | 55 | 0 | 6 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 16 | 12 | 0 | 4 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 472 | 358 | 88 | 26 |
| `form`: not a valid circuit: rejected with no LLM | 1 | 1 | 0 | 0 |
| `open`: no verdict (a judge did not answer, or the DeepSeek cap was reached) | 2 | 2 | 0 | 0 |

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $0): skipped: Qwen only (--max-usd 0).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| type on a info wire | 71 | «Here are 10 more question»: "here" is a pointing word, not a content word; this is an attachment or topic wi; «more details would be appreciated»: This is a request for details, not a statement of appreciation; «here is example»: pointing word, not a fact to keep |
| missing on a info wire | 51 | «each»: no content word; fragment wire; «each»: no content word; fragment wire; «nothing scary»: fragment: no content word; should be concept="scary" polarity=negative |
| reference on a query wire | 46 | «her»: "her" refers to the princess; should be query concept="princess"; «her»: "her" refers to the princess; should be query concept="princess"; «her»: "her" refers to the princess; should be query concept="princess" |
| form on a info wire | 32 | «30»: a number is quantity, not a concept word; «20»: a number is quantity, not a concept word; «confident»: is an adjective, not a base-form verb |
| role on a info wire | 32 | «humans have primal instincts»: "have" is a possession state, not an action with recipient/time/destination; «fighting for survival»: "for" indicates purpose, not beneficiary; «fight off a wild animal or an invading t»: "off" is not a role; theme should be the fight, not the protect action |
| type on a task wire | 29 | «Multiply it by 2 and add 10»: these are given steps, not a request to perform; «go ahead please»: "go ahead" is an agreement/acknowledgement, not a task; «make sure that the visuals of the video »: job description, not a request |
| type on a query wire | 28 | «Slide Best Practices for MVP Development»: this is a slide heading, not a user query; «in the form of a medieval style poem»: this is a manner constraint, not a query; «at the end»: this is a location constraint, not a query |
| form on a query wire | 27 | «behind»: relation is for spatial/temporal order, not abstract "behind"; «tell me a bit more about Tom Kenny»: manner="more" is not a valid role for "more"; should be a different key or struc; «better»: "better" is not a standard value; should be more="good" |
| role on a query wire | 23 | «Have you ever found yourself daydreaming»: agent should be user, not assistant; «getting into a fight»: agent should be user, not assistant; «getting into a fight»: agent should be user, not assistant |
| missing on a query wire | 17 | «a fight»: concept="word" is a fragment; should be "fight"; «how»: q3 has no concept, name, text, or topic; «central»: "central" is an adjective; needs a noun concept (e.g. "system") |
| form on a task wire | 14 |  |
| type on a constraint wire | 10 |  |
| role on a task wire | 9 |  |
| reference on a info wire | 9 |  |
| missing on a task wire | 7 |  |

By cause alone: type 148, missing 80, form 79, role 72, reference 60, grammar 4, link 1, other 1. Goals wrong as a whole: split 39, none 12, merged 7.

Words of the input named by more than one rejection: missing «each» 4, reference «her» 4, form «make sure» 3, reference «another reason» 2, reference «his» 2, role «let you know» 2, reference «that» 2, form «better» 2, form «extra data structure» 2, type «i.e» 2, reference «it» 2, role «possessor="india"» 2, missing «having dyed hair» 2, type «calculate the probability» 2, type «it's night» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| task | 163 | 47.2% | 77.9% |
| info | 148 | 43.2% | 73.2% |
| constraint | 99 | 71.4% | 89.4% |
| query | 67 | 37.9% | 74.4% |
| attachment | 44 | 72.7% | 90.7% |
| opinion | 10 | 20% | 56.1% |
| profile | 7 | 42.9% | 66.7% |
| desire | 6 | 50% | 70.8% |
| expressive | 3 | 66.7% | 75% |
| intention | 2 | 50% | 75% |
| suggestion | 2 | 50% | 66.7% |
| acknowledgement | 1 | 100% | 100% |

## Published

209 accepted goal circuits added to the column `accepted_goals` of 92 rows (70 new rows in `eval/<source>/`, origin official-eval), in 12 files of webmeet-dataset/semantic-goal; 11 accepted circuits were labels already. Every row is evaluation only.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-semantic-goal-official-s899961526) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
