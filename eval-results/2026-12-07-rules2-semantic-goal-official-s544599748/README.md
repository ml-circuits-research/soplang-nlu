[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Official semantic-goal benchmark, seed 544599748

# Official semantic-goal benchmark, seed 544599748 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../docs/semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 13, real-pending-eval 23, official-2 real turns 142; by kind long 12, short 152, context 14.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 152 | 12 | 14 |
| **Wires plausible** | 88.9% (1,830 of 2,059) | 89.1% (1,530 of 1,717) | 88.8% (229 of 258) | 84.5% (71 of 84) |
| Goals accepted (every wire and the goal as a whole) | 74.3% (382 of 514) | 73.9% (306 of 414) | 79.2% (61 of 77) | 65.2% (15 of 23) |
| References right | 59.5% (125 of 210) | 59.4% (107 of 180) | 60% (12 of 20) | 60% (6 of 10) |
| Pronouns right | 55.3% (89 of 161) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 13 rows; query = task) | 80.6% (25 of 31 paired goals) | | | |
| Rules ms per turn (syntax read from the cache) | 0.87 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | 1030 (13 pieces read now, 418 from the cache; model v24-ka-c24-slim) | | | |

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 322 | 253 | 56 | 13 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 97 | 76 | 15 | 6 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 56 | 50 | 5 | 1 |
| `deepseek`: not accepted by Qwen, judged once by DeepSeek (final) | 35 | 32 | 0 | 3 |
| `form`: not a valid circuit: rejected with no LLM | 4 | 3 | 1 | 0 |

DeepSeek accepted 4 of the 35 goals the local Qwen judge had not accepted.

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): 30 calls, $0.2051 (333567 input tokens, 87424 cached, 107323 output; $0.30 / $0.03 cached / $1.20 per million tokens).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| role on a info wire | 36 | «tell the accuracy in %»: percent is a unit, not a location; «one of which is peppers»: pepper is one of the options, not a property of it; «one of which is peppers»: pepper is itself a topping; theme is reversed |
| missing on a info wire | 17 | «You can’t make it predict 2 same results»: the prohibition's negative is dropped; «in %»: the wire states nothing at all; «Suppose you are a mathematician and poet»: the hypothetical premise is dropped |
| reference on a query wire | 16 | «3 of the apples off of the ground»: they are among the fallen apples, not the 5 hanging; «same as heating with gas»: "same" compares the two heatings, not microwave; «they deny bullying»: the ones denying are the girls, not the aides |
| role on a task wire | 15 | «Interesting»: it is a reaction, not a manner of picking out; «Prove the square root of 2 is irrational»: the thing described is the root, not the assistant; «your earlier answer»: the answer is what is amended, not a time |
| role on a query wire | 14 | «a red pen costs twice as much as the blu»: what it is compared against is standard, not manner; «Is heating using microwave same as»: the goal's content is the comparison, not "use"; «heating with gas»: "heating" repeats the concept; only instrument=gas belongs |
| missing on a query wire | 13 | «What did Tom Kenny before»: no concept for the action asked; "before" relation also lost; «1/2-inch diameter»: the measure 1/2 inch is dropped, only "inch diameter" kept; «what you think»: query names no word, concept left out |
| type on a task wire | 12 | «you are a mathematician»: a state of the assistant, not a task; «a 20-year-old college student»: a person brought in and described, not something to make; «with no work experience»: a fact told of the student, not a task |
| missing on a task wire | 10 | «a mathematician and poet»: second role of "and" is dropped: "poet" has no wire; «what kind of balls are used in tennis»: the question asked is dropped; «Write a riddle about a house that is not»: the riddle and its subject have no wire |
| type on a info wire | 10 | «8 more got in»: the goal is the question, not a statement of the problem; «and visit London, Paris, and Rome»: an imperative request, not a statement of fact; «My answer is yes.»: the input prescribes an answer form, stating no fact |
| reference on a info wire | 9 | «It also needs to use»: "it" is the model, not the data; «It also needs to use deep learning»: the user of the method is the model, not the data; «they were merely playing a game»: the girls play, not the aides |
| invented on a task wire | 9 |  |
| invented on a info wire | 8 |  |
| grammar on a info wire | 8 |  |
| invented on a query wire | 7 |  |
| type on a query wire | 6 |  |

By cause alone: role 68, missing 40, type 39, reference 31, invented 27, grammar 17, link 5, form 2. Goals wrong as a whole: split 36, merged 1, none 1.

Words of the input named by more than one rejection: reference «it» 3, grammar «a card» 3, missing «can't» 2, invented «500 by 500» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| info | 179 | 73.2% | 89.2% |
| task | 155 | 72.3% | 89% |
| constraint | 67 | 85.1% | 94.4% |
| query | 49 | 67.3% | 84.3% |
| attachment | 30 | 96.7% | 100% |
| opinion | 9 | 33.3% | 78.3% |
| profile | 9 | 33.3% | 64.7% |
| expressive | 8 | 87.5% | 88.9% |
| acknowledgement | 3 | 66.7% | 100% |
| intention | 2 | 100% | 100% |
| desire | 2 | 100% | 100% |
| suggestion | 1 | 100% | 100% |

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `annotations/semantic-goal/judged/2026-12-07-rules2-semantic-goal-official-s544599748.jsonl` | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->

## Notes

- **Re-score of the first run's draw** with the rule fixes 1-6 (commits c188f557 … 0afeec06): the same 178 rows (`draw.jsonl` and `build.json` copied from [the first run](../2026-12-07-semantic-goal-official-s544599748/README.md)), steps `read`, `judge`, `score`, `report` only; nothing was published from this folder. Before and after on the same rows: wires plausible 86.7% → 88.9%, goals accepted 71.1% → 74.3%, references right 59.0% → 59.5%, pronouns 54.9% → 55.3%, goal types 80.6% → 80.6%. Rejected wires by cause: type 63 → 39, role 80 → 68, missing 45 → 40, reference 34 → 31, invented 28 → 27, grammar 18 → 17.
- The 322 goals of the `label` route are goals the rules write as in the first run, whose accepted circuits the first run published to `accepted_goals`; the 97 of the `reuse` route are the rejected ones. Only goals the fixes changed were judged again (91 by Qwen, 35 of them by DeepSeek).
- Per fix, on this draw (goals the fix changed; store verdicts of the circuit before and after it; a circuit written only between two fixes has no verdict): fix 1 wires plausible 25 of 34 → 27 of 29, goals accepted 2 → 5 of 7; fix 2 154 of 193 → 120 of 134 (17 → 18 accepted, 25 of 32 after-circuits judged); fix 3 235 of 289 → 275 of 319 (25 → 29); fix 4 7 of 16 → 21 of 26 (1 → 7); fix 5 0 of 1 → 1 of 2; fix 6 4 of 8 → 23 of 28 (0 → 2). Every fix positive; all kept.
