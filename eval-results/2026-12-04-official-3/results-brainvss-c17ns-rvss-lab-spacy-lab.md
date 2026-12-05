## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c17ns | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1456 of 1600 (91.0%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 131 of 150 (87.3%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 137 of 144 (95.1%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 351 of 391 (89.8%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 199 of 215 (92.6%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 94 of 111 (84.7%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 275 of 302 (91.1%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 229 of 244 (93.9%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 40 of 43 (93.0%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c17ns | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3707 of 5250 (70.6%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| normal text (prose-filter.mjs) | 3556 of 4991 (71.2%) | 3089 of 4991 (61.9%) | 4171 of 4991 (83.6%) |
| non-prose | 151 of 259 (58.3%) | 67 of 259 (25.9%) | 148 of 259 (57.1%) |
| arc | 469 of 569 (82.4%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 6 of 6 (100.0%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 520 of 674 (77.2%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 458 of 589 (77.8%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 769 of 1044 (73.7%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 261 of 370 (70.5%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 239 of 329 (72.6%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 985 of 1669 (59.0%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 733 of 864 (84.8%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1311 of 1587 (82.6%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1354 of 2001 (67.7%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 296 of 705 (42.0%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 13 of 93 (14.0%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c17ns | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 707 of 1533 (46.1%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 70.1% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 7 (0, 7) | 35 (3, 50) | 3 (0, 3) |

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

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1043 |
| frozen label | 1053 |
| earlier official run | 918 |
| v3 | 9103 |
| public prompts | 269 |
| dev set | 4 |
| not judged yet | 0 |
