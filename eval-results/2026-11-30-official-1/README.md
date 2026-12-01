# Official benchmark, seed 1 (2026-11-30)

The official benchmark of the SOP Lang syntax readers (owner's definition of 2026-11-29; how it works:
[docs/validation/official-benchmark.md](../../docs/validation/official-benchmark.md)). The target is GOAL 98% on NLU.

## What was measured

| Part | What |
| --- | --- |
| Fresh 10% of NLU | 1600 of the 16000 held-out messages of `webmeet-dataset/nlu/` (Codex labels, never trained on), drawn with the seed "1" (dataset commit 96432e171; `sample.lock.json`) |
| Joined texts | 160 messages of the sample (10%, seeded) joined in a random order into 8 texts of 15-25 messages (1523 words; `concat/texts.json`); rVSS reads them by streaming with safe cuts (`k=2,m=0`), spaCy reads each whole text; a message is scored on the part of the reading that covers it |
| The 100 held-out long texts | the 263 rows of `nlu/long-texts/` (95 paragraphs and 5 documents), one circuit per row; "whole texts accepted" counts the 100 texts (cases) whose every row is accepted |
| The 5 documents, read whole | a case is one text: each document's 168 rows joined in order (`long/documents.json`, 7,089 words; paragraphs of documents.jsonl that are no row left out) and read like a joined text: rVSS streams with its own safe cuts, spaCy reads each document whole; the reading is mapped back to the rows, rows tied across their boundaries form linked spans. The row boundaries are the source's own: the speaker turns of the AMI transcript and the paragraphs of the Gutenberg chapters and Wikipedia articles (`webmeet-dataset/tools/long-texts/extract.py`, `syntactic/general/long-texts/README.md`); nobody checked that no wire crosses them. The table "rows given separately" keeps every row read alone, for comparison |

## Results

