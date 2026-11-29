You reviewed this project's brainVSS E1 reader before; your earlier advice is below, then what happened when it was applied. Do not run commands; answer in prose. Review the failures: are they real or due to how they were built/measured? What is the most promising next step for making brainVSS a competitive reader (or should it stay a verifier and rerank spaCy/rVSS readings)? Rank by expected value per effort, concretely.

=== EARLIER QUESTION ===
You are an expert in vector-symbolic architectures (VSA/HRR/FHRR), parsing (transition-based and span-based), and
calibrated uncertainty. Do not run commands; answer in prose with concrete, testable proposals, ranked by expected gain
per effort.

## Task
English user messages (assistant commands: calendar, documents, diagrams, drawing, plus general corpora) are formalized
into "syntactic circuits": a set of typed wires (clause, nominal, relation, coordination), each word on exactly one key
of one wire (verb, auxiliary, subject, complement, modifier, head, dependent, marker, conjunction, discourse...), wires
holding other wires (nesting), relations pointing from one wire to another (attachment), coordination of conjuncts,
occasional ellipsis/pointers. The circuit is a DAG, topologically sortable by levels (holding forms a tree; relations and
pointers add cross edges; about 6% of labels have a non-contiguous wire). A reader may return 1-3 circuits; success =
the judged-acceptable circuit is among them; confidently wrong single readings must be rare (target ≤ 2%).

## Readers and honest results (fresh 1% sample "f", 2,592 messages; texts held out from training unless noted)
- spaCy (pretrained transformer parser + hand-written writer rules): exact = label 78.1% webmeet / 87.6% general; judged
  acceptable (GOAL) 92.2% / 95.3%.
- rVSS (small model ~1.9M parameters: transition-based pilot over moves open/place/close/claim/gather/reopen/point; state
  = symbolic atoms + VSA stars of open/closed constellations; word kinds from letters/neighbours + station-HMM posteriors;
  beam 4). Held out: exact 67.1% / 72.3%, GOAL 86.6% / 88.1%. (Trained on the texts: exact 81%, GOAL 92% — memorisation.)
  Teacher-forced decisions held out: all 0.980, close 0.975, close at 2-3 words 0.956, open 0.971, open at 8+ words 0.889,
  coordination 0.924.
- Two readings (spaCy + held-out rVSS; one reading when they agree): label among readings 86.8% / 92.3%, single readings
  wrong 5.5% / 4.4%, mean readings 1.38 / 1.29.

## brainVSS (the book "Meaning as a Path": word stars = fixed random phase vectors; keys learned per word kind; a "route
book" of drawings proposes a word's address and they vote; cleanup against named role stars with a margin; recursion by
condensing a closed constellation into one star placed in its parent; trained by per-wire cos(S, S*) + key CE)
- B1 route book with the grouping given (five drawings: from the opener, pair of kinds with the previous member,
  path-integrated position, backward claim, beacon of empty keys; each with distance; vote with learned per-kind weights;
  cleanup): keys right 97.31% vs 95.80% for a logistic control; 75% of messages with all keys right vs 57%.
- B2 verifier (features from replaying a candidate's grouping through the route book: min key log-prob, disagreement,
  per-wire cos, residual; logistic): AUC 0.778 for spotting bad circuits (ModernBERT cross-encoder 0.829; mean 0.856);
  9-17 ms/circuit on CPU. As a chooser among ~10 near-miss candidates it fails (15% exact; ModernBERT 30%); between the
  spaCy and rVSS circuits only, mean of both verifiers is right 84.6% (spaCy 80.7%, rVSS-trained 81.3%).
