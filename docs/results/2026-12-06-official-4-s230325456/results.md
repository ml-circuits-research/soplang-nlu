## NLU part: accepted messages of 4800 (default single reading)

| Source | spacy | rvss | brainvss | combvss |
| --- | ---: | ---: | ---: | ---: |
| all | 4430 of 4800 (92.3%) | 4578 of 4800 (95.4%) | 4604 of 4800 (95.9%) | 4642 of 4800 (96.7%) |
| banking77 | 421 of 459 (91.7%) | 429 of 459 (93.5%) | 436 of 459 (95.0%) | 436 of 459 (95.0%) |
| magicbrush | 438 of 458 (95.6%) | 453 of 458 (98.9%) | 451 of 458 (98.5%) | 453 of 458 (98.9%) |
| massive | 1129 of 1217 (92.8%) | 1164 of 1217 (95.6%) | 1158 of 1217 (95.2%) | 1169 of 1217 (96.1%) |
| mtop | 535 of 570 (93.9%) | 549 of 570 (96.3%) | 537 of 570 (94.2%) | 552 of 570 (96.8%) |
| nvbench | 233 of 303 (76.9%) | 245 of 303 (80.9%) | 276 of 303 (91.1%) | 284 of 303 (93.7%) |
| presto | 825 of 889 (92.8%) | 861 of 889 (96.9%) | 874 of 889 (98.3%) | 871 of 889 (98.0%) |
| smcalflow | 702 of 742 (94.6%) | 725 of 742 (97.7%) | 719 of 742 (96.9%) | 725 of 742 (97.7%) |
| taskmaster-1 | 147 of 162 (90.7%) | 152 of 162 (93.8%) | 153 of 162 (94.4%) | 152 of 162 (93.8%) |

## REAL part per piece: accepted piece occurrences of 1577

| Source or length | spacy | rvss | brainvss | combvss |
| --- | ---: | ---: | ---: | ---: |
| all pieces | 1375 of 1577 (87.2%) | 1290 of 1577 (81.8%) | 1339 of 1577 (84.9%) | 1385 of 1577 (87.8%) |
| normal text (prose-filter.mjs) | 1324 of 1509 (87.7%) | 1251 of 1509 (82.9%) | 1286 of 1509 (85.2%) | 1334 of 1509 (88.4%) |
| non-prose | 51 of 68 (75.0%) | 39 of 68 (57.4%) | 53 of 68 (77.9%) | 51 of 68 (75.0%) |
| arc | 119 of 130 (91.5%) | 117 of 130 (90.0%) | 118 of 130 (90.8%) | 121 of 130 (93.1%) |
| fixtures | 1 of 1 (100.0%) | 1 of 1 (100.0%) | 1 of 1 (100.0%) | 1 of 1 (100.0%) |
| gsm8k | 240 of 245 (98.0%) | 218 of 245 (89.0%) | 227 of 245 (92.7%) | 231 of 245 (94.3%) |
| ifeval | 146 of 172 (84.9%) | 138 of 172 (80.2%) | 142 of 172 (82.6%) | 146 of 172 (84.9%) |
| ifeval-transfer | 282 of 322 (87.6%) | 273 of 322 (84.8%) | 275 of 322 (85.4%) | 287 of 322 (89.1%) |
| mtbench | 111 of 123 (90.2%) | 101 of 123 (82.1%) | 107 of 123 (87.0%) | 108 of 123 (87.8%) |
| oasst2 | 86 of 95 (90.5%) | 82 of 95 (86.3%) | 82 of 95 (86.3%) | 87 of 95 (91.6%) |
| wildchat | 390 of 489 (79.8%) | 360 of 489 (73.6%) | 387 of 489 (79.1%) | 404 of 489 (82.6%) |
| 1-5 words | 226 of 252 (89.7%) | 236 of 252 (93.7%) | 237 of 252 (94.0%) | 238 of 252 (94.4%) |
| 6-10 words | 424 of 469 (90.4%) | 414 of 469 (88.3%) | 425 of 469 (90.6%) | 434 of 469 (92.5%) |
| 11-20 words | 570 of 645 (88.4%) | 524 of 645 (81.2%) | 543 of 645 (84.2%) | 555 of 645 (86.0%) |
| 21-40 words | 145 of 187 (77.5%) | 110 of 187 (58.8%) | 124 of 187 (66.3%) | 145 of 187 (77.5%) |
| 41+ words | 10 of 24 (41.7%) | 6 of 24 (25.0%) | 10 of 24 (41.7%) | 13 of 24 (54.2%) |

## REAL part per turn (derived from the pieces)

| Measure | spacy | rvss | brainvss | combvss |
| --- | ---: | ---: | ---: | ---: |
| Turns not capped in which every piece is accepted | 339 of 462 (73.4%) | 291 of 462 (63.0%) | 314 of 462 (68.0%) | 339 of 462 (73.4%) |
| Mean over turns of the share of accepted pieces | 87.6% | 81.3% | 84.6% | 87.7% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 2 (1, 1) | 11 (5, 10) | 2 (0, 7) | 1 (0, 1) |

## brainvss: rejected piece occurrences by the judge's grade and by length

| Grade | 1-5 | 6-10 | 11-20 | 21-40 | 41+ | all |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| L1 | 2 | 8 | 17 | 8 | 1 | 36 |
| L2 | 0 | 0 | 3 | 0 | 0 | 3 |
| L3 | 12 | 28 | 65 | 48 | 11 | 164 |
| L4 | 0 | 0 | 3 | 1 | 0 | 4 |
| L5 | 1 | 8 | 8 | 4 | 0 | 21 |
| L6 | 0 | 0 | 0 | 2 | 1 | 3 |
| no valid reading | 0 | 0 | 6 | 0 | 1 | 7 |

Piece occurrences that brainvss fails and spacy gets accepted: 163; the reverse: 127.

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| one judge | 10341 |
| not judged yet | 0 |
