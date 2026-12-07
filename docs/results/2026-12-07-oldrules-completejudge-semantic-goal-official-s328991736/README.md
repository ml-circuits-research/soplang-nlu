[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Official semantic-goal benchmark, seed 328991736

# Official semantic-goal benchmark, seed 328991736 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../docs/semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 9, real-pending-eval 26, official-2 real turns 143; by kind short 151, long 7, context 20.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 151 | 7 | 20 |
| **Wires plausible** | 82.6% (1,522 of 1,843) | 82.7% (1,320 of 1,596) | 94.1% (95 of 101) | 73.3% (107 of 146) |
| Goals accepted (every wire and the goal as a whole) | 65.1% (339 of 521) | 63.8% (287 of 450) | 91.2% (31 of 34) | 56.8% (21 of 37) |
| References right | 63.6% (119 of 187) | 67.3% (107 of 159) | 40% (2 of 5) | 43.5% (10 of 23) |
| Pronouns right | 63.8% (88 of 138) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 9 rows; query = task) | 92.9% (13 of 14 paired goals) | | | |
| Incomplete wires (checker, no LLM; all wires of the goals, copies included) | 6.7% (188 of 2,818; no-verb 30, no-content 20, undecided-reference 25, fragment 49, missing-doer 57, missing-object 21) | | | |
| Rules ms per turn (syntax read from the cache) | 0.87 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | - (0 pieces read now, 444 from the cache; model v24-ka-c24-slim) | | | |

Judge rules: `judge-rules 42a873d10aca` (with the rule of complete wires, 2026-12-07: not comparable with runs judged under judge-rules c0e2561f51ee). DeepSeek route: skipped: Qwen only (--max-usd 0).

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 279 | 236 | 27 | 16 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 242 | 214 | 7 | 21 |
| `open`: no verdict (a judge did not answer, or the DeepSeek cap was reached) | 1 | 1 | 0 | 0 |

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $0): skipped: Qwen only (--max-usd 0).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| missing on a info wire | 46 | «a short conversation between two version»: i1 holds only modifiers, no content word; «one of the Dr. Johnsons»: "one" is a pointing word; the thing meant is a version; «anything that does zip»: i2 is a fragment; needs concept for "anything" |
| type on a info wire | 45 | «more details would be appreciated»: This is a request for details, not a statement of appreciation; «then $35 for the next four months»: this is a statement of fact, not a query; «then $30 for the last four months»: this is a statement of fact, not a query |
| reference on a query wire | 39 | «your explanation»: refers to user's thanks, not the query target; «Thanks»: refers to the list from the previous reply, not an undecided query; «third year»: the question asks about the third year, not the second |
| type on a query wire | 24 | «Please adhere to the structure and forma»: concept="task" is not a content word; the request is to adhere and follow; «the next four months»: "next" is a property, not a question to find; «the last four months»: "last" is a property, not a question to find |
| type on a task wire | 21 | «go ahead please»: "go ahead" is an agreement/acknowledgement, not a task; «How many candies will each one have»: this is a question, not a task; «Suppose Benjamin decides to sell»: the task is the revenue question, not "suppose" |
| missing on a query wire | 18 | «how»: q3 has no concept, name, text, or topic; «How do I create»: create needs agent=user; «Is it possible to create»: create needs agent=user |
| form on a query wire | 14 | «base rate fallacy»: property takes one value; "base rate" is one compound modifier; «Is the sentence ... grammatically correc»: concept should be "correct" not "grammatically"; «made up»: "make-up" is a noun; the input uses the verb "made up" |
| form on a task wire | 13 | «alphabetically»: manner must be a base-form word, not an adverb; «Make sure your entire response is wrappe»: manner="sure" is not a standard value; "make sure" is emphasis=strong; «Write a cover letter for a job in a tech»: concept should be "write" not "make"; manner="sure" is invented from "Make sure" |
| form on a info wire | 12 | «She will pay $100 as a down payment»: manner must be a base-form word, not "payment"; «double angular brackets»: duplicate property key; second is a form error; «double quotation marks»: property appears twice; second property should be a different key |
| reference on a info wire | 12 | «each one of them»: "one" is not a pronoun; refers to each person among the three; «these books»: refers to all books Benjamin bought, not just philosophy books; «language»: "language" is the general subject, not the thing made challenging; the proposal  |
| missing on a constraint wire | 11 |  |
| role on a query wire | 11 |  |
| missing on a task wire | 10 |  |
| role on a info wire | 9 |  |
| role on a task wire | 7 |  |

By cause alone: type 103, missing 85, reference 54, form 42, role 28, grammar 7, invented 1, other 1. Goals wrong as a whole: split 27, merged 5, none 4.

Words of the input named by more than one rejection: role «let you know» 2, reference «this» 2, missing «how to improve» 2, grammar «taxes» 2, form «child-friendly» 2, reference «winterfell» 2, type «each sentence» 2, reference «they say» 2, missing «for playing» 2, reference «lylah» 2, reference «each others' books» 2, missing «to get through» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| task | 163 | 57.4% | 81.4% |
| info | 140 | 57.9% | 79.4% |
| constraint | 74 | 77% | 91% |
| query | 68 | 66.2% | 82.3% |
| attachment | 46 | 95.7% | 95.7% |
| desire | 8 | 50% | 75% |
| expressive | 6 | 66.7% | 75% |
| opinion | 5 | 20% | 66.7% |
| profile | 5 | 60% | 87.5% |
| agreement | 2 | 100% | 100% |
| intention | 2 | 100% | 100% |
| acknowledgement | 2 | 100% | 100% |
| disagreement | 1 | 100% | 100% |

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-oldrules-completejudge-semantic-goal-official-s328991736) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
