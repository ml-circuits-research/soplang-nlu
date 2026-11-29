# brainVSS E7b: question to Codex gpt-6.2-astra (review of E7's shortfall)

You advised E7 (your advice is summarised at the end). E7 is built and measured; its full README follows. The owner's
direction is fixed and you may refine HOW, never WHAT:

- brainVSS gives each text a *star* (one 1024-dim complex phasor VSA vector summarising a circuit). The text star is
  built by soft reading: brainVSS keeps a weighted set of coherent stack histories (beam 8) and mixes their circuit
  stars by probability; it is trained to land near the star S* of the correct circuit.
- Uses: a chooser (closest candidate to the text star wins), an embedding, and in the end a reader that returns 1-3
  plausible circuits with measurable uncertainty.
- All of the book's machinery stays: route-book drawings, vote, cleanup, beacon, condensing, gates, held-aside stars.
  Nothing is dropped. No training or tuning on the held-out sets (fresh f, nlu).

## The shortfall, in numbers

- Representation is not the limit: the forced accepted star would choose right 98% on short dev texts; accepted vs
  judged-rejection star gap median 0.51.
- Beam width is not the limit: beams 4/8/16/32 choose alike (61-63% top-1 on short dev texts); beam 8 keeps 90% of
  beam-32 mass.
- The reader's weights are the limit. **Beam coverage** (the forced history of the message's first accepted circuit,
  identical moves, is among the beam's 8 finished distinct histories) on the dev split (1,288 messages):
  E1b-cont (the starting reader) 559 / 1,288 = 43.4%; e7a (after one epoch of star training) 544 / 1,288 = 42.2%.
  Star training did not raise coverage.
- On dev, the challenge top-1 is 48% where the beam holds the accepted history (555 messages) and 29% where it does not
  (736 messages).
- e7a training log (667 steps of 24 messages; histories = E1b-cont's beam plus the forced accepted history; gate
  auxiliary loss weight decays linearly 1 -> 0.1): mixture weight on the forced accepted history: 0.17 (step 25),
  0.36 (125), 0.29 (225), 0.28 (325), 0.32 (425), 0.31 (525), 0.19 (625). Attraction loss 0.39 -> 0.26 (step 125)
  then back up to 0.35 as the gate loss decays. Gate aux loss 0.63 -> 0.09.
  So the star loss alone does not hold weight on the accepted history; the gate CE did.
- Held out: between spaCy's and the held-out rVSS's circuits, E7 picks an accepted circuit 90.3% vs always-spaCy 92.8%
  (fresh f) and 78.2% vs 85.9% (nlu). Among ~39 near-miss candidates (spaCy, rVSS and their one-edit variants), E7 picks
  the label 53.6% vs ModernBERT 30.0%, B2 14.5% (fresh f).
- Pooled AUC as a verifier: E7 0.757 (fresh f), ModernBERT 0.847. Per-text pair ordering E7 0.52.
- E1 decoding (CPU, beam 8, n-best 8, branching within 4 nats): ~0.9 s median per message; 16,000 training messages
  take ~1.7 h on 3 processes. E1c (stack features: the gates see the holder, the next ancestor, the route book's
  votes in top and holder, two words of lookahead) decodes ~10x slower; E1c greedy dev exact 42.5-43.8% vs E1b-cont
  42.0%, fresh f +2.4-4 exact; its records are already produced by the same prep code E7 uses.
- Resources: one GPU (shared, one job at a time; e7a's one epoch took 10.5 min), at most 3 CPU processes,
  ~10 GB per process. Training set: 37,531 registry groups (E7 used 16,000: 14,000 with a judged rejection, 2,000
  without); dev 1,296.

## Planned next steps (the default order)

a. Second round: re-read the training texts with e7a and train on its own beams (dev +1.7 challenge / +3.5 judged
   points when only dev was re-read).
b. Train on all 37,531 groups (and more epochs).
c. E1c's stack features inside the soft reader (init from e1cc; decoding ~10x slower).
d. Anything else you rank high that stays within the design.

## The question

1. How do we raise **beam coverage** of the accepted circuit, and the soft star's choice, within this design? The beam
   is pruned on prefixes by the decoder, using E1's local decision log-probabilities; the star loss acts only on the
   finished histories' weights and on the route book's key superpositions. Rank concrete changes by expected gain per
   effort, given the costs above. Say for each what it changes (data, loss, decoding, features), how to test it on dev
   in under ~2 hours of compute, and what result would make us drop it.
2. Is the order a -> b -> c right? What should be measured at each step besides beam coverage and dev top-1?
3. Is there anything in E7's measurement or training that you think is wrong or misleading (e.g. coverage defined by
   the first accepted reading only; the gold history in the training mixture; log p(h) clamped at -30; gate loss decay)?
