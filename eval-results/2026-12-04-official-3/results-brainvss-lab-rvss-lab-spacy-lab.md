## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-lab | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1443 of 1600 (90.2%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 129 of 150 (86.0%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 137 of 144 (95.1%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 347 of 391 (88.7%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 197 of 215 (91.6%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 91 of 111 (82.0%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 275 of 302 (91.1%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 227 of 244 (93.0%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 40 of 43 (93.0%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-lab | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3143 of 5250 (59.9%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| arc | 428 of 569 (75.2%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 4 of 6 (66.7%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 449 of 674 (66.6%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 403 of 589 (68.4%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 666 of 1044 (63.8%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 223 of 370 (60.3%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 214 of 329 (65.0%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 756 of 1669 (45.3%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 702 of 864 (81.3%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1169 of 1587 (73.7%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1096 of 2001 (54.8%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 174 of 705 (24.7%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 2 of 93 (2.2%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-lab | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 531 of 1533 (34.6%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 60.6% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 9 (0, 41) | 35 (3, 50) | 3 (0, 3) |

## brainvss-lab: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 40 | 167 | 283 | 214 | 36 | 740 |
| L2 | 12 | 2 | 8 | 1 | 1 | 24 |
| L3 | 101 | 224 | 560 | 283 | 29 | 1197 |
| L4 | 4 | 0 | 6 | 1 | 0 | 11 |
| L5 | 5 | 20 | 37 | 10 | 1 | 73 |
| L6 | 0 | 5 | 11 | 4 | 1 | 21 |
| no valid reading | 0 | 0 | 0 | 18 | 23 | 41 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1102 |
| frozen label | 1056 |
| earlier official run | 924 |
| v3 | 9142 |
| public prompts | 286 |
| dev set | 5 |
| not judged yet | 0 |
