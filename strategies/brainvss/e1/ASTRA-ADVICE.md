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