- B3 (our addition: route-book vote scores added to the rVSS pilot's receiver choice): +0.08 overall, +3.1 on
  coordination, stop rule failed.
- B3c (span critic over condensed group stars + context star, CKY chart, structured hinge, K-best chart): 36.5% exact
  grouping (rVSS-trained 84.4%); 76% of v1 errors were critic errors (wrong grouping scored ≥ gold); spans lacked type and
  keys.
- E1, the book's reader made recursive (2.5M learned parameters): walk left to right; a close gate tests the top
  constellation; a closing constellation is placed in the one below (route book over holder keys + R_aside) or held
  aside; an open gate (one number per word kind + key-value memories over (opener, incoming) and (previous member,
  incoming) with distance + the beacon state of empty keys) picks nothing/nominal/relation/clause/coordination; a new
  constellation claims held-aside stars; the word is placed by B1. Trained teacher-forced: key CE + per-wire 1 - cos with
  soft receivers + gate losses + close atoms. Results held out: valid 98.9%; exact 47.7% / 52.7% (rVSS 67.1 / 72.3);
  grouping exact 55.1% / 62.9%; teacher-forced decisions all 0.957 (rVSS 0.980), close at 2-3 words 0.922 (0.956), open
  at 8+ 0.838 (0.889), coordination 0.815 (0.924). Gates alone: close 97.2%, open 98.8%. Without gate losses the cosine
  does not penalise wrong opens (open gate right on 69% of non-opening words). First wrong decision on dev: close gate
  shuts a nominal before a relation that should attach to it (321), stays open where it should close (191), relation
  ambiguity (185), word keys (270). The gate sees only the tested constellation (opener, last member, empty keys) and the
  incoming word, not the holder/stack; rVSS's view includes parent and stack. Not exposure bias (TF 42.0% all-correct vs
  free 40.9% exact on dev). Reopen/point not built (4.4% of labels). 1-3 readings from E1's own beam margins: at delta 0.5
  label among readings 51-57% with 39% of single readings wrong; ≤ 2% single-wrong unreachable (delta 4: 8.2% with 2.7
  readings).

## Constraints from the owner
No hand-written word lists naming nouns/adjectives (function words only); punctuation is evidence, never a rule; brainVSS
should stay faithful to the book's mechanisms (stars, keys, drawings, vote, cleanup, gates, held-aside, beacons,
condensing), but may be extended where the book is silent; small and fast (CPU decoding); the owner trusts brainVSS
conceptually more than rVSS and wants it to become a reader; train on the dataset (~240k messages, mostly webmeet
templates + 65k general), measure on held-out fresh samples.

## Questions
1. What are the 3-5 most promising changes to make E1's grouping (attachment/close decisions, coordination) competitive
   with rVSS while staying in the VSA/book spirit? Be concrete (what the gate sees, how it is encoded as stars, losses).
2. How should brainVSS produce 1-3 readings with well-calibrated confidence (≤ 2% confidently wrong singles), given that
   raw beam margins are poorly calibrated? (e.g. which features, calibration method, use of B2/ModernBERT, agreement with
   spaCy/rVSS.)
3. Is there a better way to use VSA algebra to score "jumps between levels" (attach to which open constellation at what
   depth) in one step, and to train it so wrong opens/closes are penalised?
4. Anything in our measurement or training setup that looks wrong or wasteful?

=== YOUR EARLIER ADVICE ===
I would start by giving E1’s close gate two things it currently lacks: **the holder’s state and a competing destination for the incoming material**. The 321 premature nominal closes and 191 missed closes make “always keep the nominal open a little longer” a poor fix. The decision the gate needs to learn is whether the incoming word or relation fits *this nominal better than its holder*. You can test that hypothesis while keeping B1, the transition inventory, and the decoder fixed.

## 1. Changes to E1, ranked by expected gain per effort

