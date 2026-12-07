# brainVSS E1S: gates that read wire stars (`--starread`), and the head re-keyed at close

This page: what the experimental module `--starread` does, exactly, the flags and the commits it is in, what the first
screens gave at equal training budgets, why the first screen does not decide the question, and what a new agent needs to
screen it again on the new base (E1v2, records v6). It also records the S2 screen (the head re-keyed when a nominal
closes, closed). Kind: Reference (an experiment log). Written 2026-11-30. Read with [E1L.md](E1L.md),
[ROOT-CAUSE.md](ROOT-CAUSE.md), [OPUS-ROOT-CAUSE.md](OPUS-ROOT-CAUSE.md) and [RUN-PROTOCOL.md](RUN-PROTOCOL.md).

Short names:

| Name | What it is |
| --- | --- |
| E1 | brainVSS's reader, the book's reader made recursive |
| e1l-k3 | E1 after 3 epochs with the stack parts, the last two on the live records v4 (E1L.md) |
| G1, G2 | the gates' two pair memories: 256-slot key-value memories over the bound codes (opener kind ⊗ incoming kind ⊗ distance) and (previous member ⊗ incoming kind ⊗ distance) |
| screen | a fine-tune from e1l-k3 on records v4 for 470 steps (batch 128, OneCycle schedule, max lr 0.005; a quarter of an epoch) |
| base | the same screen with nothing new (run `e1s-base`): every variant is compared with it at an equal budget |
| dev500 | a fixed random subset of 500 messages of the dev split (the 2,443 messages never trained on): `$SOP_NLU_LOCAL_DATA/brainvss/e1/dev500.jsonl`, made once with `random.Random(20261130)` |
| dev table | the teacher-forced decisions on the whole dev split (train.py's evaluation, `rootcause/tftable.py`) |
| grouping, exact | grouping: the multiset of the wires' word sets equals the label's; exact: the circuit equals the label's (`measure.py`) |

## What `--starread` does

The aim (ROOT-CAUSE.md cause 3, about 236 fresh-f messages): the close and open gates take their evidence mostly from
G1 and G2. Bound codes are near-orthogonal, so each combination is learned on its own, and the errors sit where these
lookups are diffuse (724 of 829 close errors). rVSS reads a bundle of its view terms linearly, which generalises term by
term. `--starread P` gives E1's gates the same kind of evidence, beside G1/G2 (nothing is removed).

| Part | Star | Bound with |
| --- | --- | --- |
| 0 | the open wire's kind-track star so far: Σ over its members m of R_key(m) ⊗ Zs(p_s − p_m) ⊗ kind(m), divided by √n (n members; p_s the incoming word's position; kind = the word's kind, or a closed wire's condensed kind star, as in B1's kind track) | the wire's type star |
| 1 | the same | the wire's type star and the incoming word's kind (permuted, as the route book's `qs`) |
| 2 | the holder's star, built the same way | the holder's type star and the incoming word's kind |
| 3 | the last closed wire held by the open wire: its condensed kind star bound with its key (`child_X`, already computed for the stack parts) | the incoming word's kind |

Each part j is scored against P learned prototype stars per gate output o (rVSS DESIGN 8.5):
score_o = Σ_j u_j · (1/β_j) · log Σ_p exp(β_j · Re(V_j · conj(P_o,j,p)) / √D). The part weights u_j start at 0, so step 0
reads exactly as the init; β_j starts at 8. The score is added to the gate logits of the gate records (the same records
as the stack parts). `model.py`: `E1(..., starread=P)`, `star_gates`, `star_of`; the rows' terms in `resolve()` by a
cumulative sum over the batch's rows (the members as they stand, records v4); `decode.py` `view()` builds the same star
from `live_members`. 115k parameters for P = 4.

Parity: `rootcause/context_check.py --data $SOP_NLU_LOCAL_DATA/brainvss/e1/v4` on a copy of e1l-k3 with the module switched on
(u = 3): on 60 fresh-f messages, the same members at every gate decision; largest score difference 0.031, median 0.0001.

| Flag | Default | Where |
| --- | --- | --- |
| `train.py --starread P` | 0 (off) | commit 020413c; read back by `decode.py` and `context_check.py` from the run's arguments |
| `train.py --tf-dev-only`, `--result-name` | off, `result.json` | commit ac3a072: the teacher-forced evaluation on the dev split only (selection on dev, fresh f at the end) |
| `decode.py --relax-head --rekey-head` | off | commit 020413c (S2, closed) |

## Results

Screens at equal budget (470 steps from e1l-k3 each, records v4, seed 1; the same working tree for both). Dev table
(whole dev split, teacher forcing):

| Run | Close: premature | Close: missed | Stay after a close wrong | Open where the label places | Open wrong where the label opens | Key errors | Messages with every move right |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| e1s-base | 484 | 351 | 178 | 99 | 418 | 458 | 1,160 (47.48%) |
| e1s-star4 (`--starread 4`) | 479 | 373 | 183 | 93 | 403 | 478 | 1,157 (47.36%) |

Paired greedy decode on dev500 (`rootcause/paired.py`; fixed = wrong in the first, right in the second):

| Pair | Grouping | Exact |
| --- | --- | --- |
| e1s-base → e1s-star4 | 56.6% → 57.2%: 17 fixed, 14 broken (sign test p = 0.72) | 49.0% → 49.2%: 18 fixed, 17 broken (p = 1.0) |
| e1l-k3 → e1s-base (the quarter epoch alone) | 57.8% → 56.6%: 12 fixed, 18 broken (p = 0.36) | 48.4% → 49.0%: 15 fixed, 12 broken (p = 0.70) |

**Verdict: no effect, and the screen does not test the idea.** After 470 steps the part weights are
u = (−0.008, −0.005, −0.004, −0.012): the module stayed almost silent. This is a parametrisation flaw, not evidence
against wire stars: with u = 0 the prototype stars get no gradient (their gradient is proportional to u), and the
gradient of u is the parts' log-sum-exp score, which at random prototypes is about the same for every record and every
gate output, so u learns no direction. Both factors stay near their start. The table differences (close errors 852 vs
835, open 496 vs 517, key 478 vs 458) are within the run-to-run spread of one seed.

**What a new agent needs to screen it on E1v2.** Change the readout so that it starts at zero but learns at once:

1. read each part with a complex linear map that starts at zero, score_o = Σ_j Re(V_j · conj(W_o,j)) / √D, with W
   unconstrained and set to 0 at the start (its gradient is V_j, never zero), optionally followed by the prototypes; or
2. keep the prototypes, start u at the rVSS value (8) and subtract each part's score at the start (a fixed per-output
   offset computed on one batch), so that step 0 still reads as the init.

Then (RUN-PROTOCOL.md): the parity check on records v6 (`context_check.py` must also be told `starread`, as now),
one screen against a v6 base at the same budget, the dev table first (`rootcause/tftable.py`), and the paired dev500
decode only if the table improves. Check u (or ‖W‖) after the screen: a module whose weights stayed at zero has not been
tested.

**S2, the head re-keyed when a nominal closes (decode only, closed).** The close gate of a nominal with no head was asked
on the state where its most head-like word is already keyed as the head; if it closes, that word becomes the head at the
cost of the key change (`--relax-head --rekey-head`). On dev500 with e1l-k3: grouping 57.8% → 56.4%, exact 48.4% →
47.0%; 29 decodes change, 3 become right and 10 wrong. The gate, never trained on a re-keyed state, closes more often
wrongly than it repairs. Not landed.

**S3, one softmax:** dropped. `e1one-k3` on the full dev split, 46.7% exact / 56.65% grouping, against its pair `e1l-k3`
47.48% / 57.31%.

**The matched chain.** `e1l-k4` (one more epoch from e1l-k3 on v4): dev 48.3% exact, 58.33% grouping (e1l-k3 47.48%,
57.31%). The chain `rootcause/matched.sh` was stopped after e1l-k4 (coordinator's instruction); the long run goes to
RUN-PROTOCOL.md on the new base.

## Pitfalls met

- A bash script edited while it runs reads on at the old byte offset: `screen.sh` was edited during a run and the
  running copy then executed a fragment (`$3: unbound variable`, harmless here). Edit a running script only by copying
  it first, or not at all.
- The dev500 decodes use the working tree's `decode.py`, which another agent was editing (records v6 rules). The pair
  base/star4 was decoded by the same tree; e1l-k3's dev500 decode was earlier (committed tree).

## Files and commands

Data (git-ignored): `$SOP_NLU_LOCAL_DATA/brainvss/e1/screens/` (decodes, measures, `e1s.log`), runs
`$SOP_NLU_LOCAL_DATA/brainvss/e1/runs/e1s-base`, `e1s-star4` (`result.json`; `e1s-base/tf-dev.json` is its whole-dev table).

```sh
S=strategies/brainvss/e1/rootcause; E=$SOP_NLU_LOCAL_DATA/brainvss/e1/runs
$S/e1s.sh "e1s-base:470:" "e1s-star4:470:--starread 4"     # screens: train (GPU queue), decode on dev500 (CPU)
$S/screen.sh tf e1s-base                                    # the whole-dev teacher-forced table of a trained run
$S/screen.sh table $E/e1s-base $E/e1s-star4                 # the dev table
python $S/paired.py $SOP_NLU_LOCAL_DATA/brainvss/e1/dev500.jsonl $SOP_NLU_LOCAL_DATA/brainvss/e1/screens/e1s-base-dev500-b1 $SOP_NLU_LOCAL_DATA/brainvss/e1/screens/e1s-star4-dev500-b1
$S/screen.sh decode e1l-k3 rekey --relax-head --rekey-head  # S2
```
