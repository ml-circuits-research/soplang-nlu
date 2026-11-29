# brainVSS E7b: making the soft reader hold the right circuit

This page covers E7b, the follow-up of [E7](../e7/README.md) (the text's star by soft reading). E7 showed that the
text star chooses well when the reader's beam holds an accepted circuit, and that the beam often does not. E7b tries to
raise that **beam coverage** (an accepted circuit is among the 8 histories the reader keeps) within the owner's
design, then measures the best model on the locked held-out pools as E7 did, and as a reader on its own.
Codex gpt-6.2-astra reviewed E7's shortfall first ([ASTRA-REVIEW.md](ASTRA-REVIEW.md)); its order of experiments was
followed. Kind: Reference. Read with [../e7/README.md](../e7/README.md), [../PLAN.md](../PLAN.md).

<!-- RESULTS -->

## A measurement error in E7's dev numbers (fixed)

The instance writer (`../e7/prep_inst.py`) stores a beam history that equals the forced accepted history once, as the
gold instance with its beam rank. E7's dev measures built the text star from `igold == 0` only, so on every dev message
whose beam held the forced accepted history (43%), that history was dropped from the mixture. The held-out sets have no
gold instances and were not affected; nor was the short-text beam table (its beams were written without gold). E7b's
`train.py` keeps every history the beam read (`igold == 0 or rank >= 0`).

| Dev, E7's runs (1,291 challenge / 341 judged messages) | Challenge top-1, as E7 reported | Corrected | Judged top-1, as reported | Corrected |
| --- | ---: | ---: | ---: | ---: |
| step0 (E1b-cont, no star training) | 36.0% | 52.8% | 57.2% | 61.0% |
| e7a on E1b-cont's beam | 36.9% | 53.4% | 66.0% | 71.0% |
| e7a on its own beam | 38.6% | 54.1% | 69.5% | 73.9% |

E7's statement "the challenge top-1 is 48% where the beam holds the accepted history" becomes **86–87%** (e7a: 87.1% on
558 covered messages, 29.1% on 733 uncovered). The text star chooses well when the beam holds the circuit; coverage is
the limit, as E7 concluded, more sharply than E7 measured.

## Where the accepted history leaves the beam (`trace.py`, `results/trace-e7a-dev400.json`)

Astra's first experiment. On 400 dev messages (length-stratified: 100 from each length quartile), e7a's decoder reads
as usual (beam 8, branching within 4 nats) and the script follows the forced history of the first accepted circuit
without giving it a beam slot. At the word where the last hypothesis consistent with it disappears, the loss is
classified (an open move's key in its holder is compared only once the constellation has closed):

| Result | Messages | Share |
| --- | ---: | ---: |
| kept to the end (covered) | 165 | 41.3% |
| **not proposed**: the decoder never made the accepted move (a greedy decision, the top-two limit, or a move it cannot make) | 134 | 33.5% |
| **evicted**: the accepted prefix was made but ranked below the beam's 8th | 75 | 18.8% |
| branch filter: found only when the 4-nat branching limit is lifted | 14 | 3.5% |
| lost at the end (a finished reading differs in a last move) | 12 | 3.0% |

By length: kept 79 of 122 for 1–8 words, 59 of 131 for 9–14, 22 of 80 for 15–22, 5 of 67 for 23+.

**Not proposed (134), by the accepted move the decoder did not make:**

| Move | Messages | Why the decoder could not make it |
| --- | ---: | --- |
| a relation's close atom `attachment ambiguous` | 52 | the close atoms (clause form, relation ambiguity) are chosen greedily (argmax), never branched |
| a coordination (`coord`) | 19 | the gather decisions are greedy |
| `reopen` | 15 | not a move of E1's decoder |
| a claim | 12 | claims are greedy |
| `point` | 10 | not a move of E1's decoder |
| a close key (the constellation's key in its holder) | 8 | top-two only |
| open nominal / relation / clause | 10 | the cap of 3 opens per word, or the open gate's mask |
| close | 5 | |
| clause form (imperative, interrogative) | 6 | greedy close atoms |
| a word's key | 7 | top-two only |

**Evicted (75):** the gap between the accepted prefix and the beam's 8th is small: quartiles 0.36, 0.77 and 1.6 nats.
The accepted prefix falls out in the middle of the text (relative word position quartiles 0.39, 0.56, 0.71). The
accepted move that would have come next: open nominal 17, place head 16, close 13, place modifier 9, open relation 8,
others 12. Opens and closes (38 of 75) are the largest group, in line with the coordinator's breakdown of E1c against
rVSS on fresh f (`../e1/results/rvss-vs-e1c-breakdown.md`: 13.6 of the 15-point gap is grouping, 10.2 points of it the
number of wires).

So two kinds of loss are about equal in size: decisions the decoder never branches (mostly the relation-ambiguity atom)
and accepted prefixes that are proposed but scored just below the cut.

## Score parity (`parity.py`, `results/parity-dev-e7a.json`)

The decoder scores with its masks (declared constraints renormalise some options); the teacher-forced pass that weighs
the histories in the mixture does not. On e7a's dev beam (9,910 histories): median difference 0.08 nats, but 16% of
histories differ by more than 1 nat; the two agree on the top history in 90% of messages; within-message rank
correlation 0.91; mean total variation between the two mixtures' weights 0.09; 54 of 623,659 decisions are below the
−30 clamp. Parity is imperfect but not the main loss; it was left as is.
