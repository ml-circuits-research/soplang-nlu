| Keys | Area | Messages | Valid | Exact |
| --- | --- | ---: | ---: | ---: |
| grouping reader | all | 2592 | 100.00% | 100.00% |
| grouping reader | webmeet | 1892 | 100.00% | 100.00% |
| grouping reader | general | 700 | 100.00% | 100.00% |
| independent | all | 2592 | 91.05% | 77.58% |
| independent | webmeet | 1892 | 91.07% | 78.96% |
| independent | general | 700 | 91.00% | 73.86% |
| joint | all | 2592 | 99.65% | 83.22% |
| joint | webmeet | 1892 | 99.63% | 84.83% |
| joint | general | 700 | 99.71% | 78.86% |
| joint, invalid -> grouping reader | all | 2592 | 100.00% | 83.56% |
| joint, invalid -> grouping reader | webmeet | 1892 | 100.00% | 85.20% |
| joint, invalid -> grouping reader | general | 700 | 100.00% | 79.14% |

| Independent -> joint | all | webmeet | general |
| --- | ---: | ---: | ---: |
| exact -> exact | 2011 | 1494 | 517 |
| invalid -> exact | 146 | 111 | 35 |
| invalid -> invalid | 9 | 7 | 2 |
| invalid -> valid, not exact | 77 | 51 | 26 |
| valid, not exact -> valid, not exact | 349 | 229 | 120 |

Findings of the invalid circuits (messages with the finding): independent {"missing-key":178,"clause-without-verb":28,"repeated-key":11,"expected-quoted-words":4,"fragment-with-verb":20,"ellipsis-of-a-clause-without-verb":1,"missing-wire":1,"uncovered-words":1,"wrong-wire-type":2}; joint {}
