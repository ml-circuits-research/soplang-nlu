## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss | rvss | spacy |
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

| Source or length | brainvss | rvss | spacy |
| --- | ---: | ---: | ---: |
| all pieces | 2776 of 5250 (52.9%) | 2795 of 5250 (53.2%) | 4027 of 5250 (76.7%) |
| arc | 94 of 569 (16.5%) | 96 of 569 (16.9%) | 260 of 569 (45.7%) |
| fixtures | 4 of 6 (66.7%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 449 of 674 (66.6%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 399 of 589 (67.7%) | 380 of 589 (64.5%) | 481 of 589 (81.7%) |
| ifeval-transfer | 659 of 1044 (63.1%) | 630 of 1044 (60.3%) | 855 of 1044 (81.9%) |
| mtbench | 213 of 370 (57.6%) | 203 of 370 (54.9%) | 305 of 370 (82.4%) |
| oasst2 | 214 of 329 (65.0%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 744 of 1669 (44.6%) | 788 of 1669 (47.2%) | 1215 of 1669 (72.8%) |
| 1-5 words | 518 of 864 (60.0%) | 506 of 864 (58.6%) | 606 of 864 (70.1%) |
| 6-10 words | 1034 of 1587 (65.2%) | 973 of 1587 (61.3%) | 1258 of 1587 (79.3%) |
| 11-20 words | 1054 of 2001 (52.7%) | 1105 of 2001 (55.2%) | 1656 of 2001 (82.8%) |
| 21-40 words | 168 of 705 (23.8%) | 208 of 705 (29.5%) | 474 of 705 (67.2%) |
| 41+ words | 2 of 93 (2.2%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss | rvss | spacy |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 505 of 1533 (32.9%) | 522 of 1533 (34.1%) | 918 of 1533 (59.9%) |
| v2: whole turn read as one text, accepted (1,600 turns) | 30.0% | 29.8% | 49.3% |
| Mean over turns of the share of accepted pieces | 56.6% | 57.0% | 77.6% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 9 (0, 41) | 35 (3, 50) | 3 (0, 3) |

## brainvss: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 48 | 168 | 289 | 216 | 36 | 757 |
| L2 | 11 | 2 | 8 | 1 | 1 | 23 |
| L3 | 105 | 233 | 562 | 284 | 30 | 1214 |
| L4 | 5 | 0 | 6 | 1 | 0 | 12 |
| L5 | 3 | 14 | 34 | 9 | 0 | 60 |
| L6 | 174 | 136 | 48 | 8 | 1 | 367 |
| no valid reading | 0 | 0 | 0 | 18 | 23 | 41 |

Piece occurrences that brainvss fails and spacy gets accepted: 1477; the reverse: 226.

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1101 |
| frozen label | 1056 |
| earlier official run | 924 |
| v3 | 9220 |
| public prompts | 286 |
| dev set | 5 |
| not judged yet | 0 |
