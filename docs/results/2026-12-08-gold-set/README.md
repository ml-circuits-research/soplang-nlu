[Home](../../README.md) › [Results](../README.md) › Gold set of the semantic goals

# A fixed gold set for semantic goals, and metrics computed by program

This page: how the fixed gold set of the semantic-goal layer was built, who decided what, and the first baseline of the
rules on it. Kind: Reference (measurement record).

**Why.** Until now every semantic-goal number came from an LLM judge, and the judge's rules changed several times, so
numbers of different days could not be compared. A fixed gold set lets a program score any rule change in about
40 seconds, with no LLM, the same way every time. The 10% fresh draws with a judge stay as the check on new texts.

## How it was built

| Step | What was done |
| --- | --- |
| Draw | 300 turns from the fresh pool: 150 short, 75 long (100 words or more), 75 with context (earlier messages). Only rows that no earlier official run had drawn (2,413 of 3,000 had been drawn already). Seeded order, `gold-set.mjs draw`. |
| Out of the pool | The 300 rows moved from `webmeet-dataset/semantic-goal/eval/fresh/` to `eval/gold/rows.csv` (2,700 rows left for the 10% draws). `run-official.mjs` also skips any gold text explicitly, and `tools/eval-to-train.mjs` never moves gold rows. |
| Two writers | pworker workflow job `sg-gold-write` (`workflows/pworker/sg-gold-write.md`), batches of up to 10 turns: virtual model `writer` (Devin Flash first) and `writer-strong` (Devin SWE-2 first), each with the same instructions (judge rules, settled cases, keys, examples) and neither seeing the other. 31 batches, 70 calls. Writer and writer-strong wrote 765 and 784 goals. |
| Third candidate | The current rules' reading (brainVSS syntax, `goal-rules`), 1,122 goals. |
| Clean-up by program | Mechanical only: a line break inside an attachment text became `\n`, keys went into the schema's order. Candidates still failing the form check (348 of 2,671) were not offered as choices. |
| Adjudication | pworker job `sg-gold-judge` (`workflows/pworker/sg-gold-judge.md`) with virtual model `judge-strong`: per turn, which candidate circuits are fully right per goal, or a corrected circuit, or "unsure". |
| Hand reading | Every goal the judge was unsure about, every correction that failed the form check, and every turn with no usable judge answer was read and decided by Claude (Opus 5.5, in six parallel parts), following the settled cases of `docs/semantic-goal/form.md`. |

**The judge was not the one planned.** Kimi K3 (Copilot, the first engine of `judge-strong`) hit its daily credit cap
and timed out on the large prompts; none of its answers passed the answer check. The pool's fallbacks answered. Its
configuration also contained DeepSeek on 2026-12-09: the 38 batches DeepSeek answered were **discarded unread**
(DeepSeek is not to be used here), and those turns were read by hand. Which engine answered each batch was taken from
pworker's request log and is recorded per goal in `decided_by`.

## Who decided

| Decided by | Goals |
| --- | ---: |
| Both writers wrote the same circuits | 9 |
| judge-strong, answered by Gemini (agy) | 151 |
| judge-strong, answered by Devin SWE-2 | 128 |
| judge-strong, answered by Devin Flash | 69 |
| Claude, read by hand | 631 |
| Claude, read by hand, unsure (to the owner) | 52 |
| **All** | **1,040** |

The 1,040 goals are 296 in short turns, 615 in long turns and 129 in turns with context. 51 goals have a variant
(another circuit that is also right). Query and task count as the same for a request goal (settled case 18), so the
metrics need no variant for that.

Of the judge's 348 decisions, 16 were checked by Claude because the judge was unsure. The others were not read
one by one. The Flash answers (69 goals) are the weakest point: Flash is also one of the writers.

## Owner review

`webmeet-dataset/semantic-goal/eval/gold/owner-review.md` (also column `owner_review` of `rows.csv`): **57 turns** in all.
29 of them hold a goal Claude was unsure about; the rest are a seeded random 10% of the turns. The unsure cases are
mostly gaps in the specification:

- decimal numbers (written as `name="12.48"`);
- verbless style fragments in image prompts, written as constraints;
- `quantity=most`, and "fairly" as a degree;
- a list of numbers;
- several descriptions in one rule;
- garbled or non-English input;
- a rule list kept as one attachment or split into constraints.

## Metrics

`tests/benchmark/semantic-goal/gold-metrics.mjs` (no LLM). The current rules read the gold turns from cached brainVSS
syntax (`$SOP_NLU_LOCAL_DATA/semantic-goal/gold/syntax/<model>/`). Gold goals and predicted goals are matched one to one
by the head word of the goal wire and the act family (request, statement, backward-looking, social, attachment).

