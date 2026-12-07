[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Official semantic-goal benchmark, seed 6925906

# Official semantic-goal benchmark, seed 6925906 (2026-12-07)

This page: one run of the official semantic-goal benchmark: a fresh random 10% of the held-out real texts, read by brainVSS syntax and the rules (`goal-rules`, hints off), every goal circuit judged for plausibility, the accepted ones saved in the dataset. Kind: Reference (measurement record). How it works: [docs/semantic-goal, official benchmark](../../semantic-goal/README.md#official-semantic-goal-benchmark).

**Draw.** 178 of the 1,780 rows of the pool (benchmark-1 100, real-pending-eval 261, official-2 real turns 1,419). Drawn: benchmark-1 6, real-pending-eval 25, official-2 real turns 147; by kind short 161, context 15, long 2.

## Results

| Measure | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| Rows | 178 | 161 | 2 | 15 |
| **Wires plausible** | 85.3% (1,557 of 1,826) | 85.7% (1,469 of 1,715) | 94.1% (16 of 17) | 76.6% (72 of 94) |
| Goals accepted (every wire and the goal as a whole) | 69.5% (348 of 501) | 68.6% (314 of 458) | 90% (9 of 10) | 75.8% (25 of 33) |
| References right | 70.8% (121 of 171) | 73.3% (118 of 161) | - | 30% (3 of 10) |
| Pronouns right | 64.2% (79 of 123) | | | |
| Goal type accuracy (benchmark-1 rows of the draw, 6 rows; query = task) | 80% (8 of 10 paired goals) | | | |
| Rules ms per turn (syntax read from the cache) | 1.53 | | | |
| brainVSS ms per piece (CPU, one thread per process; wall time of the read step x processes / pieces, model loading included) | 1918 (311 pieces read now, 101 from the cache; model v24-ka-c24-slim) | | | |

Wires plausible counts the wires of each goal itself (copies of linked goals not counted). A goal whose circuit equals a label of its row counts every wire as plausible. Goals still open (no verdict) are left out of the percentages.

## Route of each goal

Each distinct goal circuit of a row, by how its verdict was reached (owner's judging scheme):

| Route | All | Short | Long | With context |
| --- | ---: | ---: | ---: | ---: |
| `label`: equals a label of its row in the dataset (written label or accepted earlier): no LLM | 34 | 31 | 1 | 2 |
| `reuse`: a verdict of an earlier run in the store: no LLM | 42 | 38 | 0 | 4 |
| `qwen`: judged now by the local Qwen judge (its acceptance is final) | 260 | 236 | 7 | 17 |
| `deepseek`: not accepted by Qwen, judged once by DeepSeek (final) | 165 | 153 | 2 | 10 |

DeepSeek accepted 29 of the 165 goals the local Qwen judge had not accepted.

**Cost.** Local Qwen: no money cost. DeepSeek (deepseek-v4-1-flash-1017 through Vibe, cap $5): 98 calls, $0.5916 (1042714 input tokens, 296704 cached, 298846 output; $0.30 / $0.03 cached / $1.20 per million tokens).

## Why wires were rejected: the work list for rule fixes

Cause (the judge's cause of a wrong wire: `type` wrong wire type; `role` wrong role key; `reference` bound to the wrong thing; `missing` a part of the input left out; `invented` a value the input does not hold; `grammar` a grammar word kept as a value; `form` against the form, e.g. a linking word as a key; `link` a wrong `given`/`depends`) and the type of the wire:

| Cause on wire type | Wires | Examples (words of the input concerned: why) |
| --- | ---: | ---: |
| role on a query wire | 24 | «solid»: it describes the wire (property), not the manner; «spongebob squarepants»: proper name needs name values, not property; quantity=several invented; «in 1952»: 1952 is a time, not a location |
| role on a info wire | 22 | «he's made $250»: John is the agent, the 250 the theme; «learn more about it»: theme is a degree; the thing learned is "it"; «I can help»: the speaker of that phrase is the assistant |
| type on a task wire | 22 | «8 games»: a stated count is info, not task; «New 3DS»: a named console that exists: query, name values; «Building on the previous question»: a discourse lead-in, not a task to build anything |
| missing on a query wire | 22 | «how it went»: the wire has no concept word; «how there is fire underwater»: "underwater" location dropped, only "fire" kept; «At what age»: the question word's place is not marked asked |
| missing on a task wire | 21 | «Create a riddle about the name Sheldon»: no wire for the riddle to create; «using only 10 words»: the ten-word limit has no wire; quantity is ten; «The bullet points should be in markdown »: format rule is not kept |
| reference on a query wire | 19 | «how it went»: "it" is the attempt, not the explanation; «it»: the thing meant is the wire/choice, not the explanation; «him»: the thing meant is spongebob squarepants, named in the text |
| role on a task wire | 18 | «assuming he makes the same amount»: an assumption is a condition, not the theme; «in Russian»: Russian tells how to talk, not the game's location; «and let you know how it went»: agent is the user, not the assistant |
| missing on a info wire | 15 | «A little tension»: nuance is degree/quantity, not a property word; «SSDs»: plural without a number, needs quantity=several; «The text is about how to learn a languag»: description absent; the text would be theme |
| type on a info wire | 14 | «nothing scary»: a rule for the story, not a fact; «include two sections: "SECTION 1"»: it is a format rule on the answer, not a fact; «include in your answer that»: this is a request (task), not info |
| reference on a info wire | 14 | «has started at a job he works every day»: theme is the job, not the days; «to just leave it on my front door»: theme is "last week", not the item left; «that this is secure package»: "this" is the package, not the call |
| grammar on a query wire | 9 |  |
| reference on a task wire | 7 |  |
| type on a query wire | 7 |  |
| type on a constraint wire | 6 |  |
| invented on a query wire | 6 |  |

By cause alone: role 67, missing 65, type 56, reference 40, invented 18, grammar 15, link 5, form 3. Goals wrong as a whole: split 31, none 11.

Words of the input named by more than one rejection: reference «it» 5, missing «without change» 4, invented «i.e.» 2, missing «can't» 2, missing «especially» 2.

## By goal type

| Type of the goal wire | Goals | Accepted | Wires plausible |
| --- | ---: | ---: | ---: |
| info | 151 | 68.9% | 84.7% |
| task | 139 | 58.3% | 82.6% |
| constraint | 80 | 86.3% | 95.5% |
| query | 65 | 69.2% | 81.3% |
| attachment | 32 | 87.5% | 90.6% |
| expressive | 12 | 66.7% | 73.3% |
| profile | 8 | 50% | 74.2% |
| opinion | 5 | 60% | 78.9% |
| desire | 4 | 50% | 86.2% |
| intention | 2 | 50% | 75% |
| acknowledgement | 2 | 100% | 100% |
| suggestion | 1 | 100% | 100% |

## Published

324 accepted goal circuits added to the column `accepted_goals` of 128 rows (110 new rows in `eval/<source>/`, origin official-eval), in 9 files of webmeet-dataset/semantic-goal; 45 accepted circuits were labels already. Every row is evaluation only.

## Files

| File | What it holds |
| --- | --- |
| `draw.jsonl`, `build.json` | the draw and the pool counts |
| `baseline.jsonl`, `read.json` | the goals of the rules and the reading counts and speed |
| webmeet-dataset `semantic-goal/verdicts/` (run 2026-12-07-semantic-goal-official-s6925906) | this run's new verdicts (goals and references), in the store |
| `results.json` | every number of this page |
| `cost.json`, `published.json` | cost and publish counts |

Made by `node tests/benchmark/semantic-goal/run-official.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
