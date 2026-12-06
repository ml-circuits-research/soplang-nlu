## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c21-cut | brainvss-c21-cut-short | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1538 of 1600 (96.1%) | 1538 of 1600 (96.1%) | 1474 of 1600 (92.1%) |
| banking77 | 141 of 150 (94.0%) | 141 of 150 (94.0%) | 141 of 150 (94.0%) |
| magicbrush | 141 of 144 (97.9%) | 141 of 144 (97.9%) | 135 of 144 (93.8%) |
| massive | 371 of 391 (94.9%) | 371 of 391 (94.9%) | 363 of 391 (92.8%) |
| mtop | 208 of 215 (96.7%) | 208 of 215 (96.7%) | 203 of 215 (94.4%) |
| nvbench | 102 of 111 (91.9%) | 102 of 111 (91.9%) | 86 of 111 (77.5%) |
| presto | 294 of 302 (97.4%) | 294 of 302 (97.4%) | 278 of 302 (92.1%) |
| smcalflow | 239 of 244 (98.0%) | 239 of 244 (98.0%) | 229 of 244 (93.9%) |
| taskmaster-1 | 42 of 43 (97.7%) | 42 of 43 (97.7%) | 39 of 43 (90.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c21-cut | brainvss-c21-cut-short | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 4357 of 5250 (83.0%) | 4359 of 5250 (83.0%) | 4498 of 5250 (85.7%) |
| normal text (prose-filter.mjs) | 4162 of 4991 (83.4%) | 4165 of 4991 (83.5%) | 4338 of 4991 (86.9%) |
| non-prose | 195 of 259 (75.3%) | 194 of 259 (74.9%) | 160 of 259 (61.8%) |
| arc | 509 of 569 (89.5%) | 509 of 569 (89.5%) | 534 of 569 (93.8%) |
| fixtures | 6 of 6 (100.0%) | 6 of 6 (100.0%) | 6 of 6 (100.0%) |
| gsm8k | 603 of 674 (89.5%) | 602 of 674 (89.3%) | 650 of 674 (96.4%) |
| ifeval | 514 of 589 (87.3%) | 514 of 589 (87.3%) | 508 of 589 (86.2%) |
| ifeval-transfer | 884 of 1044 (84.7%) | 887 of 1044 (85.0%) | 900 of 1044 (86.2%) |
| mtbench | 314 of 370 (84.9%) | 313 of 370 (84.6%) | 325 of 370 (87.8%) |
| oasst2 | 286 of 329 (86.9%) | 286 of 329 (86.9%) | 291 of 329 (88.4%) |
| wildchat | 1241 of 1669 (74.4%) | 1242 of 1669 (74.4%) | 1284 of 1669 (76.9%) |
| 1-5 words | 812 of 864 (94.0%) | 816 of 864 (94.4%) | 792 of 864 (91.7%) |
| 6-10 words | 1411 of 1587 (88.9%) | 1413 of 1587 (89.0%) | 1419 of 1587 (89.4%) |
| 11-20 words | 1644 of 2001 (82.2%) | 1640 of 2001 (82.0%) | 1750 of 2001 (87.5%) |
| 21-40 words | 465 of 705 (66.0%) | 465 of 705 (66.0%) | 503 of 705 (71.3%) |
| 41+ words | 25 of 93 (26.9%) | 25 of 93 (26.9%) | 34 of 93 (36.6%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c21-cut | brainvss-c21-cut-short | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 1022 of 1533 (66.7%) | 1020 of 1533 (66.5%) | 1095 of 1533 (71.4%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 83.5% | 83.5% | 85.7% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 2 (0, 2) | 2 (0, 2) | 3 (0, 3) |

## brainvss-c21-cut: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 12 | 48 | 66 | 46 | 39 | 211 |
| L2 | 3 | 2 | 6 | 4 | 1 | 16 |
| L3 | 32 | 91 | 227 | 146 | 23 | 519 |
| L4 | 2 | 4 | 4 | 1 | 0 | 11 |
| L5 | 3 | 28 | 51 | 39 | 4 | 125 |
| L6 | 0 | 3 | 3 | 3 | 0 | 9 |
| no valid reading | 0 | 0 | 0 | 1 | 1 | 2 |

## brainvss-c21-cut-short: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 13 | 48 | 68 | 46 | 39 | 214 |
| L2 | 4 | 3 | 5 | 4 | 1 | 17 |
| L3 | 27 | 89 | 232 | 146 | 23 | 517 |
| L4 | 1 | 3 | 5 | 1 | 0 | 10 |
| L5 | 3 | 28 | 49 | 39 | 4 | 123 |
| L6 | 0 | 3 | 2 | 3 | 0 | 8 |
| no valid reading | 0 | 0 | 0 | 1 | 1 | 2 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| one judge | 9544 |
| not judged yet | 0 |