| Rank | Change | Implementation and first test |
|---|---|---|
| **1** | **Give the close and open gates stack context and short lookahead.** | For the top wire, its holder, and optionally the next ancestor, bind separate role stars to wire type, opener, last lexical member, last condensed child and its holder key, and the empty-key beacon. Normalize each wire summary before binding it to a depth star. Give the gate separate route-book drawings from the incoming word kind to the top and to the holder, including each destination’s best key vote. Add a separate drawing from the next one or two observed word kinds. Learn the drawing weights. Test **holder only**, then **holder + lookahead**, on the same dev messages. Count both directions of close error as well as free-decoded grouping. |
| **2** | **Train keep, close, and open against the structural alternatives they compete with.** | At a boundary, score legal local continuations such as “keep nominal, open relation under it,” “close nominal, open relation under holder,” and “keep nominal, place word directly.” Reuse E1’s gate logits, holder-key votes, and beacons. Train a local softmax over the alternatives. Give gold-equivalent continuations combined probability when the annotation admits several action sequences. Keep B1 key CE and the per-wire cosine as auxiliary losses. Start with the top and holder only, so this experiment measures the value of competition without changing deep-stack search. |
| **3** | **Add a coordination drawing that compares candidate conjuncts.** | Keep an addressable trace of the most recent eligible sibling, whether open, condensed, or held aside. Encode its type, occupied-key pattern, and holder key. Compare it to a tentative incoming conjunct built from the current word and short lookahead. Vote separately on conjunct compatibility and sharing a holder. Train against nearby ordinary modifier, attachment, and wrong-sibling alternatives. Punctuation and conjunction kinds contribute learned votes. Measure exact conjunct membership and holder attachment, alongside coordination decision accuracy. E1’s 0.815 versus rVSS’s 0.924 makes this a focused target. |
| **4** | **Add an explicit depth-addressed receiver choice, then extend it to held-aside addresses.** | Score all legal stack receivers in one pass as described below. First enable jumps that E1 can already express as a sequence of closes. This isolates the scoring benefit. Then use an oracle replay to identify which remaining gold circuits need reopen or point, and add those moves in order of recoverable errors. Report the measured representability ceiling. The 4.4% affected-label figure and the 6% discontinuity figure describe different properties and should not be added. |

For rank 1, I would retain the individual drawing votes as gate inputs. A single pooled context star can hide the exact distinction you want to learn: both destinations may look plausible, with only one offering a plausible **key**. For rank 2, keep the locally plausible wrong attachment in the loss even when its resulting word keys are excellent. That gives the model a structural error signal precisely where the cosine objective was forgiving.

## 2. Producing one to three readings

**Calibrate the probability that the proposed singleton is judged unacceptable.** First fix what counts as “the same circuit” by canonicalizing wire IDs and equivalent construction orders while preserving meaningful attachment and pointer differences. Then use three stages.

1. **Generate a small, diverse pool.** Keep beam alternatives that differ at a consequential attachment, coordination, or close decision. Deduplicate final circuits before computing margins or agreement. On development data, measure the fraction of messages with an acceptable circuit anywhere in this pool. That is the ceiling for any selector using it. Measure it separately for E1 alone and for E1 plus spaCy/rVSS so that gains from making brainVSS a reader remain visible.
2. **Choose the first circuit and estimate its risk.** Start with a small logistic model trained on out-of-fold predictions. Useful features are B2’s weakest key score and drawing disagreement, the weakest structural decision score, the gap to a *structurally distinct* alternative, the depth and type of the disputed attachment, message length, and which readers agree on the entire circuit. Fit on human acceptability judgments, including agreements. Agreement is informative, but shared errors are exactly the cases that determine singleton safety. Test ModernBERT as a second pass on disputed cases and calibrate that complete routing policy. Its reported performance supports trying it on a short list; the ten-way chooser results give little reason to spend CPU scoring a large pool with it.
3. **Set and verify the release threshold.** On a policy-selection split, choose the threshold giving the most singles at the desired risk. Freeze the whole policy, then audit it on an independent judged split. I would define the target as \(P(\text{unacceptable}\mid\text{one reading emitted})\leq 0.02\), and report singleton coverage beside it. Use a one-sided 95% upper bound. For scale, with independent singleton cases, **zero errors in 149** just clears 2%; observed errors require more cases. If the target must hold separately for webmeet and general, each needs its own evidence. Near-duplicate template instances should not be counted as independent evidence for generalization to new templates.

