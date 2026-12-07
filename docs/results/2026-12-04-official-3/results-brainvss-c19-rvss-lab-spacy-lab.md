## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c19 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1465 of 1600 (91.6%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 131 of 150 (87.3%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 140 of 144 (97.2%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 351 of 391 (89.8%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 202 of 215 (94.0%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 95 of 111 (85.6%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 273 of 302 (90.4%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 233 of 244 (95.5%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 40 of 43 (93.0%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c19 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3839 of 5250 (73.1%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| normal text (prose-filter.mjs) | 3726 of 4991 (74.7%) | 3089 of 4991 (61.9%) | 4171 of 4991 (83.6%) |
| non-prose | 113 of 259 (43.6%) | 67 of 259 (25.9%) | 148 of 259 (57.1%) |
| arc | 484 of 569 (85.1%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 5 of 6 (83.3%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 541 of 674 (80.3%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 466 of 589 (79.1%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 789 of 1044 (75.6%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 282 of 370 (76.2%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 250 of 329 (76.0%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 1022 of 1669 (61.2%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 779 of 864 (90.2%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1287 of 1587 (81.1%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1435 of 2001 (71.7%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 324 of 705 (46.0%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 14 of 93 (15.1%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c19 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 776 of 1533 (50.6%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 72.9% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 6 (0, 6) | 35 (3, 50) | 3 (0, 3) |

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
| v2 | 1036 |
| frozen label | 1065 |
| earlier official run | 920 |
| v3 | 9050 |
| public prompts | 267 |
| dev set | 4 |
| not judged yet | 0 |
