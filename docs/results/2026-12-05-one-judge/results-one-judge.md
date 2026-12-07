## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c14 | brainvss-c17ns | brainvss-c19 | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| all | 1507 of 1600 (94.2%) | 1518 of 1600 (94.9%) | 1522 of 1600 (95.1%) | 1474 of 1600 (92.1%) |
| banking77 | 136 of 150 (90.7%) | 134 of 150 (89.3%) | 139 of 150 (92.7%) | 141 of 150 (94.0%) |
| magicbrush | 139 of 144 (96.5%) | 138 of 144 (95.8%) | 142 of 144 (98.6%) | 135 of 144 (93.8%) |
| massive | 366 of 391 (93.6%) | 371 of 391 (94.9%) | 365 of 391 (93.4%) | 363 of 391 (92.8%) |
| mtop | 206 of 215 (95.8%) | 207 of 215 (96.3%) | 207 of 215 (96.3%) | 203 of 215 (94.4%) |
| nvbench | 95 of 111 (85.6%) | 95 of 111 (85.6%) | 98 of 111 (88.3%) | 86 of 111 (77.5%) |
| presto | 290 of 302 (96.0%) | 296 of 302 (98.0%) | 292 of 302 (96.7%) | 278 of 302 (92.1%) |
| smcalflow | 236 of 244 (96.7%) | 238 of 244 (97.5%) | 239 of 244 (98.0%) | 229 of 244 (93.9%) |
| taskmaster-1 | 39 of 43 (90.7%) | 39 of 43 (90.7%) | 40 of 43 (93.0%) | 39 of 43 (90.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c14 | brainvss-c17ns | brainvss-c19 | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| all pieces | 3862 of 5250 (73.6%) | 3934 of 5250 (74.9%) | 4039 of 5250 (76.9%) | 4498 of 5250 (85.7%) |
| normal text (prose-filter.mjs) | 3717 of 4991 (74.5%) | 3782 of 4991 (75.8%) | 3921 of 4991 (78.6%) | 4338 of 4991 (86.9%) |
| non-prose | 145 of 259 (56.0%) | 152 of 259 (58.7%) | 118 of 259 (45.6%) | 160 of 259 (61.8%) |
| arc | 468 of 569 (82.2%) | 475 of 569 (83.5%) | 488 of 569 (85.8%) | 534 of 569 (93.8%) |
| fixtures | 5 of 6 (83.3%) | 6 of 6 (100.0%) | 5 of 6 (83.3%) | 6 of 6 (100.0%) |
| gsm8k | 544 of 674 (80.7%) | 560 of 674 (83.1%) | 564 of 674 (83.7%) | 650 of 674 (96.4%) |
| ifeval | 474 of 589 (80.5%) | 493 of 589 (83.7%) | 498 of 589 (84.6%) | 508 of 589 (86.2%) |
| ifeval-transfer | 803 of 1044 (76.9%) | 816 of 1044 (78.2%) | 842 of 1044 (80.7%) | 900 of 1044 (86.2%) |
| mtbench | 274 of 370 (74.1%) | 281 of 370 (75.9%) | 294 of 370 (79.5%) | 325 of 370 (87.8%) |
| oasst2 | 258 of 329 (78.4%) | 258 of 329 (78.4%) | 262 of 329 (79.6%) | 291 of 329 (88.4%) |
| wildchat | 1036 of 1669 (62.1%) | 1045 of 1669 (62.6%) | 1086 of 1669 (65.1%) | 1284 of 1669 (76.9%) |
| 1-5 words | 779 of 864 (90.2%) | 781 of 864 (90.4%) | 807 of 864 (93.4%) | 792 of 864 (91.7%) |
| 6-10 words | 1339 of 1587 (84.4%) | 1370 of 1587 (86.3%) | 1353 of 1587 (85.3%) | 1419 of 1587 (89.4%) |
| 11-20 words | 1439 of 2001 (71.9%) | 1455 of 2001 (72.7%) | 1520 of 2001 (76.0%) | 1750 of 2001 (87.5%) |
| 21-40 words | 295 of 705 (41.8%) | 318 of 705 (45.1%) | 346 of 705 (49.1%) | 503 of 705 (71.3%) |
| 41+ words | 10 of 93 (10.8%) | 10 of 93 (10.8%) | 13 of 93 (14.0%) | 34 of 93 (36.6%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c14 | brainvss-c17ns | brainvss-c19 | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 796 of 1533 (51.9%) | 818 of 1533 (53.4%) | 878 of 1533 (57.3%) | 1095 of 1533 (71.4%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - | - |
| Mean over turns of the share of accepted pieces | 73.9% | 74.7% | 77.3% | 85.7% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 6 (0, 24) | 7 (0, 7) | 6 (0, 6) | 3 (0, 3) |

## brainvss-c14: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 36 | 82 | 148 | 108 | 28 | 402 |
| L2 | 4 | 3 | 8 | 3 | 0 | 18 |
| L3 | 39 | 115 | 301 | 234 | 27 | 716 |
| L4 | 1 | 3 | 2 | 2 | 1 | 9 |
| L5 | 4 | 41 | 99 | 59 | 5 | 208 |
| L6 | 1 | 4 | 4 | 2 | 0 | 11 |
| no valid reading | 0 | 0 | 0 | 2 | 22 | 24 |

## brainvss-c17ns: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 26 | 65 | 145 | 87 | 28 | 351 |
| L2 | 2 | 4 | 9 | 2 | 0 | 17 |
| L3 | 48 | 105 | 309 | 225 | 28 | 715 |
| L4 | 1 | 3 | 1 | 2 | 0 | 7 |
| L5 | 5 | 37 | 74 | 63 | 24 | 203 |
| L6 | 1 | 3 | 8 | 3 | 1 | 16 |
| no valid reading | 0 | 0 | 0 | 5 | 2 | 7 |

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

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| one judge | 12218 |
| not judged yet | 0 |