Below the singleton threshold, choose the second reading by its estimated chance of being acceptable **when the first is wrong**, and the third by its chance of rescuing a miss by the first two. A practical first version is a held-out table of rescue rates by reader pair and disagreement type, with sparse cells pooled. This directly rewards complementary readings. Report judged top-1/2/3 coverage, mean readings, singleton coverage, and conditional singleton error. If the audit supports very few singles, that is the operating point the current reader has earned. A wider beam by itself cannot certify a safer one.

## 3. A VSA score for jumps between levels

Give each open wire a **content address** for matching and a **depth address** for executing the move. For example, with FHRR binding \(\odot\), construct a receiver signature

\[
K_j=\operatorname{norm}\!\left(
r_{\rm type}\odot t_j+
r_{\rm opener}\odot o_j+
r_{\rm last}\odot m_j+
r_{\rm beacon}\odot b_j+
r_{\rm holder}\odot h_j
\right).
\]

Here \(b_j\) encodes the available keys, and \(h_j\) summarizes the holder context. Construct a query \(Q_a\) from the incoming word or condensed child and its context, with a learned drawing for action \(a\). Train that drawing to predict what a compatible receiver signature looks like. Score each legal action and depth with

\[
s(a,j)=w_a\,\mathrm{Re}\langle Q_a,K_j\rangle
       + v_{\rm key}(a,j)+v_{\rm distance}(a,j),
\]

where the last two terms are learned route-book votes for receiver-key fit and distance. Keep the signatures in a short indexed stack and score them together. This is one receiver decision with \(O(DL)\) work for vector dimension \(D\) and \(L\) open levels. A depth-bound superposition \(\sum_j d_j\odot K_j\) is also a book-faithful memory to test, but unbinding a slot introduces interference. The explicit stack gives you a clean CPU baseline and preserves the identities of two similar open nominals.

Define precisely what a jump executes. A jump to an ancestor can close the intervening wires only when their holder placements are determined. If closing a child still leaves a choice between a holder key and held-aside storage, score that choice in the continuation or leave it as a separate move. Likewise, opening a new relation under receiver \(j\) must compete with placing the word directly there. Train on legal **action–receiver pairs**, with the wrong adjacent depth, premature close, missed close, and spurious open present as competitors whenever legal. A wrong open then loses probability at the boundary where it occurs, even if a later constellation reconstructs a good star.

## 4. Measurement and training changes

- **Put the main baselines on one judged endpoint.** The two-reader 86.8%/92.3% numbers are *label among readings*. The spaCy 92.2%/95.3% numbers are *judged acceptability*. They cannot establish the judged gain from adding a reader. Blind-judge the union of distinct outputs per message once, allowing multiple acceptable circuits. Use those judgments for paired comparisons and rescue rates. Also give the numerator and denominator for the existing “single readings wrong” percentages.
- **Measure where the gold path is lost.** On the same held-out texts, run oracle replay for representability, teacher-forced ranking of the gold continuation, survival of an acceptable path in the beam where known, and free-decoded final grouping. Break out nominal-before-relation, coordination, long opens, and discontinuous wires. The 98.8% aggregate open accuracy can improve while rare consequential opens get worse. The reported 84.4% rVSS grouping number is marked “rVSS-trained”; obtain a matched held-out grouping baseline before using it as the competitive target.
- **Separate fresh texts from fresh constructions.** Keep a deployment-like fresh sample, and add a template-family-held-out slice for webmeet. Report both domains separately and use paired, template-clustered uncertainty estimates where appropriate. Reserve the final judged audit for the frozen reader and calibration policy.
- **Defer broad search and exposure-bias training.** The small teacher-forced/free gap makes them lower priority, although those two figures count different events. First test whether the gold attachment rises above its nearest wrong competitor on the *gold prefix*. If it does and still falls out during decoding, beam diversity or training on reached states has a specific failure to fix. Track end-to-end CPU time per message, including every verifier call.

