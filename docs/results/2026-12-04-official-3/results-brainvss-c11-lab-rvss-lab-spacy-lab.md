## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c11-lab | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1443 of 1600 (90.2%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 129 of 150 (86.0%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 135 of 144 (93.8%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 346 of 391 (88.5%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 200 of 215 (93.0%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 95 of 111 (85.6%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 270 of 302 (89.4%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 230 of 244 (94.3%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 38 of 43 (88.4%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c11-lab | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3459 of 5250 (65.9%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| arc | 445 of 569 (78.2%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 3 of 6 (50.0%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 509 of 674 (75.5%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 421 of 589 (71.5%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 728 of 1044 (69.7%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 242 of 370 (65.4%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 228 of 329 (69.3%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 883 of 1669 (52.9%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 738 of 864 (85.4%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1197 of 1587 (75.4%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1284 of 2001 (64.2%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 231 of 705 (32.8%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 9 of 93 (9.7%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c11-lab | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 631 of 1533 (41.2%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 66.0% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 5 (0, 55) | 35 (3, 50) | 3 (0, 3) |

## brainvss-c11-lab: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 34 | 147 | 210 | 158 | 23 | 572 |
| L2 | 4 | 4 | 7 | 3 | 0 | 18 |
| L3 | 77 | 206 | 413 | 245 | 32 | 973 |
| L4 | 5 | 1 | 5 | 4 | 0 | 15 |
| L5 | 6 | 25 | 52 | 43 | 8 | 134 |
| L6 | 0 | 7 | 11 | 5 | 1 | 24 |
| no valid reading | 0 | 0 | 19 | 16 | 20 | 55 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1057 |
| frozen label | 1053 |
| v3 | 9174 |
| earlier official run | 919 |
| public prompts | 279 |
| dev set | 5 |
| not judged yet | 0 |
