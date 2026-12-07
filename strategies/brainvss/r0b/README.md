# brainVSS r0b: r0 retried with joint key assignment

This page covers r0b, a retry of r0 (`../b1/r0.py`, described in [../README.md](../README.md)) that follows item 2 of
[../ASTRA-REVIEW.md](../ASTRA-REVIEW.md). The groupings and the B1 route book's key scores are frozen. Each wire's keys
are then decoded together: the decoder takes the highest-scoring assignment that is legal for the wire's declared type.
Kind: Reference. Nothing is retrained. Measured on fresh sample f (2,592 messages: 1,892 webmeet, 700 general).

## What it does

| Step | What |
| --- | --- |
| groupings | (a) the held-out rVSS's circuits (`$SOP_NLU_LOCAL_DATA/brainvss/b3/rvss-nf.jsonl`, epoch 8, never trained on fresh f); (b) the labels' own groupings. Both are turned into moves by `moves-of.mjs` (normal form, oracle2 `derive(late)`, checked by replay) |
| scores | B1 route book `full-beacon-raw-s1` (`--beacon-raw`, trained without the fresh-f texts), read once in order (`read_free`: deepest wires first, members left to right), on the CPU. Gives one log-probability vector per star |
| independent | every star takes its best key. This is r0's choice |
| joint | per wire, an exact search over the assignments that are legal for the wire's type (rules below); the best total log-probability wins |
| writing | oracle2 `replay` → circuit; `validateSyntax`; exact = the normal-form core equals the current label's |
| GOAL | levels exactly as `levelOf` in `tests/benchmark/syntax/lib.mjs` computes them, using the registry, the four-readers run's labels-before and this experiment's Codex verdicts. GOAL counts the accepted messages over all 2,592 messages, by area |

Legal assignment of a wire (from `lib/syntax.mjs`, `schemas/syntax/schema.sop` and the way oracle2's replay writes
the circuit):

| Rule | Detail |
| --- | --- |
| allowed keys | a word takes a quoted key of its wire's type. A child wire takes a reference key that allows its type: subject and complement allow nominal or coordination; to allows clause, nominal or coordination; conjunct allows clause, nominal or relation; rel allows a relation, or a coordination whose conjuncts are relations; ellipsis allows a clause, and only inside a fragment |
| single-value keys | head and verb must each be one run of adjacent words, because replay joins adjacent words into one value. Subject, ellipsis and to may each go to at most one star, and the wire's pointer keys count towards that limit |
| required keys | a nominal has a head. A relation has exactly one to. A coordination has two or more conjuncts, all of one type, and the conjuncts gathered by a coord move stay fixed. A clause has a verb unless its form is fragment; a fragment may not have one |
| search | the word part (where the head or verb run sits) and the child part (which stars get subject, ellipsis and to, and which get conjunct) are independent of each other, and each is searched exhaustively. Wires are decoded deepest first |
| check | all 18,379 and 18,481 wires with at most 5 stars were brute-forced: 0 disagreements. Every wire's keys from the grouping reader itself pass the checker (18,669 and 18,753 wires), so the checker agrees with the validator |

## Commands

```sh
B=$SOP_NLU_LOCAL_DATA/brainvss; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python
node strategies/brainvss/r0b/moves-of.mjs gold $B/r0b/gold.moves.jsonl
node strategies/brainvss/r0b/moves-of.mjs circuits $B/b3/rvss-nf.jsonl $B/r0b/rvss-nf.moves.jsonl
for g in gold rvss-nf; do CUDA_VISIBLE_DEVICES="" $PY strategies/brainvss/r0b/decode.py $B/b1/runs/full-beacon-raw-s1 \
  $B/r0b/$g.moves.jsonl $R/stations.jsonl,$R/stations-fresh-f.jsonl $B/r0b/$g --threads 6 --check; done   # about 4 min each
node strategies/brainvss/r0b/write.mjs $B/r0b/rvss-nf.jsonl $B/b3/rvss-nf.jsonl $B/r0b/a-rvss-nf
node strategies/brainvss/r0b/write.mjs $B/r0b/gold.jsonl gold $B/r0b/b-gold
node strategies/brainvss/r0b/goal.mjs export $B/r0b/judging-a r0b-a-joint=$B/r0b/a-rvss-nf.joint.jsonl
for k in 1 2 3 4; do node tests/benchmark/syntax/codex/judge-batch.mjs $B/r0b/judging-a/part-$k.csv --mode full --rows 150 & done; wait
H=$SOP_NLU_RUNS/2026-11-29-fresh-f-four-readers/rvss-heldout.jsonl
node strategies/brainvss/r0b/goal.mjs table $B/r0b/judging-a rvss-heldout=$H r0b-a-indep=$B/r0b/a-rvss-nf.indep.jsonl \
  r0b-a-joint=$B/r0b/a-rvss-nf.joint.jsonl r0b-a-joint-fallback=$B/r0b/a-rvss-nf.joint-fallback.jsonl rvss-heldout=$H
# the same for (b): judging-b with b-gold.joint.jsonl, then table with b-gold-indep / b-gold-joint
```