The first experiment I would run is the **top-versus-holder drawing with unchanged moves, beam, and B1 weights**. Its success criterion is fewer premature nominal closes *and* better held-out grouping without a compensating rise in missed closes. That result would tell you whether the next investment belongs in richer receiver evidence, the joint structural loss, or search.
=== WHAT HAPPENED (E1c, from the agent's report) ===
## E1c in one paragraph (2026-11-29, evening)

Following Codex gpt-6.2-astra's advice (section "E1c" below): giving the gates the holder, the next ancestor, the route
book's votes in top and holder and two words of lookahead (rank 1) **meets its success criterion but gains little**:
against a control with the same extra epoch, premature nominal closes −12% and missed −7% on dev, grouping +1.2 points on
dev and +2.7 on fresh f, exact +0.5 on dev and +2.4 on fresh f. The local softmax over structural alternatives (rank 2)
**makes the reader worse** in both forms tried (raw logits 22.3%, normalised 35.3% exact on dev, against 42.5%). The
coordination drawing (rank 3) does not change coordination. Best on dev, `e1cc`, reads fresh f at **53.1% (webmeet) /
55.7% (general) exact**, against 67.1% / 72.3% for the held-out rVSS.

## Bottom line (E1, first runs)

On fresh f (texts held out of every brainVSS training), the reader **as the book describes it, made recursive,
works end to end but reads far worse than the held-out rVSS**: 47.7% exact on webmeet and 52.7% on general (`e1b`, the
setting chosen on the dev split), against 67.1% and 72.3% for the held-out rVSS on the same texts and the same labels.
Valid circuits 98.9%. Under teacher forcing its decisions are right 95.7% of the time against 98.0% for the held-out
rVSS (2.3 points per decision, which compound over a message). Its 1-3 readings from its own margins do not reach the
owner's operating point (single readings wrong ≤ ~2%): at the dev-chosen delta (mean 1.35 readings) the label is among
them in 51-57% of messages. With spaCy as the second reading (the two-reading rule), it holds the label in 82.0%
(webmeet) / 90.3% (general) of messages, against 86.8% / 92.3% with the held-out rVSS. Without the gate losses (DESIGN's
B4) the gates learn something from the cosine alone (close 88%) but the open gate learns to open far too often
(right on 69% of the words that open nothing): 6% of messages have every decision right, unusable as a reader.

## Results on fresh f

Fresh sample f: 2,592 texts (webmeet 1,892, general 700), every one with a label (labels read on 2026-11-29); 2,581
have labels the oracle can turn into moves (grouping and keys are counted on those). All E1 numbers are free running
(beam 8, n-best 8, branching within 4 nats), decoded on the CPU. The held-out rVSS (`../b3/`, a19b's recipe without
the fresh-f texts, epoch 8, `rvss-nf.jsonl`) is measured again here against the same labels (`results/rvss-nf-two-readings-same-labels.json`;
the README of B3 reported 67.4 / 72.3 with the labels of 2026-11-28).

**One reading** (`results/*-fresh-f-b8n-measure.json`):

| Reader | Area | Valid | Exact circuit | Grouping exact | Grouping with types | Word keys right | Word places right | Messages with every word place right |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| E1 `e1b` (chosen on dev) | webmeet | 98.9% | **47.7%** | 55.1% | 55.0% | 95.3% | 80.0% | 55.0% |
| | general | 98.9% | **52.7%** | 62.9% | 62.5% | 94.1% | 84.5% | 60.2% |
| E1 `e1-s1` (2 epochs, as first designed) | webmeet | 98.6% | 43.8% | 52.7% | 52.7% | 94.2% | 77.8% | 51.6% |
| | general | 98.1% | 44.6% | 54.6% | 54.4% | 92.2% | 80.3% | 50.7% |
| held-out rVSS (epoch 8) | webmeet | | **67.1%** | | | | | |
| | general | | **72.3%** | | | | | |
| spaCy | webmeet / general | | 77.7% / 87.6% | | | | | |

(Grouping exact: the multiset of the wires' word sets, each wire's set the words of its subtree, as B3c. Word places:
the same key in a wire with the same word set. The held-out rVSS's grouping and keys are not computed: its outputs are
circuits, not moves.)

**The two-reading rule** (one reading when spaCy's circuit and the reader's have the same normal-form core, else both;
`../b3/two-readings.mjs`):

| Reader with spaCy | Area | Label among the readings | Single readings wrong | Mean readings |
| --- | --- | ---: | ---: | ---: |
| E1 `e1b` | webmeet | 82.0% | 4.5% | 1.54 |
| | general | 90.3% | 4.3% | 1.47 |
| E1 `e1-s1` | webmeet | 81.2% | 4.9% | 1.57 |
| | general | 89.7% | 3.5% | 1.55 |
| held-out rVSS | webmeet | **86.8%** | 5.5% | 1.38 |
| | general | **92.3%** | 4.4% | 1.29 |

**1-3 readings from the reader's own scores** (owner's addition; `readings.mjs`): every distinct valid circuit of the
final beam whose total log-score is within delta of the best, at most 3. Delta chosen on the dev split (2,443 training
messages never trained on): the largest delta with mean readings ≤ 1.4 is **0.5** (dev: label among 44.2%, single
readings wrong 47.4%, mean 1.35); no delta reaches single readings wrong ≤ 2% on dev (8.2% at delta 4, with 2.72
readings). On fresh f (`results/e1b-s1-fresh-f-b8n-readings.json`):

