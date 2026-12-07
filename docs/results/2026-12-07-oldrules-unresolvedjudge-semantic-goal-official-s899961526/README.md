[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Official semantic-goal benchmark, seed 899961526

# Official semantic-goal benchmark, seed 899961526 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 12, real-pending-eval 21, official-2 real turns 145; by kind short 147, long 10, context 21.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 147 | 10 | 21 |
| **Wires plausible** | 79.3% (1,586 of 2,001) | 81% (1,334 of 1,647) | 66.4% (154 of 232) | 80.3% (98 of 122) |
| Goals accepted (every wire and the goal as a whole) | 54.7% (302 of 552) | 56.1% (240 of 428) | 48.9% (43 of 88) | 52.8% (19 of 36) |
| References right | 60.4% (99 of 164) | 64.4% (87 of 135) | 30.8% (4 of 13) | 50% (8 of 16) |
| Pronouns right | 56.3% (63 of 112) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 12 rows; query = task) | 68.2% (15 of 22 paired goals) | | | |
| Incomplete wires (checker, no LLM; all wires of the goals, copies included) | 6.1% (187 of 3,063; missing-doer 57, undecided-reference 16, fragment 12, no-verb 66, no-content 23, missing-object 21) | | | |
| Rules ms per turn (syntax read from the cache) | 1.49 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | 2533 (259 pieces read now, 180 from the cache; model v24-ka-c24-slim) | | | |

Judge rules: `judge-rules ce7ef15a1c83` (with the rule of complete wires, 2026-12-07: not comparable with runs judged under judge-rules c0e2561f51ee). DeepSeek route: skipped: Qwen only (--max-usd 0).

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 239 | 192 | 36 | 11 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 312 | 235 | 52 | 25 |
| `form`: not a valid circuit: rejected with no LLM | 1 | 1 | 0 | 0 |

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): skipped: Qwen only (--max-usd 0).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| reference on a query wire | 59 | «result»: "the result" is the number 40, not an unresolved query; «the visuals of the video»: the visuals are the thing described not a query to find; «the video»: the video is a known thing not an unresolved query |
| type on a info wire | 52 | «Here are 10 more question»: "Here are" is a presentation phrase, not a factual statement to keep in mind; «would be appreciated»: conditional wish, not a present-tense fact; «to add a fun and interesting background»: this is a purpose not info |
| form on a query wire | 44 | «her»: pronoun kept as content word; should be query with criteria; «her»: pronoun kept as content word; should be query with criteria; «her»: pronoun kept as content word; should be query with criteria |
| missing on a info wire | 42 | «nothing scary»: no content word; fragment, needs concept for scary thing; «The result is 40»: no verb; should be concept="be"; «The first Reason is Primal Instincts»: no verb; "is" should be the concept or the wire restructured |
| form on a info wire | 32 | «30»: concept value must be a word, not a number; «20»: location value must be a word, not a number; «more details»: "more" is a degree modifier, not a comparative "-er/more" construction |
| type on a task wire | 30 | «Multiply it by 2 and add 10»: imperative steps are constraints, not a task request; «go ahead»: "go ahead" is an agreement/acknowledgement, not a task; «make sure that the visuals of the video »: this is a role constraint not a task |
| role on a info wire | 23 | «fighting for survival»: survival is cause not beneficiary; «just in our own minds»: manner="confident" misreads "confident" as manner; «Jack cycles from his home to the store»: property should be agent not property |
| type on a query wire | 19 | «your goal»: this is a known thing not an unresolved query; «the content»: this is a known thing not an unresolved query; «the script»: this is a known thing not an unresolved query |
| missing on a query wire | 13 | «your detailed explaination»: query wire has no concept; should be concept="explaination" possessor=assistant; «how it went»: query wire holds no content word; fragment; «central»: no head word; should be "system" with property "central" |
| type on a constraint wire | 12 | «your job is to make sure that the visual»: this is a constraint not a keep-mind instruction; «your goal is to create a visual experien»: this is a constraint not a query; «to create a visual experience»: this is a constraint not a query |
| form on a task wire | 12 |  |
| role on a task wire | 10 |  |
| reference on a info wire | 10 |  |
| role on a query wire | 9 |  |
| missing on a task wire | 7 |  |

By cause alone: type 122, form 94, reference 80, missing 71, role 46, other 1, link 1. Goals wrong as a whole: split 31, none 16, merged 1.

Words of the input named by more than one rejection: form «her» 3, form «his» 3, reference «our environment» 2, reference «prioritize» 2, role «let you know» 2, form «it» 2, type «all capital letters» 2, type «all about» 2, missing «having dyed hair» 2, reference «210» 2, form «challenging simple laws» 2, form «already at play» 2, form «alternative» 2, type «compiling c++ code» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| task | 163 | 49.1% | 77.8% |
| info | 148 | 48.6% | 77.5% |
| constraint | 99 | 72.7% | 88.4% |
| query | 67 | 49.3% | 76.1% |
| attachment | 44 | 77.3% | 90.9% |
| opinion | 10 | 20% | 64.1% |
| profile | 7 | 42.9% | 61.1% |
| desire | 6 | 50% | 79.2% |
| expressive | 3 | 33.3% | 50% |
| intention | 2 | 50% | 75% |
| suggestion | 2 | 0% | 66.7% |
| acknowledgement | 1 | 100% | 100% |

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-oldrules-unresolvedjudge-semantic-goal-official-s899961526) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
