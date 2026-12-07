# brainVSS v12: training with real-segment labels (run v12-ka-c11)

**Question.** Does adding labels of real user text segments to the brainVSS training data help on real text, where more
epochs and a wider model no longer did? One run, one difference from c9: the added data.

**Answer.** Yes, modestly. On the 677 judged real segments of
[the real-segments dev set](../2026-12-04-real-segments-dev/), the greedy reading of the new model is accepted for
**399 segments (58.9%) against 375 (55.4%) for c9** (39 gained, 15 lost; the pool-weighted estimate goes from 50.4% to
52.9%). The internal dev measure did not fall: 67.43% of messages with every move right against c9's 67.12%.

## What was trained

| Item | Value |
| --- | --- |
| Records | v12 = v11's 805,173 training messages unchanged + 14,412 real-segment labels repeated K = 5 times (72,060 messages, 8.27% of the fitted messages) |
| Labels | `webmeet-dataset/syntax/train/general/real-segments` at commit `eb738d38c`: gsm8k 6,670, wildchat 5,293, oasst2 2,449; 14,021 are circuits on which spaCy and rVSS agreed, 391 judged circuits |
| Dropped rows | 181 of 14,593: 151 would fall in the internal dev split (kept out so it stays v11's), 11 are segments of 5+ words inside an evaluation text, 6 already in v11, 10 repeated, 3 without oracle moves |
| Run | `v12-ka-c11`: the exact c9 command (`runs/v11-ka-c9/manifest.json`), only `--train v12/train`, `--init runs/v11-ka-c9`, `--out runs/v12-ka-c11` changed; 1 epoch, 6,809 steps, 6,132 s |
| Reader | `$SOP_NLU_LOCAL_DATA/brainvss/model/v12-ka-c11-slim` (25.9 MB; not installed, `current` still points to c9) |

The build is documented in `$SOP_NLU_LOCAL_DATA/brainvss/e1/v12/README.md` (not tracked): `make.sh` runs the same pinned
snapshot `f634bbd`, move oracle, export, reader input, station model `webmeet-2026-11-27` and `prep.py` flags as v11, on a
part that holds only the new labels, then appends K copies of it to the v11 export.

## Checks

| Check | Result |
| --- | --- |
| Moves of each new row replay to its label (normal-form core) | 14,412 of 14,412 |
| Normalised overlap with evaluation text (benchmark `nlu/`, locked dev, fresh-f, official-2 and its segmented form, public prompts, the 677 dev segments; whole texts and sentences) | 0 |
| Pipeline reproduces v11 exactly (40 test rows already in v11) | words, gaps, moves, station posteriors identical for all 36 derivable rows |
| prep | 0 replay errors, 0 without stations; v11's 805,173 message rows and the 5,796 internal-dev texts unchanged |
| Slim reader against the full checkpoint (first 40 dev segments) | 40 of 40 identical circuits |

## Internal dev (teacher forcing, 5,796 messages of the v11 train export)

| Model | Messages with every move right |
| --- | ---: |
| c9 (`v11-ka-c9`) | 3,890 (67.12%) |
| c11 (`v12-ka-c11`) | 3,908 (67.43%) |

## Real-segments dev set (677 segments, greedy single reading)

Both models read without `first-reading.json` (c9 from a copy of its slim folder without it), one reading, default
beam fallback, 2 CPU processes. Circuits with no verdict yet (269 distinct, after removing c11 circuits equal to c9's)
were judged by Codex as `webmeet-dataset/tools/real-turns/judge-labels.sh` does (gpt-6.2-sol, medium effort, verdict
mode) and merged into the dev set's `verdicts.jsonl`. Classes: `agree` = spaCy and rVSS gave the same circuit, `differ`
= they gave different circuits, `one` = only one of them gave a valid circuit.

| Source and class | c9 | c11 |
| --- | ---: | ---: |
| gsm8k agree | 84 / 100 | 87 / 100 |
| gsm8k differ | 36 / 100 | 43 / 100 |
| gsm8k one | 11 / 37 | 15 / 37 |
| oasst2 agree | 81 / 100 | 82 / 100 |
| oasst2 differ | 51 / 100 | 51 / 100 |
| oasst2 one | 1 / 20 | 3 / 20 |
| wildchat agree | 75 / 100 | 83 / 100 |
| wildchat differ | 33 / 100 | 32 / 100 |
| wildchat one | 3 / 20 | 3 / 20 |
| All 677 | 375 (55.4%) | 399 (58.9%) |
| Pool-weighted estimate | 50.4% | 52.9% |

Files: `readings/` (each model's circuits), `judging/` (packets, Codex verdicts and logs), `*.result.json` (score.mjs).

## Doubts

* 14,021 of the 14,412 labels are spaCy-rVSS agreement circuits, not judged. On the dev set the judge accepts the
  agreed circuit for only about 80% of `agree` segments (c9 reading it gets 75-84%), so roughly one label in five may be
  wrong; the gain is concentrated where the training labels are most like the dev `agree` class.
* The `differ` and `one` classes (where the readers disagree, most of the pool) barely moved; they need judged labels.
* Repeating rows 5 times also gave 5,365 rare words a per-word table row (`--lex 5`), a small side effect of the
  repetition, not of the labels themselves.
