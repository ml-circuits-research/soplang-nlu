## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c21-cut | brainvss-c21-cut-ens | rvss-d21seg | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| all | 1538 of 1600 (96.1%) | 1545 of 1600 (96.6%) | 1515 of 1600 (94.7%) | 1474 of 1600 (92.1%) |
| banking77 | 141 of 150 (94.0%) | 143 of 150 (95.3%) | 145 of 150 (96.7%) | 141 of 150 (94.0%) |
| magicbrush | 141 of 144 (97.9%) | 142 of 144 (98.6%) | 143 of 144 (99.3%) | 135 of 144 (93.8%) |
| massive | 371 of 391 (94.9%) | 374 of 391 (95.7%) | 370 of 391 (94.6%) | 363 of 391 (92.8%) |
| mtop | 208 of 215 (96.7%) | 208 of 215 (96.7%) | 205 of 215 (95.3%) | 203 of 215 (94.4%) |
| nvbench | 102 of 111 (91.9%) | 99 of 111 (89.2%) | 85 of 111 (76.6%) | 86 of 111 (77.5%) |
| presto | 294 of 302 (97.4%) | 296 of 302 (98.0%) | 288 of 302 (95.4%) | 278 of 302 (92.1%) |
| smcalflow | 239 of 244 (98.0%) | 241 of 244 (98.8%) | 240 of 244 (98.4%) | 229 of 244 (93.9%) |
| taskmaster-1 | 42 of 43 (97.7%) | 42 of 43 (97.7%) | 39 of 43 (90.7%) | 39 of 43 (90.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c21-cut | brainvss-c21-cut-ens | rvss-d21seg | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| all pieces | 4357 of 5250 (83.0%) | 4398 of 5250 (83.8%) | 4208 of 5250 (80.2%) | 4498 of 5250 (85.7%) |
| normal text (prose-filter.mjs) | 4162 of 4991 (83.4%) | 4222 of 4991 (84.6%) | 4067 of 4991 (81.5%) | 4338 of 4991 (86.9%) |
| non-prose | 195 of 259 (75.3%) | 176 of 259 (68.0%) | 141 of 259 (54.4%) | 160 of 259 (61.8%) |
| arc | 509 of 569 (89.5%) | 513 of 569 (90.2%) | 501 of 569 (88.0%) | 534 of 569 (93.8%) |
| fixtures | 6 of 6 (100.0%) | 6 of 6 (100.0%) | 6 of 6 (100.0%) | 6 of 6 (100.0%) |
| gsm8k | 603 of 674 (89.5%) | 614 of 674 (91.1%) | 582 of 674 (86.4%) | 650 of 674 (96.4%) |
| ifeval | 514 of 589 (87.3%) | 526 of 589 (89.3%) | 509 of 589 (86.4%) | 508 of 589 (86.2%) |
| ifeval-transfer | 884 of 1044 (84.7%) | 891 of 1044 (85.3%) | 867 of 1044 (83.0%) | 900 of 1044 (86.2%) |
| mtbench | 314 of 370 (84.9%) | 322 of 370 (87.0%) | 293 of 370 (79.2%) | 325 of 370 (87.8%) |
| oasst2 | 286 of 329 (86.9%) | 287 of 329 (87.2%) | 274 of 329 (83.3%) | 291 of 329 (88.4%) |
| wildchat | 1241 of 1669 (74.4%) | 1239 of 1669 (74.2%) | 1176 of 1669 (70.5%) | 1284 of 1669 (76.9%) |
| 1-5 words | 812 of 864 (94.0%) | 815 of 864 (94.3%) | 817 of 864 (94.6%) | 792 of 864 (91.7%) |
| 6-10 words | 1411 of 1587 (88.9%) | 1427 of 1587 (89.9%) | 1392 of 1587 (87.7%) | 1419 of 1587 (89.4%) |
| 11-20 words | 1644 of 2001 (82.2%) | 1668 of 2001 (83.4%) | 1593 of 2001 (79.6%) | 1750 of 2001 (87.5%) |
| 21-40 words | 465 of 705 (66.0%) | 464 of 705 (65.8%) | 386 of 705 (54.8%) | 503 of 705 (71.3%) |
| 41+ words | 25 of 93 (26.9%) | 24 of 93 (25.8%) | 20 of 93 (21.5%) | 34 of 93 (36.6%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c21-cut | brainvss-c21-cut-ens | rvss-d21seg | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 1022 of 1533 (66.7%) | 1052 of 1533 (68.6%) | 956 of 1533 (62.4%) | 1095 of 1533 (71.4%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - | - |
| Mean over turns of the share of accepted pieces | 83.5% | 84.7% | 81.0% | 85.7% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 2 (0, 2) | 1 (0, 1) | 15 (2, 31) | 3 (0, 3) |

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

## brainvss-c21-cut-ens: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 13 | 39 | 55 | 49 | 37 | 193 |
| L2 | 4 | 3 | 5 | 5 | 2 | 19 |
| L3 | 27 | 93 | 215 | 146 | 21 | 502 |
| L4 | 3 | 3 | 3 | 1 | 1 | 11 |
| L5 | 2 | 21 | 53 | 38 | 5 | 119 |
| L6 | 0 | 1 | 2 | 2 | 2 | 7 |
| no valid reading | 0 | 0 | 0 | 0 | 1 | 1 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| one judge | 11971 |
| not judged yet | 0 |
