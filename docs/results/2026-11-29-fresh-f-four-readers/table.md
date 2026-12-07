# Levels of the run 2026-11-29-fresh-f-four-readers

Registry: 108676 judged circuits of 72378 messages. Judged in this run: 795 circuits. Before the run, 1081 of the 2592 messages had a label.

| Strategy | Messages | L0 | L1 | L2 | L3 | L4 | L5 | L6 | L7 | L8 | L9 | L10 | waiting | GOAL |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 2592 | 0 | 68 | 2 | 102 | 2 | 5 | 1 | 0 | 1824 | 588 | 0 | 0 | 93.1% |
| rvss | 2592 | 12 | 73 | 2 | 119 | 0 | 5 | 10 | 0 | 1791 | 580 | 0 | 0 | 91.5% |
| rvss-heldout | 2592 | 11 | 119 | 0 | 187 | 0 | 7 | 7 | 0 | 1645 | 553 | 58 | 5 | 87.0% |
| brainvss-r0 | 2592 | 7 | 139 | 9 | 163 | 1 | 5 | 12 | 0 | 1662 | 562 | 32 | 0 | 87.0% |

GOAL is the share of all messages at L8, L9 or L10. A message whose circuit still waits for a judge has no level: it stands in the column "waiting" and is not counted in GOAL.
L0 no valid circuit. L1 to L6 a circuit rejected by a judge, with the judge's grade. L7 is unused, since a strategy returns one circuit. L8 an accepted circuit that is not the label the message had: a judge accepted it in this run and the message had no label, or the registry already held it as accepted. L9 the circuit is equal to the label the message had before the run, so no judge was needed. L10 a judge accepted the circuit in this run and the message had another label before, so the label is replaced.

Circuits are still waiting for a judge, so GOAL is not final. It can only rise:

| Strategy | Waiting | GOAL now | GOAL if every waiting circuit is accepted |
| --- | ---: | ---: | ---: |
| spacy | 0 | 93.1% | 93.1% |
| rvss | 0 | 91.5% | 91.5% |
| rvss-heldout | 5 | 87.0% | 87.2% |
| brainvss-r0 | 0 | 87.0% | 87.0% |

Accepted circuits that leave an attachment open (`attachment=ambiguous`):

| Strategy | Accepted circuits | With `attachment=ambiguous` | Share |
| --- | ---: | ---: | ---: |
| spacy | 2412 | 298 | 12.4% |
| rvss | 2371 | 246 | 10.4% |
| rvss-heldout | 2256 | 197 | 8.7% |
| brainvss-r0 | 2256 | 233 | 10.3% |
