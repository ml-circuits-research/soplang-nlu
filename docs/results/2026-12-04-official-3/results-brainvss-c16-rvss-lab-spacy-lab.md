## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c16 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1441 of 1600 (90.1%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 126 of 150 (84.0%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 136 of 144 (94.4%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 344 of 391 (88.0%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 199 of 215 (92.6%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 96 of 111 (86.5%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 270 of 302 (89.4%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 230 of 244 (94.3%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 40 of 43 (93.0%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c16 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3611 of 5250 (68.8%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| arc | 463 of 569 (81.4%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 4 of 6 (66.7%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 516 of 674 (76.6%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 454 of 589 (77.1%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 767 of 1044 (73.5%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 261 of 370 (70.5%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 239 of 329 (72.6%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 907 of 1669 (54.3%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 729 of 864 (84.4%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1239 of 1587 (78.1%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1338 of 2001 (66.9%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 291 of 705 (41.3%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 14 of 93 (15.1%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c16 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 695 of 1533 (45.3%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 69.3% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 7 (0, 25) | 35 (3, 50) | 3 (0, 3) |

## brainvss-c16: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 38 | 115 | 197 | 118 | 22 | 490 |
| L2 | 5 | 2 | 4 | 2 | 0 | 13 |
| L3 | 80 | 197 | 393 | 226 | 25 | 921 |
| L4 | 4 | 2 | 3 | 4 | 0 | 13 |
| L5 | 7 | 25 | 57 | 55 | 8 | 152 |
| L6 | 1 | 7 | 8 | 8 | 1 | 25 |
| no valid reading | 0 | 0 | 1 | 1 | 23 | 25 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1044 |
| frozen label | 1055 |
| earlier official run | 920 |
| v3 | 9092 |
| public prompts | 269 |
| dev set | 4 |
| not judged yet | 0 |
