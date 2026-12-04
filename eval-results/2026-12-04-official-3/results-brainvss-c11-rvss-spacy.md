## NLU part: accepted messages of 1,600 (default single reading)

| Source | brainvss-c11 | rvss | spacy |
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

| Source or length | brainvss-c11 | rvss | spacy |
| --- | ---: | ---: | ---: |
| all pieces | 3126 of 5250 (59.5%) | 2795 of 5250 (53.2%) | 4027 of 5250 (76.7%) |
| arc | 140 of 569 (24.6%) | 96 of 569 (16.9%) | 260 of 569 (45.7%) |
| fixtures | 3 of 6 (50.0%) | 4 of 6 (66.7%) | 5 of 6 (83.3%) |
| gsm8k | 509 of 674 (75.5%) | 465 of 674 (69.0%) | 634 of 674 (94.1%) |
| ifeval | 417 of 589 (70.8%) | 380 of 589 (64.5%) | 481 of 589 (81.7%) |
| ifeval-transfer | 721 of 1044 (69.1%) | 630 of 1044 (60.3%) | 855 of 1044 (81.9%) |
| mtbench | 235 of 370 (63.5%) | 203 of 370 (54.9%) | 305 of 370 (82.4%) |
| oasst2 | 228 of 329 (69.3%) | 229 of 329 (69.6%) | 272 of 329 (82.7%) |
| wildchat | 873 of 1669 (52.3%) | 788 of 1669 (47.2%) | 1215 of 1669 (72.8%) |
| 1-5 words | 561 of 864 (64.9%) | 506 of 864 (58.6%) | 606 of 864 (70.1%) |
| 6-10 words | 1083 of 1587 (68.2%) | 973 of 1587 (61.3%) | 1258 of 1587 (79.3%) |
| 11-20 words | 1246 of 2001 (62.3%) | 1105 of 2001 (55.2%) | 1656 of 2001 (82.8%) |
| 21-40 words | 227 of 705 (32.2%) | 208 of 705 (29.5%) | 474 of 705 (67.2%) |
| 41+ words | 9 of 93 (9.7%) | 3 of 93 (3.2%) | 33 of 93 (35.5%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c11 | rvss | spacy |
| --- | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 599 of 1533 (39.1%) | 522 of 1533 (34.1%) | 918 of 1533 (59.9%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | 29.8% | 49.3% |
| Mean over turns of the share of accepted pieces | 62.3% | 57.0% | 77.6% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 5 (0, 55) | 35 (3, 50) | 3 (0, 3) |

## brainvss-c11: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 37 | 148 | 216 | 159 | 23 | 583 |
| L2 | 4 | 4 | 7 | 3 | 0 | 18 |
| L3 | 77 | 210 | 413 | 244 | 32 | 976 |
| L4 | 5 | 1 | 5 | 4 | 0 | 15 |
| L5 | 4 | 21 | 48 | 43 | 8 | 124 |
| L6 | 176 | 120 | 47 | 9 | 1 | 353 |
| no valid reading | 0 | 0 | 19 | 16 | 20 | 55 |

Piece occurrences that brainvss-c11 fails and spacy gets accepted: 1231; the reverse: 330.

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| v2 | 1057 |
| frozen label | 1053 |
| v3 | 9245 |
| earlier official run | 919 |
| public prompts | 279 |
| dev set | 5 |
| not judged yet | 0 |
