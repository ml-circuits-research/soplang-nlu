## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c18 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all | 1450 of 1600 (90.6%) | 1388 of 1600 (86.8%) | 1426 of 1600 (89.1%) |
| banking77 | 127 of 150 (84.7%) | 124 of 150 (82.7%) | 137 of 150 (91.3%) |
| magicbrush | 137 of 144 (95.1%) | 140 of 144 (97.2%) | 136 of 144 (94.4%) |
| massive | 350 of 391 (89.5%) | 336 of 391 (85.9%) | 356 of 391 (91.0%) |
| mtop | 199 of 215 (92.6%) | 191 of 215 (88.8%) | 197 of 215 (91.6%) |
| nvbench | 97 of 111 (87.4%) | 59 of 111 (53.2%) | 76 of 111 (68.5%) |
| presto | 275 of 302 (91.1%) | 276 of 302 (91.4%) | 261 of 302 (86.4%) |
| smcalflow | 228 of 244 (93.4%) | 226 of 244 (92.6%) | 227 of 244 (93.0%) |
| taskmaster-1 | 37 of 43 (86.0%) | 36 of 43 (83.7%) | 36 of 43 (83.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c18 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| all pieces | 3692 of 5250 (70.3%) | 3156 of 5250 (60.1%) | 4319 of 5250 (82.3%) |
| normal text (prose-filter.mjs) | 3563 of 4991 (71.4%) | 3089 of 4991 (61.9%) | 4171 of 4991 (83.6%) |
| non-prose | 129 of 259 (49.8%) | 67 of 259 (25.9%) | 148 of 259 (57.1%) |
| arc | 480 of 569 (84.4%) | 427 of 569 (75.0%) | 528 of 569 (92.8%) |
| fixtures | 4 of 6 (66.7%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 521 of 674 (77.3%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 452 of 589 (76.7%) | 384 of 589 (65.2%) | 483 of 589 (82.0%) |
| ifeval-transfer | 761 of 1044 (72.9%) | 639 of 1044 (61.2%) | 861 of 1044 (82.5%) |
| mtbench | 263 of 370 (71.1%) | 211 of 370 (57.0%) | 313 of 370 (84.6%) |
| oasst2 | 236 of 329 (71.7%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 975 of 1669 (58.4%) | 797 of 1669 (47.8%) | 1223 of 1669 (73.3%) |
| 1-5 words | 747 of 864 (86.5%) | 685 of 864 (79.3%) | 762 of 864 (88.2%) |
| 6-10 words | 1257 of 1587 (79.2%) | 1109 of 1587 (69.9%) | 1357 of 1587 (85.5%) |
| 11-20 words | 1392 of 2001 (69.6%) | 1147 of 2001 (57.3%) | 1690 of 2001 (84.5%) |
| 21-40 words | 284 of 705 (40.3%) | 212 of 705 (30.1%) | 477 of 705 (67.7%) |
| 41+ words | 12 of 93 (12.9%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c18 | rvss-lab | spacy-lab |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 711 of 1533 (46.4%) | 551 of 1533 (35.9%) | 989 of 1533 (64.5%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - |
| Mean over turns of the share of accepted pieces | 69.6% | 61.0% | 80.9% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 6 (0, 24) | 35 (3, 50) | 3 (0, 3) |

## brainvss-c18: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 22 | 118 | 181 | 106 | 20 | 447 |
| L2 | 4 | 3 | 5 | 2 | 0 | 14 |
| L3 | 80 | 180 | 349 | 235 | 32 | 876 |
| L4 | 7 | 2 | 2 | 6 | 1 | 18 |
| L5 | 4 | 25 | 61 | 60 | 6 | 156 |
| L6 | 0 | 2 | 11 | 9 | 1 | 23 |
| no valid reading | 0 | 0 | 0 | 3 | 21 | 24 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1033 |
| frozen label | 1062 |
| earlier official run | 922 |
| v3 | 9098 |
| public prompts | 272 |
| dev set | 4 |
| not judged yet | 0 |
