[Home](../README.md) › [brainVSS](README.md) › What failed as tried

# What failed as tried, and why

This page: the brainVSS experiments that did not work as built (r0, r0b, B3, B3c v1 and v2, B3r, the E1S screens,
and the trials since 2026-12-01), each with what it was, its result and its cause. "Failed as tried" means the experiment as built; some are worth retrying (see
[The plan](plan.md)). Kind: Reference.

All measured on fresh sample f (2,592 messages: 1,892 webmeet, 700 general). The common thread: **grouping**
(which words form a wire) is where brainVSS loses; placement (keys) works.

## r0: a19b's grouping with B1's keys

**What.** A quick reader from what existed: the grouping from rVSS a19b's decoding, every key from the B1 route
book, read one star at a time. Decoding only.

| Reader | Exact |
| --- | --- |
| a19b alone | 81.33% |
| r0 | 64.24% (87.5% valid) |
| r0, else a19b | 72.41% |

**Causes.** (1) a19b had seen every fresh-f text in training; B1 had not, so the comparison favoured a19b. (2) Each
star's key was chosen alone, without the schema's rules per wire: 324 invalid circuits (a required key missing,
a one-value key repeated, a fragment with a verb). Judged, r0 reached GOAL 87.0% (webmeet 88.7%, general 82.6%).

## r0b: r0 with keys chosen jointly per wire

**What.** Astra's retry ([r0b/README.md](../../strategies/brainvss/r0b/README.md)): groupings and B1's scores frozen;
each wire takes the best-scoring assignment that is legal for its type (exact search). Two groupings: the held-out
rVSS's, and the labels' own.

| Grouping, keys | GOAL all (webmeet / general) |
| --- | --- |
| rVSS, own keys | 87.0% (86.6 / 88.1) |
| rVSS, B1 joint | 80.2% (81.1 / 77.7) |
| Label, B1 joint | 88.7% (90.6 / 83.6) |

**Result.** Valid circuits rose from about 91% to 99.5%, GOAL by +4.2 and +5.9 points, but about half of the newly
valid circuits are still wrong. **Cause.** B1's choice of key per star: 97.5% right per star, yet only 78% of
messages have every key right. On the same grouping, swapping B1's keys for rVSS's turned 183 rejected circuits into
accepted ones (6 the other way). Keys must be read together with the grouping, not decoded afterwards.

## B3: the vote chooses the receiving wire

**What.** rVSS's pilot with B1's drawings computed in every candidate receiver; their margin and agreement enter
the decision as learned evidence. An addition of this project, not the book's. Stop rule stated in advance: open at
8+ words +2 points over a19b and close at 2-3 words +1, in three seeds.

**Result.** A first run beat its control by 5.5 points: a **leak** (candidates summarised from the final gold tree).
After the fix: against the fair control (same pilot, no vote, no fresh-f texts) all decisions +0.08 points, open at
8+ +1.18 (inside the seed spread), close at 2-3 +0.07; coordination +3.1. **Stop rule failed in all three seeds.**
**Cause.** The book does not group by vote; it groups by gates, held-aside stars and beacons. The vote adds little
once the pilot has scored the move.

## B3c: the constellation critic (v1, v2)

**What** ([b3c/README.md](../../strategies/brainvss/b3c/README.md)). Owner's proposal: a classifier reads the star
of any candidate group of words plus a context star and gives P(the group is a real wire); a chart over spans picks
the best grouping (as span-based constituency parsers do). v2 trains over whole groupings (structured hinge, K-best
chart, judged labels weigh 3).

| Measure | Result |
| --- | --- |
| AUC, generated | 0.972 (bag of words 0.935) |
| AUC, rejections | 0.847 |
| Exact, v1 | 29.8% |
| Exact, v2 (3 seeds) | 36.5% |
| a19b / spaCy | 84.4% / 83.4% |

