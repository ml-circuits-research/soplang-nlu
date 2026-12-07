## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c14 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1448 of 1600 (90.5%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 131 of 150 (87.3%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 137 of 144 (95.1%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 348 of 391 (89.0%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 200 of 215 (93.0%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 90 of 111 (81.1%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 271 of 302 (89.7%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 232 of 244 (95.1%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 39 of 43 (90.7%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c14 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3621 of 5250 (69.0%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| normal text (prose-filter.mjs) | 3484 of 4991 (69.8%) | 3089 of 4991 (61.9%) | 4171 of 4991 (83.6%) |
| non-prose | 137 of 259 (52.9%) | 67 of 259 (25.9%) | 148 of 259 (57.1%) |
| arc | 464 of 569 (81.5%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 5 of 6 (83.3%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 506 of 674 (75.1%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 450 of 589 (76.4%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 744 of 1044 (71.3%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 255 of 370 (68.9%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 234 of 329 (71.1%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 963 of 1669 (57.7%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 747 of 864 (86.5%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1272 of 1587 (80.2%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1316 of 2001 (65.8%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 273 of 705 (38.7%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 13 of 93 (14.0%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c14 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 672 of 1533 (43.8%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 68.4% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 6 (0, 24) | 35 (3, 50) | 3 (0, 3) |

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

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1057 |
| frozen label | 1064 |
| v3 | 9104 |
| earlier official run | 920 |
| public prompts | 272 |
| dev set | 4 |
| not judged yet | 0 |
