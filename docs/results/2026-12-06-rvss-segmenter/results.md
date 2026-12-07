## NLU part: accepted messages of 1,600 (default single reading)

| Source | rvss-lab | rvss-d21ft | rvss-d21seg | brainvss-c21-sel |
| --- | ---: | ---: | ---: | ---: |
| all | 1444 of 1600 (90.3%) | 1463 of 1600 (91.4%) | 1515 of 1600 (94.7%) | 1538 of 1600 (96.1%) |
| banking77 | 132 of 150 (88.0%) | 140 of 150 (93.3%) | 145 of 150 (96.7%) | 141 of 150 (94.0%) |
| magicbrush | 140 of 144 (97.2%) | 135 of 144 (93.8%) | 143 of 144 (99.3%) | 141 of 144 (97.9%) |
| massive | 349 of 391 (89.3%) | 353 of 391 (90.3%) | 370 of 391 (94.6%) | 371 of 391 (94.9%) |
| mtop | 200 of 215 (93.0%) | 201 of 215 (93.5%) | 205 of 215 (95.3%) | 208 of 215 (96.7%) |
| nvbench | 68 of 111 (61.3%) | 74 of 111 (66.7%) | 85 of 111 (76.6%) | 102 of 111 (91.9%) |
| presto | 284 of 302 (94.0%) | 283 of 302 (93.7%) | 288 of 302 (95.4%) | 294 of 302 (97.4%) |
| smcalflow | 234 of 244 (95.9%) | 237 of 244 (97.1%) | 240 of 244 (98.4%) | 239 of 244 (98.0%) |
| taskmaster-1 | 37 of 43 (86.0%) | 40 of 43 (93.0%) | 39 of 43 (90.7%) | 42 of 43 (97.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | rvss-lab | rvss-d21ft | rvss-d21seg | brainvss-c21-sel |
| --- | ---: | ---: | ---: | ---: |
| all pieces | 3595 of 5250 (68.5%) | 3836 of 5250 (73.1%) | 4208 of 5250 (80.2%) | 4310 of 5250 (82.1%) |
| normal text (prose-filter.mjs) | 3484 of 4991 (69.8%) | 3689 of 4991 (73.9%) | 4067 of 4991 (81.5%) | 4136 of 4991 (82.9%) |
| non-prose | 111 of 259 (42.9%) | 147 of 259 (56.8%) | 141 of 259 (54.4%) | 174 of 259 (67.2%) |
| arc | 440 of 569 (77.3%) | 462 of 569 (81.2%) | 501 of 569 (88.0%) | 509 of 569 (89.5%) |
| fixtures | 5 of 6 (83.3%) | 5 of 6 (83.3%) | 6 of 6 (100.0%) | 6 of 6 (100.0%) |
| gsm8k | 493 of 674 (73.1%) | 534 of 674 (79.2%) | 582 of 674 (86.4%) | 601 of 674 (89.2%) |
| ifeval | 464 of 589 (78.8%) | 474 of 589 (80.5%) | 509 of 589 (86.4%) | 514 of 589 (87.3%) |
| ifeval-transfer | 774 of 1044 (74.1%) | 800 of 1044 (76.6%) | 867 of 1044 (83.0%) | 870 of 1044 (83.3%) |
| mtbench | 235 of 370 (63.5%) | 259 of 370 (70.0%) | 293 of 370 (79.2%) | 312 of 370 (84.3%) |
| oasst2 | 247 of 329 (75.1%) | 256 of 329 (77.8%) | 274 of 329 (83.3%) | 285 of 329 (86.6%) |
| wildchat | 937 of 1669 (56.1%) | 1046 of 1669 (62.7%) | 1176 of 1669 (70.5%) | 1213 of 1669 (72.7%) |
| 1-5 words | 761 of 864 (88.1%) | 775 of 864 (89.7%) | 817 of 864 (94.6%) | 812 of 864 (94.0%) |
| 6-10 words | 1238 of 1587 (78.0%) | 1326 of 1587 (83.6%) | 1392 of 1587 (87.7%) | 1411 of 1587 (88.9%) |
| 11-20 words | 1317 of 2001 (65.8%) | 1404 of 2001 (70.2%) | 1593 of 2001 (79.6%) | 1644 of 2001 (82.2%) |
| 21-40 words | 272 of 705 (38.6%) | 320 of 705 (45.4%) | 386 of 705 (54.8%) | 426 of 705 (60.4%) |
| 41+ words | 7 of 93 (7.5%) | 11 of 93 (11.8%) | 20 of 93 (21.5%) | 17 of 93 (18.3%) |

## REAL part per turn (derived from the pieces)

| Measure | rvss-lab | rvss-d21ft | rvss-d21seg | brainvss-c21-sel |
| --- | ---: | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 706 of 1533 (46.1%) | 781 of 1533 (50.9%) | 956 of 1533 (62.4%) | 1002 of 1533 (65.4%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - | - |
| Mean over turns of the share of accepted pieces | 70.1% | 74.3% | 81.0% | 82.6% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 35 (3, 50) | 21 (2, 19) | 15 (2, 31) | 3 (0, 21) |

## brainvss-c21-sel: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 12 | 48 | 66 | 53 | 15 | 194 |
| L2 | 3 | 2 | 6 | 2 | 1 | 14 |
| L3 | 32 | 91 | 227 | 175 | 34 | 559 |
| L4 | 2 | 4 | 4 | 2 | 0 | 12 |
| L5 | 3 | 28 | 51 | 44 | 6 | 132 |
| L6 | 0 | 3 | 3 | 2 | 0 | 8 |
| no valid reading | 0 | 0 | 0 | 1 | 20 | 21 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| one judge | 11563 |
| not judged yet | 0 |