**Causes.** In three of four v1 failures the critic itself prefers the wrong grouping (with v2 search errors fall to
4%, so what remains is the critic's). Spans have no type or keys; there is no learned encoder; the schema is not a
plain span tree (167 fresh-f labels have a non-contiguous wire). And a **label-convention drift**: one group over a
whole multi-sentence message in 37.3% of agreement labels and 26.0% of judged training labels, but 6.3% of fresh-f
judged labels. Parked.

## B3r: few candidates, chosen by verification

**What** ([b3r/README.md](../../strategies/brainvss/b3r/README.md)). Owner's proposal: the reader proposes about ten
candidates (spaCy, a19b's n-best, one-edit variants) and the verifiers choose (parse reranking).

| Question | Answer |
| --- | --- |
| Label in candidates | Top 2: 96.7%; top 10: 97.5% |
| Chooser among ~10 | ModernBERT 29.5%, B2 14.7%, mean 31.3% |
| spaCy or a19b only | Mean of the two verifiers 84.6% | (inflated: a19b had seen the texts; with held-out rVSS no net gain, see E1d)
| Reranker | 82.9% |

**Causes.** The verifiers were trained to flag a suspect circuit, not to rank near misses: deep n-best hypotheses
score as high as the label or higher. The selective rule's thresholds did not transfer from fresh e to fresh f
(single readings wrong 1.5% to 4.4%). The by-product that worked: give both readings when spaCy and rVSS differ
([The two-reading rule](../validation/two-readings.md)).

## The beacon as a confidence signal

Seven features from the beacon's own reading added to B2: AUC 0.778 to 0.781. No information beyond the guided
score; parked as a general confidence feature.

## E1S screens: wire stars for the gates (first try), the head re-keyed at close

**What.** Two changes against E1's weak close and open decisions, each screened at an equal budget against the same
continuation with nothing new (470 steps from `e1l-k3`; dev split, never trained on). S1 (`train.py --starread 4`): the
gates also read the open wire's, the holder's and the last closed wire's stars, bound with the incoming word's kind,
against learned prototype stars, with part weights starting at 0. S2 (`decode.py --relax-head --rekey-head`): a nominal
with no head may close, its close gate asked on the state where its most head-like word is already the head.

| Screen | Dev table: close / open / key errors | Messages fixed / broken on dev500 (grouping) |
| --- | --- | --- |
| base | 835 / 517 / 458 | - |
| S1 wire stars | 852 / 496 / 478 | 17 / 14 (p = 0.72) |
| S2 head re-keyed (decode of `e1l-k3`) | - | 3 / 10 |

**Causes.** S1: not a test of the idea. The part weights stayed at about 0.01: with weights at 0 the prototypes get no
gradient, and the weights' own gradient has no direction at random prototypes. To be screened again on the new base
with a readout that starts at zero and learns at once (a zero-start linear map). S2: the gate was never trained on a
re-keyed state, and closes wrongly more often than it repairs. Closed. Details: [E1S.md](../../strategies/brainvss/e1/E1S.md).

## Since 2026-12-01

Each was measured against a matched model (same start, one difference) unless stated. Model names are explained in
[The models](models.md).

| Tried | Result and cause |
| --- | --- |
| Fixed whole-message stars, `--msg-star` (2026-12-01) | A tie with v8b-ls on known verdicts; not continued. The fixed stars predicted nothing beyond a bias. |
| One softmax over close, place and every open type, `--one-softmax` | Worse at one epoch: dev every move right 58.91% → 57.25%. Scores of different decisions have no common scale (as Astra said of E1c's local softmax). |
| Wire stars read linearly by the gates, `--starread-lin` | A small gain (dev 55.81% → 56.63%), smaller than `--loss-share`; not continued. |
| Higher learning rates late in training (v7c-k15lr) | Worse: dev 56.42% → 52.83%. |
| Two passes of message attention (v10-ka2-k5, k6) | Official v1 88.69% / 92.06% and 88.06% / 92.75% against c6's 90.12% / 93.31%. Trained from scratch, so not a matched test of the idea. |
| More epochs on the same records (c8, c10, c16) | c8 and c10 fell on dev; c16 gave no net gain on official v3. |
| Agreement with rVSS in the first-reading ranker | Dev held-out half: 24 fixed, 31 broken (c9). Not installed. |
| More judged labels at K = 3 (c12) | NLU 89.6%, real pieces 65.4%: no gain over c11. |
| Long and targeted labels (c15) | Better on 21-40 words (+1.9 points), worse on short pieces; real pieces 69.0% → 68.2%. |
| Finer pieces with the DeepSeek style token (c17) | Below c17ns on both parts (NLU -7, real pieces -27). Coarser pieces were better training data. |
| Pieces cut by code from the gold circuits (c18) | Level with c17ns (NLU -6, real pieces -15, normal text +7). Clean pieces are not better than the cutter's. |
| The tiny cutter learned from circuit cuts, end to end | 81.8% exact cuts on held-out text, but end to end 26-34% against 28-36% for tiny-it2. Finer cuts give brainVSS more short fragments. |
| Larger vectors, D = 2048 | Not run: the capacity check found no saturation at D = 1024. |
| spaCy's circuit as a label whenever DeepSeek accepts it | Dropped: DeepSeek accepted 14 of 50 circuits Codex had rejected. |

Changes dropped only as ties or within noise were revisited on 2026-12-06 (owner rule: stack small gains of positive
sign): [the revisit table and c23](../../eval-results/2026-12-06-noise-revisit/README.md).

---

Next: [E1 and E1c: the book's reader](e1.md) · Up: [brainVSS](README.md)