`results/` holds copies of the measures (`a-*`: rVSS grouping, `b-*`: gold grouping; `*.decode.json`: the search's
counts; `*-goal.*`: the GOAL tables). The large files and the verdicts are in `$SOP_NLU_LOCAL_DATA/brainvss/r0b/`.

## Results

### Validity and exact match (same messages, same scores)

| Grouping | Keys | Valid (all / webmeet / general) | Exact (all / webmeet / general) |
| --- | --- | --- | --- |
| (a) held-out rVSS | rVSS's own keys | 99.58 / 99.47 / 99.86% | 68.52 / 67.12 / 72.29% |
| (a) held-out rVSS | B1, independent | 91.20 / 91.28 / 91.00% | 58.10 / 57.82 / 58.86% |
| (a) held-out rVSS | B1, joint | 99.54 / 99.42 / 99.86% | 60.80 / 60.47 / 61.71% |
| (b) labels | B1, independent | 91.05 / 91.07 / 91.00% | 77.58 / 78.96 / 73.86% |
| (b) labels | B1, joint | 99.65 / 99.63 / 99.71% | 83.22 / 84.83 / 78.86% |

Every message that has a grouping gets a valid joint circuit. The remaining invalid ones have no grouping: in (a), 11
messages with no rVSS circuit and 1 that cannot be derived; in (b), 9 labels that cannot be derived. Independent
B1 here gives 91% valid, against r0's 87.5%; r0 used the `full-rollin-s1` model and a19b's grouping.

Changes from independent to joint (messages):

| Change | (a) all | webmeet | general | (b) all | webmeet | general |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| invalid → exact | 70 | 50 | 20 | 146 | 111 | 35 |
| invalid → valid, not exact | 146 | 104 | 42 | 77 | 51 | 26 |
| invalid → invalid (no grouping) | 12 | 11 | 1 | 9 | 7 | 2 |
| exact → not exact | 0 | 0 | 0 | 0 | 0 | 0 |

Every wrong → exact change came from an invalid circuit. A wire that is legal under the independent choice already
holds its best legal assignment, so the joint search leaves it alone. Only 1 valid circuit changed, in (a); see the
simplifications. The search re-keyed 250 wires in (a) and 256 in (b), 261 stars each:

| Wire type | (a) wires re-keyed | (b) wires re-keyed |
| --- | ---: | ---: |
| nominal | 172 | 192 |
| clause | 76 | 64 |
| coordination | 2 | 0 |

The most common changes were dependent → head (a nominal with no head: 172 and 192), verb ↔ modifier, auxiliary or
discourse (a clause with no verb or with two verb runs), and a child that took a word key, moved to rel or subject.

### Judged acceptability (GOAL)

The judge was Codex (`judge-batch.mjs --mode full --rows 150`, gpt-6.2-sol medium, 4 processes). It judged only the
circuits that the registry, the labels-before and the current labels did not already settle:

- (a): 350 circuits; 345 got a verdict, 66 of them accepted.
- (b): 341 circuits; 338 got a verdict, 93 of them accepted.

The 8 circuits left without a verdict count as "waiting" and are left out of GOAL.

