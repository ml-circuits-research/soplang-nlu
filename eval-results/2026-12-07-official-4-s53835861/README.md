[Home](../../README.md) › [Validating circuits](../../docs/validation/README.md) › [Official benchmark](../../docs/validation/official-benchmark.md) › v4, seed 53835861

# Official benchmark v4, seed 53835861 (2026-12-07)

This page: one run of official v4 (fresh random 10% draw, four strategies on the same draw, one judge). Kind: Reference (measurement record).

Draw: 1,600 of 16,000 NLU messages; 160 of the 1,600 held-out real turns (the eval-only pool), cut into 499 pieces (488 distinct; 6 turns capped at 12 pieces); 2,088 distinct texts read. Shared with the frozen v3 sample: 158 NLU messages, 160 turns.

## Results (default single reading, one judge)

| Measure | spaCy | rVSS | brainVSS | combVSS |
| --- | ---: | ---: | ---: | ---: |
| NLU (1,600) | 90.9% (1,454) | 96.9% (1,550) | 97.4% (1,559) | 97.9% (1,567) |
| **Normal text** (488 real pieces) | 85.9% (419) | 80.3% (392) | 87.9% (429) | 87.1% (425) |
| Real pieces, all (499) | 85.2% (425) | 79.4% (396) | 88.2% (440) | 86.6% (432) |
| Non-prose (11) | 54.5% (6) | 36.4% (4) | 100.0% (11) | 63.6% (7) |
| 1-5 words (74) | 90.5% (67) | 94.6% (70) | 95.9% (71) | 98.6% (73) |
| 6-10 words (164) | 89.0% (146) | 84.8% (139) | 89.0% (146) | 89.6% (147) |
| 11-20 words (180) | 89.4% (161) | 81.1% (146) | 89.4% (161) | 85.6% (154) |
| 21-40 words (70) | 64.3% (45) | 54.3% (38) | 78.6% (55) | 77.1% (54) |
| 41+ words (11) | 54.5% (6) | 27.3% (3) | 63.6% (7) | 36.4% (4) |
| Real turns, every piece accepted (154) | 67.5% (104) | 63.6% (98) | 72.7% (112) | 69.5% (107) |
| Median ms per text (CPU, one thread, 8-12 shards) | 147 | 107 | 654 | 614 |

## Against the frozen v3 sample

"v3 frozen": the one-judge numbers of 2026-12-06 (every circuit judged, labels included). "v3 same rule": the v3 sample scored now with the v4 rules (label/variant = L9, the same verdict store). The difference is v4 minus "v3 same rule".

**NLU**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 92.1% | 92.2% | 90.9% | -1.3 |
| rVSS | 94.9% | 95.4% | 96.9% | +1.4 |
| brainVSS | 96.1% | 96.8% | 97.4% | +0.7 |
| combVSS | 97.0% | 97.4% | 97.9% | +0.5 |

**Normal text**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 86.9% | 86.8% | 85.9% | -1.0 |
| rVSS | 82.4% | 82.4% | 80.3% | -2.1 |
| brainVSS | 84.8% | 84.7% | 87.9% | +3.2 |
| combVSS | 87.4% | 87.4% | 87.1% | -0.3 |

**Real pieces, all**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 85.7% | 85.6% | 85.2% | -0.4 |
| rVSS | 81.4% | 81.5% | 79.4% | -2.1 |
| brainVSS | 84.0% | 84.0% | 88.2% | +4.2 |
| combVSS | 86.6% | 86.6% | 86.6% | +0.0 |

**Non-prose**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 61.8% | 61.4% | 54.5% | -6.8 |
| rVSS | 62.2% | 62.5% | 36.4% | -26.2 |
| brainVSS | 70.3% | 70.7% | 100.0% | +29.3 |
| combVSS | 71.0% | 71.0% | 63.6% | -7.4 |

**Real turns, every piece accepted**

| Strategy | v3 frozen | v3 same rule | v4 | difference |
| --- | ---: | ---: | ---: | ---: |
| spaCy | 71.4% | 71.2% | 67.5% | -3.7 |
| rVSS | 63.6% | 63.9% | 63.6% | -0.2 |
| brainVSS | 67.8% | 67.8% | 72.7% | +5.0 |
| combVSS | 72.9% | 72.9% | 69.5% | -3.4 |

## By source

| Source | spaCy | rVSS | brainVSS | combVSS |
| --- | ---: | ---: | ---: | ---: |
| NLU banking77 (145) | 93.1% (135) | 95.2% (138) | 96.6% (140) | 97.2% (141) |
| NLU magicbrush (156) | 94.9% (148) | 98.7% (154) | 99.4% (155) | 99.4% (155) |
| NLU massive (388) | 91.2% (354) | 95.9% (372) | 96.9% (376) | 96.9% (376) |
| NLU mtop (190) | 93.7% (178) | 96.3% (183) | 96.8% (184) | 96.8% (184) |
| NLU nvbench (109) | 75.2% (82) | 92.7% (101) | 95.4% (104) | 99.1% (108) |
| NLU presto (316) | 91.5% (289) | 98.7% (312) | 98.7% (312) | 98.7% (312) |
| NLU smcalflow (257) | 90.3% (232) | 98.1% (252) | 97.3% (250) | 98.1% (252) |
| NLU taskmaster-1 (39) | 92.3% (36) | 97.4% (38) | 97.4% (38) | 100.0% (39) |
| real arc (20) | 90.0% (18) | 80.0% (16) | 85.0% (17) | 85.0% (17) |
| real fixtures (1) | 100.0% (1) | 100.0% (1) | 100.0% (1) | 100.0% (1) |
| real gsm8k (67) | 94.0% (63) | 83.6% (56) | 88.1% (59) | 88.1% (59) |
| real ifeval (52) | 76.9% (40) | 80.8% (42) | 92.3% (48) | 92.3% (48) |
| real ifeval-transfer (148) | 89.2% (132) | 86.5% (128) | 90.5% (134) | 89.9% (133) |
| real mtbench (45) | 84.4% (38) | 77.8% (35) | 88.9% (40) | 86.7% (39) |
| real oasst2 (37) | 91.9% (34) | 91.9% (34) | 97.3% (36) | 94.6% (35) |
| real wildchat (129) | 76.7% (99) | 65.1% (84) | 81.4% (105) | 77.5% (100) |

## Judging and publishing

Route of each distinct (text, circuit) pair (judging scheme of 2026-12-06 evening: label, reuse, local Qwen, DeepSeek only for Qwen's rejections):

| Route | Pairs |
| --- | ---: |
| label | 1,861 |
| reused | 1,209 |
| qwen-accept | 405 |
| deepseek-accept | 9 |
| deepseek-reject | 32 |
| open | 0 |

DeepSeek: 1 calls in this run, $0.03 ($0.30 / $0.03 cached / $1.20 per million tokens).

## Files

| File | What it holds |
| --- | --- |
| `nlu.csv`, `pieces.csv`, `read.csv`, `build.json` | the draw |
| `readers/` | the four strategies' readings |
| `packets/` | the judges' raw answers (index and answers; CSVs local only) |
| webmeet-dataset `syntax/verdicts/` (run 2026-12-07-official-4-s53835861) | this run's new verdicts, in the verdict store |
| `results.md`, `results.json` | full score-v3 tables |
| `estimate.json`, `cost.json`, `published.json` | budget, cost, publish counts |

Made by `node tests/benchmark/syntax/official/run-v4.mjs all` (steps: prepare, read, judge, score, publish, report).

<!-- notes -->
