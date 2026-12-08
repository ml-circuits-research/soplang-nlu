[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Segmenter hints h4

# Segmenter hints h4: retrained on the night's semantic-goal data, measured on the official benchmark (2026-12-08)

**Question.** The hint heads of syntacticSegmenter (act type, reference, person or group;
[first results](../2026-12-07-segmenter-hints/README.md)) did not help the semantic-goal rules with 1,172 training
pronouns. Overnight the data loops added about 4,000 accepted training rows (rules corrected by Qwen, goals written by
Qwen, generated dialogues). Retrained on them (h4), do the hints help the rules now? Kind: Reference.

**Answer in short.**

- **h4 is a better model than h3** on the same held-out pieces (1,336 pieces, 10% of the source ids): act 75.2% against
  73.6%, the 17 rarer act types 47.0% against 39.0%, reference 70.6% against 69.3%, person 95.5% against 95.2%.
- **The hints still do not help the rules.** On the same 356 official rows (seeds 899961526 and 263853893), local Qwen
  judge: wires plausible 80.7% rules alone, 79.9% with h3, 80.0% with h4; goals accepted 57.3%, 56.6%, 56.6%; pronouns
  right 55.0%, 52.3%, 54.3%. Each part of h4 alone is also below the rules alone (act part 80.2% / 56.9%, reference part
  80.3% / 57.0%).
- **Decision: hints stay off** (no default hints model; `SOP_GOAL_HINTS` unset). h4 is kept as the newest heads to
  retrain from; h3 is kept for comparison.

## Terms used here

| Term | Meaning |
| --- | --- |
| h3, h4 | Hint heads files (`hints.pt`, 0.76 MB, one own transformer layer on the frozen segmenter trunk). h3: trained 2026-12-07 on 4,979 pieces. h4: trained today on 11,458 pieces, same recipe. |
| off / with | Rules alone; rules using the hints as hints (`SOP_GOAL_HINTS=with`, `strategies/goal-rules/hints.mjs`, thresholds unchanged). |
| act part, ref part | Only the act-type hint, or only the reference hint, used (`SOP_GOAL_HINT_PARTS`). |
| Pronoun rows | Rows whose input says a third-person pronoun (he, she, it, they and their forms). |
| Incomplete wires | Wires that miss a required part (doer, object, content) by `checkComplete`. |

## Data (`strategies/syntactic-segmenter/hints-data.mjs`)

Built from the accepted rows of `webmeet-dataset/semantic-goal/train/` after both loops stopped (8,246 rows used, 35
left out as evaluation texts). Changes to the label builder for the new forms:

| Form | Handling |
| --- | --- |
| `inferred=<key>` (the unseen reply `concept="reply"`, a doer filled from context) | An inferred concept or name labels no word and anchors no goal; a role marked inferred is not counted as a reference said in the piece. |
| `concept="be"` | "be" is in most pieces: a goal with head "be" is anchored only where at least one more word of the goal stands. Every goal now anchors to the candidate piece that holds the most words of its other wires (the first on a tie). |
| `concept="amount"` ("how much") | No word says it: the goal gets no act label (left out, not guessed). |
| Criteria query wires (unresolved things) | As before: no word of their own; a pronoun whose criteria match is labelled "outside the piece". |
| `refs` = `[]` (rows written by Qwen; judged rows with no decision) | Before: read as "judged, no decision", so those rows gave no reference labels at all. Now counted like written rows, but without the "no referent" label: 15 such "no referent" labels checked by hand were mostly wrong ("split it", "reporting it", "if it's legitimate"). A hand check of 15 reference labels of the Qwen-written rows found about 11 right; wrong ones are "them" / "they" whose antecedent is in the same piece labelled "outside". |

Synthetic dialogues are included at full weight: `hints.py` has no per-row weights (only class weights).

| Head | h3 data (all splits) | h4 data (all splits) |
| --- | --- | --- |
| Pieces written (train / held out) | 5,279 / 608 | 11,758 / 1,336 |
| act words | 21,198 | 38,292 |
| act words of the 17 rarer types | 1,161 | 3,843 |
| ref (antecedent in piece / no referent / outside) | 515 / 99 / 836 | 1,129 / 132 / 1,922 |
| person words | 21,210 | 45,176 |

Rarer act types in the h4 data: constraint 1,231, expressive 479, profile 341, opinion 323, intention 267, desire 243,
preference 234, attachment 197, acknowledgement 116, answer 85, declaration 81, commitment 66, agreement 62, suggestion
46, disagreement 38, correction 22, topic 12.

| Origin of the rows | Rows | act words | of them rarer types | ref | person |
| --- | --- | --- | --- | --- | --- |
| Earlier (Codex or rules, judged) | 4,107 | 17,319 | 717 | 1,368 | 16,685 |
| Rules accepted by judging (train-by-judging) | 1,890 | 9,231 | 1,179 | 584 | 11,136 |
| Rules corrected by Qwen (`+qwen-fix`, `+qwen-ref-fix`) | 1,099 | 7,894 | 911 | 992 | 9,814 |
| Written by Qwen (`qwen-write`) | 440 | 1,149 | 345 | 45 | 2,171 |
| Generated dialogues (`qwen-gen+qwen-write`, synthetic) | 710 | 2,699 | 691 | 194 | 5,164 |

## Training (pworker job kind `segmenter-hints-train`, CPU)

Same recipe as h3: 1 own layer, 40 epochs, frozen trunk of `combvss-current` (same trunk SHA as brainVSS `current`
v24-ka-c24-slim). 290 s on the CPU (h3: 105 s). Parity: 300 of 300 held-out channels bit-identical with the heads on.

| Held out (h4's 1,336 pieces, same for both) | h3 | h4 |
| --- | --- | --- |
| act, all labelled words (3,942) | 73.6% | **75.2%** |
| act, info/query/task | 77.9% | **78.8%** |
| act, the 17 rarer types | 39.0% | **47.0%** |
| ref, all (313) | 69.3% | **70.6%** |
| ref: antecedent in piece / no referent / outside | 46 / 13 / 158 | 48 / 4 / 169 |
| person | 95.2% | **95.5%** |

h4 predicts "no referent" far less (fewer such labels in its data).

## Official benchmark: rules alone, with h3, with h4

Same draws (`draw.jsonl` copied from the earlier runs of seeds 899961526 and 263853893), same brainVSS readings (cache of
v24-ka-c24-slim), rules at commit 9451ac4, local Qwen judge only (`--max-usd 0`). Hints computed by `hints.py annotate`
from the same words and gap atoms (the reader's own call; 69 of 74 pieces checked bit-identical with a reading with the
heads on, the other 5 are read by brainVSS in parts). Labels read from the eval files of webmeet-dataset b0a3913 (a
snapshot: another session was rewriting the eval pool during the runs). 3 goals of the h4 run of seed 899961526 stayed
unjudged (Qwen answers cut by length).

| Variant (both seeds, 356 rows) | Wires plausible | Goals accepted | References right | Pronouns right | Incomplete wires |
| --- | --- | --- | --- | --- | --- |
| off: rules alone | **80.7%** (3,339 of 4,137) | **57.3%** (651 of 1,137) | **58.3%** (211 of 362) | **55.0%** (142 of 258) | 3.5% |
| with h3 | 79.9% (3,315 of 4,150) | 56.6% (643 of 1,137) | 56.4% (204) | 52.3% (135) | 3.7% |
| with h4 | 80.0% (3,315 of 4,142) | 56.6% (642 of 1,134) | 57.7% (209) | 54.3% (140) | 3.6% |
| h4, act part only | 80.2% (3,317 of 4,136) | 56.9% (645 of 1,134) | 58.3% | 55.0% | |
| h4, ref part only | 80.3% (3,327 of 4,144) | 57.0% (648 of 1,137) | 57.7% | 54.3% | |

| Per seed | off | h3 | h4 |
| --- | --- | --- | --- |
| 899961526: wires / goals / pronouns | 80.8% / 58.3% / 56.3% | 80.1% / 57.8% / 56.3% | 79.5% / 56.6% / 57.1% |
| 263853893: wires / goals / pronouns | 80.6% / 56.2% / 54.1% | 79.7% / 55.4% / 49.3% | 80.5% / 56.6% / 52.1% |

**Rows with a pronoun** (651 goals) against the rest (486 goals): wires plausible / goals accepted.

| Variant | Pronoun rows | Other rows |
| --- | --- | --- |
| off | **81.0%** / **57.0%** | 80.4% / 57.6% |
| with h3 | 79.1% / 55.6% | 81.0% / 57.8% |
| with h4 | 79.9% / 56.1% | 80.2% / 57.3% |

**Reading.** Retraining on twice the data made the heads better on their own held-out pieces, mostly on the rarer act
types, and h4 is less harmful than h3 to pronouns (54.3% against 52.3%). But the rules alone still win on every
measure; the differences are small (under one point on wires and goals) and the hints change only 40-70 goals per seed.
The type agreement on the few benchmark-1 goals of seed 263853893 rose with the act part (64.6% to 72.9%, 48 paired
goals), but the judge found more wrong wires in the retyped goals overall. The hints stay off.

## How to repeat

| Step | Command |
| --- | --- |
| Data | `node strategies/syntactic-segmenter/hints-data.mjs $SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints/data.jsonl` (h3's data kept in `hints/h3-data/`) |
| Train (pworker, CPU) | `pworker gpu-job submit --kind segmenter-hints-train --kinds workflows/jobs --priority 60 --name segmenter-hints-h4 --param out=$SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints/h4 --param layers=1 --param epochs=40` |
| h3 on h4's held-out | `hints.py measure --trunk $SOP_NLU_LOCAL_DATA/brainvss/model/combvss-current --hints .../h3/hints.pt --data .../hints/data.jsonl --out .../h4/measure-h3-on-h4-data.json` |
| A variant run | copy `draw.jsonl` and `build.json` of an earlier run of the seed into `$SOP_NLU_RUNS/2026-12-08-hints-<v>-semantic-goal-official-s<seed>`, then `run-official.mjs read --run <dir> [--hints <hints.pt>]` (parts: `SOP_GOAL_HINT_PARTS=act\|ref`), `judge --run <dir> --max-usd 0`, `score --run <dir>` (with `SOP_DATASET` = the snapshot `$SOP_NLU_LOCAL_DATA/semantic-goal/official/dataset-snapshot-b0a3913`) |

Run folders: `$SOP_NLU_RUNS/2026-12-08-hints-{off,h3,h4,h4act,h4ref}-semantic-goal-official-s{899961526,263853893}`
(results.json each; no README written, no publish). Verdicts in `webmeet-dataset/semantic-goal/verdicts/`.

---

Up: [Semantic-goal layer](../../semantic-goal/README.md) · Previous: [Segmenter hints](../2026-12-07-segmenter-hints/README.md)
