## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c13 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1453 of 1600 (90.8%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 128 of 150 (85.3%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 137 of 144 (95.1%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 348 of 391 (89.0%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 199 of 215 (92.6%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 96 of 111 (86.5%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 276 of 302 (91.4%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 232 of 244 (95.1%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 37 of 43 (86.0%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c13 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3525 of 5250 (67.1%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| arc | 464 of 569 (81.5%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 4 of 6 (66.7%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 486 of 674 (72.1%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 436 of 589 (74.0%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 725 of 1044 (69.4%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 249 of 370 (67.3%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 236 of 329 (71.7%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 925 of 1669 (55.4%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 744 of 864 (86.1%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1258 of 1587 (79.3%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1260 of 2001 (63.0%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 250 of 705 (35.5%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 13 of 93 (14.0%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c13 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 647 of 1533 (42.2%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 67.4% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 7 (0, 25) | 35 (3, 50) | 3 (0, 3) |

## brainvss-c13: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 42 | 113 | 217 | 112 | 19 | 503 |
| L2 | 5 | 24 | 8 | 3 | 2 | 42 |
| L3 | 62 | 164 | 458 | 268 | 28 | 980 |
| L4 | 5 | 1 | 2 | 3 | 0 | 11 |
| L5 | 6 | 23 | 45 | 62 | 6 | 142 |
| L6 | 0 | 4 | 11 | 5 | 2 | 22 |
| no valid reading | 0 | 0 | 0 | 2 | 23 | 25 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1062 |
| frozen label | 1061 |
| earlier official run | 918 |
| v3 | 9125 |
| public prompts | 278 |
| dev set | 4 |
| not judged yet | 0 |