4. If you think the evidence argues for a change of direction (not of how), say so plainly as a question for the
   owner; do not fold it into the plan.

Keep the answer focused and concrete (under ~1,500 words).

---

# E7 README (full)

# brainVSS E7: the text's star by soft reading

This page covers E7, the owner's priority of 2026-11-29 ([../PLAN.md](../PLAN.md), section "E7: the text's star by soft
reading"). brainVSS gives a text a star built from the text alone, without first having to write a correct circuit. The
star is trained to land near the fixed star S* of the message's accepted circuits and far from S* of near misses. It is
measured as a chooser and as a verifier on held-out texts. Codex gpt-6.2-astra's advice on how to build it
([ASTRA-ADVICE.md](ASTRA-ADVICE.md)) is folded in where it fits; the direction is the owner's.
Kind: Reference. Read with [../DESIGN.md](../DESIGN.md), [../e1/README.md](../e1/README.md).

## Results in short (2026-11-29)

| Question | Answer |
| --- | --- |
| Do the fixed circuit stars separate near misses? | Yes. For judged rejections the median gap 1 − cos(S\*_accepted, S\*_rejected) is 0.51, and only 0.01% are under 0.01. For one-edit variants the median is 0.23, with 0.4% under 0.01. The representation leaves room (step 1). |
| Does the soft reading reproduce S\* when it is forced onto an accepted circuit? | Yes. cos is 1.000 on 1,238 of 1,238 dev circuits without pointers; circuits with pointers (4%) reach 0.86, because E1 has no point move. |
| Does training on the star help? | A little. On the dev judged pool (accepted readings against judged rejections) the top-1 pick goes from 57.2% to 66.0%, and to 69.5% when the dev texts are read again with the trained reader. On the challenge pool (one-edit variants added) it goes from 36.0% to 38.6%. |
| Is the beam the bottleneck? | No. On short dev texts, beams of 4, 8, 16 and 32 choose alike (61–63% top-1). Beam 8 keeps 90% of beam 32's probability mass, and its pick equals beam 32's 97% of the time. The forced accepted star would choose right 98% of the time. The loss is in the reader's weights: it puts its mass on wrong histories. |
| Chooser between spaCy and the held-out rVSS (fresh f) | E7 picks the label 73.3% of the time and an accepted circuit 90.3%. ModernBERT: 77.8% / 92.9%. B2: 75.5% / 90.4%. Always spaCy: 80.3% / 92.8%. |
| Chooser among about 39 near misses (fresh f: spaCy, rVSS and every one-edit variant of each) | E7 picks the label 53.6% of the time, ModernBERT 30.0%, B2 14.5%, always spaCy 80.3%. Estimated share of accepted picks: E7 78.1%, ModernBERT 78.2%, B2 42.1%, always spaCy 92.8%. |
| nlu (3,000 random texts, Codex labels) | Between spaCy and rVSS, the pick is accepted: E7 78.2%, ModernBERT 83.8%, B2 77.9%, always spaCy 85.9%. On the whole pool, the label: E7 34.4%, ModernBERT 26.7%, B2 13.2%, always spaCy 46.9%; estimated share of accepted picks: E7 73.3%, ModernBERT 79.6%, B2 48.6%. |
| As a verifier (pooled AUC, known verdicts) | E7: fresh f 0.757, nlu 0.714. B2: 0.783 / 0.723. ModernBERT: 0.847 / 0.846. Per-text pair ordering: E7 0.52 / 0.49, ModernBERT 0.73 / 0.74. |
| Margin as a confidence signal | Fresh f pool, by quartile of the margin between E7's best and second candidate: the pick is accepted 32%, 68%, 84%, 93% of the time. nlu: 22%, 48%, 67%, 84%. |

