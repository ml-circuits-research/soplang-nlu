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
rVSS's own reading code on 200 messages (largest difference 6.2e-6). Files: `.local-data/brainvss/rootcause/probe-rvss-kinds.json`,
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

## Results

[RESULTS]

## Commands

```sh
S=strategies/brainvss/e1
$S/rootcause/matched.sh 8                       # experiment 1 (waits for e1l-s1; GPU through tools/gpu-run.sh)
$S/rootcause/rp.sh prep                         # records v5 (CPU, peak 8.3 GB, 10 min)
$S/rootcause/rp.sh train e1rp-k3 e1l-s1         # one epoch on v5
$S/rootcause/rp.sh decode e1rp-k3 dev           # greedy, --end-open
# variant (b): train.py ... --train v4/train --one-softmax --init runs/e1l-s1 (see .local-data/brainvss/rootcause/one-k3.sh)
$S/rootcause/night.sh classes <tag> name=<decoded.jsonl> ...   # class table on fresh f
```
