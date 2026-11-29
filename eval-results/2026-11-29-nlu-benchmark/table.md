# Levels of the run 2026-11-29-nlu-benchmark

Registry: 181303 judged circuits of 133036 messages. Judged in this run: 18746 circuits. Before the run, 15983 of the 16000 messages had a label.

| Strategy | Messages | L0 | L1 | L2 | L3 | L4 | L5 | L6 | L7 | L8 | L9 | L10 | waiting | GOAL |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| rvss | 16000 | 98 | 2077 | 42 | 2099 | 5 | 205 | 22 | 0 | 0 | 6212 | 5227 | 13 | 71.5% |
| spacy | 16000 | 2 | 866 | 60 | 1149 | 7 | 52 | 49 | 0 | 16 | 7579 | 6210 | 10 | 86.3% |
| brainvss-r0b | 16000 | 98 | 2598 | 33 | 2869 | 6 | 206 | 23 | 0 | 0 | 5470 | 4673 | 24 | 63.4% |

GOAL is the share of all messages at L8, L9 or L10. A message whose circuit still waits for a judge has no level: it stands in the column "waiting" and is not counted in GOAL.
L0 no valid circuit. L1 to L6 a circuit rejected by a judge, with the judge's grade. L7 is unused, since a strategy returns one circuit. L8 an accepted circuit that is not the label the message had: a judge accepted it in this run and the message had no label, or the registry already held it as accepted. L9 the circuit is equal to the label the message had before the run, so no judge was needed. L10 a judge accepted the circuit in this run and the message had another label before, so the label is replaced.

Circuits are still waiting for a judge, so GOAL is not final. It can only rise:

| Strategy | Waiting | GOAL now | GOAL if every waiting circuit is accepted |
| --- | ---: | ---: | ---: |
| rvss | 13 | 71.5% | 71.6% |
| spacy | 10 | 86.3% | 86.3% |
| brainvss-r0b | 24 | 63.4% | 63.5% |

Accepted circuits that leave an attachment open (`attachment=ambiguous`):

| Strategy | Accepted circuits | With `attachment=ambiguous` | Share |
| --- | ---: | ---: | ---: |
| rvss | 11439 | 1630 | 14.2% |
| spacy | 13805 | 1926 | 14.0% |
| brainvss-r0b | 10143 | 1477 | 14.6% |