**What it says.** A star built from the text alone chooses among near misses far better than the guided verifier
B2 and better than ModernBERT. It picks the exact label about twice as often as ModernBERT, which is the case B2 could
not handle (B3r). It does not beat always-spaCy, and as a flagging verifier it is weaker than ModernBERT. The
representation is not the limit: the circuit stars are far apart, and a forced accepted star would choose right 98% of
the time on short texts. The stack approximation is not the limit either: beam width hardly matters. The limit is the
reader. E1's beam holds the accepted circuit for only 43% of dev messages, so the text star lands near E1's own,
often wrong, readings. One epoch of star training on fixed beams moves this little. These results do not argue for a
change of direction. They say the next effort belongs in the reader's weights (section "What next").

## Step 1: the gap test (`gap.py`, `results/gap.json`)

All 45,557 registry groups: every message with a judged rejection, every dev message, and 10% of the rest. Fresh-f and
nlu texts are never written. The gap is taken against the nearest accepted reading.

| Pairs | n | Median gap | p10 | Share under 0.01 | Share under 0.03 | Identical star |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| accepted vs judged rejection | 37,639 | 0.507 | 0.160 | 0.01% | 0.18% | 0 |
| – rejection equal to an attachment change | 913 | 0.189 | 0.076 | 0.11% | 1.1% | 0 |
| – equal to a boundary move / merge / split | 371 / 461 / 275 | 0.31 / 0.39 / 0.37 | 0.10 / 0.16 / 0.18 | ≤ 0.3% | ≤ 0.5% | 0 |
| – grade L3 (words in the wrong wire) / L1 (wrong clause) / L4 (a statement the message does not make) | 22,175 / 10,568 / 1,274 | 0.43 / 0.68 / 0.99 | 0.13 / 0.26 / 0.33 | ≤ 0.02% | ≤ 0.4% | 0 |
| accepted vs one-edit variant | 270,462 | 0.227 | 0.069 | 0.42% | 2.5% | 0.10% |
| – attachment / boundary / merge / split | 112,105 / 86,419 / 11,291 / 60,647 | 0.21 / 0.26 / 0.34 / 0.20 | 0.06 / 0.09 / 0.10 / 0.06 | 0.6 / 0.2 / 0.06 / 0.5% | 3.0 / 1.6 / 0.8 / 3.2% | 0.24 / 0 / 0 / 0% |
| two accepted readings of one message | 4,919 | 0.372 | 0.133 | 0 | 0.33% | 0 |

The oracle query is the normalised mean of the stars of a message's accepted readings, over 1,837 messages with 2 to 5
readings. Its cosine is 0.82 to the lowest accepted reading and 0.89 to the highest. An accepted reading ranks first
in 99.7% of these messages, but 7.5% of rejections (217 of 2,902) and 17% of variants outrank the lowest accepted
reading: one mean star cannot stand near every reading of a message with several.

## Unit test (`unit.py`, `results/unit.json`)

