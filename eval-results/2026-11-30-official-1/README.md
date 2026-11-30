# Official benchmark, seed 1 (2026-11-30)

The official benchmark of the SOP Lang syntax readers (owner's definition of 2026-11-29; how it works:
[docs/validation/official-benchmark.md](../../docs/validation/official-benchmark.md)). The target is GOAL 98% on NLU.

## What was measured

| Part | What |
| --- | --- |
| Fresh 10% of NLU | 1600 of the 16000 held-out messages of `webmeet-dataset/nlu/` (Codex labels, never trained on), drawn with the seed "1" (dataset commit 96432e171; `sample.lock.json`) |
| Joined texts | 160 messages of the sample (10%, seeded) joined in a random order into 8 texts of 15-25 messages (1523 words; `concat/texts.json`); rVSS reads them by streaming with safe cuts (`k=2,m=0`), spaCy reads each whole text; a message is scored on the part of the reading that covers it |
| The 100 held-out long texts | the 263 rows of `nlu/long-texts/` (95 paragraphs and 5 documents), one circuit per row; "whole texts accepted" counts the 100 texts whose every row is accepted |

## Results

GOAL is the share of messages (rows) with an acceptable reading. **L9**: the reading equals a variant of the label (`sop`, `sop2`, `sop3`), no judge needed. **L10**: a judge (Codex Sol, `gpt-6.2-sol`) accepted it in this run and it differs from every variant; published, it becomes a variant. **L8**: accepted earlier (an earlier run's verdict) or by a judge for a message with no label. Rejected: a judge graded every reading L1-L6. A message whose readings still wait for a judge counts as not accepted; the next column gives GOAL if every waiting reading were accepted.
A reader may give 1-3 readings; a message counts when one of them is acceptable. A combination such as `spacy+rvss` is the two-reading rule: one reading when both readers write the same circuit, both otherwise.
In the joined texts a message whose circuit crosses its start or end (a wire joining it to the next message) has no circuit of its own: "merged across a junction".

### Fresh 10% of NLU

1600 messages.

| Reader | GOAL | L9 | L10 | L8 | Rejected (L1-L6) | No circuit (L0) | Waiting | GOAL if every waiting reading is accepted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 86.8% | 787 | 0 | 602 | 211 | 0 | 0 | 86.8% |
| rvss | 73.8% | 678 | 0 | 502 | 412 | 8 | 0 | 73.8% |
| spacy+rvss | 90.5% | 875 | 0 | 573 | 152 | 0 | 0 | 90.5% |

| Reader | Readings per message | GOAL with the first reading only | Messages with one reading | One reading, acceptable | One reading, wrong (rejected) | One reading, waiting |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 1.00 | 86.8% | 1600 (100.0%) | 1389 | 211 (13.2% of single readings) | 0 |
| rvss | 0.99 | 73.8% | 1592 (99.5%) | 1180 | 412 (25.9% of single readings) | 0 |
| spacy+rvss | 1.46 | 86.8% | 858 (53.6%) | 830 | 28 (3.3% of single readings) | 0 |

### Joined texts (from 10% of the sample)

160 messages.

| Reader | GOAL | L9 | L10 | L8 | Rejected (L1-L6) | No circuit (L0) | Merged across a junction | Waiting | GOAL if every waiting reading is accepted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 72.5% | 75 | 0 | 41 | 14 | 0 | 2 | 28 | 90.0% |
| rvss | 50.6% | 54 | 0 | 27 | 22 | 1 | 24 | 32 | 70.6% |
| spacy+rvss | 80.0% | 81 | 0 | 47 | 9 | 0 | 0 | 23 | 94.4% |

| Reader | Readings per message | GOAL with the first reading only | Messages with one reading | One reading, acceptable | One reading, wrong (rejected) | One reading, waiting |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 0.99 | 72.5% | 158 (98.8%) | 116 | 14 (8.9% of single readings) | 28 |
| rvss | 0.84 | 50.6% | 135 (84.4%) | 81 | 22 (16.3% of single readings) | 32 |
| spacy+rvss | 1.44 | 72.5% | 90 (56.3%) | 77 | 5 (5.6% of single readings) | 8 |

### The 100 held-out long texts (rows)

263 rows.

| Reader | GOAL | L9 | L10 | L8 | Rejected (L1-L6) | No circuit (L0) | Waiting | GOAL if every waiting reading is accepted | Whole texts accepted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 9.1% | 24 | 0 | 0 | 0 | 1 | 238 | 99.6% | 0 of 100 |
| rvss | 6.1% | 16 | 0 | 0 | 0 | 31 | 216 | 88.2% | 0 of 100 |
| spacy+rvss | 10.3% | 27 | 0 | 0 | 0 | 0 | 236 | 100.0% | 0 of 100 |

| Reader | Readings per message | GOAL with the first reading only | Messages with one reading | One reading, acceptable | One reading, wrong (rejected) | One reading, waiting |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 1.00 | 9.1% | 262 (99.6%) | 24 | 0 (0.0% of single readings) | 238 |
| rvss | 0.88 | 6.1% | 232 (88.2%) | 16 | 0 (0.0% of single readings) | 216 |
| spacy+rvss | 1.78 | 9.1% | 58 (22.1%) | 13 | 0 (0.0% of single readings) | 45 |

Where each reader's output comes from:

| Reader and part | Output |
| --- | --- |
| spacy.sample | taken from `eval-results/2026-11-29-nlu-benchmark/spacy.jsonl` |
| spacy.concat | run here (run.mjs, each joined text read whole) |
| spacy.long | run here (run.mjs, each row read whole) |
| rvss.sample | taken from `eval-results/2026-11-29-nlu-benchmark/rvss.jsonl` |
| rvss.concat | run here (stream.py, safe cuts, k=2,m=0) |
| rvss.long | run here (stream.py, safe cuts, k=2,m=0; the parts' circuits joined per row) |

The cut measures of rVSS on the joined texts (safe cuts, junctions found, stability against its own per-message reading): [concat/rvss-cuts.md](concat/rvss-cuts.md).

## Judging

| Item | Count |
| --- | ---: |
| Circuits sent to the judge in this run (items) | 499 |
| Rows waiting for Codex | 499 (441 long-text rows) in 24 calls, about 472,117 input tokens |
| Earlier verdicts used | 2026-11-29-nlu-benchmark: 1840; registry lines: 0 |

**499 rows still wait for Codex**, so GOAL above is a lower bound; `judge --judge` judges them, `report` counts them.

Readings per reader and part before this run's judge: equal to a variant (L9), known from an earlier verdict, judged in this run, still to judge.

| Reader and part | Readings | Variant | Earlier verdict | This run | To judge |
| --- | ---: | ---: | ---: | ---: | ---: |
| spacy.sample | 1600 | 787 | 813 | 0 | 0 |
| spacy.concat | 158 | 75 | 55 | 0 | 28 |
| spacy.long | 262 | 24 | 0 | 0 | 238 |
| rvss.sample | 1592 | 678 | 914 | 0 | 0 |
| rvss.concat | 135 | 54 | 49 | 0 | 32 |
| rvss.long | 232 | 16 | 0 | 0 | 216 |

## Files

| File | What |
| --- | --- |
| `official.json` | seed, readers, combinations, settings |
| `sample.json.gz`, `sample.lock.json` | the 10% sample and how it was drawn |
| `concat/sample.json.gz`, `concat/texts.json` | the messages joined and the joined texts (word positions of every message) |
| `long/rows.json` | the long-text rows and the 100 texts they form |
| `readers/<reader>.<part>.jsonl` | every reader's output, per part |
| `key/labels-before.jsonl`, `key/items.jsonl` | the labels before the run; the circuits sent to the judge |
| `judging/` | packets, Codex parts (`codex/part-<k>.csv`), verdicts, corrections, `estimate.json` |
| `results.json` | every number of this page |

Commands (from `soplang-nlu`):

```sh
node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs all --seed 1 --readers spacy,rvss --combine spacy+rvss
node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs judge --seed 1 --judge
node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs publish --seed 1
node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs report --seed 1
```
