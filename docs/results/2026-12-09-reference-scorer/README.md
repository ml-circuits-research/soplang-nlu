# Reference scorer (switch `refscore`) and four reference rule fixes

Date: 2026-12-11. Code: `strategies/goal-rules/refscore*.mjs`, `references.mjs`, `clauses.mjs`, `fill.mjs`.
Data and models: `local-data/soplang-nlu/goal-rules/refscore/` (model m5 installed as `model.json`).

## Outcome

| Part | Decision |
| --- | --- |
| Scorer `refscore` | stays **off**: about +1.4 points at the normal level on the paired draw, but not significant (p 0.41); gold references unchanged; breaks 5 of 14 controls of the external suite |
| `strandedask`, `pronounword`, `rootgap`, `afterstatement` | **on** by default: gold identical, paired draw unchanged (0 better, 0 worse), +4 external cases, +2 live reference cases |

## What the scorer is

| Item | Value |
| --- | --- |
| Model | conditional logistic regression over the resolver's own options (candidates not excluded, plus "outside the text") |
| Features | role, level, rules' reasons, distance, clause nesting, number/person agreement, position, function words around the pronoun, candidate kind, group source; no noun identities |
| Scope (default `level`) | it picks only among options at the rules' level; it picks "outside the text" only when nothing fits; `SOP_GOAL_REFSCORE_SCOPE=all` frees it |
| Training | GUM, LitBank, GAP of `corpus-annotations/train` (CC BY 4.0, CC BY 4.0, Apache-2.0; WinoGrande not used: its blank is decided by knowledge of the nouns), plus judged semantic-goal train rows; about 10.2k corpus decisions and 1,626 semantic-goal lines |

## Measures

| Measure | Rules | Scorer |
| --- | --- | --- |
| Held-out, all sources (2,562 decisions) | 54.9% | 56.9% (free scope 57.6%) |
| Held-out, GUM / LitBank / GAP | 37.2 / 64.6 / 43.1 | 40.2 / 65.7 / 45.9 |
| Held-out, semantic-goal rows (249) | 48.6% | 53.0% |
| Gold references (469) | 53.3% | 53.3% |
| Gold frame F1 | 58.9 | 59.2 |
| Paired 2026-12-08 draw, normal (1,021 goals, Devin, judge rules ce7ef15a1c83) | 55.0% | 56.4% |
| Paired draw, flexible | 89.9% | 89.7% |
| Paired draw, goals below normal for a wrong reference | 138 | 123 |
| Paired rows better / worse at normal | | 14 / 9 (sign test p 0.41) |

About 16% of decisions have no right option at all: the scorer cannot fix those.

## External failure cases (nlu-demo, evaluation only)

| Suite | Off | Rule fixes | Scorer |
| --- | --- | --- | --- |
| external-fails, reported cases (99) | 56 | 60 | 53 (tentative-164390 and -239672 gained; 5 controls lost) |
| ref-cases.mjs, live brainVSS (10) | 2 | 4 (discourse-event, coqa-zen) | 4 (both tentative cases); 6 with the rule fixes |

The controls the scorer loses show two gaps between the coreference corpora and conversation:

| Case | Rules | Scorer |
| --- | --- | --- |
| "Mira and Theo packed a tent." / "Where did they take it?" | they → Mira+Theo | they → Theo |
| "Mira and Theo delivered the parcels." / "When did they deliver them?" | them → parcels | them → couriers |
| "Nora lent a compass to Max." / "When did he return it?" | he → Max | he → Nora |

In GUM and LitBank a coordinated group offered for "they" is right in about 1 case of 8; in the judged semantic-goal
rows it is right in about 2 of 5. Giving the semantic-goal rows more weight (3, 8) cost held-out accuracy and did not
fix the controls.

## Fixes found on the way

| Fix | Where |
| --- | --- |
| Crash in bindPronoun (mintaka-7ffb3a16: a candidate without a reasons list) | `references.mjs`, test `tests/references-reasons.test.mjs` |
| Corpus labels: matched by head word, not phrase start; earlier bound pronoun counts as its antecedent; group rule; no "outside" label when the window cut off the antecedent | `refscore-data.mjs`, `refscore-corpus.mjs` |

## Tie-breaking mode (switch `refscoretie`, 2026-12-11)

The scorer decides only when the rules have no reason to prefer one candidate: the options that stand equal with the
rules' choice (same level, same weight, both groups or both single, both persons or both not). It never takes "outside
the text". Otherwise the rules win. `refscore` is unchanged. Code: `chooseReference(..., tie)` in `refscore.mjs`.

| Measure | Off | `refscoretie` | `refscore` |
| --- | --- | --- | --- |
| External fails: controls | 14 / 14 | 14 / 14 | 10 / 14 |
| External fails: reported passing (99) | 67 | 67 | 64 |
| Contrast sets passing (78) | 74 | 74 | 74 |
| Gold references / frame F1 | 53.3% / same | 53.3% / same | 53.3% |
| ref-cases.mjs (10, live brainVSS) | 4 | 4 | 4 |
| Paired 2026-12-08 draw: rows with a different goal | | 7 | |
| Differing goals accepted at normal (14 goals) | 3 | 2 | |

A first version (equal weight only) still broke the "Mira and Theo packed a tent" control: "it" went to Theo, a person
tied in weight with the tent. Requiring the same group and person standing fixed it. Only 10 goals of the draw changed
(judged by Devin with the same rules, one pworker job, rows 1 better / 2 worse, p 1), so the mode does almost nothing:
ties are rare because the rules' weights seldom tie. Decision: stays **off**; the judged normal level did not rise.

## Not done

| Item | State |
| --- | --- |
| Fresh draw (seed 20261211) | read off / scorer / rule fixes; 284 differing goals prepared in `refscore/fresh/all/` (36 calls), not judged: the scorer stays off either way |
| `lost` switches on top of the scorer | not run: the scorer is off |

## Next

More conversational reference labels, especially groups and plural "they", before the scorer can go on. Or a narrower
use: let the scorer only break ties where the rules have no reason, and keep coordinated groups as the rules choose.