Forcing the moves oracle2 derives for an accepted circuit (dev messages, E1b-cont's route book):

| Circuits | n | cos to S\*, own keys | share > 0.999 | cos to S\*, route-book key superpositions |
| --- | ---: | ---: | ---: | ---: |
| without pointers | 1,238 | 1.000 | 100% | 0.949 |
| with pointers (ellipsis, a second holder) | 50 | 0.862 | 6% | 0.853 |

## Dev split (`results/dev-runs.json`)

The dev split is the 1,296 messages E1 never trained on (E1's own dev rule, sha1 = 0 mod 100). Its histories are E1b-cont's
beam unless noted. Two pools are used. The challenge pool holds the accepted readings, the judged rejections and up to
6 one-edit variants per accepted reading (1,291 messages). The judged pool holds the accepted readings and the judged
rejections (341 messages). The variants are generated, not judged, so some of them may be acceptable.

| Run | What | Challenge top-1 | Judged top-1 | Pair ordering (challenge) |
| --- | --- | ---: | ---: | ---: |
| step0 | E1b-cont, no star training | 36.0% | 57.2% | 0.764 |
| **e7a** | 1 epoch, attraction + margin (variants 0.3), gate loss 1 → 0.1 | 36.9% | 66.0% | 0.765 |
| e7a, its own beam | dev read again by e7a | **38.6%** | **69.5%** | 0.777 |
| e7a2-gate | e7a + 2 epochs, gate loss 0.1 → 0 | 36.2% | 67.7% | 0.761 |
| e7a2-nogate | e7a + 2 epochs, no gate loss | 36.8% | 67.5% | 0.764 |
| e7a2-var1 | e7a + 2 epochs, variants weigh 1 | 36.6% | 67.2% | 0.763 |
| e7c-judged | as e7a, judged rejections only (no variants) | 38.1% | 66.6% | 0.766 |
| e7a, α = 0.5 / 0.25 / 0 (flatter mixture) | | 38.3 / 37.8 / 37.2% | 66.6 / 65.4 / 61.0% | |
| e7a, hard keys | the history's own keys instead of superpositions | 37.1% | 65.1% | 0.763 |

The mixture of 7 histories (mean) beats the single best history. On the 555 dev messages whose beam holds the forced
accepted history, the challenge top-1 is 48% with the mixture and 41% with the top history alone (α = 20, hard keys).
Where the beam does not hold it (736 messages), the top-1 is 29%. The gate loss (kept or dropped) and the generated
variants (weighted or left out) make no difference beyond noise (±2.5 points on 341 messages). e7a was chosen as the
held-out model: it is the simplest of the runs that tie, and the held-out texts were decoded with it.

## The decisive comparison: forced star, wide read, beams (`beams.py`, `results/beams-short-dev.json`)

The 399 dev messages of at most 8 words, model e7a. A beam of 64 with branching within 8 nats, the closest the decoder
comes to enumerating every history, took 69 s per message. Beam 32 stands as the wide read instead.

| Setting | Top-1 accepted (challenge) | Pair ordering | Pick = wide read's | cos to the wide star | Mass kept | Norm before normalising | cos to forced accepted star |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| forced accepted history | 98.0% | 0.987 | | | | | |
| beam 4 | 62.7% | 0.866 | 93.2% | 0.985 | 0.81 | 0.87 | 0.710 |
| beam 8 | 61.9% | 0.866 | 97.0% | 0.995 | 0.90 | 0.85 | 0.714 |
| beam 16 | 61.4% | 0.866 | 98.5% | 0.999 | 0.96 | 0.83 | 0.715 |
| beam 32 (wide) | 61.4% | 0.866 | 100% | 1 | 1 | 0.82 | 0.716 |

Widening the beam does not help. The gap between 62% and 98% is the reader's weights.

## Held-out texts: chooser and verifier (`compare.py`, `results/chooser-*.json`)

**Pools (locked, `pool.mjs`).** Every chooser gets the same pools: spaCy's circuit, the held-out rVSS's circuit
(fresh f: `b3/rvss-nf.jsonl`, a19b's recipe trained without the fresh-f texts; nlu: a19b, never trained on nlu), and every
valid one-edit variant of each, deduplicated by core. Ties go to spaCy, then rVSS, then variants in pool order. Fresh f has 2,592 texts and 39.3
candidates per message. nlu uses a random 3,000 (seed 11) of its 15,983 labelled texts, with 30.8 candidates.

**Verdicts.** "Exact" means the pick is the label or one of its variants. "Accepted" means the registry holds the
pick as accepted (fresh f), or the nlu run's Codex verdicts do (nlu). Picks no judge had seen were judged by Codex
(`judge-batch.mjs --mode full --rows 150`, 3 processes). This was a random sample of at most 300 unknown picks per
chooser on the whole pool: 891 circuits for fresh f, 886 for nlu. The estimated share of accepted picks extends each
chooser's sample rate to its picks that are still unknown. On nlu the judged picks include the nlu run's own verdicts
of spaCy's and rVSS's circuits, which the choosers often pick.

**Fresh f** (2,592 texts brainVSS never trained on; an accepted circuit is among S2 for 96.2% of them, among the pool
for 96.6%; the label for 88.2% / 91.2%):

| Chooser | S2 exact | S2 accepted | Pool exact | Pool accepted (known) | Pool unknown | Pool accepted, estimated | AUC (S2) | Per-text pair ordering (S2) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| always spaCy | **80.3%** | **92.8%** | **80.3%** | 92.8% | 0 | **92.8%** | | |
| always rVSS (held out) | 68.8% | 87.2% | 68.8% | 87.2% | 0.2% | 87.2% | | |
| **E7** (e7a) | 73.3% | 90.3% | **53.6%** | 69.5% | 21.4% | 78.1% (sample 123 / 306) | 0.757 | 0.524 |
| ModernBERT holdout-e5 | 77.8% | 92.9% | 30.0% | 45.9% | 49.0% | 78.2% (222 / 337) | 0.847 | 0.732 |
| brainVSS B2 | 75.5% | 90.4% | 14.5% | 20.8% | 69.3% | 42.1% (106 / 345) | 0.783 | 0.539 |
| mean of ModernBERT and B2 | 78.1% | 92.6% | 29.7% | 42.8% | 53.6% | 80.6% (182 / 258) | 0.868 | 0.710 |

By area (S2, accepted): E7 webmeet 89.9%, general 91.3%. On the pool, by the number of accepted readings a message has
(1, 2, 3 or more, known verdicts): E7 80.0 / 70.1 / 43.8%, ModernBERT 52.6 / 43.6 / 34.4%, spaCy 95.1 / 92.6 / 87.5%.
The B3r numbers (ModernBERT 29.5%, B2 14.7% exact among about 10, the mean 84.6% between spaCy and a19b) were measured
on other lists and with a19b, which had seen the fresh-f texts. On these lists, with the held-out rVSS, the S2 mean is
78.1% exact.

**nlu** (3,000 random labelled texts, never trained on by anyone; Codex labels; an accepted circuit is among S2 for
89.5%; the label for 51.7%):

| Chooser | S2 exact | S2 accepted | Pool exact | Pool accepted (known) | Pool unknown | Pool accepted, estimated | AUC (S2) | Per-text pair ordering (S2) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| always spaCy | **46.9%** | **85.9%** | **46.9%** | 85.9% | 0.1% | **85.9%** | | |
| always rVSS | 38.6% | 71.1% | 38.6% | 71.1% | 0.1% | 71.2% | | |
| **E7** (e7a) | 42.9% | 78.2% | **34.4%** | 55.0% | 30.8% | 73.3% (sample 619 / 1,044) | 0.714 | 0.487 |
| ModernBERT holdout-e5 | 45.6% | 83.8% | 26.7% | 44.4% | 48.7% | 79.6% (533 / 739) | 0.846 | 0.740 |
| brainVSS B2 | 43.0% | 77.9% | 13.2% | 19.8% | 70.6% | 48.6% (197 / 484) | 0.723 | 0.466 |
| mean of ModernBERT and B2 | 45.3% | 83.0% | 26.0% | 42.7% | 51.0% | 79.8% (501 / 689) | 0.856 | 0.707 |

**E7's margin as a confidence signal.** On the pool, by quartile of the margin between E7's best and second
candidate, E7's pick is accepted (known verdicts):

| Set | ≤ q1 | q1–q2 | q2–q3 | > q3 |
| --- | ---: | ---: | ---: | ---: |
| fresh f (q = 0.012, 0.046, 0.122) | 31.9% | 68.1% | 84.4% | 93.5% |
| nlu (q = 0.012, 0.048, 0.116) | 21.9% | 47.6% | 66.5% | 84.0% |

On S2 the margin separates the messages where spaCy and rVSS disagree (lowest quartile, 75.2% accepted on fresh f)
from the rest (95.3%). The margin ranks the risk, but even in its top quartile the pick is wrong 6.5% (fresh f) and
16% (nlu) of the time, far from the owner's operating point for single readings.

**Cost.** Reading a text costs E1's beam 8 with n-best 8 on the CPU: on fresh f, a median of 0.86 s and a mean of 1.56 s
per message, one thread. Then one batched GPU pass over 7.2 histories per message, a few ms per message. Scoring a
candidate costs one B0 compile (numpy, about 1 ms) and one cosine.

## What next (within the direction; not done)

- Round 2: read the training texts again with e7a and train on its own beams. On dev, reading again with e7a gave +1.7
  (challenge) and +3.5 (judged) points. The 16,000 training messages take about 1.7 hours of CPU decoding.
- Train on all 37,531 training groups (14,000 judged plus 2,000 others were used) and for more epochs. The training
  loss falls little after the first epoch on fixed beams.
- The reader's weights are the limit. A better reader (E1c's stack features, 53% exact against E1b's 47%) is the
  first lever, at about 10 times E1b's decoding time.

## What E7 does

**Targets (nothing learned).** S*(circuit) is compiled from the circuit exactly as B0 compiles a message
(`sstar.py`, from the holding tree `tree.mjs`, the same code as `b0/export-trees.mjs`). A word term is
`R_key ⊗ T_word ⊗ Z^(p − a_X) ⊗ f(w)`. A child or pointer term is `R_key ⊗ T_type(Y) ⊗ Z^(a_Y − a_X) ⊗ c(Y)`. Each wire
condenses to `c(X) = ρ(phase(C_X))`, and the message star is `ρ(phase(Σ_top R_top ⊗ T_type(Y) ⊗ Z^(a_Y) ⊗ c(Y)))`.
There is no learned target encoder.

**Soft reading: a weighted set of coherent stack histories.** The reader is E1's (`../e1/model.py`, unchanged), started
from `e1b-cont-s1`. Its beam (`../e1/decode.py`, beam 8, n-best 8, branching within 4 nats) reads the text alone and
keeps the distinct finished readings. Each reading is one coherent history of opens, closes, placements, claims and
gathers. The closes branch before condensation, so a closing constellation is condensed into its own parent in that
history. All histories are then teacher-forced through E1 in one batched GPU pass (`prep_inst.py` writes them as E1's
decision records, with `../e1/prep.py`'s code). That pass gives two things per history h:

- `log p(h)`: the sum of the log-probabilities of its decisions. These are the keys of words and closed
  constellations, claims, gathered conjuncts, the close gate, the open gate, the gather gate and the close atoms.
- `S_h`: B0's compile of h's structure, bottom-up with condensing. Each placed star's key is the route book's
  superposition `Σ_k π(k) R_k`, where π is the key distribution of the record that placed it (`aside` excluded).
  With a one-hot π this is exactly B0's S*.

The text's star is `S(text) = Σ_h w_h S_h`, with `w = softmax(log p(h))` over the message's histories: the completed
stars are mixed after the branching. It is computed once per text. Each candidate is then scored by
`cos(S(text), S*(candidate))`. Gradients reach the gates through the weights w, and the route book through w and π.

**Training** (`train.py`). Each message's loss is averaged within the message first, then over messages:

- attraction: the mean over accepted readings p of `1 − cos(S, S*_p)`;
- margin: the mean over (accepted, near miss) pairs of `τ·softplus((m + cos(S, S*_n) − cos(S, S*_p))/τ)`. Judged
  rejections weigh 1. One-edit variants weigh `--w-var`, because they are generated, not judged;
- gate supervision: an auxiliary term, E1's own losses on the forced accepted history, with a weight that decays.

During training the forced history of an accepted circuit is one of the message's histories (the beam plus the gold
history), so the loss can move probability onto it. At measurement only the reader's own beam is used.

## What is learned

Only E1's parts (2,504,327 parameters, as `e1b`: kinds, constellation kinds, route book, gates, close atoms), fine-tuned
from `e1b-cont-s1` (e7a: one epoch, 667 steps of 24 messages, 10.5 minutes on the GPU, 134,881 histories and 20.4 M records).
Nothing else is learned: the word stars, named key stars, type stars, positions, permutations and every S* are fixed.

## Simplifications (none silent)

| Part of the plan or of Astra's advice | In E7 |
| --- | --- |
| at each word, place it in every open constellation, weighted by probability | a weighted set of coherent histories (Astra): E1's final beam (8 readings, n-best 8, 7.2 distinct on average), mixed by history probability; a word lands in different constellations in different histories, not in every open constellation of one soft stack |
| expand every legal choice before pruning | E1's decoder branches only into the best two options of a decision (close/stay, open options, a word's key, a closed constellation's key or aside) within 4 nats; forms, claims and gathers are greedy; at most 3 opens per word |
| beam membership | discrete; the training histories were read once by E1b-cont before training (not refreshed during training); the held-out texts and dev (row "its own beam") were read by e7a |
| exhaustive enumeration on short texts | the decoder cannot enumerate; beam 64 with branching within 8 nats took 69 s per message, so beam 32 stands as the wide read |
| the forced accepted history | added to the message's histories in training only (beam plus gold), so the loss can move probability onto it; it is the first accepted reading oracle2 derives (423 of 38,827 training and dev messages have none); other accepted readings are targets only |
| the star of a history | B0's compile from E1's final tree of that history; E1 never points, so pointer terms (4% of circuits) are absent; a wire with no word or child takes E1's origin (its opener's position) where B0 takes its first pointer's origin; a key outside its wire's domain is left out (as B1) |
| keys | the route book's superposition `Σ π(k) R_k` (`aside` removed and renormalised) of the record that placed the star; the top key `R_top` is fixed |
| log p(h) | the sum of the history's own decision log-probabilities in E1's records, each clamped at −30; the decoder's declared constraints (masks) are not in the records, so log p(h) differs slightly from the decoder's score |
| S* | B0's compile, except that a pointer back to a wire whose star is being compiled (a cycle B0 cannot compile) is left out |
| training data | 16,000 of the 37,531 training groups (14,000 with a judged rejection, 2,000 without, random, seed 5); the groups hold every registry message with a judged rejection and 10% of the others; held-out texts (fresh f, nlu, also up to case and spaces) never written |
| negatives | judged rejections (corrections' originals are among them: a judge's correction stands beside the rejected original) and up to 6 random one-edit variants per accepted reading whose core no judge has seen; no mining of hard negatives after warm-up (Astra's point 4) |
| loss settings | margin 0.05, τ 0.02, variants 0.3, α 1: not tuned; tried on dev only: gate loss kept or dropped, variants 0 / 0.3 / 1, α, hard keys, one or three epochs |
| dev pools | generated variants count as near misses although nobody judged them |
| nlu | measured on a random 3,000 of the 15,983 labelled texts (decoding all would take about 6 hours on 3 processes); nlu has no registry verdicts, so the nlu run's own Codex verdicts of spaCy's and rVSS's circuits are used, plus the Codex sample of the choosers' unknown picks |
| judged-acceptable on the pool | a random sample of at most 300 unknown picks per chooser was judged; the rest is estimated at the sample's rate (±5.5 points on the rate at 95%) |
| ModernBERT holdout-e5 | its training data holds older judgements of 60 fresh-f texts (as in B2 and B3r) |
| seeds | one seed per setting |

## Files

| File | What |
| --- | --- |
| `tree.mjs` | a circuit as its holding tree (B0's export, as a function) |
| `sstar.py` | S*(circuit), B0's compile |
| `groups.mjs` | training and dev groups: accepted readings, judged rejections, one-edit variants; held-out texts never written |
| `gap.py` | step 1, the gap test of the circuit stars |
| `inputs.mjs` | the reader's inputs (words, marks; the forced accepted history's moves) |
| `prep_inst.py` | every history of a message as E1 decision records |
| `targets.py` | S* of every candidate of a set (groups, or a locked pool) |
| `e7lib.py` | history log-probability, soft stars, the mixture |
| `train.py` | training and dev measures |
| `unit.py` | the unit test: forcing an accepted circuit's history reproduces its S* |
| `pool.mjs` | the locked pools of a held-out set (spaCy, held-out rVSS, their one-edit variants) |
| `score.py` | the text star of every held-out message and its cosine to every candidate |
| `compare.py` | the choosers and verifiers on identical pools |
| `beams.py` | the forced star, beams of 4–32 on short dev texts |
| `run-verdicts.mjs`, `label-cores.mjs`, `judge-sample.py` | verdicts of a benchmark run's judging; the labels' cores; the Codex sample of unknown picks |
| `run.sh` | every command |
| `results/` | every measure below |

---

# Your earlier E7 advice (verbatim)

**Build E7 around a weighted set of coherent stacks.** Let the route book score every legal placement, keep competing stack histories alive, and form one text star from their weighted completed stars. Compute that star once per text and reuse it for every candidate. That last property directly addresses B2’s weakness on near misses.

I’d rank the work in this order by expected value per effort.

1. **Test whether the circuit stars distinguish the edits E7 needs to learn.** Freeze the circuit-star encoder, word stars, and random seed for the first experiment. For each accepted circuit \(p\) and same-text rejection \(n\), measure \(1-\cos(S_p^*,S_n^*)\), broken down by edit type. This is the chooser gap E7 would get if it landed exactly on \(S_p^*\). A zero gap means that pair is indistinguishable by cosine. A small gap identifies an edit on which even a faithful text star has little headroom. For texts with two or three accepted readings, also try the normalized mean of their stars as an oracle query and record which rejections outrank an accepted reading. These are cheap checks on both the representation and the proposed margin before training the reader.

2. **Branch before condensation and mix after it.** Each live history carries a stack and a log probability. At each word, score all legal destinations and structural actions from that history. Use conditional probabilities for dependent decisions, so a close acts on the stack produced by the preceding action. Give each action sequence a well-defined order. On a close, apply the existing circuit encoder’s condensation to that history’s child and insert the result into *its own* parent. Averaging children and parents independently would create combinations the reader never assigned probability to. As a unit test, forcing the actions of an accepted circuit should reproduce its reference star, including its normalization.

   Start with a beam of **8 histories**, ranked by cumulative route probability from the text alone. Expand every legal choice before pruning. At the end, normalize the retained probabilities, mix the completed unit stars with those weights, then normalize the sum to obtain \(S\). Gradients flow through the retained weights. Beam membership is discrete, so this is an approximation to the full soft read. On short texts, enumerate all histories and compare beams of 4, 8, and 16 against enumeration on **same-text candidate rankings**, as well as cosine between approximate and exact text stars. Track retained probability mass and the norm of the mixture *before* final normalization. Falling mass points to pruning loss. If enumeration itself produces a low-norm mixture and loses the same near-miss rankings, widening the beam won’t fix that blur. The stated 1024-dimensional capacity is a reason to run this test, not a beam-width formula.

3. **Train the cosine gap that the chooser actually uses.** Write \(s(c)=\cos(S,S_c^*)\). My first loss would average \(1-s(p)\) over accepted readings and add a smooth pairwise margin penalty, \(\tau\,\mathrm{softplus}((m+s(n)-s(p))/\tau)\), for accepted–rejected pairs from the same text. Average within each text first so a text with three readings or many generated edits does not dominate. This gives every accepted reading an attraction signal and keeps accepted alternatives out of the negative set. Use the gate labels to initialize the reader, then train on the star loss. Compare that with one run retaining a small, decaying auxiliary gate loss. Mask auxiliary decisions where the annotations admit multiple actions. Keep gate supervision only if it improves held-out near-miss choice. Gate accuracy alone cannot settle that decision.

4. **Mine the mistakes the current text star makes.** Start with explicit same-text rejections and corrections’ originals where the judgment establishes that the original was wrong. Canonicalize and deduplicate circuits against *all* accepted readings first. After warm-up, preferentially sample rejections that currently tie or outrank an accepted reading, while retaining some random judged rejections. Use one-edit variants to fill gaps in edit coverage. An attachment change can create another valid reading, so give a generated variant full negative weight only when a judgment or a reliable task constraint rules it out. Compare judged-only training with judged-plus-variants training on a fixed **judged** near-miss pool. That measures whether synthetic edits help with the owner’s actual chooser problem.

5. **Lock the evaluation pools and calibrate on development texts.** Split by source message before generating variants or mining. Keep corrections, paraphrase families where known, and every candidate for a message in the same split. Give E7, ModernBERT, and B2 identical deduplicated spaCy/rVSS candidate pools and the same tie rule. Report **accepted-candidate coverage**, **top-1 accepted on all texts**, and **top-1 conditional on coverage**. Score the natural generator pool separately from an accepted-plus-near-misses challenge pool. For verification, report pooled ROC AUC alongside the per-text fraction of accepted–rejected pairs ordered correctly, averaged over texts. The latter exposes the failure that a pooled AUC of 0.78 can conceal. Use paired uncertainty intervals resampled by text.

   Treat the **training margin** and the **verifier acceptance threshold** as separate quantities. Start with a shared margin, include zero in a small development sweep, and select by held-out development chooser accuracy. Report results separately for one, two, and three accepted readings, including how often the *lowest-scoring* accepted reading beats the hardest rejection. Top-1 alone can hide a reader that finds only the easiest interpretation. If deployment needs a yes/no verdict, fit the cosine threshold on development judgments at the desired operating point. The number of annotated readings is generally unavailable for a new text, so it should not be required to score one.

The first decisive comparison is the **forced accepted star, exhaustive soft read, and beam-8 soft read on the same short-text near misses**. Their score gaps tell you whether the first engineering effort belongs in the circuit-star representation, the learned route weights, or the stack approximation.