| decision | n | rVSS control-s1 | rVSS heldout-e8 | rVSS a19b | E1 e1-s1 | E1 e1-s2 | E1 e1b-s1 | E1 e1-nogate-s1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| all | all | 66844 | 0.9771 | 0.9800 | 0.9869 | 0.9479 | 0.9457 | 0.9571 | 0.8194 |
| place | all | 27232 | 0.9878 | 0.9901 | 0.9927 | 0.9665 | 0.9639 | 0.9739 | 0.7334 |
| close | all | 18822 | 0.9723 | 0.9752 | 0.9838 | 0.9376 | 0.9380 | 0.9473 | 0.8374 |
| close | 1 | 3108 | 0.9871 | 0.9900 | 0.9920 | 0.9672 | 0.9640 | 0.9768 | 0.9392 |
| close | 2-3 | 4222 | 0.9522 | 0.9555 | 0.9709 | 0.9083 | 0.9109 | 0.9216 | 0.6852 |
| close | 4-7 | 2370 | 0.9582 | 0.9603 | 0.9734 | 0.9097 | 0.9072 | 0.9228 | 0.6447 |
| close | 8+ | 710 | 0.9324 | 0.9352 | 0.9732 | 0.8803 | 0.8887 | 0.8845 | 0.5859 |
| close | after the last word, or no wire open | 8412 | 0.9842 | 0.9873 | 0.9912 | 0.9541 | 0.9548 | 0.9616 | 0.9517 |
| open | all | 18164 | 0.9683 | 0.9713 | 0.9823 | 0.9387 | 0.9349 | 0.9503 | 0.9219 |
| open | 0 | 1172 | 0.9821 | 0.9872 | 0.9940 | 0.9539 | 0.9556 | 0.9633 | 0.9514 |
| open | 1 | 7103 | 0.9790 | 0.9793 | 0.9863 | 0.9578 | 0.9578 | 0.9665 | 0.9343 |
| open | 2-3 | 3598 | 0.9589 | 0.9647 | 0.9800 | 0.9086 | 0.8999 | 0.9280 | 0.8555 |
| open | 4-7 | 1234 | 0.9011 | 0.9084 | 0.9425 | 0.8363 | 0.8233 | 0.8720 | 0.8582 |
| open | 8+ | 566 | 0.8763 | 0.8887 | 0.9523 | 0.8057 | 0.7650 | 0.8375 | 0.8516 |
| claim | all | 1932 | 0.9902 | 0.9943 | 0.9964 | 0.9783 | 0.9777 | 0.9845 | 0.9731 |
| coord | all | 562 | 0.9235 | 0.9235 | 0.9626 | 0.8114 | 0.7883 | 0.8149 | 0.7349 |
| reopen | all | 77 | 0.6364 | 0.7273 | 0.8182 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| point | all | 55 | 0.8364 | 0.8727 | 0.8727 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |

e1-s1 records (fresh f, teacher forcing):
  CHILD | all: 0.9918 of 18822
  CHILD, gold aside: 0.9556 of 1958
  CLAIM | all: 0.9745 of 2550
  CLAIM, gold aside: 0.9628 of 618
  CLAIM, gold claimed: 0.9783 of 1932
  CLOSE | all: 0.9650 of 34636
  CLOSE, gold close: 0.9485 of 10410
  CLOSE, gold stay: 0.9721 of 24226
  CONJ | all: 1.0000 of 723
  FORM | all: 0.9312 of 9328
  GATHER | all: 0.9849 of 796
  OPEN | all: 0.9855 of 48539
  OPEN, gold none: 0.9955 of 29813
  OPEN, gold opens: 0.9696 of 18726
  PLACE | all: 0.9743 of 27232
  messages with every move right: {'right': 1131, 'n': 2581, 'acc': 0.4382}
  mean per-wire cos: 0.5514
  dev split: all moves {'right': 67250, 'n': 71035, 'acc': 0.9467}

e1-s2 records (fresh f, teacher forcing):
  CHILD | all: 0.9926 of 18822
  CHILD, gold aside: 0.9663 of 1958
  CLAIM | all: 0.9718 of 2550
  CLAIM, gold aside: 0.9531 of 618
  CLAIM, gold claimed: 0.9777 of 1932
  CLOSE | all: 0.9631 of 34636
  CLOSE, gold close: 0.9476 of 10410
  CLOSE, gold stay: 0.9698 of 24226
  CONJ | all: 1.0000 of 723
  FORM | all: 0.9318 of 9328
  GATHER | all: 0.9812 of 796
  OPEN | all: 0.9842 of 48539
  OPEN, gold none: 0.9950 of 29813
  OPEN, gold opens: 0.9670 of 18726
  PLACE | all: 0.9725 of 27232
  messages with every move right: {'right': 1103, 'n': 2581, 'acc': 0.4274}
  mean per-wire cos: 0.5839
  dev split: all moves {'right': 67270, 'n': 71035, 'acc': 0.947}

e1b-s1 records (fresh f, teacher forcing):
  CHILD | all: 0.9942 of 18822
  CHILD, gold aside: 0.9765 of 1958
  CLAIM | all: 0.9788 of 2550
  CLAIM, gold aside: 0.9612 of 618
  CLAIM, gold claimed: 0.9845 of 1932
  CLOSE | all: 0.9720 of 34636
  CLOSE, gold close: 0.9584 of 10410
  CLOSE, gold stay: 0.9778 of 24226
  CONJ | all: 1.0000 of 723
  FORM | all: 0.9401 of 9328
  GATHER | all: 0.9849 of 796
  OPEN | all: 0.9880 of 48539
  OPEN, gold none: 0.9964 of 29813
  OPEN, gold opens: 0.9747 of 18726
  PLACE | all: 0.9795 of 27232
  messages with every move right: {'right': 1255, 'n': 2581, 'acc': 0.4862}
  mean per-wire cos: 0.7697
  dev split: all moves {'right': 67864, 'n': 71035, 'acc': 0.9554}

e1-nogate-s1 records (fresh f, teacher forcing):
  CHILD | all: 0.9913 of 18822
  CHILD, gold aside: 0.9464 of 1958
  CLAIM | all: 0.9710 of 2550
  CLAIM, gold aside: 0.9644 of 618
  CLAIM, gold claimed: 0.9731 of 1932
  CLOSE | all: 0.8800 of 34636
  CLOSE, gold close: 0.7652 of 10410
  CLOSE, gold stay: 0.9293 of 24226
  CONJ | all: 1.0000 of 723
  FORM | all: 0.9279 of 9328
  GATHER | all: 0.9824 of 796
  OPEN | all: 0.8033 of 48539
  OPEN, gold none: 0.6895 of 29813
  OPEN, gold opens: 0.9845 of 18726
  PLACE | all: 0.9709 of 27232
  messages with every move right: {'right': 162, 'n': 2581, 'acc': 0.0628}
  mean per-wire cos: 0.5723
  dev split: all moves {'right': 58001, 'n': 71035, 'acc': 0.8165}
