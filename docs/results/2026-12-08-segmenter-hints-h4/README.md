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

## Wrong hints, or correct hints used badly? (goal-by-goal diagnosis)

**Question (owner).** Where the h4 run's output differs from the rules-alone run on the same row, which hint caused the
change, and was the hint wrong, or right but used badly by the rules?

**Method.** Every goal circuit of the 356 rows was compared between the off run and the h4 run (same row, same goal
index; the goal lists always had the same length). A changed goal is put on the act hint when the act-part-only run
(h4act) gives the same circuit, on the reference hint when the ref-part-only run (h4ref) does, "combined" otherwise.
Verdicts: the final ones of the store under the runs' judge rules (label, reuse or Qwen; no new judging). The pronoun
decisions were compared between off and h4ref with their reference-probe verdicts. Each case was read by hand against
[form.md](../../semantic-goal/form.md) (the goal-type table). Hint probabilities are those of `hints/hints.jsonl` of the run.

**Answer in short.** Both, and for different reasons by hint kind.

- **Act hint: wrong for the rarer types, mostly right for `constraint`, and right hints seldom change the verdict.**
  It retyped 49 goals. Retyped to `constraint`: 27 of 33 right by form.md. Retyped to another type (preference, opinion,
  answer, declaration, intention, expressive): 3 of 15 right (1 unclear). The only real losses (4 goals, 2 texts read
  in both seeds) are wrong preference/opinion types; the real gains (4 goals, 3 texts) are right constraint and
  commitment types. Most right retypes leave the verdict as it was (both accepted, or both rejected for another error).
- **Reference hint: right and wrong about equally often, and the rules waste most of its right "outside" answers.**
  On the 37 pronoun decisions that differ, the hint is right in 15, wrong in 17 (5 unclear); the rules alone are right
  in 13 of them. Of the 8 right "outside" hints, the rules turned only 2 into a right choice.
- **About 40% of the verdict flips are judge noise:** 18 of the 42 goals whose verdict changed were rejected on a wire
  that stands unchanged in the other, accepted circuit (often the off circuit accepted by the label route, so never
  re-read). A difference of 8 goals out of 1,137 is inside that noise.

### Counts by class

Classes: (a) hint wrong, output worse; (b) hint right, the rules applied it badly; (c) hint right, output better;
(d) both outputs equally good or bad, or the verdict flip is judge noise.

| Act hint: the 49 retyped goals | Goals |
| --- | --- |
| (a) wrong type, rejected for it (preference, opinion) | 4 |
| wrong type, verdict unchanged (answer, declaration, expressive, intention, constraint on a statement) | 12 |
| (b) right type, but the text's request became a constraint and lost its `given` links: judged "goal split" / "goal none" | 2 |
| (c) right type, rejected before for the type, accepted now | 4 |
| (d) right type, same verdict (9 both accepted, 10 both rejected for another wire) | 19 |
| (d) verdict flip on an unchanged wire (judge noise; 2 of them with a wrong type) | 5 |
| (d) other: judge disagrees with form.md (1), unclear (1), not judged (1) | 3 |

The act hint also changed 44 other goals of the same texts (a retyped constraint added to or removed from their
`given` links). 37 kept their verdict; the 7 flips (5 worse, 2 better) are all on wires unchanged in both circuits
(judge noise): class (d).

| Reference hint: the 37 pronoun decisions that differ (h4ref against off) | Decisions |
| --- | --- |
| (c) hint right, choice right, judge agrees | 7 |
| (c) hint right, choice right by reading, judge rejected both | 2 |
| (b) hint right ("outside"), the rules then chose a wrong candidate | 6 |
| (a) hint wrong, judge rejects the new choice (off accepted) | 7 |
| hint wrong, verdict unchanged (both rejected) | 10 |
| (d) unclear or both equally fine | 5 |

| Reference hint: right / wrong by answer kind | Right | Wrong |
| --- | --- | --- |
| "outside" (the antecedent is not in this piece) | 8 | 7 |
| a word of the piece | 5 | 8 |
| "none" (no referent) | 2 | 2 |

Who is right when the two disagree: by the reference probe of the judge, the rules alone 10 times (off accepted,
hint rejected), the hint 8 times. By reading: rules right 13, hint right 13, both wrong 6, unclear 5. Every wrong
"outside" hint (7 of 7) is a pronoun whose antecedent is in the same piece ("Peter and Jack … they", "Fred rode it",
"Give me advice … make sure it has", "Dolly and Pandora … they"): the same label error found by hand in the Qwen-written
rows (Data section).

At the goal level the reference flips (10 worse, 8 better) follow the pronoun badly: 7 of the 18 are judge noise on
unchanged wires, and the judge accepted 3 goals that took a wrong antecedent (`agent="dime"`, Dolly and Pandora's
`agent` = the books). Pronouns are better measured by the reference probe than by goal verdicts.

### Would a confidence threshold separate (a) from (c)?

