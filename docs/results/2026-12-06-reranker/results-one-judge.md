## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c19 | brainvss-c19-sel |
| --- | ---: | ---: |
| all | 1522 of 1600 (95.1%) | 1539 of 1600 (96.2%) |
| banking77 | 139 of 150 (92.7%) | 143 of 150 (95.3%) |
| magicbrush | 142 of 144 (98.6%) | 142 of 144 (98.6%) |
| massive | 365 of 391 (93.4%) | 372 of 391 (95.1%) |
| mtop | 207 of 215 (96.3%) | 209 of 215 (97.2%) |
| nvbench | 98 of 111 (88.3%) | 100 of 111 (90.1%) |
| presto | 292 of 302 (96.7%) | 294 of 302 (97.4%) |
| smcalflow | 239 of 244 (98.0%) | 239 of 244 (98.0%) |
| taskmaster-1 | 40 of 43 (93.0%) | 40 of 43 (93.0%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c19 | brainvss-c19-sel |
| --- | ---: | ---: |
| all pieces | 4039 of 5250 (76.9%) | 4215 of 5250 (80.3%) |
| normal text (prose-filter.mjs) | 3921 of 4991 (78.6%) | 4091 of 4991 (82.0%) |
| non-prose | 118 of 259 (45.6%) | 124 of 259 (47.9%) |
| arc | 488 of 569 (85.8%) | 500 of 569 (87.9%) |
| fixtures | 5 of 6 (83.3%) | 6 of 6 (100.0%) |
| gsm8k | 564 of 674 (83.7%) | 592 of 674 (87.8%) |
| ifeval | 498 of 589 (84.6%) | 515 of 589 (87.4%) |
| ifeval-transfer | 842 of 1044 (80.7%) | 861 of 1044 (82.5%) |
| mtbench | 294 of 370 (79.5%) | 303 of 370 (81.9%) |
| oasst2 | 262 of 329 (79.6%) | 276 of 329 (83.9%) |
| wildchat | 1086 of 1669 (65.1%) | 1162 of 1669 (69.6%) |
| 1-5 words | 807 of 864 (93.4%) | 808 of 864 (93.5%) |
| 6-10 words | 1353 of 1587 (85.3%) | 1374 of 1587 (86.6%) |
| 11-20 words | 1520 of 2001 (76.0%) | 1628 of 2001 (81.4%) |
| 21-40 words | 346 of 705 (49.1%) | 390 of 705 (55.3%) |
| 41+ words | 13 of 93 (14.0%) | 15 of 93 (16.1%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c19 | brainvss-c19-sel |
| --- | ---: | ---: |
| Turns not capped in which every piece is accepted | 878 of 1533 (57.3%) | 964 of 1533 (62.9%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - |
| Mean over turns of the share of accepted pieces | 77.3% | 81.0% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 6 (0, 6) | 6 (0, 6) |

## brainvss-c19: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 20 | 53 | 100 | 67 | 37 | 277 |
| L2 | 3 | 3 | 6 | 7 | 0 | 19 |
| L3 | 30 | 131 | 324 | 212 | 33 | 730 |
| L4 | 1 | 4 | 1 | 1 | 0 | 7 |
| L5 | 3 | 38 | 42 | 67 | 5 | 155 |
| L6 | 0 | 5 | 8 | 3 | 1 | 17 |
| no valid reading | 0 | 0 | 0 | 2 | 4 | 6 |

## brainvss-c19-sel: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 15 | 45 | 68 | 58 | 17 | 203 |
| L2 | 4 | 3 | 5 | 6 | 1 | 19 |
| L3 | 33 | 127 | 259 | 194 | 50 | 663 |
| L4 | 1 | 4 | 0 | 2 | 0 | 7 |
| L5 | 3 | 32 | 35 | 49 | 5 | 124 |
| L6 | 0 | 2 | 6 | 4 | 1 | 13 |
| no valid reading | 0 | 0 | 0 | 2 | 4 | 6 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| one judge | 7452 |
| not judged yet | 0 |