| Metric | What it counts |
| --- | --- |
| Goal segmentation | Matched goals over predicted (precision) and over gold (recall). Also counted: missing goals, extra goals, merged (an unmatched gold goal whose head word is inside a predicted goal), split (an extra goal whose head word is inside a gold goal). |
| Act type | On matched goals: the type of the goal wire is the gold's or a variant's. |
| Frame roles | Triples (head word, role, head word of the value) of each goal's own wires, against the best variant. Also the Smatch-style overlap F1 of 2026-12-04 (`overlap.mjs`), per matched goal, with unmatched goals counted in full. |
| Linking-word roles | Gold role triples whose value comes right after a linking word of the input ("in", "for", "with", …): the prediction has the same role. |
| Nuances | `polarity`, `degree`, `focus`, `certainty`, `modality`, `quantity` on the head word they bear on. |
| References | Gold slots filled by a thing to be found (a query wire): the prediction fills the same slot with the same head word or the same criteria. "Across the text": the subset whose head word is not in the input. |
| Inferred roles | Values marked `inferred`: the share also in the gold (precision); marks on values the gold has as said; the gold's inferred values found (recall). |
| given / depends | The sets of linked goals equal. |
| Exact goals | The goal's whole circuit (goalCore) equals the gold or a variant. |

## Baseline: the rules at `1e4cb7f` (2026-12-09)

Hints off, brainVSS `v24-ka-c24-slim` syntax.

The run takes about 40 seconds: 37 seconds are the rules reading the 300 turns (mostly the start of the noun-kind
head's Python worker) and 3 seconds are the scoring. Numbers in `results.json`.

| Metric | All 300 | Short | Long | Context |
| --- | ---: | ---: | ---: | ---: |
| Goal segmentation F1 | 47.4 (P 45.7, R 49.3) | 59.1 | 40.3 | 55.6 |
| Act type accuracy (matched) | 83.6% of 513 | 91.0% | 77.6% | 87.0% |
| Frame role F1 | 57.8 (P 56.6, R 59.1) | 55.0 | 60.1 | 56.4 |
| Smatch overlap F1 | 21.6 | | | |
| Linking-word roles | 49.7% of 608 | | | |
| References | 51.5% of 452 (across the text 54.1% of 122) | 46.7% | 55.3% | 52.6% |
| Inferred roles | precision 43.6% of 39, recall 22.1% of 77 | | | |
| given / depends | 72.7% of 513 | | | |
| Exact goals | 7.0% of gold goals; 5.3% of turns entirely exact | 10.8% | 5.2% | 7.0% |

Segmentation in detail: 527 gold goals missing, 609 extra goals; 175 of the missing are merged into another goal, and
137 of the extra goals split one off.

| Nuance | Precision | Recall | Gold count |
| --- | ---: | ---: | ---: |
| polarity | 81.7 | 81.7 | 71 |
| degree | 63.2 | 36.4 | 33 |
| focus | 80.0 | 13.8 | 29 |
| certainty | 71.4 | 50.0 | 10 |
| modality | 79.2 | 69.1 | 55 |
| quantity | 60.6 | 61.0 | 351 |

What the baseline says:

1. Goal segmentation is the largest loss: half the gold goals have no matching predicted goal. Long turns are the
   worst.
2. Linking-word roles are right only half the time, as the review predicted.
3. `focus` and `degree` are mostly dropped.

The program numbers are stricter than the judge's "goal accepted". A goal counts as exact only when its whole circuit
equals the gold, so 7% exact is not comparable with the 30-45% goals accepted of the judged runs.

## How to use it

```sh
node tests/benchmark/semantic-goal/gold-metrics.mjs                       # the current rules (working tree) on the gold
node tests/benchmark/semantic-goal/gold-metrics.mjs --json out.json --rows per-turn.jsonl
node tests/benchmark/semantic-goal/gold-metrics.mjs --pred other.jsonl     # any system: {id | context+input, goals}
```

A new brainVSS model needs the gold read once: `run-baseline.mjs read` on `gold-set.mjs rows` output, into the syntax
folder above (a few minutes on the CPU).

Building steps, for a rebuild or a new form version: `gold-set.mjs draw | rows | write-rows | writers | candidates |
judge-rows | assemble`. The working files (candidates, judge answers, the hand decisions) are in
`$SOP_NLU_LOCAL_DATA/semantic-goal/gold/`.

## Limits

- The gold reflects one adjudication. 683 goals were read by Claude, so the gold leans towards Claude's reading of the
  settled cases. The owner's 57-turn review is the check.
- 348 goals were decided by the fallback judges (Gemini, SWE-2, Flash) without a second reading.
- Matching by head word and act family is strict. A goal with a different head word (a synonym, or a phrasal verb
  written differently) counts as missing plus extra.