| E1 `e1b`, delta | Area | Label among the readings | Single readings wrong | Mean readings |
| --- | --- | ---: | ---: | ---: |
| 0 (one reading) | webmeet / general | 47.7% / 52.7% | 52.2% / 47.2% | 1.00 / 1.00 |
| **0.5 (chosen on dev)** | webmeet | **51.3%** | 39.4% | 1.36 |
| | general | **56.9%** | 36.1% | 1.34 |
| 2 | webmeet / general | 57.3% / 62.1% | 11.6% / 16.7% | 2.14 / 2.04 |
| 4 | webmeet / general | 58.5% / 64.4% | 2.8% / 10.0% | 2.64 / 2.65 |
| 0.5, with spaCy's circuit added (not chosen on dev: spaCy has no dev circuits) | webmeet | 82.9% | 3.0% | 1.79 |
| | general | 90.6% | 2.8% | 1.74 |

The reader's margins are informative (the label enters the readings as delta grows, and single readings get more
reliable) but they are not sharp enough: where the reader is sure it is still often wrong, so the margins alone cannot
give few readings with almost no wrong single ones. Not re-ranked by B2 (not built).

**Decisions under teacher forcing** on the 66,844 gold moves of fresh f, counted as rVSS counts them (a move is right
when every E1 record it needs is right: e.g. a gold place needs the close gate's "stay", the open gate's "nothing" and
the key; a gold open needs the type and, when that constellation closes, its place in the holder; a gold close its gate
and its atoms). Full table: `results/teacher-forcing.md`.

| Decision | n | rVSS control (2 epochs) | held-out rVSS (8 epochs) | E1 `e1-s1` / `e1-s2` (2 epochs, two seeds) | E1 `e1b` (4 epochs) | E1 no gate losses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| all | 66,844 | 0.9771 | 0.9800 | 0.9479 / 0.9457 | **0.9571** | 0.8194 |
| place | 27,232 | 0.9878 | 0.9901 | 0.9665 / 0.9639 | 0.9739 | 0.7334 |
| close, all | 18,822 | 0.9723 | 0.9752 | 0.9376 / 0.9380 | 0.9473 | 0.8374 |
| close at 2-3 words | 4,222 | 0.9522 | 0.9555 | 0.9083 / 0.9109 | 0.9216 | 0.6852 |
| open, all | 18,164 | 0.9683 | 0.9713 | 0.9387 / 0.9349 | 0.9503 | 0.9219 |
| open at 8+ words | 566 | 0.8763 | 0.8887 | 0.8057 / 0.7650 | 0.8375 | 0.8516 |
| claim | 1,932 | 0.9902 | 0.9943 | 0.9783 / 0.9777 | 0.9845 | 0.9731 |
| coordination | 562 | 0.9235 | 0.9235 | 0.8114 / 0.7883 | 0.8149 | 0.7349 |
| reopen, point | 132 | 0.73 | 0.79 | 0 (not built) | 0 | 0 |

