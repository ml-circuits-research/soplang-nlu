| Reader | Area | Messages | Accepted (GOAL) | Rejected | Invalid | Waiting |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| rvss-heldout | all | 2592 | 87% (2256) | 320 | 11 | 5 |
| rvss-heldout | webmeet | 1892 | 86.6% (1639) | 238 | 10 | 5 |
| rvss-heldout | general | 700 | 88.1% (617) | 82 | 1 | 0 |
| r0b-a-indep | all | 2592 | 76% (1971) | 390 | 228 | 3 |
| r0b-a-indep | webmeet | 1892 | 77.1% (1458) | 267 | 165 | 2 |
| r0b-a-indep | general | 700 | 73.3% (513) | 123 | 63 | 1 |
| r0b-a-joint | all | 2592 | 80.2% (2078) | 497 | 12 | 5 |
| r0b-a-joint | webmeet | 1892 | 81.1% (1534) | 342 | 11 | 5 |
| r0b-a-joint | general | 700 | 77.7% (544) | 155 | 1 | 0 |
| r0b-a-joint-fallback | all | 2592 | 80.2% (2079) | 497 | 11 | 5 |
| r0b-a-joint-fallback | webmeet | 1892 | 81.1% (1535) | 342 | 10 | 5 |
| r0b-a-joint-fallback | general | 700 | 77.7% (544) | 155 | 1 | 0 |

rvss-heldout -> r0b-a-indep:

| Change | all | webmeet | general |
| --- | ---: | ---: | ---: |
| accepted -> invalid | 141 | 98 | 43 |
| accepted -> rejected | 150 | 87 | 63 |
| rejected -> accepted | 6 | 4 | 2 |
| rejected -> invalid | 73 | 54 | 19 |
| rejected -> waiting | 1 | 0 | 1 |
| waiting -> invalid | 3 | 3 | 0 |

r0b-a-indep -> r0b-a-joint:

| Change | all | webmeet | general |
| --- | ---: | ---: | ---: |
| invalid -> accepted | 107 | 76 | 31 |
| invalid -> rejected | 106 | 75 | 31 |
| invalid -> waiting | 3 | 3 | 0 |
| waiting -> rejected | 1 | 0 | 1 |

r0b-a-joint -> r0b-a-joint-fallback:

| Change | all | webmeet | general |
| --- | ---: | ---: | ---: |
| invalid -> accepted | 1 | 1 | 0 |

r0b-a-joint-fallback -> rvss-heldout:

| Change | all | webmeet | general |
| --- | ---: | ---: | ---: |
| accepted -> rejected | 6 | 4 | 2 |
| rejected -> accepted | 183 | 108 | 75 |
