## NLU part: accepted messages of 1600 (default single reading)

| Source | spacy | rvss | brainvss | combvss |
| --- | ---: | ---: | ---: | ---: |
| all | 1454 of 1600 (90.9%) | 1550 of 1600 (96.9%) | 1559 of 1600 (97.4%) | 1567 of 1600 (97.9%) |
| banking77 | 135 of 145 (93.1%) | 138 of 145 (95.2%) | 140 of 145 (96.6%) | 141 of 145 (97.2%) |
| magicbrush | 148 of 156 (94.9%) | 154 of 156 (98.7%) | 155 of 156 (99.4%) | 155 of 156 (99.4%) |
| massive | 354 of 388 (91.2%) | 372 of 388 (95.9%) | 376 of 388 (96.9%) | 376 of 388 (96.9%) |
| mtop | 178 of 190 (93.7%) | 183 of 190 (96.3%) | 184 of 190 (96.8%) | 184 of 190 (96.8%) |
| nvbench | 82 of 109 (75.2%) | 101 of 109 (92.7%) | 104 of 109 (95.4%) | 108 of 109 (99.1%) |
| presto | 289 of 316 (91.5%) | 312 of 316 (98.7%) | 312 of 316 (98.7%) | 312 of 316 (98.7%) |
| smcalflow | 232 of 257 (90.3%) | 252 of 257 (98.1%) | 250 of 257 (97.3%) | 252 of 257 (98.1%) |
| taskmaster-1 | 36 of 39 (92.3%) | 38 of 39 (97.4%) | 38 of 39 (97.4%) | 39 of 39 (100.0%) |

## REAL part per piece: accepted piece occurrences of 499

| Source or length | spacy | rvss | brainvss | combvss |
| --- | ---: | ---: | ---: | ---: |
| all pieces | 425 of 499 (85.2%) | 396 of 499 (79.4%) | 440 of 499 (88.2%) | 432 of 499 (86.6%) |
| normal text (prose-filter.mjs) | 419 of 488 (85.9%) | 392 of 488 (80.3%) | 429 of 488 (87.9%) | 425 of 488 (87.1%) |
| non-prose | 6 of 11 (54.5%) | 4 of 11 (36.4%) | 11 of 11 (100.0%) | 7 of 11 (63.6%) |
| arc | 18 of 20 (90.0%) | 16 of 20 (80.0%) | 17 of 20 (85.0%) | 17 of 20 (85.0%) |
| fixtures | 1 of 1 (100.0%) | 1 of 1 (100.0%) | 1 of 1 (100.0%) | 1 of 1 (100.0%) |
| gsm8k | 63 of 67 (94.0%) | 56 of 67 (83.6%) | 59 of 67 (88.1%) | 59 of 67 (88.1%) |
| ifeval | 40 of 52 (76.9%) | 42 of 52 (80.8%) | 48 of 52 (92.3%) | 48 of 52 (92.3%) |
| ifeval-transfer | 132 of 148 (89.2%) | 128 of 148 (86.5%) | 134 of 148 (90.5%) | 133 of 148 (89.9%) |
| mtbench | 38 of 45 (84.4%) | 35 of 45 (77.8%) | 40 of 45 (88.9%) | 39 of 45 (86.7%) |
| oasst2 | 34 of 37 (91.9%) | 34 of 37 (91.9%) | 36 of 37 (97.3%) | 35 of 37 (94.6%) |
| wildchat | 99 of 129 (76.7%) | 84 of 129 (65.1%) | 105 of 129 (81.4%) | 100 of 129 (77.5%) |
| 1-5 words | 67 of 74 (90.5%) | 70 of 74 (94.6%) | 71 of 74 (95.9%) | 73 of 74 (98.6%) |
| 6-10 words | 146 of 164 (89.0%) | 139 of 164 (84.8%) | 146 of 164 (89.0%) | 147 of 164 (89.6%) |
| 11-20 words | 161 of 180 (89.4%) | 146 of 180 (81.1%) | 161 of 180 (89.4%) | 154 of 180 (85.6%) |
| 21-40 words | 45 of 70 (64.3%) | 38 of 70 (54.3%) | 55 of 70 (78.6%) | 54 of 70 (77.1%) |
| 41+ words | 6 of 11 (54.5%) | 3 of 11 (27.3%) | 7 of 11 (63.6%) | 4 of 11 (36.4%) |

## REAL part per turn (derived from the pieces)

| Measure | spacy | rvss | brainvss | combvss |
| --- | ---: | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 104 of 154 (67.5%) | 98 of 154 (63.6%) | 112 of 154 (72.7%) | 107 of 154 (69.5%) |
| Mean over turns of the share of accepted pieces | 84.3% | 81.0% | 88.9% | 85.6% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 0 (0, 0) | 3 (0, 3) | 0 (0, 0) | 0 (0, 0) |

## brainvss: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 1 | 9 | 2 | 4 | 0 | 16 |
| L2 | 0 | 2 | 0 | 0 | 1 | 3 |
| L3 | 2 | 6 | 11 | 9 | 3 | 31 |
| L4 | 0 | 0 | 1 | 0 | 0 | 1 |
| L5 | 0 | 0 | 4 | 2 | 0 | 6 |
| L6 | 0 | 1 | 1 | 0 | 0 | 2 |

Piece occurrences that brainvss fails and spacy gets accepted: 33; the reverse: 48.

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| one judge | 3516 |
| not judged yet | 0 |
