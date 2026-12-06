## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c14 | brainvss-c17ns | brainvss-c19 | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| all | 1448 of 1600 (90.5%) | 1456 of 1600 (91.0%) | 1465 of 1600 (91.6%) | 1426 of 1600 (89.1%) |
| banking77 | 131 of 150 (87.3%) | 131 of 150 (87.3%) | 131 of 150 (87.3%) | 137 of 150 (91.3%) |
| magicbrush | 137 of 144 (95.1%) | 137 of 144 (95.1%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 348 of 391 (89.0%) | 351 of 391 (89.8%) | 351 of 391 (89.8%) | 356 of 391 (91.0%) |
| mtop | 200 of 215 (93.0%) | 199 of 215 (92.6%) | 202 of 215 (94.0%) | 197 of 215 (91.6%) |
| nvbench | 90 of 111 (81.1%) | 94 of 111 (84.7%) | 95 of 111 (85.6%) | 76 of 111 (68.5%) |
| presto | 271 of 302 (89.7%) | 275 of 302 (91.1%) | 273 of 302 (90.4%) | 261 of 302 (86.4%) |
| smcalflow | 232 of 244 (95.1%) | 229 of 244 (93.9%) | 233 of 244 (95.5%) | 227 of 244 (93.0%) |
| taskmaster-1 | 39 of 43 (90.7%) | 40 of 43 (93.0%) | 40 of 43 (93.0%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c14 | brainvss-c17ns | brainvss-c19 | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| all pieces | 3621 of 5250 (69.0%) | 3707 of 5250 (70.6%) | 3839 of 5250 (73.1%) | 4319 of 5250 (82.3%) |
| normal text (prose-filter.mjs) | 3484 of 4991 (69.8%) | 3556 of 4991 (71.2%) | 3726 of 4991 (74.7%) | 4171 of 4991 (83.6%) |
| non-prose | 137 of 259 (52.9%) | 151 of 259 (58.3%) | 113 of 259 (43.6%) | 148 of 259 (57.1%) |
| arc | 464 of 569 (81.5%) | 469 of 569 (82.4%) | 484 of 569 (85.1%) | 528 of 569 (92.8%) |
| fixtures | 5 of 6 (83.3%) | 6 of 6 (100.0%) | 5 of 6 (83.3%) | 5 of 6 (83.3%) |
| gsm8k | 506 of 674 (75.1%) | 520 of 674 (77.2%) | 541 of 674 (80.3%) | 634 of 674 (94.1%) |
| ifeval | 450 of 589 (76.4%) | 458 of 589 (77.8%) | 466 of 589 (79.1%) | 483 of 589 (82.0%) |
| ifeval-transfer | 744 of 1044 (71.3%) | 769 of 1044 (73.7%) | 789 of 1044 (75.6%) | 861 of 1044 (82.5%) |
| mtbench | 255 of 370 (68.9%) | 261 of 370 (70.5%) | 282 of 370 (76.2%) | 313 of 370 (84.6%) |
| oasst2 | 234 of 329 (71.1%) | 239 of 329 (72.6%) | 250 of 329 (76.0%) | 272 of 329 (82.7%) |
| wildchat | 963 of 1669 (57.7%) | 985 of 1669 (59.0%) | 1022 of 1669 (61.2%) | 1223 of 1669 (73.3%) |
| 1-5 words | 747 of 864 (86.5%) | 733 of 864 (84.8%) | 779 of 864 (90.2%) | 762 of 864 (88.2%) |
| 6-10 words | 1272 of 1587 (80.2%) | 1311 of 1587 (82.6%) | 1287 of 1587 (81.1%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1316 of 2001 (65.8%) | 1354 of 2001 (67.7%) | 1435 of 2001 (71.7%) | 1690 of 2001 (84.5%) |
| 21-40 words | 273 of 705 (38.7%) | 296 of 705 (42.0%) | 324 of 705 (46.0%) | 477 of 705 (67.7%) |
| 41+ words | 13 of 93 (14.0%) | 13 of 93 (14.0%) | 14 of 93 (15.1%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c14 | brainvss-c17ns | brainvss-c19 | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 672 of 1533 (43.8%) | 707 of 1533 (46.1%) | 776 of 1533 (50.6%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - | - |
| Mean over turns of the share of accepted pieces | 68.4% | 70.1% | 72.9% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 6 (0, 24) | 7 (0, 7) | 6 (0, 6) | 3 (0, 3) |

## brainvss-c14: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 38 | 109 | 197 | 116 | 24 | 484 |
| L2 | 5 | 5 | 8 | 2 | 1 | 21 |
| L3 | 64 | 175 | 392 | 248 | 25 | 904 |
| L4 | 5 | 0 | 3 | 3 | 0 | 11 |
| L5 | 5 | 24 | 74 | 57 | 7 | 167 |
| L6 | 0 | 2 | 11 | 4 | 1 | 18 |
| no valid reading | 0 | 0 | 0 | 2 | 22 | 24 |

## brainvss-c17ns: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 39 | 84 | 197 | 103 | 44 | 467 |
| L2 | 3 | 5 | 10 | 1 | 1 | 20 |
| L3 | 79 | 158 | 356 | 230 | 26 | 849 |
| L4 | 5 | 4 | 3 | 3 | 0 | 15 |
| L5 | 4 | 23 | 64 | 60 | 6 | 157 |
| L6 | 1 | 2 | 17 | 7 | 1 | 28 |
| no valid reading | 0 | 0 | 0 | 5 | 2 | 7 |

## brainvss-c19: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 23 | 76 | 134 | 72 | 21 | 326 |
| L2 | 4 | 3 | 7 | 7 | 0 | 21 |
| L3 | 52 | 189 | 329 | 239 | 46 | 855 |
| L4 | 2 | 2 | 3 | 1 | 0 | 8 |
| L5 | 4 | 26 | 60 | 53 | 7 | 150 |
| L6 | 0 | 4 | 33 | 7 | 1 | 45 |
| no valid reading | 0 | 0 | 0 | 2 | 4 | 6 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 763 |
| frozen label | 1054 |
| v3 | 9347 |
| earlier official run | 844 |
| public prompts | 207 |
| dev set | 3 |
| not judged yet | 0 |
