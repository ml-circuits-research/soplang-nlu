## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c15 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1448 of 1600 (90.5%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 129 of 150 (86.0%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 136 of 144 (94.4%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 347 of 391 (88.7%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 199 of 215 (92.6%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 94 of 111 (84.7%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 271 of 302 (89.7%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 233 of 244 (95.5%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 39 of 43 (90.7%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c15 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3580 of 5250 (68.2%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| arc | 454 of 569 (79.8%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 5 of 6 (83.3%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 511 of 674 (75.8%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 443 of 589 (75.2%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 744 of 1044 (71.3%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 259 of 370 (70.0%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 235 of 329 (71.4%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 929 of 1669 (55.7%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 735 of 864 (85.1%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1240 of 1587 (78.1%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1310 of 2001 (65.5%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 286 of 705 (40.6%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 9 of 93 (9.7%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c15 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 661 of 1533 (43.1%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 67.8% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 4 (0, 22) | 35 (3, 50) | 3 (0, 3) |

## brainvss-c15: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 39 | 118 | 215 | 118 | 27 | 517 |
| L2 | 4 | 4 | 6 | 2 | 0 | 16 |
| L3 | 75 | 192 | 406 | 231 | 32 | 936 |
| L4 | 5 | 1 | 2 | 6 | 0 | 14 |
| L5 | 6 | 26 | 48 | 54 | 4 | 138 |
| L6 | 0 | 6 | 14 | 6 | 1 | 27 |
| no valid reading | 0 | 0 | 0 | 2 | 20 | 22 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1046 |
| frozen label | 1060 |
| earlier official run | 920 |
| v3 | 9135 |
| public prompts | 272 |
| dev set | 4 |
| not judged yet | 0 |
