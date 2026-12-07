[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Official semantic-goal benchmark, seed 544599748

# Official semantic-goal benchmark, seed 544599748 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../semantic-goal/README.md#official-semantic-goal-benchmark).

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
| Rules ms per turn (syntax read from the cache) | 1.42 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | - (0 pieces read now, 431 from the cache; model v24-ka-c24-slim) | | | |

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 322 | 253 | 56 | 13 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 188 | 158 | 20 | 10 |
| `form`: not a valid circuit: rejected with no LLM | 4 | 3 | 1 | 0 |

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): nothing to appeal.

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

## Published

63 accepted goal circuits added to the column `accepted_goals` of 42 rows (6 new rows in `eval/<source>/`, origin official-eval), in 8 files of webmeet-dataset/semantic-goal; 393 accepted circuits were labels already. Every row is evaluation only.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-fixes1to6-semantic-goal-official-s544599748) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->

## Notes: the six rule fixes, before and after on the same rows

This run reads the same 178 rows as the first run ([seed 544599748](../2026-12-07-semantic-goal-official-s544599748/README.md); `draw.jsonl` copied) with the rules after the six fixes committed on 2026-12-07 ("Goal rules fix 1" … "fix 6"). Its goal circuits are the same as those of the run `2026-12-07-rules2-semantic-goal-official-s544599748` (0 of 178 rows differ), which read them right after the fixes and judged the new ones (DeepSeek $0.21); this run found every goal judged already (routes `label` and `reuse` only, no LLM call, $0) and published 63 accepted circuits that were no label yet.

| Measure | First run (before the fixes) | This run (after the six fixes) |
| --- | ---: | ---: |
| Wires plausible | 86.7% (1,788 of 2,062) | **88.9%** (1,830 of 2,059) |
| Goals accepted | 71.1% (366 of 515) | **74.3%** (382 of 514) |
| References right | 59.0% (124 of 210) | 59.5% (125 of 210) |
| Pronouns right | 54.9% (89 of 162) | 55.3% (89 of 161) |
| Goal types (benchmark-1 rows, 31 paired goals) | 80.6% | 80.6% |

**Each fix by itself.** The rules of each fix commit were run on the same rows and syntax readings (temporary checkouts of the commits, removed after), every new goal circuit judged as in the benchmark (local Qwen, DeepSeek once for its rejections: 6 goals, $0.04), and each stage scored like a run (`$SOP_NLU_RUNS/2026-12-07-goal-fixes-ablation-s544599748/goal-fix<k>-s544599748/`). "Rows better / worse": rows whose goals changed, compared by wrong wires plus rejected goals.

| Fix (what it changes) | Rows changed | Better / worse / same | Wrong wires | Wires plausible | Goals accepted |
| --- | ---: | --- | ---: | ---: | ---: |
| Before (rules of the first run) | | | 274 | 86.7% | 71.1% |
| 1 (connectives become nothing; frequency adverbs; certainty) | 4 | 3 / 0 / 1 | −4 | 86.9% | 71.7% |
| 2 (roles of linking words: "for" + clause purpose, "on" + clause topic, "some of X" whole, "with" on a thing property) | 24 | 8 / 5 / 11 | −6 | 87.2% | 72.4% |
| 3 (inner wires take the type of the action that holds them) | 35 | 10 / 9 / 16 | −17 | 88.0% | 72.6% |
| 4 (list labels are headings; "such as", "e.g." examples are attachments) | 4 | 3 / 1 / 0 | −7 | 88.3% | 73.9% |
| 5 (a short exclamation is a reaction, expressive) | 1 | 0 / 0 / 1 | 0 | 88.3% | 73.9% |
| 6 (a limit in the main request is part of the task) | 3 | 3 / 0 / 0 | −11 | 88.9% | 74.3% |

Every fix is positive or neutral, so all six are kept. The rows that got worse under fixes 2 and 3 were read by hand: most new rejections fall on other wires of the same goal that the judge had accepted before (the judge varies when a circuit changes at all); a few fall on the changed wire ("any of the two franchises": `whole` with no concept word, accepted before as `possessor`). Since each fix lowers the wrong wires in total, no part was reverted.