The gate decisions alone (E1's own records, `e1b`): close gate right on 97.2% of the 34,636 tests (95.8% where the
gold closes, 97.8% where it stays), open gate on 98.8% of 48,539 (99.6% where nothing opens, 97.5% where something
opens, type included), a closed constellation's place or aside 99.4%, claims 97.9%, close atoms 94.0%. Messages with
every move right under teacher forcing: 48.6% (`e1-s1` 43.8%). Mean per-wire cosine 0.77 (`e1-s1` 0.55; B1 0.63).

**Without the gate losses** (`e1-nogate-s1`, DESIGN's B4): the cosine alone teaches the close gate to 88.0% (76.5%
where the gold closes) and the open gate to open: right on 98.5% of the words that open something but on only 69.0% of
the words that open nothing. Why: in the soft receivers a word wrongly opening a new constellation only lowers the
weight of its gold term; it adds no wrong term anywhere (a constellation that does not exist in the label has no
`C*` to be compared with), so opening is cheap for the cosine. The book's gates emerged in its repository where every
word lands in one chart; with one constellation per wire, "open" needs a cost the per-wire cosine does not give.

## Why the book's reader falls short here, with evidence

Where `e1b` goes wrong first in free running on the dev split (greedy, 2,443 messages, 1,016 exact; never fresh f):

| First wrong decision | Messages |
| --- | ---: |
| close gate closes where the label stays and opens a new constellation (mostly: a relation that should hang on the nominal before it) | 321 |
| a word's key | 270 |
| close gate stays (and opens inside) where the label closes (the converse attachment) | 191 |
| relation ambiguity (`attachment=ambiguous`) | 185 |
| type of a new constellation | 122 |
| where a closed constellation goes (key or aside) | 89 |
| open gate opens where the label places, or the converse | 88 |
| the label needs reopen or point (not built) | 59 |
| clause form | 31 |
| claim | 24 |
| other | 75 |

1. **Attachment is the main loss, and the book's gate cannot see what decides it.** Half of the first errors are the
   choice between closing a nominal before a relation or keeping it open (whether "on Monday" hangs on "meeting" or on
   "book"), plus its ambiguity mark. The book's gate is a number per word kind; DESIGN made it a gate on the pair
   (opener, incoming star). E1 gives it the pairs (opener, incoming) and (previous member, incoming) and the beacon
   state of the tested constellation, but not the holder (the verb of the clause around the nominal) nor the words
   after the incoming one beyond the kind window. rVSS's pilot sees the parent, the stack, the last closed constellation
   and the stars held aside as parts of its view, and is 3.4 to 3.8 points better on closes at 2-7 words (held-out rVSS against `e1b`).
2. **Not exposure bias.** On the dev split 42.0% of messages have every decision right under teacher forcing and 40.9%
   are exact in free running (fresh f: 48.6% and 49.0%): the reader loses little to its own earlier errors; it loses
   on the single decisions (2.3 points per decision below rVSS), which compound over the ~26 decisions of a message.
3. **Without gate losses the cosine does not price "open"** (above): DESIGN's soft receivers reach the gates, but the
   per-wire cosine has no term for a constellation the label does not have.
4. **Reopen and point are outside the book's mechanism** (4.4% of the fresh-f labels need them).
5. **The keys themselves are fine**: word keys 95% right in free running, 97.4-98.0% under teacher forcing (B1 97.3%).

## Smoke test (CPU, `run.sh smoke`)

2,000 training messages, 320 steps of 64 messages, 3 threads, 433 s; teacher forcing on 512 fresh-f messages: 86.6% of
the moves right; 40 dev messages decoded with beam 4: 90% valid, 2.5% exact, word keys 79.5% (`results/smoke-*.json`).
The smoke test only checks that every part runs; the numbers above are from the GPU runs.

## Runs

| Run | What | Training |
