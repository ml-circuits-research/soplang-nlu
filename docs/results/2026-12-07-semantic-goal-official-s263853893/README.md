[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Official semantic-goal benchmark, seed 263853893

# Official semantic-goal benchmark, seed 263853893 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 12, real-pending-eval 27, official-2 real turns 139; by kind short 146, long 17, context 15.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 146 | 17 | 15 |
| **Wires plausible** | 80.6% (1,717 of 2,130) | 81.7% (1,224 of 1,498) | 79.1% (438 of 554) | 70.5% (55 of 78) |
| Goals accepted (every wire and the goal as a whole) | 56.2% (329 of 585) | 57.5% (230 of 400) | 53.4% (87 of 163) | 54.5% (12 of 22) |
| References right | 56.6% (112 of 198) | 62.2% (84 of 135) | 46.9% (23 of 49) | 35.7% (5 of 14) |
| Pronouns right | 54.1% (79 of 146) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 12 rows; query = task) | 64.6% (31 of 48 paired goals) | | | |
| Incomplete wires (checker, no LLM; all wires of the goals, copies included) | 3.8% (140 of 3,672; missing-object 11, no-content 7, missing-doer 38, fragment 73, no-verb 6, undecided-reference 5) | | | |
| Rules ms per turn (syntax read from the cache) | 1.07 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | 2316 (185 pieces read now, 252 from the cache; model v24-ka-c24-slim) | | | |

Judge rules: `judge-rules ce7ef15a1c83` (with the rule of complete wires, 2026-12-07: not comparable with runs judged under judge-rules c0e2561f51ee). DeepSeek route: skipped: Qwen only (--max-usd 0).

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 152 | 115 | 32 | 5 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 39 | 9 | 27 | 3 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 392 | 276 | 102 | 14 |
| `form`: not a valid circuit: rejected with no LLM | 2 | 0 | 2 | 0 |

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): skipped: Qwen only (--max-usd 0).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| reference on a query wire | 54 | «the visuals of the video»: the input says visuals, not visual; «Have you ever found yourself daydreaming»: agent should be user not assistant; «getting into a fight»: agent should be user not assistant |
| form on a info wire | 39 | «putting together»: concept should be "assemble" or "build", not "putt"; «just in our own minds»: concept="just" is a grammar word, not a content word; «engaged in physical combat»: engaged is a modifier, not a standalone concept |
| missing on a info wire | 39 | «announced plans»: announce needs a theme (what was announced); «between Faraday and Daimler»: no content word; should be concept="venture"; «it will be your job to explain them»: explain has no agent; context says assistant |
| role on a info wire | 35 | «trust your products»: trust has theme=products, not agent=assistant; «as if you were a pirate»: manner is not a valid role for info; pirate is a manner descriptor not a theme; «just in our own minds»: manner="confident" misreads "confident" as manner |
| form on a query wire | 35 | «themselve»: misspelling of "themselves"; not a valid base form; «if it has 9 gharials»: "have" is a grammar word, not a concept; «the remaining amount»: "remaining" is a value, not a $id reference |
| type on a info wire | 33 | «concept="leave-over"»: "leave-over" is not a fact to keep in mind; it is the dimension being measured; «the background»: this is a thing, not an info statement; «here is example»: this introduces an attachment not info |
| type on a task wire | 29 | «concept="have"»: the question asks to compute, not to have; should be task with concept like "cal; «concept="screw"»: the asked quantity is of "screw" but the wire should represent the answer slot, ; «make sure that the visuals of the video »: this is a role constraint, not a task |
| reference on a info wire | 21 | «plans»: "plans" is the noun being announced, not the people who announced; «allows us to feel more powerful»: allow is from imagining, not from Reason 2; «Imagining ourselves engaged…»: refers to the earlier imagining, not a new one |
| type on a query wire | 20 | «Guess what?»: this is an expressive interjection, not a query; «stranded»: "stranded" is a property of wire, not a standalone query; «What can I do with this dime»: this is a request for advice, not a possibility query |
| missing on a constraint wire | 13 | «anything»: no content word; should be concept="do"; «anything»: no content word; should be concept="do"; «anything»: no content word; should be concept="do" |
| missing on a query wire | 12 |  |
| missing on a task wire | 11 |  |
| form on a task wire | 10 |  |
| role on a query wire | 9 |  |
| role on a task wire | 6 |  |

By cause alone: type 96, form 93, reference 81, missing 77, role 59, invented 3, link 2, other 1, grammar 1. Goals wrong as a whole: split 21, none 7, merged 6.

Words of the input named by more than one rejection: missing «anything» 7, missing «code» 4, form «called "rhapsody"» 3, form «hardrules hardrules» 3, form «property="systems" property=$q3» 3, form «charisma» 3, reference «our environment» 2, reference «*.» 2, missing «to get» 2, type «it's a perfume…» 2, form «name="hardrules" name="remember"» 2, reference «otherwise» 2, reference «their blog» 2, reference «400-meter hurdles» 2, reference «each others' books» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| info | 163 | 52.1% | 78.2% |
| task | 161 | 56.5% | 82.8% |
| constraint | 89 | 64% | 88.8% |
| query | 81 | 53.1% | 78.7% |
| attachment | 53 | 71.7% | 86.8% |
| opinion | 10 | 20% | 52.5% |
| profile | 9 | 55.6% | 64% |
| expressive | 8 | 37.5% | 75% |
| intention | 4 | 75% | 90.9% |
| desire | 3 | 33.3% | 85.7% |
| suggestion | 2 | 0% | 36.4% |
| topic | 1 | 0% | - |
| acknowledgement | 1 | 100% | 100% |

## Published

172 accepted goal circuits added to the column `accepted_goals` of 78 rows (61 new rows in `eval/<source>/`, origin official-eval), in 12 files of webmeet-dataset/semantic-goal; 17 accepted circuits were labels already. Every row is evaluation only.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-semantic-goal-official-s263853893) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