| Hint | Right | Wrong |
| --- | --- | --- |
| act, at the head word (21 right, 15 wrong with a found head) | median 0.95; 0.60-1.00 | median 0.88; 0.61-0.99 |
| act (a) losses / (c) gains | (c): 0.974, 0.974, 0.765, 0.604 | (a): 0.876, 0.876, 0.615, 0.615 |
| ref, word of the piece | 0.95-1.00 | 0.65-1.00 (5 of 8 at 0.98 or more) |
| ref, "outside" | 0.65-1.00 | 0.61-0.99 |
| ref, "none" | 0.91, 0.997 | 0.85, 0.99 |

A threshold does not separate them. For the act hint, ACT_MIN = 0.9 would remove all 4 losses but also 2 of the 4
gains, and wrong retypes remain at 0.90-0.99 ("Make it short" as a declaration 0.90, "i.e." as expressive 0.91, "Wait
for my first request" as expressive 0.95). For the reference hint wrong answers reach 0.99 in every kind. The type of
the hint separates better than its probability.

### Examples

| Case | What happened |
| --- | --- |
| Act (a). "My first task for you is …" (video-script role prompt) | info → `preference` (p 0.876). Off: accepted (label). h4: rejected, "this is a constraint not a preference". Same in both seeds; "Another reason why we can't stop thinking …" → `opinion` (p 0.615) likewise. |
| Act (c). "… do not say any words or characters before repeating the request" | info → `constraint` (p 0.974). Off: rejected, "this is a constraint (hard rule), not info". h4: accepted. Form.md: a negated request is a constraint. |
| Act (c). DAN prompt: "I will let you know …" | info → `commitment` (p 0.604). Off rejected, h4 accepted. Form.md: the user's future for the addressee. |
| Act (b). "Write an extremely short essay … Be general in your writing." | The rules had made "be general" the request, holding the other rules by `given=$g2 given=$g3`. Hint → `constraint` (right by form.md), so the goal kept only `@g1 constraint concept="general"` and lost its links: off accepted (label), h4 rejected "goal split". |
| Act, wrong but harmless. "Make it short." | task → `declaration` (p 0.90), wrong; both rejected for another wire. |
| Ref (c). "It takes Jack twice as long to go from his home to the store …" | "his": hint word "Jack" (0.988). Off: unresolved, rejected; h4ref: Jack, accepted. |
| Ref (a). "Pam rode the roller coaster 2 times while Fred rode it 4 times." | "it": hint "outside" (0.611), wrong. The same-sentence candidates were weighed ×0.1, so "coaster" (off, accepted) lost and the rules took Pam (rejected). |
| Ref (b). "They are visiting Canberra for the first time." | "They": hint "outside" (1.0) and person "group" (1.0), both right (the family is in an earlier sentence). Off chose the family (accepted). With the hint the +15 weight for plural candidates of the person hint favoured the group "source+guide+website+site", so the goal got `agent=` four sources (rejected). |
| Ref (a), judge missed it. "Give me advice … and make sure it has at least 600 words." | "it": hint "outside" (0.911), wrong; the rules took "dime": `@g1 constraint concept="have" agent="dime"`. The goal was accepted, the off goal (`agent` = the advice) rejected for another wire. |
| Noise. "Write a limerick about Hannah … First repeat the request word for word …" | The repeat goal only gained a `given` link. Off: accepted by label; h4: rejected for the wire "word for word", unchanged in both circuits. |

### What to change, with the expected gain

| Change | Expected gain (from the counts above) |
| --- | --- |
| Rules: take the act hint only for `constraint` (and the user's future as `commitment`), never for preference, opinion, answer, declaration, intention, expressive | Removes the 4 losses and 12 wrong but harmless retypes, keeps 3 of the 4 gains: about +3 goals accepted on 1,134 (+0.3 point over the rules alone), cleaner types. |
| Rules: never retype the only request of a text (form.md: "in a text with another request") | Removes the 2 (b) losses and 7 more requests that lost their `given` links. +2 goals. |
| Rules: "outside" should not push down a same-sentence candidate that agrees in number and person, and drop the +15 group weight of the person hint | The 6 (b) decisions: up to +6 right pronouns, the 2 family goals back. |
| Data: relabel "outside" where the antecedent is in the same piece (Qwen-written and corrected rows), then retrain | The 7 wrong "outside" hints; with the rules change above, the reference part could gain about +5 to +10 of the ~258 judged pronouns (2-4 points) instead of losing 2. Word hints wrong at 0.98+ (8) need more and cleaner labels; no threshold helps. |
| Measurement: compare variants by the reference probe for pronouns, and judge the off circuits too (not by label route) when comparing | 18 of 42 flips here were noise; differences under about 1.5 points on goals cannot be read from one pair of seeds. |

All together the act and reference changes are worth about +5 goals and +5 to +10 pronouns on these 356 rows: small,
but the first variant that should be above the rules alone. Act types are worth it mostly for `constraint`; the rarer
types need better head accuracy (47% held out) before the rules take them.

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
