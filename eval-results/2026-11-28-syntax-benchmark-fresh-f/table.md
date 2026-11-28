# Levels of the run 2026-11-28-syntax-benchmark-fresh-f

Registry: 32374 judged circuits of 17776 messages. Judged in this run: 2723 circuits. Before the run, 1081 of the 2592 messages had a label.

| Strategy | Messages | L0 | L1 | L2 | L3 | L4 | L5 | L6 | L7 | L8 | L9 | L10 | waiting | GOAL |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spacy | 2592 | 0 | 68 | 2 | 102 | 2 | 5 | 1 | 0 | 1393 | 588 | 431 | 0 | 93.1% |
| rvss | 2592 | 12 | 73 | 2 | 119 | 0 | 5 | 10 | 0 | 1340 | 580 | 451 | 0 | 91.5% |

GOAL is the share of all messages at L8, L9 or L10. A message whose circuit still waits for a judge has no level: it stands in the column "waiting" and is not counted in GOAL.
L0 no valid circuit. L1 to L6 a circuit rejected by a judge, with the judge's grade. L7 is unused, since a strategy returns one circuit. L8 an accepted circuit that is not the label the message had: a judge accepted it in this run and the message had no label, or the registry already held it as accepted. L9 the circuit is equal to the label the message had before the run, so no judge was needed. L10 a judge accepted the circuit in this run and the message had another label before, so the label is replaced.

Accepted circuits that leave an attachment open (`attachment=ambiguous`):

| Strategy | Accepted circuits | With `attachment=ambiguous` | Share |
| --- | ---: | ---: | ---: |
| spacy | 2412 | 298 | 12.4% |
| rvss | 2371 | 246 | 10.4% |
