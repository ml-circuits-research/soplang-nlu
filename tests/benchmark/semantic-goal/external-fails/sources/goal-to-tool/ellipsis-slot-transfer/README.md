# One-slot transfer for elliptical questions

This local experiment targets a narrow issue in the selected semantic goals. After a user asks a complete question, a bare follow-up can append the new requested role while leaving the previous role marked `asked`. For example, a location question followed by a time fragment can retain both `location=asked` and `time=asked`. The operator asks only for the new role.

The [role file](roles.sop) maps upstream English WH wires to semantic-goal roles. The implementation checks both actual selected circuits, reconstructs the preceding complete question without dropping its surface arguments or adjuncts, and independently re-reads the proposed standalone question. Every retained role must agree with the previous semantic graph after references are resolved by value. A role already specified by the user blocks transfer. Negated, unsupported, coordinated, or changed requests abstain. User-authored topics remain available if the prior execution stopped. If the prior question left a required participant unfilled, the operator demands a solved prior observation whose accepted operation, exact source citation, current source ID, and original question agree. No independent pronoun solver is introduced.

The [Node-only host](host.mjs) temporarily intercepts one supplied-passage entry point in a clean checkout. It attempts the transfer only when the direct plan is absent or its actual execution ends with a `not-found` receipt. It sends one alternate through the existing passage verifier. Successful direct replies are retained before this alternative can run. Both evaluation arms process full conversations in separate live sessions with their own tool results. The measured source is fixed at nlu-demo `2f8c6ef`. No source in another skill or the demo checkout was changed.

## Everyday development controls

The independent development set uses twelve original everyday passages and 25 turns. The direct host answered one of six answerable follow-ups exactly. The transfer gave five exact, independently source-verified answers. It added four exact answers, with no new misleading verified spans. One success followed a previous turn that obtained no answer. One used a prior user-stated agent and object even though a location receipt existed. Two bound a previously unfilled actor or object from an accepted receipt. The controls covered an explicit existing date, a repeat of the requested role, negation, coordinated actions, an unverified actor and a topic change. Exact answers in this fixture allow an optional leading location or time preposition.

## Reproduce

```sh
node --test skills/ellipsis-slot-transfer/transfer.test.mjs
node skills/ellipsis-slot-transfer/run.mjs /path/to/nlu-demo-at-2f8c6ef authored baseline 3
node skills/ellipsis-slot-transfer/run.mjs /path/to/nlu-demo-at-2f8c6ef authored transfer 3
node skills/ellipsis-slot-transfer/run.mjs /path/to/nlu-demo-at-2f8c6ef /path/to/coqa-dev-v1.0.json baseline 3
node skills/ellipsis-slot-transfer/run.mjs /path/to/nlu-demo-at-2f8c6ef /path/to/coqa-dev-v1.0.json transfer 3
```

## Frozen CoQA round 3 comparison

The fixed Node comparison used nlu-demo `2f8c6efccf33923d4a6c002fa5d93f354a26c544` and the 265 turns in 16 previously diagnosed conversations. CoQA development SHA-256 is `dfa367a9733ce53222918d0231d9b3bedc2b8ee831a2845f62dfc70701f2540a`. The ordered sample ID digest is `f4aade5fbb223603ee4d717ad8c72cd836d20bc7e8f4d90b2e6d1c713e0ad026`. The operator was frozen at `431a324` before the two arms ran. [CoQA dataset](https://stanfordnlp.github.io/coqa/)

| Cohort | Verified, both arms | Baseline EM / F1 | Transfer EM / F1 |
| --- | ---: | ---: | ---: |
| 265 turns | 64 | 16.04 / 19.41 | 16.04 / 19.41 |
| 249 follow-ups | 57 | 14.76 / 18.21 | 14.76 / 18.21 |

Both arms completed every turn with zero failures and byte-identical visible replies. The local fallback was consulted on 201 turns. Nine had a bare WH spelling the operator covers, and all nine reached the fallback, but no candidate passed the necessary prior/current frame checks. Therefore the populated context helps on the controlled examples and supplies no measured CoQA gain. No disjoint round was run.

The nearest predecessors of those nine fragments were wider than the development frames. They included a question that was itself elliptical, multi-clause or purpose-qualified questions, a progressive verb, phrasal predicates, and actor or object questions that needed an answer binding. Seven preceding visible replies had no citation. The two with citations still failed the exact frame or receipt checks. This coverage limit occurs before standalone re-reading or passage answer extraction. The operator remains a local experiment.
