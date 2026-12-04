## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c12 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1433 of 1600 (89.6%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 127 of 150 (84.7%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 139 of 144 (96.5%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 346 of 391 (88.5%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 196 of 215 (91.2%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 84 of 111 (75.7%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 272 of 302 (90.1%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 232 of 244 (95.1%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 37 of 43 (86.0%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c12 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3436 of 5250 (65.4%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| arc | 462 of 569 (81.2%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 4 of 6 (66.7%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 502 of 674 (74.5%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 445 of 589 (75.6%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 714 of 1044 (68.4%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 228 of 370 (61.6%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 227 of 329 (69.0%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 854 of 1669 (51.2%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 744 of 864 (86.1%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1205 of 1587 (75.9%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1252 of 2001 (62.6%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 232 of 705 (32.9%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 3 of 93 (3.2%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c12 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 613 of 1533 (40.0%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 65.2% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 8 (0, 26) | 35 (3, 50) | 3 (0, 3) |

## brainvss-c12: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 49 | 139 | 210 | 144 | 24 | 566 |
| L2 | 6 | 1 | 8 | 3 | 2 | 20 |
| L3 | 56 | 214 | 442 | 255 | 32 | 999 |
| L4 | 5 | 0 | 4 | 3 | 1 | 13 |
| L5 | 4 | 26 | 77 | 61 | 6 | 174 |
| L6 | 0 | 2 | 8 | 5 | 1 | 16 |
| no valid reading | 0 | 0 | 0 | 2 | 24 | 26 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1064 |
| frozen label | 1058 |
| v3 | 9142 |
| earlier official run | 917 |
| public prompts | 280 |
| dev set | 4 |
| not judged yet | 0 |