| Reader | GOAL all | webmeet | general | Rejected | Invalid | Waiting |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| held-out rVSS (its own grouping and keys) | **87.0%** | **86.6%** | **88.1%** | 320 | 11 | 5 |
| (a) rVSS grouping, B1 independent | 76.0% | 77.1% | 73.3% | 390 | 228 | 3 |
| (a) rVSS grouping, B1 joint | 80.2% | 81.1% | 77.7% | 497 | 12 | 5 |
| (a) joint, invalid → rVSS's circuit | 80.2% | 81.1% | 77.7% | 497 | 11 | 5 |
| (b) gold grouping, B1 independent | 82.8% | 84.5% | 78.3% | 211 | 232 | 3 |
| (b) gold grouping, B1 joint | 88.7% | 90.6% | 83.6% | 280 | 9 | 3 |

Level changes:

| Change | (a) all | webmeet | general | (b) all | webmeet | general |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| independent → joint: invalid → accepted | 107 | 76 | 31 | 154 | 117 | 37 |
| independent → joint: invalid → rejected | 106 | 75 | 31 | 69 | 45 | 24 |
| (a) joint+fallback → held-out rVSS: rejected → accepted | 183 | 108 | 75 | | | |
| (a) joint+fallback → held-out rVSS: accepted → rejected | 6 | 4 | 2 | | | |

### What this says

- **Validity rises from about 91% to 99.5%, and acceptability rises by about half as much: +4.2 points in (a) and
  +5.9 points in (b).** About half of the circuits that were invalid and are now valid are accepted. The other half
  are valid but wrong. A sample of the judges' notes shows two causes. Often the forced key lands on the wrong word,
  for example the auxiliary taken as the verb, or a determiner or modifier taken as the head. Sometimes the grouping
  itself is wrong (a clause form, or a name split).
- **The retry does not close the gap to rVSS.** On the held-out rVSS's own grouping, B1's joint keys reach 80.2% GOAL,
  against 87.0% for rVSS's own keys: 81.1% vs 86.6% on webmeet and 77.7% vs 88.1% on general. Swapping B1's keys for
  rVSS's on the same grouping turns 183 rejected circuits into accepted ones and only 6 accepted ones into rejected
  ones. The rVSS pilot's keys fit its grouping better than B1's keys read one star at a time.
- **Even with the gold grouping, B1's joint keys only just pass rVSS overall** (88.7% against 87.0%), and they stay
  below it on general (83.6% against 88.1%). This is the upper bound for key assignment from B1's frozen scores. The
  limit is B1's choice of key for each star: per star it is 97.5% right, yet only 78% of messages have every key
  right. The wire-level legality rules were not the limit.
- No strategy entry was written. A reader that wants B1's placement needs its keys read together with the grouping
  (rescored under the joint keys, or trained with legal-assignment decoding), not decoded afterwards.

## Simplifications

| What | How it is simplified |
| --- | --- |
| frozen scores | The route book is read once, in order, with its own independent keys as context: the pair drawing, beacon and kind track see the independent keys, not the joint ones. Nothing is re-read after re-keying |
| search scope | Exact within one wire. A wire's own key in its holder is decided by the holder's search. Wire types, clause forms, grouping and pointers stay as the grouping reader made them (a fragment/verb clash is fixed by keys, never by changing the form) |
| one rule stricter than the validator | A coordination keyed rel must have relation conjuncts. `validateSyntax` would accept a coordination of nominals keyed rel and leave it untied. This changed 1 valid circuit in (a) |
| fixed stars | Conjuncts gathered by a coord move stay conjuncts, as in r0. Pointer keys (point moves) count towards the single-value limits but are never re-keyed |
| one model, one seed | `full-beacon-raw-s1` only |
| groupings from circuits | The held-out rVSS's circuits are turned into moves with oracle2 `derive(late)` and are not its decoded moves. 1 circuit does not derive and gets no grouping (the fallback row gives it back) |
| exact | Measured against the current labels, as r0-write.mjs did. GOAL levels use the four-readers run's labels-before, as that run's `analyse.mjs` does |
| judging | One Codex judge per circuit. The verdicts are kept in `$SOP_NLU_LOCAL_DATA/brainvss/r0b/judging-*/` and are not published to the registry. 5 circuits in (a) and 3 in (b) got no verdict and count as waiting |
| independent ≠ r0 | The independent row uses the `--beacon-raw` model and the held-out rVSS or gold grouping. r0 used `full-rollin-s1` and a19b's grouping, which had seen fresh f |
