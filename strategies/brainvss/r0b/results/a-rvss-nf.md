| Keys | Area | Messages | Valid | Exact |
| --- | --- | ---: | ---: | ---: |
| grouping reader | all | 2592 | 99.58% | 68.52% |
| grouping reader | webmeet | 1892 | 99.47% | 67.12% |
| grouping reader | general | 700 | 99.86% | 72.29% |
| independent | all | 2592 | 91.20% | 58.10% |
| independent | webmeet | 1892 | 91.28% | 57.82% |
| independent | general | 700 | 91.00% | 58.86% |
| joint | all | 2592 | 99.54% | 60.80% |
| joint | webmeet | 1892 | 99.42% | 60.47% |
| joint | general | 700 | 99.86% | 61.71% |
| joint, invalid -> grouping reader | all | 2592 | 99.58% | 60.84% |
| joint, invalid -> grouping reader | webmeet | 1892 | 99.47% | 60.52% |
| joint, invalid -> grouping reader | general | 700 | 99.86% | 61.71% |

| Independent -> joint | all | webmeet | general |
| --- | ---: | ---: | ---: |
| exact -> exact | 1506 | 1094 | 412 |
| invalid -> exact | 70 | 50 | 20 |
| invalid -> invalid | 12 | 11 | 1 |
| invalid -> valid, not exact | 146 | 104 | 42 |
| valid, not exact -> valid, not exact | 858 | 633 | 225 |

Findings of the invalid circuits (messages with the finding): independent {"missing-key":163,"clause-without-verb":36,"expected-quoted-words":9,"fragment-with-verb":21,"repeated-key":14,"wrong-wire-type":2,"missing-wire":1,"uncovered-words":2,"coordination-needs-two-conjuncts":1,"unknown-key":1}; joint {}
