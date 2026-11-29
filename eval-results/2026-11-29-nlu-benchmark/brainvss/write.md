| Keys | Area | Messages | Valid | Exact |
| --- | --- | ---: | ---: | ---: |
| grouping reader | all | 15983 | 99.39% | 38.87% |
| grouping reader | webmeet | 0 | NaN% | NaN% |
| grouping reader | general | 15983 | 99.39% | 38.87% |
| independent | all | 15983 | 89.26% | 32.69% |
| independent | webmeet | 0 | NaN% | NaN% |
| independent | general | 15983 | 89.26% | 32.69% |
| joint | all | 15983 | 99.32% | 34.22% |
| joint | webmeet | 0 | NaN% | NaN% |
| joint | general | 15983 | 99.32% | 34.22% |
| joint, invalid -> grouping reader | all | 15983 | 99.39% | 34.22% |
| joint, invalid -> grouping reader | webmeet | 0 | NaN% | NaN% |
| joint, invalid -> grouping reader | general | 15983 | 99.39% | 34.22% |

| Independent -> joint | all | webmeet | general |
| --- | ---: | ---: | ---: |
| exact -> exact | 5225 | 0 | 5225 |
| invalid -> exact | 245 | 0 | 245 |
| invalid -> invalid | 108 | 0 | 108 |
| invalid -> valid, not exact | 1363 | 0 | 1363 |
| valid, not exact -> valid, not exact | 9042 | 0 | 9042 |

Findings of the invalid circuits (messages with the finding): independent {"repeated-key":242,"missing-key":974,"clause-without-verb":496,"fragment-with-verb":39,"expected-quoted-words":21,"words-not-in-message":1,"uncovered-words":6,"ellipsis-of-a-clause-without-verb":2,"mixed-conjuncts":2,"unknown-key":1,"missing-wire":4,"wrong-wire-type":2}; joint {"words-not-in-message":1,"uncovered-words":1}
