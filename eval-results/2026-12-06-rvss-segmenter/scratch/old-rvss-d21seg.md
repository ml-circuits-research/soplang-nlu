## NLU part: accepted messages of 1,600 (default single reading)

| Source | rvss-d21seg |
| --- | ---: |
| all | 1419 of 1600 (88.7%) [90 not judged, 0 not read] |
| banking77 | 134 of 150 (89.3%) [7 not judged, 0 not read] |
| magicbrush | 143 of 144 (99.3%) |
| massive | 352 of 391 (90.0%) [11 not judged, 0 not read] |
| mtop | 192 of 215 (89.3%) [10 not judged, 0 not read] |
| nvbench | 58 of 111 (52.3%) [45 not judged, 0 not read] |
| presto | 273 of 302 (90.4%) [11 not judged, 0 not read] |
| smcalflow | 230 of 244 (94.3%) [4 not judged, 0 not read] |
| taskmaster-1 | 37 of 43 (86.0%) [2 not judged, 0 not read] |

## REAL part per piece: accepted piece occurrences of 5250

| Source or length | rvss-d21seg |
| --- | ---: |
| all pieces | 3398 of 5250 (64.7%) [1082 not judged, 0 not read] |
| normal text (prose-filter.mjs) | 3309 of 4991 (66.3%) [942 not judged, 0 not read] |
| non-prose | 89 of 259 (34.4%) [140 not judged, 0 not read] |
| arc | 467 of 569 (82.1%) [55 not judged, 0 not read] |
| fixtures | 5 of 6 (83.3%) |
| gsm8k | 512 of 674 (76.0%) [92 not judged, 0 not read] |
| ifeval | 401 of 589 (68.1%) [91 not judged, 0 not read] |
| ifeval-transfer | 654 of 1044 (62.6%) [190 not judged, 0 not read] |
| mtbench | 243 of 370 (65.7%) [72 not judged, 0 not read] |
| oasst2 | 234 of 329 (71.1%) [53 not judged, 0 not read] |
| wildchat | 882 of 1669 (52.8%) [529 not judged, 0 not read] |
| 1-5 words | 739 of 864 (85.5%) [31 not judged, 0 not read] |
| 6-10 words | 1210 of 1587 (76.2%) [168 not judged, 0 not read] |
| 11-20 words | 1233 of 2001 (61.6%) [441 not judged, 0 not read] |
| 21-40 words | 212 of 705 (30.1%) [378 not judged, 0 not read] |
| 41+ words | 4 of 93 (4.3%) [64 not judged, 0 not read] |

## REAL part per turn (derived from the pieces)

| Measure | rvss-d21seg |
| --- | ---: |
| Turns not capped in which every piece is accepted | 607 of 1533 (39.6%) [602 open] |
| v2: whole turn read as one text, accepted (1,600 turns) | - |
| Mean over turns of the share of accepted pieces | 64.6% |
| Distinct texts with no valid reading (NLU messages, REAL piece occurrences) | 15 (2, 31) |

## Verdict provenance (distinct text and circuit core pairs)

| Origin | Pairs |
| --- | ---: |
| earlier official run | 383 |
| frozen label | 932 |
| v2 | 344 |
| v3 | 3565 |
| public prompts | 94 |
| not judged yet | 1019 |
