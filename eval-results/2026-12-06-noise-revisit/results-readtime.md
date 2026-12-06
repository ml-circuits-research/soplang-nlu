## NLU part: accepted messages of 1600 (default single reading)

| Source | brainvss-c22-ens-paren-line | brainvss-c22-ens-pl-branch | brainvss-c22-ens-pl-colon | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| all | 1552 of 1600 (97.0%) | 1553 of 1600 (97.1%) | 1552 of 1600 (97.0%) | 1474 of 1600 (92.1%) |
| banking77 | 147 of 150 (98.0%) | 149 of 150 (99.3%) | 147 of 150 (98.0%) | 141 of 150 (94.0%) |
| magicbrush | 142 of 144 (98.6%) | 142 of 144 (98.6%) | 142 of 144 (98.6%) | 135 of 144 (93.8%) |
| massive | 372 of 391 (95.1%) | 372 of 391 (95.1%) | 372 of 391 (95.1%) | 363 of 391 (92.8%) |
| mtop | 210 of 215 (97.7%) | 210 of 215 (97.7%) | 210 of 215 (97.7%) | 203 of 215 (94.4%) |
| nvbench | 105 of 111 (94.6%) | 105 of 111 (94.6%) | 105 of 111 (94.6%) | 86 of 111 (77.5%) |
| presto | 294 of 302 (97.4%) | 293 of 302 (97.0%) | 294 of 302 (97.4%) | 278 of 302 (92.1%) |
| smcalflow | 241 of 244 (98.8%) | 241 of 244 (98.8%) | 241 of 244 (98.8%) | 229 of 244 (93.9%) |
| taskmaster-1 | 41 of 43 (95.3%) | 41 of 43 (95.3%) | 41 of 43 (95.3%) | 39 of 43 (90.7%) |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | brainvss-c22-ens-paren-line | brainvss-c22-ens-pl-branch | brainvss-c22-ens-pl-colon | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| all pieces | 4546 of 5250 (86.6%) | 4548 of 5250 (86.6%) | 4546 of 5250 (86.6%) | 4498 of 5250 (85.7%) |
| normal text (prose-filter.mjs) | 4362 of 4991 (87.4%) | 4363 of 4991 (87.4%) | 4361 of 4991 (87.4%) | 4338 of 4991 (86.9%) |
| non-prose | 184 of 259 (71.0%) | 185 of 259 (71.4%) | 185 of 259 (71.4%) | 160 of 259 (61.8%) |
| arc | 525 of 569 (92.3%) | 524 of 569 (92.1%) | 524 of 569 (92.1%) | 534 of 569 (93.8%) |
| fixtures | 6 of 6 (100.0%) | 6 of 6 (100.0%) | 6 of 6 (100.0%) | 6 of 6 (100.0%) |
| gsm8k | 620 of 674 (92.0%) | 623 of 674 (92.4%) | 619 of 674 (91.8%) | 650 of 674 (96.4%) |
| ifeval | 536 of 589 (91.0%) | 536 of 589 (91.0%) | 537 of 589 (91.2%) | 508 of 589 (86.2%) |
| ifeval-transfer | 933 of 1044 (89.4%) | 932 of 1044 (89.3%) | 933 of 1044 (89.4%) | 900 of 1044 (86.2%) |
| mtbench | 324 of 370 (87.6%) | 325 of 370 (87.8%) | 324 of 370 (87.6%) | 325 of 370 (87.8%) |
| oasst2 | 295 of 329 (89.7%) | 298 of 329 (90.6%) | 294 of 329 (89.4%) | 291 of 329 (88.4%) |
| wildchat | 1307 of 1669 (78.3%) | 1304 of 1669 (78.1%) | 1309 of 1669 (78.4%) | 1284 of 1669 (76.9%) |
| 1-5 words | 829 of 864 (95.9%) | 830 of 864 (96.1%) | 828 of 864 (95.8%) | 792 of 864 (91.7%) |
| 6-10 words | 1461 of 1587 (92.1%) | 1460 of 1587 (92.0%) | 1464 of 1587 (92.2%) | 1419 of 1587 (89.4%) |
| 11-20 words | 1735 of 2001 (86.7%) | 1736 of 2001 (86.8%) | 1733 of 2001 (86.6%) | 1750 of 2001 (87.5%) |
| 21-40 words | 490 of 705 (69.5%) | 491 of 705 (69.6%) | 490 of 705 (69.5%) | 503 of 705 (71.3%) |
| 41+ words | 31 of 93 (33.3%) | 31 of 93 (33.3%) | 31 of 93 (33.3%) | 34 of 93 (36.6%) |

## REAL part per turn (derived from the pieces)

| Measure | brainvss-c22-ens-paren-line | brainvss-c22-ens-pl-branch | brainvss-c22-ens-pl-colon | spacy-lab |
| --- | ---: | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 1117 of 1533 (72.9%) | 1122 of 1533 (73.2%) | 1117 of 1533 (72.9%) | 1095 of 1533 (71.4%) |
| v2: whole turn read as one text, accepted (1,600 turns) | - | - | - | - |
| Mean over turns of the share of accepted pieces | 87.1% | 87.3% | 87.1% | 85.7% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 1 (0, 1) | 3 (0, 3) | 1 (0, 1) | 3 (0, 3) |

## brainvss-c22-ens-paren-line: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 7 | 21 | 37 | 33 | 8 | 106 |
| L2 | 1 | 1 | 5 | 1 | 2 | 10 |
| L3 | 24 | 78 | 181 | 138 | 46 | 467 |
| L4 | 2 | 1 | 1 | 3 | 0 | 7 |
| L5 | 1 | 24 | 39 | 37 | 5 | 106 |
| L6 | 0 | 1 | 3 | 3 | 0 | 7 |
| no valid reading | 0 | 0 | 0 | 0 | 1 | 1 |

## brainvss-c22-ens-pl-branch: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 6 | 22 | 38 | 32 | 27 | 125 |
| L2 | 1 | 1 | 5 | 1 | 2 | 10 |
| L3 | 24 | 78 | 178 | 137 | 25 | 442 |
| L4 | 2 | 1 | 2 | 3 | 0 | 8 |
| L5 | 1 | 24 | 39 | 38 | 5 | 107 |
| L6 | 0 | 1 | 3 | 3 | 0 | 7 |
| no valid reading | 0 | 0 | 0 | 0 | 3 | 3 |

## brainvss-c22-ens-pl-colon: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 7 | 21 | 38 | 33 | 8 | 107 |
| L2 | 2 | 2 | 5 | 1 | 2 | 12 |
| L3 | 24 | 74 | 183 | 138 | 46 | 465 |
| L4 | 2 | 1 | 1 | 3 | 0 | 7 |
| L5 | 1 | 24 | 38 | 37 | 5 | 105 |
| L6 | 0 | 1 | 3 | 3 | 0 | 7 |
| no valid reading | 0 | 0 | 0 | 0 | 1 | 1 |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| one judge | 9446 |
| not judged yet | 0 |
