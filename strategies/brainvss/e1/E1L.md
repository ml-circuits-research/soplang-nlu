# brainVSS E1L: the repaired records, the matched training budget, reopen and point, one softmax

This page: what was run after the root-cause work ([ROOT-CAUSE.md](ROOT-CAUSE.md), section 9 handover), why, with the
exact commands and the results on the dev split and on fresh sample f. Kind: Reference (an experiment log). Started
2026-11-30, night. Read with [README.md](README.md) and [ROOT-CAUSE.md](ROOT-CAUSE.md).

Short names. **E1** = brainVSS's reader, the book's reader made recursive. **E1c** = run `e1c-s1` (E1 with the stack
parts: the gates also see the holder, the next wire below, the route book's votes and the next two words); it has had 5
epochs, 1 with the stack parts. **Records v3 / v4 / v5** = the training records: v3 the old ones (contexts from the
label's final tree), v4 the live ones (`prep.py --live`: every wire described by its members as they stand), v5 = v4 plus
reopen and point (`--rp`) and the message level described like a wire (`--mwire`). **e1l-k<k>** = E1 after k epochs
with the stack parts, the later ones on v4 (`e1l-s1` is k = 2). **Greedy (b1)** = beam 1, branching within 3 nats inside
a word. **Grouping** = the multiset of the wires' word sets equals the label's (`measure.py`); **exact** = the circuit
equals the label's. **Dev** = the 2,443 messages of the training set's dev split (never trained on); **fresh f** = the
2,581 messages of the fresh sample (never trained on by E1 or by the held-out rVSS).

## Experiments and state

| Experiment | What | Flags | State |
| --- | --- | --- | --- |
| 1. Matched training budget | continue `e1l-s1` on v4 one epoch at a time (OneCycle, max lr 0.005, as each stage of the held-out rVSS), greedy dev decode after each, stop after 2 epochs without dev gain, at most 8 epochs with the stack parts | `rootcause/matched.sh` | running |
| 1b. Probe with rVSS's kinds | does a plain network take the close decision better from the held-out rVSS's word kinds than from E1c's? | `rootcause/probe.py --kinds-from` | done (below) |
| 2. Reopen, point, message level as a wire | rVSS's two moves E1's walk lacked (111 fresh-f labels), and the open gate after the last word made able to see the top wires (67 labels) | `prep.py/train.py --rp --mwire`, `decode.py --end-open`; `rootcause/rp.sh` | built, records v5 written, `e1rp-k3` queued (one epoch from `e1l-s1`, paired with `e1l-k3`) |
| 3b. One softmax (variant b) | close, place and every open type scored in one softmax at each state, beside the per-gate losses | `train.py --one-softmax` | built, `e1one-k3` queued (one epoch from `e1l-s1` on v4, paired with `e1l-k3`) |

## 1b. The close decision from rVSS's kinds (probe)

A plain two-layer network (a measuring instrument, not a design) is trained on the close decision from the same
information E1c's close gate gets (A) or from that plus rVSS's view parts (B), on the close records of 15,000 training
messages (235,585 decisions), and read on the 34,636 close decisions of fresh f under teacher forcing. Only the word
kinds change between the rows; the closed-child kinds stay E1c's. One seed per row: differences under about 0.15 points
are noise.

| Reader | Word kinds | Wrong | Label closes | Label stays | Nominal asked |
| --- | --- | ---: | ---: | ---: | ---: |
| E1c's own gate | E1c | 2.39% | 3.54% | 1.90% | 3.88% |
| A | E1c | 2.99% | 4.38% | 2.39% | 4.88% |
| B | E1c | 2.95% | 4.64% | 2.22% | 4.71% |
| A | held-out rVSS | 2.86% | 4.82% | 2.02% | 4.42% |
| B | held-out rVSS | 2.70% | 4.56% | 1.90% | 4.09% |

The held-out rVSS's kinds carry a little more (0.25 points with B, 0.6 on nominals), and no probe reaches E1c's own gate.
The kinds are a small part of the limit, not its main part; training E1 on rVSS's kinds alone would not close the gap.
rVSS's kinds have no punctuation stars and no `</s>` pseudo-word, which E1's have. The rVSS kinds were checked against
rVSS's own reading code on 200 messages (largest difference 6.2e-6). Files: `$SOP_NLU_LOCAL_DATA/brainvss/rootcause/probe-rvss-kinds.json`,
`probe-rvss-kinds-nopiy.json`, `probe-e1c-kinds-nopiy.json`.

## 2. Reopen, point and the message level as a wire (how they are built)

| Part | rVSS | E1 now (`--rp`, `--mwire`) |
| --- | --- | --- |
| reopen | a move `reopen` with the chain of closed wires down to the target, in its one softmax | a sixth option of the open gate (after the closes at a word, not after the last word, not twice in a row); then a choice among the closed wires hanging from the wire on top (newest first, at most 12): one score per candidate, from the candidate described as if open and the incoming word (REOPEN records, label 1 for the one reopened); the chain is pushed back; then the open gate is asked on the reopened wire. A reopened wire closes again at the key it had (as rVSS's replay) |
| point | a move `point:<key>` with a target among all wires | after every open and its claims, the point gate on the new wire: none or ellipsis, conjunct, subject, to (POINT records, at every open); then a choice of the target among the wires of a type the key takes (newest first, at most 12; POINTC records). In the training labels: ellipsis 1,010, conjunct 138, subject 128, to 74 (of the first 60,000 messages) |
| the message level | its view shows the number of top wires and the last closed wire | described like a wire: its members are the top wires it holds now (key top), in the records (a context wire, `prep.py --mwire`) and in the reader (`decode.py` reads the run's `mwire` argument) |

The new gate outputs are 7 more columns of the same gate parts (linear part and gate memories); a model without them is
loaded with its trained columns kept and the new ones fresh (`train.py --init`). Records v5: 26,566,407 records
(reopen 91,897 candidate records, point 1,965,281, point choice 13,779); 214 reopens and 7 points of the training
labels have their target outside the candidates (rank over 12). `rootcause/context_check.py --data v5` on 200 fresh-f
messages: every gate decision has the same members in the record and in the reader, largest score difference 0.047, the
point records equal.

## 3b. One softmax over close, place and opens (how it is built)

At a state where the reader asks the close gate, the close score and the open gate's scores (none = place, nominal,
relation, clause, coordination) come from the same context. `--one-softmax` adds a cross-entropy over these six options
at every such state (from the CLOSE record when the label closes; from the OPEN record paired with its "stay" record when
it stays; with close masked where the gate is not asked), beside the per-gate losses. `decode.py` then takes the three
decisions as one: close competes with place and with each open type, and branches within the same limit.

## 4. Records v6: training and reading made to agree (`--parity2`), and the parity test

Codex Astra and Sol listed, from the code, eight more places where the training records and the reader compute
different things ([../REVIEW-PACK.md](../REVIEW-PACK.md) section 4, items 5-12). They were measured with one checker
and fixed together.

**The check** (`rootcause/parity_check.py`, standing test `tests/brainvss-e1-parity.test.mjs` on 200 dev messages).
prep.py writes the records of a message (`walk_records`, unchanged except a hook). At every record the same state is
handed to the reader's own code, which builds and scores it. The checker compares every context field the model reads,
the decision's score and the legal options. It also reads the label through the reader's real loop (`step_word`,
forced to the label's option at every decision). Every record must match a decision of the loop, with the same kind and
rank, the same context and the same score. Reachability: the share of labels whose whole oracle path the reader's
rules accept.

**What v6 changes** (`prep.py --live --rp --mwire --parity2`; `train.py` and `decode.py` follow the records: a model
trained on v6 has `parity2` in its arguments and reads with these rules):

| Part | Before (v5) | v6 |
| --- | --- | --- |
| Legality | the reader's own rules in decode.py; the records had others | one set in `context.py` (`can_close`, `close_gate`, `end_asks_open`, `open_legal`), called by both |
| Close records | a "stay" record wherever the wire had members | only where the reader asks the close gate (`can_close`) |
| After the last word | every closable wire closed without a gate | the close gate is asked where a coordination could still open; after "stay" only a coordination; the message never ends with stars held aside |
| Open records | softmax over options the reader may not allow | the reader's legal options stored per record (column 25, `C_OMASK`) |
| A single-valued key (subject, to, ellipsis) | a second star refused | allowed while reading (conjuncts wait at their coordination's key, sometimes until a reopen); after the last word a coordination must gather them first |
| Closed stars' kinds | compiled from the label's final rows (a reopened wire showed its later contents) | compiled from the members as they stood when the star closed (snapshot wires, no cosine) |
| Soft receivers of "close one more level" | written on the holder without the closed star | written on the state with that close applied |
| Station posteriors | float16 in the records, float32 in reading | reading rounds them as the records |
| Gather key mask, coordination flag | different in reading | as `model.resolve` |
| Close log-probability in reading | `log1p(exp(g))` | stable `logsigmoid` |

Old defaults are unchanged: records without `--parity2` are byte-identical to v5 (300 fresh-f messages checked).

**Results.** Reader model `e1rp-k3` (any model reads the same contexts; it only gives the scores). Before: records v5
with the v5 reader (`--end-open`). After: records v6 (commit 8cc2b1a) with the reader's `--parity2` rules. Tolerances:
1e-3 on a context field, 0.05 on a decision score.

| Check | v5, fresh f (1,000) | v5, training set (1,000) | v6, fresh f (2,581) | v6, dev (2,443) |
| --- | --- | --- | --- | --- |
| context fields that differ | 3,731 | 5,464 | 0 | 0 |
| decision scores that differ (largest) | 549 (6.1) | 1,199 (2.1) | 0 (0.005) | 0 |
| legal options that differ | 40,884 | 57,949 | 0 | 0 |
| records matched to a decision of the reader's own loop | - | - | 145,667, 0 differ | 154,622, 0 differ |
| labels the real loop replays | - | - | 2,565 (99.38%) | 2,417 (98.94%) |

The only other entries after: 2 open records on fresh f and 2 on dev whose oracle option is a coordination where the
reader allows none (no candidate). prep adds that option to the record's mask, so the record trains on an option the
reader cannot take. Examples: "Tray first, then Sink on the right of Tray"; "the person in yellow out, then a person in
blue in the right spot". These labels are counted with the unreachable ones below. Free reading of 300 dev messages
with these rules (`e1rp-k3`, greedy): 298 finish, 2 end with no finished reading, and the 200-step guard of a word cut
13 times.

Before, the largest groups were: open softmaxes over other options than the reader's (29,884 in the text, 1,110 after
the last word), close records where the reader never asks the gate (5,272), ALTCLOSE records on states the reader does
not ask (4,618), and kind fields of closed stars (child, last member, path; up to 0.44, a reopened wire's later contents
or float16 posteriors). After, the forced loop and `reachable()` agree on every label.

**Reachability** (labels whose whole oracle path the reader's rules accept):

| Rules | Dev (2,443) | Fresh f (2,581) | Training set (first 1,000) |
| --- | --- | --- | --- |
| E1 without reopen and point | 87.6% | 92.4% | 88.6% |
| v5 (reopen, point, open at the end, message level as a wire) | 96.5% | 98.5% | 100% |
| v6 (`--parity2`) | 98.9% | 99.4% | 100% |

What stays unreachable with v6 (dev / fresh f): a relation closed without `to` 7 / 7, a nominal closed without a head
5 / 3, a clause form against its verb (fragment with a verb, or another form without one) 8 / 1, a coordination
closed without two conjuncts of one type 2 / 1, a coordination opened where it has no candidate 2 / 2, a reopen target
beyond the 12 candidates 1 / 1, a gather from a deeper entry 1 / 1. They break the schema's declared constraints in
the labels; the constraints are kept. In the training set prep counts 1,441 oracle closes the reader cannot take and
163 open options it does not allow (of 241,893 messages; such an option is added to its record's mask).

Records v6 (`$SOP_NLU_LOCAL_DATA/brainvss/e1/v6/`, manifest there; written from the snapshot of 8cc2b1a by `rootcause/v6.sh`):
training set 241,893 messages, 22,376,234 records (v5: 26,566,407), 634,418 snapshot wires; peak 7.8 GB, 8 minutes.
Dev (2,443) and fresh f (2,581) records for teacher-forced tables; fresh f only for a stage's final measure.
Checker outputs: `$SOP_NLU_LOCAL_DATA/brainvss/e1/parity/` (`before-v5-*.json`, `after-v6-*.json`).


## Results

[RESULTS]

## Commands

```sh
S=strategies/brainvss/e1
$S/rootcause/matched.sh 8                       # experiment 1 (waits for e1l-s1; GPU through tools/gpu-run.sh)
$S/rootcause/rp.sh prep                         # records v5 (CPU, peak 8.3 GB, 10 min)
$S/rootcause/rp.sh train e1rp-k3 e1l-s1         # one epoch on v5
$S/rootcause/rp.sh decode e1rp-k3 dev           # greedy, --end-open
# variant (b): train.py ... --train v4/train --one-softmax --init runs/e1l-s1 (see $SOP_NLU_LOCAL_DATA/brainvss/rootcause/one-k3.sh)
$S/rootcause/night.sh classes <tag> name=<decoded.jsonl> ...   # class table on fresh f
```
