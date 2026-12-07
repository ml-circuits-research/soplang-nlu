[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Official semantic-goal benchmark, seed 6925906

# Official semantic-goal benchmark, seed 6925906 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 6, real-pending-eval 25, official-2 real turns 147; by kind short 161, context 15, long 2.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 161 | 2 | 15 |
| **Wires plausible** | 86% (1,577 of 1,833) | 86.5% (1,487 of 1,719) | 94.1% (16 of 17) | 76.3% (74 of 97) |
| Goals accepted (every wire and the goal as a whole) | 69.8% (349 of 500) | 69.1% (316 of 457) | 90% (9 of 10) | 72.7% (24 of 33) |
| References right | 68.6% (118 of 172) | 71% (115 of 162) | - | 30% (3 of 10) |
| Pronouns right | 61% (75 of 123) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 6 rows; query = task) | 80% (8 of 10 paired goals) | | | |
| Rules ms per turn (syntax read from the cache) | 0.87 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | - (0 pieces read now, 412 from the cache; model v24-ka-c24-slim) | | | |

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 283 | 255 | 8 | 20 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 116 | 108 | 1 | 7 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 56 | 52 | 1 | 3 |
| `deepseek`: not accepted by Qwen, judged once by DeepSeek (final) | 45 | 42 | 0 | 3 |
| `open`: no verdict (a judge did not answer, or the DeepSeek cap was reached) | 1 | 1 | 0 | 0 |

DeepSeek accepted 5 of the 45 goals the local Qwen judge had not accepted.

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): 38 calls, $0.2281 (404593 input tokens, 120064 cached, 115991 output; $0.30 / $0.03 cached / $1.20 per million tokens).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| role on a info wire | 26 | «he's made $250»: John is the agent, the 250 the theme; «in Russian»: manner (language), not location; «explaining in details»: "in details" is manner, not location |
| reference on a query wire | 22 | «how it went»: "it" is the attempt, not the explanation; «it»: the thing meant is the wire/choice, not the explanation; «him»: the thing meant is spongebob squarepants, named in the text |
| role on a query wire | 22 | «solid»: it describes the wire (property), not the manner; «spongebob squarepants»: proper name needs name values, not property; quantity=several invented; «Is heating using microwave same as»: the goal's content is the comparison, not "use" |
| missing on a info wire | 20 | «should be in markdown»: the markdown format rule is dropped; «A little tension»: nuance is degree/quantity, not a property word; «learn more»: "more" is a degree nuance, not a thing to learn |
| type on a info wire | 20 | «nothing scary»: a rule for the story, not a fact; «Improve the following text»: the input's goal is a task to improve, not info; «No capital letters are allowed»: a format rule is a constraint |
| missing on a query wire | 18 | «how it went»: the wire has no concept word; «how there is fire underwater»: "underwater" location dropped, only "fire" kept; «At what age»: the question word's place is not marked asked |
| reference on a info wire | 13 | «has started at a job he works every day»: theme is the job, not the days; «with at least 500 words»: word count belongs to the template not the meeting; «he is a long lost relative»: theme is the man, not $t1 the rap |
| role on a task wire | 13 | «and let you know how it went»: agent is the user, not the assistant; «in an engaging way»: manner, not location; «Write a professional haiku»: agent is the assistant; the haiku is its theme |
| missing on a task wire | 11 | «Create a riddle about the name Sheldon»: no wire for the riddle to create; «using only 10 words»: the ten-word limit has no wire; quantity is ten; «regarding the concern that I've been rai»: the concern the assistance is about is dropped |
| type on a query wire | 10 | «for a goalkeeper»: the wire describes a score; the thing meant is the goalkeeper; «avoidance of unnatural sentences»: a requirement for the text, not a thing to find; «if C is the son of D»: a conditional statement given as fact, not a question |
| type on a constraint wire | 8 |  |
| invented on a query wire | 7 |  |
| grammar on a info wire | 7 |  |
| type on a task wire | 7 |  |
| grammar on a query wire | 7 |  |

By cause alone: role 66, missing 56, type 52, reference 40, invented 18, grammar 16, link 4, form 4. Goals wrong as a whole: split 36, none 10, merged 3.

Words of the input named by more than one rejection: reference «it» 4, missing «without change» 4, invented «i.e.» 2, missing «can't» 2, role «pride and prejudice» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| info | 151 | 68.9% | 84.2% |
| task | 138 | 61.3% | 86.1% |
| constraint | 80 | 82.5% | 93.6% |
| query | 65 | 69.2% | 81.3% |
| attachment | 32 | 87.5% | 90.6% |
| expressive | 12 | 66.7% | 73.3% |
| profile | 8 | 50% | 74.2% |
| opinion | 5 | 60% | 81.8% |
| desire | 4 | 50% | 87.5% |
| intention | 2 | 50% | 75% |
| acknowledgement | 2 | 100% | 100% |
| preference | 1 | 100% | 100% |
| suggestion | 1 | 100% | 100% |

## Published

66 accepted goal circuits added to the column `accepted_goals` of 58 rows (3 new rows in `eval/<source>/`, origin official-eval), in 9 files of webmeet-dataset/semantic-goal; 369 accepted circuits were labels already. Every row is evaluation only.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-round2-semantic-goal-official-s6925906) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->

## Notes: round 2 against fixes 1-6 on the same rows (seed 6925906)

The same 178 drawn rows as run 2026-12-07-semantic-goal-official-s6925906 (rules with fixes 1-6), read again with the round-2 rules (nine more fixes: commits 4010480 and 0ff8628 in soplang-nlu, lexicon commits 8a426ba27 and f852f2a88 in webmeet-dataset). The goals accepted in the first run were published as labels, so most goals take the `label` route here (283 of 501).

| Measure | Fixes 1-6 | Round 2 |
| --- | ---: | ---: |
| Wires plausible | 85.3% (1,557 of 1,826) | 86.0% (1,577 of 1,833) |
| Goals accepted | 69.5% (348 of 501) | 69.8% (349 of 500) |
| References right | 70.8% | 68.6% |
| Pronouns right | 64.2% (79 of 123) | 61.0% (75 of 123) |
| Goal types agreeing with labels | 80% | 80% |
| Wrong wires by cause (role / missing / type / reference) | 67 / 65 / 56 / 40 | 66 / 56 / 52 / 40 |
| Rules time per turn | 1.53 ms | 0.87 ms |
| DeepSeek cost | $0.59 | $0.23 |

Pronouns: 13 choices changed, 1 better ("learn more about it": the language), 5 worse, all from fix 8 (a chain of the same pronoun stays on one thing) in two rows: "Her big sister …" was already bound to "the tower" before round 2 and the chain carried that error to three later "her"; "ride it" took the "it" chain of the earlier sentences (the tyre) over "the bike" of its own sentence. A narrower chain (same sentence, or an earlier pronoun left outside the text) was tried on the training-side sample and was worse there (0 better, 2 worse), so fix 8 stays as measured on that sample.