GOAL is the share of messages (rows) with an acceptable reading. **L9**: the reading equals a variant of the label (`sop`, `sop2`, `sop3`), no judge needed. **L10**: a judge (Codex Sol, `gpt-6.2-sol`) accepted it in this run and it differs from every variant; published, it becomes a variant. **L8**: accepted earlier (an earlier run's verdict) or by a judge for a message with no label. Rejected: a judge graded every reading L1-L6. A message whose readings still wait for a judge counts as not accepted; the next column gives GOAL if every waiting reading were accepted.
A reader may give 1-3 readings; a message counts when one of them is acceptable. A combination such as `spacy+rvss` is the two-reading rule: one reading when both readers write the same circuit, both otherwise.
In the joined texts (and in the 5 documents read whole) a message (row) whose circuit crosses its start or end (a wire or reference joining it to a neighbouring message) has no circuit of its own. The maximal run of messages tied together that way is a **linked span**: its text and the reader's sub-circuit for it go to the same judge with one more rule (`judging/RULES-linked-spans.md`: a link between the messages is acceptable only when it is a plausible reading of the text as written). Accepted, every message of the span counts as accepted, level "accepted as part of a linked span"; rejected or corrected, they count as rejected. A span counts as one reading of each of its messages. Linked spans are never published to nlu/. "Merged, span with no valid circuit": the span's sub-circuit is not valid on its own text.

### Fresh 10% of NLU

1600 messages.

| Reader | GOAL | L9 | L10 | L8 | Rejected (L1-L6) | No circuit (L0) | Waiting | GOAL if every waiting reading is accepted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 86.8% | 787 | 0 | 602 | 211 | 0 | 0 | 86.8% |
| rvss | 73.8% | 678 | 0 | 502 | 412 | 8 | 0 | 73.8% |
| brainvss | 60.5% | 572 | 167 | 229 | 597 | 35 | 0 | 60.5% |
| hmm-rules | 56.3% | 524 | 271 | 106 | 696 | 0 | 3 | 56.5% |
| brainvss-k9 | 66.0% | 610 | 195 | 251 | 521 | 23 | 0 | 66.0% |
| brainvss-k14 | 80.9% | 731 | 227 | 337 | 287 | 12 | 6 | 81.3% |
| brainvss-k14gb | 87.1% | 808 | 292 | 293 | 202 | 0 | 5 | 87.4% |
| rvss-d20 | 88.7% | 796 | 204 | 419 | 174 | 6 | 1 | 88.8% |
| brainvss-k15 | 80.9% | 735 | 214 | 345 | 288 | 14 | 4 | 81.1% |
| brainvss-v8a | 82.1% | 731 | 236 | 347 | 272 | 14 | 0 | 82.1% |
| brainvss-v8agb | 87.7% | 816 | 282 | 305 | 124 | 0 | 73 | 92.3% |
| brainvss-v8als | no output |
| brainvss-v8alsgb | 89.1% | 846 | 264 | 315 | 94 | 1 | 80 | 94.1% |
| spacy+rvss | 90.5% | 875 | 0 | 573 | 152 | 0 | 0 | 90.5% |
| spacy+brainvss | 89.4% | 863 | 105 | 463 | 169 | 0 | 0 | 89.4% |
| rvss+brainvss | 77.3% | 759 | 113 | 365 | 363 | 0 | 0 | 77.3% |
| spacy+rvss+brainvss | 91.0% | 909 | 93 | 454 | 144 | 0 | 0 | 91.0% |
| spacy+hmm-rules | 89.8% | 893 | 171 | 372 | 162 | 0 | 2 | 89.9% |
| rvss+hmm-rules | 78.4% | 806 | 184 | 264 | 344 | 0 | 2 | 78.5% |

| Reader | Readings per message | GOAL with the first reading only | Messages with one reading | One reading, acceptable | One reading, wrong (rejected) | One reading, waiting |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 1.00 | 86.8% | 1600 (100.0%) | 1389 | 211 (13.2% of single readings) | 0 |
| rvss | 0.99 | 73.8% | 1592 (99.5%) | 1180 | 412 (25.9% of single readings) | 0 |
| brainvss | 0.98 | 60.5% | 1565 (97.8%) | 968 | 597 (38.1% of single readings) | 0 |
| hmm-rules | 1.00 | 56.3% | 1600 (100.0%) | 901 | 696 (43.5% of single readings) | 3 |
| brainvss-k9 | 0.99 | 66.0% | 1577 (98.6%) | 1056 | 521 (33.0% of single readings) | 0 |
| brainvss-k14 | 0.99 | 80.9% | 1588 (99.3%) | 1295 | 287 (18.1% of single readings) | 6 |
| brainvss-k14gb | 1.51 | 81.0% | 1022 (63.9%) | 938 | 84 (8.2% of single readings) | 0 |
| rvss-d20 | 1.00 | 88.7% | 1594 (99.6%) | 1419 | 174 (10.9% of single readings) | 1 |
| brainvss-k15 | 0.99 | 80.9% | 1586 (99.1%) | 1294 | 288 (18.2% of single readings) | 4 |
| brainvss-v8a | 0.99 | 82.1% | 1586 (99.1%) | 1314 | 272 (17.2% of single readings) | 0 |
| brainvss-v8agb | 1.48 | 82.3% | 1038 (64.9%) | 955 | 83 (8.0% of single readings) | 0 |
| brainvss-v8alsgb | 1.44 | 83.9% | 1088 (68.0%) | 1010 | 71 (6.5% of single readings) | 7 |
| spacy+rvss | 1.46 | 86.8% | 858 (53.6%) | 830 | 28 (3.3% of single readings) | 0 |
| spacy+brainvss | 1.55 | 86.8% | 723 (45.2%) | 687 | 36 (5.0% of single readings) | 0 |
| rvss+brainvss | 1.49 | 73.8% | 812 (50.7%) | 696 | 116 (14.3% of single readings) | 0 |
| spacy+rvss+brainvss | 1.90 | 86.8% | 601 (37.6%) | 586 | 15 (2.5% of single readings) | 0 |
| spacy+hmm-rules | 1.68 | 86.8% | 510 (31.9%) | 494 | 16 (3.1% of single readings) | 0 |
| rvss+hmm-rules | 1.69 | 74.0% | 501 (31.3%) | 466 | 35 (7.0% of single readings) | 0 |

### Joined texts (from 10% of the sample)

160 messages.

| Reader | GOAL | L9 | L10 | L8 | Accepted as part of a linked span | Rejected (L1-L6) | No circuit (L0) | Merged, span with no valid circuit | Waiting | GOAL if every waiting reading is accepted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 81.9% | 75 | 15 | 41 | 0 | 29 | 0 | 0 | 0 | 81.9% |
| rvss | 54.4% | 54 | 6 | 27 | 0 | 71 | 1 | 1 | 0 | 54.4% |
| brainvss | no output |
| hmm-rules | no output |
| brainvss-k9 | no output |
| brainvss-k14 | no output |
| brainvss-k14gb | no output |
| rvss-d20 | no output |
| brainvss-k15 | no output |
| brainvss-v8a | no output |
| brainvss-v8agb | no output |
| brainvss-v8als | no output |
| brainvss-v8alsgb | no output |
| spacy+rvss | 84.4% | 81 | 14 | 40 | 0 | 25 | 0 | 0 | 0 | 84.4% |
| spacy+brainvss | no output |
| rvss+brainvss | no output |
| spacy+rvss+brainvss | no output |
| spacy+hmm-rules | no output |
| rvss+hmm-rules | no output |

Linked spans (maximal runs of consecutive messages that a reader tied together across the junctions), judged as one text each:

| Reader | Linked spans | Messages in them | Spans accepted (messages) | Spans rejected or corrected (messages) | Spans waiting (messages) | Spans with no valid circuit (messages) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 1 | 2 | 0 (0) | 1 (2) | 0 (0) | 0 (0) |
| rvss | 12 | 25 | 0 (0) | 11 (23) | 0 (0) | 1 (2) |

| Reader | Readings per message | GOAL with the first reading only | Messages with one reading | One reading, acceptable | One reading, wrong (rejected) | One reading, waiting |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 1.00 | 81.9% | 160 (100.0%) | 131 | 29 (18.1% of single readings) | 0 |
| rvss | 0.99 | 54.4% | 158 (98.8%) | 87 | 71 (44.9% of single readings) | 0 |
| spacy+rvss | 1.59 | 81.9% | 65 (40.6%) | 61 | 4 (6.2% of single readings) | 0 |

### The 100 held-out long texts (rows; the 5 documents read whole)

263 rows.

| Reader | GOAL | L9 | L10 | L8 | Accepted as part of a linked span | Rejected (L1-L6) | No circuit (L0) | Merged, span with no valid circuit | Waiting | GOAL if every waiting reading is accepted | Whole texts accepted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 31.2% | 23 | 58 | 1 | 0 | 132 | 1 | 2 | 46 | 48.7% | 19 of 100 |
| rvss | 6.5% | 10 | 7 | 0 | 0 | 146 | 37 | 11 | 52 | 26.2% | 1 of 100 |
| brainvss | no output |
| hmm-rules | no output |
| brainvss-k9 | no output |
| brainvss-k14 | no output |
| brainvss-k14gb | no output |
| rvss-d20 | no output |
| brainvss-k15 | no output |
| brainvss-v8a | no output |
| brainvss-v8agb | no output |
| brainvss-v8als | no output |
| brainvss-v8alsgb | no output |
| spacy+rvss | 31.9% | 23 | 60 | 1 | 0 | 123 | 0 | 2 | 54 | 52.5% | 19 of 100 |
| spacy+brainvss | no output |
| rvss+brainvss | no output |
| spacy+rvss+brainvss | no output |
| spacy+hmm-rules | no output |
| rvss+hmm-rules | no output |

Per case (a case is accepted when every row of it is accepted, a row of a linked span by the span's verdict): 95 paragraph cases (11,138 words, one row each) and 5 document cases (168 rows, 7,089 words).

| Reader | Paragraph cases accepted | Document cases accepted | All cases accepted | Document rows accepted | Document rows accepted, rows given separately |
| --- | ---: | ---: | ---: | ---: | ---: |
| spacy | 19 of 95 | 0 of 5 | 19 of 100 | 63 of 168 | 86 of 168 |
| rvss | 1 of 95 | 0 of 5 | 1 of 100 | 16 of 168 | 29 of 168 |
| spacy+rvss | 19 of 95 | 0 of 5 | 19 of 100 | 65 of 168 | 91 of 168 |

Linked spans (maximal runs of consecutive rows of a document that a reader tied together across the junctions), judged as one text each:

| Reader | Linked spans | Messages in them | Spans accepted (messages) | Spans rejected or corrected (messages) | Spans waiting (messages) | Spans with no valid circuit (messages) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 5 | 48 | 0 (0) | 3 (20) | 1 (26) | 1 (2) |
| rvss | 28 | 91 | 0 (0) | 16 (36) | 8 (40) | 4 (15) |

| Reader | Readings per message | GOAL with the first reading only | Messages with one reading | One reading, acceptable | One reading, wrong (rejected) | One reading, waiting |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 0.99 | 31.2% | 260 (98.9%) | 82 | 132 (50.8% of single readings) | 46 |
| rvss | 0.82 | 6.5% | 215 (81.7%) | 17 | 146 (67.9% of single readings) | 52 |
| spacy+rvss | 1.75 | 31.6% | 63 (24.0%) | 24 | 31 (49.2% of single readings) | 8 |

### The 100 held-out long texts, rows given separately (for comparison)

263 rows.

| Reader | GOAL | L9 | L10 | L8 | Rejected (L1-L6) | No circuit (L0) | Waiting | GOAL if every waiting reading is accepted | Whole texts accepted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 39.9% | 24 | 80 | 1 | 139 | 1 | 18 | 46.8% | 19 of 100 |
| rvss | 11.4% | 16 | 14 | 0 | 183 | 31 | 19 | 18.6% | 1 of 100 |
| brainvss | no output |
| hmm-rules | no output |
| brainvss-k9 | no output |
| brainvss-k14 | no output |
| brainvss-k14gb | no output |
| rvss-d20 | no output |
| brainvss-k15 | no output |
| brainvss-v8a | no output |
| brainvss-v8agb | no output |
| brainvss-v8als | no output |
| brainvss-v8alsgb | no output |
| spacy+rvss | 41.8% | 27 | 82 | 1 | 135 | 0 | 18 | 48.7% | 19 of 100 |
| spacy+brainvss | no output |
| rvss+brainvss | no output |
| spacy+rvss+brainvss | no output |
| spacy+hmm-rules | no output |
| rvss+hmm-rules | no output |

Per case (a case is accepted when every row of it is accepted): 95 paragraph cases (11,138 words, one row each) and 5 document cases (168 rows, 7,089 words).

| Reader | Paragraph cases accepted | Document cases accepted | All cases accepted | Document rows accepted |
| --- | ---: | ---: | ---: | ---: |
| spacy | 19 of 95 | 0 of 5 | 19 of 100 | 86 of 168 |
| rvss | 1 of 95 | 0 of 5 | 1 of 100 | 29 of 168 |
| spacy+rvss | 19 of 95 | 0 of 5 | 19 of 100 | 91 of 168 |

| Reader | Readings per message | GOAL with the first reading only | Messages with one reading | One reading, acceptable | One reading, wrong (rejected) | One reading, waiting |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 1.00 | 39.9% | 262 (99.6%) | 105 | 139 (53.1% of single readings) | 18 |
| rvss | 0.88 | 11.4% | 232 (88.2%) | 30 | 183 (78.9% of single readings) | 19 |
| spacy+rvss | 1.78 | 39.9% | 58 (22.1%) | 22 | 33 (56.9% of single readings) | 3 |

Where each reader's output comes from:

| Reader and part | Output |
| --- | --- |
| spacy.sample | taken from `eval-results/2026-11-29-nlu-benchmark/spacy.jsonl` |
| spacy.concat | run here (run.mjs, each joined text read whole) |
| spacy.long | run here (run.mjs, each row read whole) |
| rvss.sample | taken from `eval-results/2026-11-29-nlu-benchmark/rvss.jsonl` |
| rvss.concat | run here (stream.py, safe cuts, k=2,m=0) |
| rvss.long | run here (stream.py, safe cuts, k=2,m=0; the parts' circuits joined per row) |
| spacy.docs | run here (run.mjs, each document read whole) |
| rvss.docs | run here (stream.py, safe cuts, k=2,m=0; each document read whole) |
| brainvss.sample | taken from `.local-data/official/2026-11-30-official-1/brainvss-outputs.jsonl` (brainVSS E1 e2-k5, snapshot snap-1713363, greedy beam 1, --end-open --valid-rules 1, CPU; .local-data/official/2026-11-30-official-1/decode.sh) |
| hmm-rules.sample | taken from `.local-data/official/2026-11-30-official-1/hmm-rules-outputs.jsonl` (hmm-rules as it is in the repository: strategies/hmm-rules/model/model.json, learned from the text of the WebMeet messages only; read through createReader of lib/index.mjs, Node.js, CPU, median 0.62 ms per message; .local-data/official/2026-11-30-official-1/hmm-rules-read.mjs) |
| brainvss-k9.sample | taken from `.local-data/official/2026-11-30-official-1/k9-outputs.jsonl` |
| brainvss-k14.sample | taken from `.local-data/official/2026-11-30-official-1/k14-outputs.jsonl` |
| brainvss-k14gb.sample | taken from `.local-data/official/2026-11-30-official-1/k14g-d1-outputs.jsonl` |
| rvss-d20.sample | taken from `.local-data/official/2026-11-30-official-1/run-rvss-d20/rvss.jsonl` |
| brainvss-k15.sample | taken from `.local-data/official/2026-11-30-official-1/k15-outputs.jsonl` |
| brainvss-v8a.sample | taken from `.local-data/official/2026-11-30-official-1/v8a-outputs.jsonl` |
| brainvss-v8agb.sample | taken from `.local-data/official/2026-11-30-official-1/v8ag-d1-outputs.jsonl` |
| brainvss-v8alsgb.sample | taken from `.local-data/official/2026-11-30-official-1/v8alsg-d1-outputs.jsonl` |

The linked spans judged in this run, with the numbers before and after they were judged: [concat/linked-spans.md](concat/linked-spans.md).

The cut measures of rVSS on the joined texts (safe cuts, junctions found, stability against its own per-message reading): [concat/rvss-cuts.md](concat/rvss-cuts.md).

## Judging

| Item | Count |
| --- | ---: |
| Circuits sent to the judge in this run (items) | 4445 |
| Rows waiting for Codex when `judge` last ran | 557 (49 long-text rows, 9 linked spans) in 28 calls, about 331,904 input tokens |
| Earlier verdicts used | 2026-11-29-nlu-benchmark: 1840; registry lines: 0 |

**557 rows still wait for Codex**, so GOAL above is a lower bound; `judge --judge` judges them, `report` counts them.

Readings per reader and part before this run's judge: equal to a variant (L9), known from an earlier verdict, judged in this run, still to judge.

| Reader and part | Readings | Variant | Earlier verdict | This run | To judge |
| --- | ---: | ---: | ---: | ---: | ---: |
| spacy.sample | 1600 | 787 | 813 | 0 | 0 |
| spacy.concat | 158 | 75 | 55 | 28 | 0 |
| spacy.long | 214 | 23 | 0 | 171 | 20 |
| rvss.sample | 1592 | 678 | 914 | 0 | 0 |
| rvss.concat | 135 | 54 | 49 | 32 | 0 |
| rvss.long | 139 | 10 | 0 | 117 | 12 |
| brainvss.sample | 1565 | 572 | 331 | 662 | 0 |
| brainvss.concat | 0 | 0 | 0 | 0 | 0 |
| brainvss.long | 0 | 0 | 0 | 0 | 0 |
| hmm-rules.sample | 1600 | 524 | 151 | 922 | 3 |
| hmm-rules.concat | 0 | 0 | 0 | 0 | 0 |
| hmm-rules.long | 0 | 0 | 0 | 0 | 0 |
| brainvss-k9.sample | 1577 | 610 | 336 | 631 | 0 |
| brainvss-k9.concat | 0 | 0 | 0 | 0 | 0 |
| brainvss-k9.long | 0 | 0 | 0 | 0 | 0 |
| brainvss-k14.sample | 1588 | 731 | 385 | 466 | 6 |
| brainvss-k14.concat | 0 | 0 | 0 | 0 | 0 |
| brainvss-k14.long | 0 | 0 | 0 | 0 | 0 |
| brainvss-k14gb.sample | 2414 | 808 | 537 | 1060 | 9 |
| brainvss-k14gb.concat | 0 | 0 | 0 | 0 | 0 |
| brainvss-k14gb.long | 0 | 0 | 0 | 0 | 0 |
| rvss-d20.sample | 1594 | 796 | 463 | 334 | 1 |
| rvss-d20.concat | 0 | 0 | 0 | 0 | 0 |
| rvss-d20.long | 0 | 0 | 0 | 0 | 0 |
| brainvss-k15.sample | 1586 | 735 | 398 | 449 | 4 |
| brainvss-k15.concat | 0 | 0 | 0 | 0 | 0 |
| brainvss-k15.long | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8a.sample | 1586 | 731 | 396 | 459 | 0 |
| brainvss-v8a.concat | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8a.long | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8agb.sample | 2373 | 816 | 544 | 762 | 251 |
| brainvss-v8agb.concat | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8agb.long | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8als.sample | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8als.concat | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8als.long | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8alsgb.sample | 2299 | 846 | 533 | 637 | 283 |
| brainvss-v8alsgb.concat | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8alsgb.long | 0 | 0 | 0 | 0 | 0 |
| spacy.concat linked spans | 1 | 0 | 0 | 1 | 0 |
| spacy.long linked spans | 4 | 0 | 0 | 3 | 1 |
| rvss.concat linked spans | 11 | 0 | 0 | 11 | 0 |
| rvss.long linked spans | 24 | 0 | 0 | 16 | 8 |
| brainvss.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss.long linked spans | 0 | 0 | 0 | 0 | 0 |
| hmm-rules.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| hmm-rules.long linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-k9.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-k9.long linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-k14.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-k14.long linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-k14gb.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-k14gb.long linked spans | 0 | 0 | 0 | 0 | 0 |
| rvss-d20.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| rvss-d20.long linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-k15.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-k15.long linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8a.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8a.long linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8agb.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8agb.long linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8als.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8als.long linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8alsgb.concat linked spans | 0 | 0 | 0 | 0 | 0 |
| brainvss-v8alsgb.long linked spans | 0 | 0 | 0 | 0 | 0 |

Published 2026-11-30: 432 variants added to 152 files of nlu/.

## Files

| File | What |
| --- | --- |
| `official.json` | seed, readers, combinations, settings |
| `sample.json.gz`, `sample.lock.json` | the 10% sample and how it was drawn |
| `concat/sample.json.gz`, `concat/texts.json` | the messages joined and the joined texts (word positions of every message) |
| `long/rows.json` | the long-text rows and the 100 texts they form |
| `readers/<reader>.<part>.jsonl` | every reader's output, per part |
| `key/labels-before.jsonl`, `key/items.jsonl` | the labels before the run; the circuits sent to the judge |
| `judging/` | packets, Codex parts (`codex/part-<k>.csv`), verdicts, corrections, `estimate.json`; `RULES-linked-spans.md`, the rule added for the packets of linked spans (items with `span: true` in `key/items.jsonl`) |
| `results.json` | every number of this page |

Commands (from `soplang-nlu`):

```sh
node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs all --seed 1 --date 2026-11-30 --readers spacy,rvss,brainvss,hmm-rules,brainvss-k9,brainvss-k14,brainvss-k14gb,rvss-d20,brainvss-k15,brainvss-v8a,brainvss-v8agb,brainvss-v8als,brainvss-v8alsgb --combine spacy+rvss,spacy+brainvss,rvss+brainvss,spacy+rvss+brainvss,spacy+hmm-rules,rvss+hmm-rules
node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs judge --seed 1 --date 2026-11-30 --judge   # --only-spans: the linked spans only
node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs publish --seed 1 --date 2026-11-30
node --max-old-space-size=8000 tests/benchmark/syntax/official/run-official.mjs report --seed 1 --date 2026-11-30
```
