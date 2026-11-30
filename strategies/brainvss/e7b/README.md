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

## Training pilots on a fixed dev beam (`results/dev/`)

Astra's experiment 2 and the loss variants, all fine-tuned for one epoch from e7a (E7's held-out model) unless noted,
on identical training messages, and measured on e7a's own dev beam (1,296 messages; the beam is fixed, so coverage is
the same 43.4% for every row; what changes is how the histories are weighed). Names: `old` = training histories read
by E1b-cont (E7's), `new` = read again by e7a (round 2); `decay` = gate loss 1 → 0.1 as in E7, `const` = gate loss
kept at 1; `p` = 4,000 training messages, `p2` = the first 2,262 of them (the ones e7a re-read before the decode was
stopped to free the CPU).

| Run | Coverage (any accepted) | Challenge top-1 | Judged top-1 | Pair ordering | Mass on accepted histories | Reader's top circuit accepted | Challenge top-1 covered / not |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| fix-e7a-own | 43.4 | 54.1 | 73.9 | 0.825 | 0.201 | 27.1 | 87.1 / 29.1 |
| p-old-decay | 43.4 | 54.4 | 74.8 | 0.825 | 0.206 | 26.5 | 86.6 / 30.0 |
| p-old-const | 43.4 | 54.4 | 74.8 | 0.824 | 0.206 | 26.6 | 86.6 / 30.0 |
| p2-old-decay | 43.4 | 53.8 | 77.1 | 0.821 | 0.193 | 25.0 | 85.3 / 29.7 |
| p2-old-const | 43.4 | 54.9 | 75.4 | 0.824 | 0.205 | 26.9 | 87.1 / 30.4 |
| p2-new-decay | 43.4 | 54.8 | 73.3 | 0.822 | 0.209 | 27.9 | 87.3 / 30.1 |
| p2-new-const | 43.4 | 54.7 | 74.2 | 0.822 | 0.212 | 27.7 | 87.6 / 29.6 |
| p-old-natural | 43.4 | 55.1 | 75.4 | 0.822 | 0.215 | 27.6 | 87.5 / 30.4 |
| p-old-prefix | 43.4 | 50.0 | 75.4 | 0.808 | 0.160 | 19.7 | 80.5 / 26.9 |
| p-old-hist | 43.4 | 53.4 | 76.5 | 0.822 | 0.169 | 22.2 | 84.4 / 29.7 |
| e1cc-on-e7a-devbeam | 43.4 | 53.0 | 70.1 | 0.819 | 0.265 | 30.5 | 88.3 / 26.1 |
| p-e1cc-old | 43.4 | 55.5 | 76.2 | 0.825 | 0.239 | 29.0 | 90.0 / 29.3 |

**What the pilots say.** On a fixed beam no variant moves the chooser by more than about one point. Another epoch, on
the old beams or on beams read again by e7a (round 2), with the gate loss decaying or kept, ties e7a. Measured on
their own beams (400 traced dev messages), they do not raise coverage: e7a 43.0%, `p-old-const` 42.2%,
`p-old-decay` 41.5% (any accepted circuit). The prefix-survival hinge and the history-weight loss (`--w-prefix`,
`--w-hist`: push the forced accepted history's prefix above the beam's weakest survivor at every word, or its
mixture weight up) make the weighing of the fixed beam worse: the reader's top circuit is accepted 19.7% and 22.2% of the
time, against 27.1%. Mixing the training star over the natural beam only (`p-old-natural`, Astra's point 4) ties.
E1c's stack features (init `e1cc-s1`) weigh the histories better: mass on accepted histories 0.24–0.26 against 0.20,
and the top circuit is accepted 29–30.5% of the time. After star training (`p-e1cc-old`, 4,000 messages) the
challenge top-1 is 55.5% (best on this beam) and the top-1 where covered is 90.0%; on all 16,000 messages
(`e7c-r1`) it gives no further gain (54.6%, 28.5%).

## Branched decoding: coverage up (`decode.py --branch-atoms`)

The trace's largest single loss was a decision the decoder never branches. With `--branch-atoms`, the close atoms
(the clause form and the relation-ambiguity mark), the most uncertain gather decision of a coordination and the most
uncertain claim also branch, each only when its second option is within the 4-nat branching limit (also in the closes
after the last word). Beam 8, n-best 8, model e7a, nothing retrained.

| Set | Coverage measure | Plain beam (E7) | Branched beam (E7b) |
| --- | --- | ---: | ---: |
| dev (1,288 messages) | the forced accepted history among the 8 (same moves) | 42.2% | **49.8%** (113 rescued, 16 lost) |
| fresh f (2,592) | the label among the beam's circuits | 60.4% | **68.3%** |
| fresh f | an accepted circuit (known verdicts) among the beam's circuits | 73.0% | 74.9% |

Decoding takes about 1.65 times as long (dev: 3.5 s against 2.1 s per message, mean, on a loaded machine).

**But the reader does not weigh the new histories.** On dev, e7a's text star on the branched beam (`devba-e7a`)
against its plain beam (`fix-e7a-own`):

| Beam | Coverage (any accepted) | Challenge top-1 | Judged top-1 | Mass on accepted histories | Reader's top circuit accepted | Challenge top-1 covered / not |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| plain | 43.4% | 54.1% | 73.9% | 0.201 | 27.1% | 87.1% / 29.1% (558 / 733) |
| branched | **50.4%** | 54.3% | 73.6% | 0.197 | 27.0% | 83.5% / 24.8% (649 / 642) |

The 91 newly covered messages are the hard ones: there the accepted history enters the beam with little weight, so
neither the text star nor the reader's top circuit changes. The weights, not the proposals, now limit choosing.

## Held-out texts: chooser, verifier and reader (`heldout.sh`, `results/heldout/`)

Model e7a (E7's), read by the branched beam; the same locked pools, tie rule and verdict sources as E7
(`../e7/README.md`, "Held-out texts"). Codex gpt-6.2-sol judged a random sample of circuits no judge had seen, per set:
300 of E7b's unknown pool picks, 150 of the reader's unknown top-1 circuits and 150 of its other unknown readings
(`judge-sample.py`, `judge-batch.mjs --mode verdict`, 1,200 circuits). Fresh f: 107 of 300 pool picks accepted (36%),
54 of 160 top-1 circuits (34%). nlu: 114 of 300 (38%), 41 of 158 (26%). "Estimated" extends a sample's rate to the
picks still unknown.

**Chooser and verifier** (E7 = E7's numbers on the plain beam; E7b = the branched beam, with the new verdicts):

| Set | Measure | always spaCy | ModernBERT | E7 | **E7b** |
| --- | --- | ---: | ---: | ---: | ---: |
| fresh f | S2 exact / accepted | 80.3 / 92.8% | 77.8 / 92.9% | 73.3 / 90.3% | 73.5 / 90.4% |
| fresh f | S2 AUC / per-text pair ordering | | 0.847 / 0.732 | 0.757 / 0.524 | 0.766 / 0.530 |
| fresh f | pool exact | 80.3% | 30.0% | 53.6% | **54.0%** |
| fresh f | pool accepted, known / estimated | 92.8% | 46.4% / 78.2% | 69.5% / 78.1% | 73.3% / 77.7% |
| fresh f | pool AUC / pair ordering (known verdicts) | | 0.849 / 0.758 | 0.756 / 0.516 | 0.750 / 0.482 |
| nlu (3,000) | S2 exact / accepted | 46.9 / 85.9% | 45.6 / 83.8% | 42.9 / 78.2% | 42.8 / 78.1% |
| nlu | S2 AUC | | 0.846 | 0.714 | 0.725 |
| nlu | pool exact | 46.9% | 26.7% | 34.4% | **35.1%** |
| nlu | pool accepted, known / estimated | 85.9% | 45.2% / 80.0% | 55.0% / 73.3% | 60.0% / 71.3% |
| nlu | pool AUC / pair ordering | | 0.854 / 0.763 | 0.713 / – | 0.725 / 0.473 |

(ModernBERT's pool row is recomputed with the E7b verdicts; the pool's pair ordering falls for E7b because the new
verdicts add judged rejections that E7b ranks high. Its pick is unchanged by them.)

**Margin as confidence** (pool; quartiles of the gap between E7b's best and second candidate; share of picks
accepted, known verdicts): fresh f 38.9%, 72.2%, 87.4%, 94.8% (q = 0.012, 0.041, 0.111); nlu 29.3%, 55.3%, 71.5%,
83.9% (q = 0.012, 0.042, 0.101). E7: fresh f 31.9 / 68.1 / 84.4 / 93.5%, nlu 21.9 / 47.6 / 66.5 / 84.0%.

**E7b as a reader.** The reader's circuits are its beam's histories written as circuits (oracle2's replay); histories
with the same core are one circuit and their mixture weights w_h add up. Top-1 = the circuit of highest weight; 1–3
readings = circuits added by weight until their mass reaches τ (at most 3).

| Set | Beam | Label among the beam | Top-1 exact | Top-1 accepted (known / estimated) | Top-1 rejected | τ = 0.9: label among / known accepted among / mean readings / single | τ = 0.9 singles wrong | τ = 0.5: single / singles wrong (known) |
| --- | --- | ---: | ---: | ---: | ---: | --- | ---: | --- |
| fresh f | plain | 60.4% | 44.8% | 59.6% / – | 10.2% | 56.5 / 70.5% / 2.49 / 16.9% | 9 of 430 | 56.6% / 92 of 1,239 |
| fresh f | branched | 68.3% | 45.0% | 60.0% / 70.1% | 10.2% | **60.6** / 71.6% / 2.59 / 14.8% | 7 of 377 | 49.9% / 75 of 1,111 |
| nlu | plain | 42.4% | 28.7% | 45.9% / – | 14.8% | 38.1 / 58.4% / 2.59 / 12.2% | 14 of 343 | 51.8% / 175 of 1,188 |
| nlu | branched | 52.4% | 29.4% | 47.2% / 57.0% | 15.0% | **44.1** / 61.0% / 2.73 / 9.2% | 9 of 268 | 42.2% / 137 of 1,022 |

How far brainVSS is from being a reader: its top-1 circuit is the label for 45% of fresh-f texts and 29% of nlu texts
(the held-out rVSS: 67–72% exact on fresh f; spaCy 80% / 47%). Its 1–3 readings hold the label for 61% / 44% at a mean
of 2.6–2.7 readings. The mixture's mass is a usable uncertainty signal: when one circuit holds 90% of the mass (15% /
9% of texts) it is wrong in only 2–3% of the known cases, but such confident texts are few.
