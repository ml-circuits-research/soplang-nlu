[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Segmenter hint heads on clean data

# Segmenter hint heads retrained on the clean training data (2026-12-08)

**Question.** The [DeepSeek training filter](../2026-12-08-train-ds-filter/README.md) marks which goals of
`semantic-goal/train` may be used for training. If the hint heads of syntacticSegmenter (act type, reference, person)
learn only from those goals, are the heads better, and do the goal rules get better with them? Kind: Reference.

**Answer in short.**

- **No. Hints stay off.** On 300 fresh turns, rules with the best new heads (2 own layers) against rules alone: of the
  goals that differ, the judge accepted 14 only with hints and 11 only without (sign test p = 0.69); counted by row
  (one changed hint often changes several goals of a row), 7 rows better with hints, 6 worse (p = 1.0).
- **The variant with the current head (1 own layer) is worse than rules alone**: 4 against 14 goals (p = 0.03),
  2 against 8 rows (p = 0.11).
- **The clean data does not make better heads.** On the same 1,496 held-out pieces (clean labels), all heads are within
  about one point: act 78.0-78.2% (h5 78.1%), reference 69.6% (h5) to 73.1%, person 96.3-96.9%. The clean set has 44%
  fewer act labels, and the rarer act types fall from 55% (h5) to 50%.
- **Where the hints change a goal, the goal is mostly wrong either way** (159 of 211 differing goals rejected in both
  variants), as with h4 and h5.

## Terms used here

| Term | Meaning |
| --- | --- |
| Hint heads | The small layer on the frozen syntacticSegmenter trunk that gives, per word, an act type, where a pronoun points (`ref`), and person or group ([h5](../2026-12-08-segmenter-hints-h5/README.md)) |
| Clean data | Hint labels built only from the goals `lib/train-filter.mjs usableGoalsOf` keeps: goals DeepSeek accepted on the circuit the row holds now; no goal of rows made by asking (route R6); case-30 stand-ins are rejected in `ds_verdicts`, so left out |
| All data | The same snapshot without the filter (`HINTS_TRAIN_FILTER=off`), the way h5 was built |
| h7-clean-l1, h7-clean-l2 | New heads on clean data with 1 or 2 own Transformer layers; h7-all-l1: 1 layer on all data (control) |
| off | The goal rules alone (hints off, the default); noun-kind head on in every variant (the default) |
| Differing goals | Goals of the same row and position whose circuit differs between two runs; only they can change a score |

## Data

Snapshot: `webmeet-dataset` commit `b7c34492f2` (`semantic-goal/train` extracted with `git archive` to
`$SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints-clean/dataset-snapshot/`, the other folders linked), so the running
rewrite job could not change the data during the build. Held out as before: 10% of the source ids (split `eval`); every
folder named `eval`, `eval/fresh`, `corpus-annotations/eval` and `legacy/` is excluded by `hints-data.mjs`.

Code change (`strategies/syntactic-segmenter/hints-data.mjs`, the reviewed diff of the filter work): goals come only
from `usableGoalsOf`. In a row where some goals were left out, references are not counted from the remaining goals
(that could give a wrong "no referent" or a wrong antecedent); only the judged `refs` column labels them there.
`HINTS_TRAIN_FILTER=off` restores the old behaviour.

| Rows (13,535 judged, 59 excluded as eval texts) | Count |
| --- | ---: |
| every goal usable | 5,352 |
| some goals usable | 1,666 |
| no goal usable (rejected, not judged, or made by asking) | 6,458 |

| Labels | All data | Clean data | Change |
| --- | ---: | ---: | ---: |
| pieces, train / held out | 21,860 / 1,684 | 20,219 / 1,496 | −8% |
| act words | 48,856 | 27,313 | −44% |
| of them rarer types (not info/query/task) | 5,163 | 2,280 | −56% |
| constraint | 2,057 | 885 | −57% |
| reference labels (pointer / none / outside) | 11,641 (4,651 / 217 / 6,773) | 10,916 (4,427 / 169 / 6,320) | −6% |
| person words | 70,958 | 53,124 | −25% |

Most lost act labels come from the rows the rules wrote and a judge accepted (17,742 → 5,496 act words); the earlier
Codex rows are outside the filter and keep theirs (17,973 → 17,708). References change little because most come from
the judged `refs` column, which the filter keeps.

## Training

GPU, through `tools/gpu-run.sh`, one job at a time (script `$SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints-clean/run-train.sh`).
Same recipe as h5 (frozen trunk `combvss-current`, same trunk hash as the reading model, 40 epochs, 1,024 tokens a batch,
lr 1e-3), the full budget: 115 s (1 layer, 0.76 MB) and 153 s (2 layers, 1.45 MB). Parity: 300 of 300 held-out brainVSS
channels identical with the heads on, both models. Models: `$SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints/h7-{clean-l1,clean-l2,all-l1}/`.

## Head accuracy on held-out pieces

Clean held-out labels (1,496 pieces; none of these source ids was trained on by any of the heads):

| Heads | act (2,813 words) | info/query/task | rarer types | constraint (95) | ref (401) | in piece / none / outside (153 / 19 / 229) | person |
| --- | --- | --- | --- | --- | --- | --- | --- |
| h5 (old data, earlier rows) | 78.1% | 80.1% | **54.9%** | **51** | 69.6% | 68 / 5 / 206 | 96.5% |
| h7-all-l1 (all data, snapshot) | 77.4% | 79.5% | 54.0% | **51** | **73.1%** | 74 / **6** / 213 | **96.9%** |
| h7-clean-l1 | 78.0% | 80.4% | 50.5% | 44 | 72.3% | **75** / 4 / 211 | 96.4% |
| h7-clean-l2 | **78.2%** | **80.7%** | 50.5% | 46 | **73.1%** | **75** / 4 / **214** | 96.5% |

On all held-out labels (1,684 pieces, 4,713 act words, including goals the filter rejects) the clean heads are lower on
acts (73.3% and 74.3% against h5 75.3%): they no longer learn the rejected goals' types, as intended.

Reading: the filter neither helps nor hurts the heads on clean labels. References gain about 3 points from today's rows
(h5 → h7-all-l1), not from the filter. The second own layer adds nothing measurable (+0.2 act, +0.8 ref).

## Goal rules with hints on and off

Fresh pool, seed 949366652: 300 turns (147 short, 71 long, 82 with context), never in any training data. Same syntax
readings for every variant (brainVSS `v24-ka-c24-slim`).

**Judge.** The differing goals of the three runs (586 distinct circuits in 60 rows) were judged by the pworker virtual
model `judge` (`local-wire-judge.mjs wires --completeness on`, pworker job `job-459af1a6acd2`, 19 min) into a separate
store. Devin Flash was rate-limited by the running rewrite job, so all 126 calls were answered by **Devin SWE-2 alone,
without the confirming engine**: 110 accepted, 476 rejected.

| Rules + | Goals differing | only off accepted | only hints accepted | both | neither | not judged | sign p | Rows: off better / hints better / tie | sign p |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| h7-clean-l1 | 212 | **14** | 4 | 29 | 162 | 3 | **0.03** | 8 / 2 / 38 | 0.11 |
| h7-clean-l2 | 211 | 11 | **14** | 25 | 159 | 2 | 0.69 | 6 / 7 / 36 | 1.0 |

The goal count over-weights rows: a context goal linked by `given` to every goal changes all goals of a row when one
hint changes it ("Please take your time and reflect …": 5 of h7-clean-l1's 14 losses). The row count is the fairer test.
Pronoun decisions that differ (100 and 98) were not judged; with no goal difference that stands out there was no reason
to spend judge calls on them.

### What the differences look like (read by hand)

| Turn (shortened) | What the hint changed | Judge |
| --- | --- | --- |
| "Assuming I go with the first option … Assume refinancing costs 2,000$" | `assume` task → constraint | hints accepted, off rejected ("hypothetical rule for later work is constraint"): a right retyping |
| "let's say I have $2m in stocks … How would I structure this?" | `say` task → constraint | hints rejected ("premise is info, not a constraint"), off accepted: a wrong retyping |
| "Justify why each experiment is necessary …" | `justify` task → constraint | hints rejected: the main request retyped |
| "Has Danny DeVito done any recent work in movies or tv?" (context about comedies) | the unresolved "those" of a context goal becomes "comedy" | hints accepted, off rejected; doubtful as a reading (`location="comedy"` on DeVito) |
| "unleash your inner William Zinsser … Use British spellings …" (long text) | type and link changes in several context goals | 4 against 1 for hints, but most goals of the row are wrong in both |
| "Write an extremely long story about a man named Steven …" | pronoun antecedents in context goals | 2 against 4 for off |

The act hint acts only through the constraint/commitment retyping table (`en.goal.hint`), and it is right about as often
as wrong. The reference hint changes antecedents in long texts whose goals are wrong for other reasons.

## Decision proposal

Keep hints off (`SOP_GOAL_HINTS` unset). Training on the clean data is now the default of `hints-data.mjs` for future
heads; h7-clean-l2 is the best head so far on clean held-out labels and can replace h5 in later hint experiments. The
interface (hints nudging single rule decisions) remains the open problem, not the head accuracy (see
`semantic-goal-work.md`, problem 2).

## Limits

- One draw of 300 turns; 25 goals or 13 rows carry the comparison.
- One judge engine (SWE-2) without confirmation; the pool's usual confirmation would reject more.
- Pronoun decisions not judged.

## How to repeat

| Step | Command |
| --- | --- |
| Snapshot | `git archive b7c34492f2 semantic-goal/train` into `hints-clean/dataset-snapshot/`, other dataset folders linked; `SOP_DATASET=<that folder>` |
| Data | `node strategies/syntactic-segmenter/hints-data.mjs …/hints-clean/data-clean.jsonl` (and `HINTS_TRAIN_FILTER=off` for `data-all.jsonl`) |
| Train, measure, parity | `…/hints-clean/run-train.sh` (each step through `tools/gpu-run.sh`; `hints.py train --layers 1|2 --epochs 40 --tokens 1024 --device cuda`, `hints.py measure`, `hints.py parity`) |
| Read | `run-official.mjs prepare --pool fresh --run $SOP_NLU_RUNS/2026-12-08-hintsclean-off-semantic-goal-official-fresh-s949366652`, copy `draw.jsonl`, `build.json` to the `-cl1-`/`-cl2-` folders, `run-official.mjs read --run <dir> [--hints …/h7-clean-l1/hints.pt]` |
| Judge differing goals | `node tests/benchmark/semantic-goal/differing-todo.mjs todo.jsonl <off> <cl1> <cl2>`, then `pworker job run --purpose semantic-goal-judge --name hintsclean-judge -- env SEMANTIC_GOAL_JUDGED=<store> SOP_LLM_URL=http://127.0.0.1:18080/u/qwen node tests/benchmark/semantic-goal/local-wire-judge.mjs wires todo.jsonl 2026-12-08-hintsclean-judge --completeness on` and `pworker job wait <id>` |
| Compare | `SEMANTIC_GOAL_JUDGED=<store> node tests/benchmark/semantic-goal/compare-variants.mjs <off> <cl2>`; per row: `python3 tests/benchmark/semantic-goal/compare-variants-rows.py <store> <off> <cl2> [x]` |

Files: `$SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints-clean/` (data, stats, measures), store and examples in
`$SOP_NLU_LOCAL_DATA/semantic-goal/official/hintsclean-judge/`.

---

Up: [Semantic-goal layer](../../semantic-goal/README.md) · Previous: [Segmenter hints h5](../2026-12-08-segmenter-hints-h5/README.md)
