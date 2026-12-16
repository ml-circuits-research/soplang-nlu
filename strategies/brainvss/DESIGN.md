# brainVSS: the full route book of "Meaning as a Path", made recursive

This page: the design of brainVSS, a new strategy beside rVSS: what it keeps from the book and the original repository, what it adapts so that it works constellation by constellation, why the drawings and their vote should work here when they gave nothing inside rVSS, and how it serves as a writer, a verifier and a source of text embeddings. Kind: Explanation (design). Status: first draft, 2026-11-28; nothing is built; rVSS is not changed.

Words used here: the book's words (star, key, constellation, route book, drawing, pilot, atlas) with their technical names given once, as in [The story](../../docs/rvss/story.md) and [Mechanics](../../docs/rvss/mechanics.md). Vectors are FHRR phasors, D = 1024: binding `⊗` is the elementwise product, bundling is the sum, `phase` brings a sum back to unit modulus, `sim(x, y) = Re⟨x, y⟩ / D`, cleanup is the nearest item of a candidate list. "Wire" is one line of a SOP circuit (clause, nominal, relation, coordination).

## 1. Purpose, and how brainVSS differs

The original reader (`vsa-semantic-space`) was built on an idea from Hawkins' Thousand Brains theory ([Hawkins, Ahmad and Cui 2017](https://doi.org/10.3389/fncir.2017.00081); [Lewis et al. 2019](https://doi.org/10.3389/fncir.2019.00022)): several reference frames each propose where the current input sits, they vote, and displacement cells (learned moves between locations) carry a location from one input to the next. In the reader, each **drawing** is such a reference frame proposing an address for the word, the learned keys are the displacements, and the vote is the sum of the drawings. rVSS kept the book's representation (constellations, condensing, atlas) but its pilot places words by a classifier over its moves; the drawings and their vote are not part of it (section 3).

brainVSS has three aims:

1. **Keep the whole machinery** of the book and the repository, adapted to one constellation per wire.
2. **Give every text a star** (an embedding), including long texts, as a hierarchy of constellations: the book's "structures of states" (chapter 12). The star stays usable for comparison even where the bundles are too noisy to decode the text back exactly.
3. **Serve as a fast verifier**: build S from the text, compile S* from a candidate circuit, compare them by cosine, wire by wire.

| Aspect | rVSS | brainVSS | jepa (idea) |
| --- | --- | --- | --- |
| Places a word by | a move classifier (prototypes over parts of the state) | the drawings' vote, cleaned up against the named key stars | does not place words |
| Grouping (open, close) | gates trained by cross-entropy on the oracle's moves | gates plus the drawings' agreement in each candidate constellation | chooses among whole candidate circuits |
| Training signal | cross-entropy on moves | `1 − cos(C̃_X, C*_X)` at every wire, as the book, plus the key and gate cross-entropies | text and circuit brought close in one space |
| Circuit side | read back from the pilot's stars | compiled S*, fixed and decodable | (a) learned encoder; (b) fixed VSA |
| Negatives | none | rejected and corrupted circuits, as a margin | yes (contrastive) |
| Long texts | one message at a time | hierarchy of states up to a text star | not planned |
| Main use | writer | verifier and embeddings first; writer if milestone B3 passes | writer by reranking |

## 2. Every part of the book and the repository, and what brainVSS does with it

Sources: the book digest ([book-digest.md](../../docs/rvss/book-digest.md)), the original reader (`vsa-semantic-space/tool/sop/infer.py`, `Routebook.addresses`; `experiment/v8_gates.py`; `experiment/PAPER_NOTE.md`), and rVSS's [DESIGN.md](../rvss/DESIGN.md). **Kept** = as in the book or the repository; **Adapted** = the same mechanism, applied per constellation; **Changed** = replaced, with the reason.

| Part | In brainVSS |
| --- | --- |
| sky, dials (FHRR, D ≈ 1024) | **Kept.** D = 1024; D = 2048 is an open question for long texts (section 7). |
| word star `f(w)`, fixed identity | **Kept**, with rVSS's letter trigrams added, so that an unseen word has a star and "boxes" is near "box". Never learned. |
| named stars `R_r` (the legend) | **Kept.** One per key of the syntax schema, plus `R_aside`, `R_top`, `R_attachment`, `V_ambiguous`; declared, seeded, never trained. |
| domain `{R_r ⊗ f(w)}` of a role | **Kept** as the keys each wire type may hold (taken from the schema). |
| kinds (the book's categories) | **Changed**: the book took categories from a dictionary or a tagger, which the owner excludes, and named "unknown category = broken key" as its limit. Kinds are learned as in rVSS a19b: a soft cleanup of the word's window (±3, permutation-coded) against 64 learned kind stars, a second level over the window of kinds, and the station-HMM posteriors (whose legend names only function words). A closed constellation gets a kind from its condensed kind star. |
| probe, position `a ← a ⊗ K[c]` | **Adapted**: the probe restarts at each constellation's opener. A closed child counts as one step of the parent's probe, with its constellation kind, so the child's inner words do not move the parent's position. |
| path drawing (probe's full position; path integration) | **Adapted**: `d_path = exp(i Σ_{j=o_X..k} Σ_c π_j(c) θ_P[c])`, integrated from X's opener over X's own members (words and closed children), not from the sentence start. |
| pair drawing (key from the previous word's kind) | **Adapted**: the original's bigram was an absolute address per pair (`bg[c_{k−1}, c_k]`); here it is relative to the previous member of the same constellation, `B(q(κ_prev, κ_s)) ⊗ addr(prev | X) ⊗ Z_s^(p − p_prev)`. The neighbour that matters is the previous member of the same wire, which may be a closed child several words back; the smooth distance term says how far back. |
| drawing from the last opener (the chain) | **Adapted**: `d_open = A(q(κ_o, κ_s)) ⊗ Z_s^(p − a_X)`, with the distance from the origin. In training the receiver stays soft by the original's chain formula: the chance that X is the last open constellation is its gate times the product of `(1 − g)` of every later gate (DESIGN 8.4's `p(s → X_j)` is the same form). |
| position code (the repository's `pos` code, absolute, cut at the trained length) | **Changed** into the relative position `Z^(p − a_X)` inside each drawing: an absolute position code does not carry to longer texts (it was cut at 40), a position counted from the wire's origin does. |
| beacon (a mark "a star of this kind will come at my place + a key") | **Adapted**: emitted by X's opener for the keys of X's type, pulls the next star while the key is empty, erased when filled or when X closes (the book erased it at the end of the sentence). |
| emitter–taker displacement (repository `rel`, C2b) | **Changed**: merged into the pair drawing. It was a second placement of the word after an emitter at a learned displacement, with emitter and taker categories given by hand; the pair memory learns the same displacement from kinds, with no list. |
| held aside, backward keys (`chainL`, "left re-addressing") | **Kept** as a mechanism: a star with no receiver yet is an `R_aside` term in the open constellation below; when an opener claims it, `d_back = L(q(κ_o, s_Y)) ⊗ Z_s^(a_Y − a_X)` places it. rVSS's other moves of stars (gather, reopen, point) are kept with it. |
| the weighted vote of the drawings | **Kept**: `addr(s | X) = phase(Σ_d g_d(κ_s, t_X) · d_d(s | X))`. **Added**: each drawing also votes alone (its own key distribution), and the agreement of the drawings is a score of how well s fits X (section 3). |
| cleanup against named stars, margin | **Kept**: `κ̂ = argmax_κ sim(addr ⊗ Z^−(p−a_X), R_κ)` over X's domain and `R_aside`; margin = best − second ("where 'I'm not sure' lives"). |
| occupancy marker | **Changed**: not used. Candidates are the text's own words and the atlas, so every answer is recognisable (as in rVSS). The beacons say which keys are still empty. |
| gates, openers (one learned number per category) | **Adapted**: a gate on the pair (opener, incoming star) and on the drawings' agreement. Trained by the per-wire cosine, as in the repository (where gates emerged identically in 5 seeds), and by cross-entropy on the oracle's moves; milestone B4 measures the cosine alone. |
| levels, `R_reported` (powers of one key) | **Changed** to condensing, `c(X) = ρ_c(phase(C_X))`: products of keys commute, so nested paths collide ("a grid, not a tree", the book's own limit), and one chart holds one event. Each level holds only its own terms; the repository's result "trained on two levels, reads three" is measured again in B1 (train on depth ≤ 2, read deeper). |
| atlas (recent charts, for pronouns) | **Adapted**: one item per wire, `I(Y) = Z^(a_Y) ⊗ c(Y)`, the clean copy that makes unfolding exact and allows reopen and point. Pronouns are not resolved (syntax only). For long texts the atlas also holds the block stars (section 4). |
| frame (answers read through the legend) | **Kept** as the read-back: unbind each key, clean up over the text's words and the atlas, one 5σ threshold, one level at a time. |
| residual (what the frame does not explain) | **Kept**: `1 − sim(phase(C̃_X), phase(Ĉ_X))` per wire, `Ĉ_X` recompiled from what was read. Used as confidence, as a verifier feature and as a schema diagnostic (never a training target). |
| world's constellation S*, built from the answers (the `Compiler`) | **Adapted**: compiled bottom-up from the circuit with condensing at every wire, and a message star over the top wires. |
| training: maximise `cos(S, S*)` | **Kept** at every wire and at the message star; **added**: the key cross-entropy (gives the margin a scale) and a margin against negatives (section 5). |
| equivalence "induced by the shared targets" | **Kept**: two texts with the same circuit are trained toward the same S*; this is what makes the stars embeddings (section 5). |
| pilot (the reader, knows no facts) | **Kept**: a left-to-right walk with an explicit list of open constellations (declared symbolic, as in rVSS 12). |
| tagger (`typer.py`), per-world readers, calibrated presence thresholds per role, depth estimators | **Changed**: no tagger (owner); one legend (the syntax schema) instead of worlds; one 5σ rule instead of per-role thresholds; depth is explicit in the tree of constellations. |
| mood from a final "?" | **Changed**: punctuation is evidence, never a rule. Marks are tokens with stars in the kind window (`R_end ⊗ f(last mark)` of rVSS 5.7); the clause form is a learned decision. |
| abstention (`no_fit_residual`) | **Adapted**: every message gets a circuit; a residual above a stated value marks it doubtful for the verifier, it does not withhold the circuit. |

## 3. Why the drawings disappeared from rVSS, and what brainVSS does differently

**The facts** ([rvss README](../rvss/README.md)):

- **M2a** (keys only, grouping given, 60,000 training messages): the route book keyed 96.71% of stars right against the logistic control's 95.04% (words 95.12% vs 92.42%; messages with every key right 59.7% vs 47.5%). Ablations: without the beacon 61.5%, without the opener 83.9%, without the pair 91.2%, without the path 91.7%, without the backward drawing 92.2%. Every drawing carried something; this was the one place where the VSA beat the control.
- **The pilot was then built without them.** Placement became one outcome among the pilot's moves, scored by prototypes; the parts table says the route book was "built only in the M2a test". The pilot was trained by cross-entropy on moves; the per-wire `1 − cos` loss was not used outside M2a.
- **`--rb` trial**: only the opener drawing, as a pair code read against 256 learned key stars whose values were gate numbers for the moves (not addresses, no vote, no cleanup against named stars), and **with no distance in the code**: an opener eight words back read the same as one next to the word. Teacher forcing, open at 8+ words: 0.8929 vs 0.8886 (n = 1,858); free running +0.1 / +0.5 points, within noise; 55.5 ms vs 45.6 ms per message.
- **a18p** (`--rb 256 --path 256`): the path drawing added the same way, as gate numbers. Judged acceptance dev-G 81.9% vs a18 82.5%, old benchmark 85.3% vs 85.4%: nothing.
- **The fit of closed constellations in the beam** (rVSS 10), by superposition or learned against the beam's own errors, lowered equality at every weight: a constellation can look typical of its type and still be the wrong grouping.

**What was never tested** is the design itself: all drawings, with distances, voting, cleaned up against the named stars, inside each candidate constellation, trained by the per-wire cosine. Key errors are also not where rVSS loses: its rejected circuits fail mostly on grouping (names and nominal boundaries 54, question and clause form 52, a non-verb made the verb 28, of 231 on fresh e). So the drawings must inform the grouping, not only the key.

**What brainVSS does:**

1. **Distance in every drawing**, by the smooth position code `Z_s` (`sim ≈ exp(−(d−e)²/8)`), so near and far openers differ and what is learned at one distance carries to the next.
2. **All drawings**, not one: path, pair, opener, backward, beacon, each with its own memory (A, B, L; 256 slots each) or keys (θ_P), as in M2a.
3. **The vote inside each candidate constellation.** For an incoming star s, the drawings are computed in every open constellation X (the innermost first, then outwards, as the close gates test them) and, for "open new", in a fresh constellation with s as opener. In each X, each drawing d gives its own key distribution `π_d(κ | s, X) = softmax_κ(β · sim(d_d ⊗ Z^−(p−a_X), R_κ))`. Two scores follow: the voted key's margin, and the **agreement** `A(s | X) = Σ_κ Π_d π_d(κ)^{w_d}` (a product of experts, [Hinton 2002](https://doi.org/10.1162/089976602760128018)): high when the reference frames point at the same key. This is the Thousand Brains vote, used for the question "which object does this input belong to", not only "where in it".
4. **The receiver** is chosen by `log p_gates(s → X) + η_1 · margin(s | X) + η_2 · log A(s | X)`, with η learned. A star that fits no open constellation (low agreement everywhere) is held aside.
5. **Trained with the per-wire cosine, as M2a**, with soft receivers: `C̃_X = Σ_s p(s → X) · addr(s | X) ⊗ T̃(s) ⊗ star(s)`, so the cosine reaches the gates and the η weights. The key cross-entropy and the gate cross-entropy are kept beside it.
6. **Grouping learned by gates**, as the repository: in B4 the gate cross-entropy is switched off, to see whether openers emerge from the cosine alone, as relation markers did in 5 of 5 seeds.

**Honest expectation.** The agreement score resembles the beam fit that failed; the difference is that it is computed per star, at the moment of the decision, from drawings trained on right groupings, not from the typicality of a finished constellation. It may still fail; B3 has a stop rule.

## 4. Recursion and long texts

**One constellation per wire** (rVSS 5.4): own words at `R_κ ⊗ T_word ⊗ Z^(p−a_X) ⊗ f(w)`, held wires at `R_κ ⊗ T_t ⊗ Z^(a_Y−a_X) ⊗ c(Y)`, plus held-aside terms while open. **Closing**: `c(X) = ρ_c(phase(C_X))`; the star is placed in the receiver at its voted key, like a word, and `I(X)` goes to the atlas. The receiver's probe advances one step with X's constellation kind. Two tracks are built side by side: the word track (word stars, exact positions: targets, read-back, content embedding) and the kind track (kind stars, smooth positions: decisions, shape embedding).

**Capacity.** A term of a phase-normalised bundle of k terms keeps a similarity of about 0.886/√k; unrelated stars scatter with σ = 1/√(2D) = 0.022 at D = 1024:

| Terms k | Term similarity (in σ) |
| --- | --- |
| 12 | 0.256 (11.6σ) |
| 24 | 0.181 (8.2σ) |
| 32 | 0.157 (7.1σ) |
| 48 | 0.128 (5.8σ) |
| 64 | 0.111 (5.0σ, the read-back threshold) |

The book's "a few dozen terms" and the repository's 32 clean terms say the same. In the labels a wire holds at most 12 terms in 88,101 of 88,106 messages, so wires are never the limit. **The message star is**: a long text has hundreds of top wires.

**The hierarchy of states for long texts.** Above the top wires brainVSS adds **block constellations**: consecutive top-wire stars are gathered into a block of at most k_b terms (k_b = 16 by default: 10σ), each at `R_top ⊗ T_t ⊗ Z^(a_Y − a_B) ⊗ c(Y)`; blocks are condensed and gathered again, up to one **text star**. A 3,000-word text with about 200 top wires gives 13 blocks of 16 and one text star: three levels above the sentences. The block boundaries are a storage structure, not a claim about the language, so they need no rule about punctuation or paragraphs; whether they should follow learned gates or paragraph breaks is an open question (section 7). The atlas holds every wire and block (on the example of rVSS 1, 4 wires for 9 words, about a thousand items for such a text, an estimate); atlas items carry their origin, so the candidates for a child's cleanup can be restricted to its span.

**What is decodable and what is embedding-only:**

| What is kept | What can be read from it |
| --- | --- |
| text star + atlas, pilot right | the whole circuit, exactly (structure given: 99.997% of labels at D = 1024 with one 5σ rule) |
| text star + atlas, pilot wrong somewhere | the pilot's circuit, wrong where it was wrong; the residual and margins mark the wire |
| a star without the atlas | its own keys and the words directly in it; one level down only partly (the no-atlas read-back recovered 33.5% of whole messages): an embedding |
| kind-track and structure-only stars | never words (no identities in them): shape embeddings only |
| any constellation over about 48 terms | embedding only (a soft match still works, exact read-back does not) |

**Depth bias.** One wrong word changes the message star by a median of 0.31 at depth 1 but 0.015 at depth 5 (rVSS 11): a top star alone sees mostly the top. So the embedding of a text is not only its top star (section 5).

## 5. The verifier and the embeddings

**What is taken from JEPA** ([LeCun 2022](https://openreview.net/forum?id=BZ5a1r-kVsf); [Assran et al. 2023](https://arxiv.org/abs/2301.08243)): the text side predicts the representation of the target (the circuit) and the two are compared in the space, with no reconstruction of the text; wrong targets are pushed away. **What is not**: no transformer, no learned target encoder (S* is compiled, fixed and decodable, so it cannot collapse and it names the faulty wire). The predictor is brainVSS's own route book and pilot.

**Negatives** (a change from the book, which had none: cosine toward the gold alone does not keep near misses far, because of the depth bias). Sources: circuits a judge rejected (the registry), and corruptions of a gold circuit by one structural edit (a boundary moved by one word, a key swapped within the domain, a clause form changed, a relation re-attached). Loss: `Σ max(0, m − [cos_g(gold) − cos_g(neg)])` per message and per shared wire, where `cos_g(c)` is the guided score below. Weight and m set on training data.

**The verifier, two scores, both on the CPU in milliseconds:**

1. **Guided**: the candidate circuit's grouping is replayed (its moves derived by the oracle; 99.27% of circuits replay), the route book places every star with its drawings, and each built `C̃_X` is compared with the compiled `C*_X`. A wrong grouping shows as low per-wire cosine, small margins and low drawing agreement, at the faulty wire. The sum of the candidate's move log-probabilities under the gates is a fourth feature.
2. **Free**: the pilot reads the text alone; its text star and atlas are compared with the candidate's: message-star cosine and soft subtree match (each atlas item's best cosine in the other atlas, averaged both ways; exact identical-subtree matching as in rVSS 11 beside it).

These features enter one **learned calibration**: a logistic regression with about 12 inputs (min and mean per-wire cosine, min margin, min agreement, max residual, move log-probability, message-star cosine, soft and exact subtree scores, number of wires, length), one output (the probability that a judge rejects the circuit), binary cross-entropy, trained on every judged circuit of the registry. It is the only learned part beyond the route book, and it sees no text features of its own.

**How the verifier is measured** (as `tests/benchmark/syntax/verifier/evaluate.py`): on each new fresh random 1% sample, drawn after training and judged by a model, score spaCy's and rVSS's circuits of every message; bad = rejected (an invalid circuit is always flagged).

| Measure | What it says |
| --- | --- |
| AUC | chance that a bad circuit scores below a good one |
| catch rate at 42.9% flagged | against the baseline "spaCy and rVSS disagree", which flags 42.9% and catches 83.8% of bad circuits |
| share flagged to catch 83.8% | the judging saved at the baseline's catch rate |
| per-wire localisation | share of bad circuits whose lowest-scoring wire is one the judge's note names |
| circuits where spaCy is wrong | reported apart: brainVSS trains mostly on spaCy's circuits and may approve spaCy's own errors |

References on the same sample: the ModernBERT cross-encoder verifier, and the calibration fed only symbolic features of the circuit (no text), to show that the text side matters.

**The embeddings.** A text's embedding is a small set: the text star (word track), its kind-track star (shape), and the atlas for soft subtree matching. Measured on fresh samples, with stated limits: brainVSS stars encode syntax and word identity, not meaning, so active and passive forms of one event are not expected to meet, while same-words-different-roles pairs are where they should beat a bag of words.

| Measure | How |
| --- | --- |
| agreement with circuit similarity | Spearman between the text-star cosine of two texts and the identical-subtree score of their judged circuits, controlling for size |
| structural retrieval | for each fresh message, find in a pool the messages whose judged circuit has the same structure-only core; recall@10, MRR |
| hard paraphrase negatives | a set where pairs share words and differ in roles (for example PAWS, if its licence allows): AUC, against a bag of word stars |
| robustness on long texts | `cos(S, S*)` and soft subtree match against length, on the judged windows of the long-texts plan (step 4) |

Controls for the embeddings: a bag of word stars (`phase(Σ f(w))`); rVSS a19b's own constellation stars; and an **MLP control** (the "no order, with capacity" baseline of `POSITIONING.md`): input the bag of word stars as 2,048 reals, one hidden layer of 1,024 ReLU units, output 2,048 reals read as D phases, loss `1 − cos` to the compiled message star, about 4.2 M weights. It is a control, not a component.

## 6. Milestones, smallest first

All training on everything annotated (as rVSS d19s: judged circuits weigh 3, then spaCy's circuit unless a judge rejected it); every measurement on a new random 1% sample (file level, new seed, by area) judged by a model; decoding on the CPU; each GPU job through `tools/gpu-run.sh`, one at a time; three seeds before any conclusion.

**B0. Representation of long texts** (nothing learned). Compile S* with blocks for messages and for the long texts (once their circuits exist); read back with k_b = 8, 16, 32. Control: no blocks (one text star over every top wire). Expected: blocks read back like messages (≥ 99.9%); no blocks fails past about 48 top wires. Cost: hours.

**B1. The route book, grouping given** (M2a again, full scale). All five drawings with distances, vote, cleanup; per-wire cosine plus key cross-entropy. Measured: keys right on the judged circuits of a fresh sample; depth read beyond the trained depth (train on depth ≤ 2). Control: the logistic regression of M2a on the same inputs (opener, previous word, word, distance kinds). Ablations: each drawing removed; `Z_s` σ; M. Expected: about the M2a margin (+1.5 to +2 points on keys); less is a warning for everything after.

**B2. The verifier** (needs only B1 and the negatives). Measured as in section 5. Controls: the disagreement baseline (42.9% flagged, 83.8% caught), the ModernBERT cross-encoder, the symbolic-features-only calibration. Expected: the guided score catches boundary and key errors well; clause-form errors (52 of 231 rejections on fresh e) depend on the form decision and may be missed. Useful if it beats the baseline's catch rate at the same flag share.

**B3. The vote decides the receiver** (teacher forcing). Section 3's receiver score, soft receivers, all losses. Controls: rVSS a19b's decisions under teacher forcing on the same messages, and the logistic control. Measured: open and close by distance (rVSS: open at 8+ words 0.89). **Stop rule**, stated now: if open at 8+ words does not rise by at least 2 points over a19b, and close at 2-3 by at least 1, in three seeds, the drawings do not carry the grouping; brainVSS then stays a verifier and an embedder and does not become a writer.

**B3c. The constellation critic: which groups are real (owner's proposal, 2026-11-28).** Grouping, not keys, is where
spaCy and rVSS fail most, so brainVSS must learn it organically, recursively, and not borrow rVSS's pilot (the quick
reader r0, rVSS grouping plus B1 keys, is only an experiment). A classifier reads the condensed star of any candidate
constellation, a temporary group of stars at any depth, together with the star of its context, and gives the
probability that the group is real (a wire of an acceptable circuit). Positives: every wire, at every depth, of the
accepted circuits. Negatives: wires of rejected circuits that no accepted circuit has, and groups with a shifted boundary
(one word added or removed at either end, two neighbouring groups merged, one split), all compiled with the same
stars. Decoding uses it as a search, not greedily: candidate groups are scored bottom-up and kept or dropped, with
backtracking (a beam over partial constellations, or a chart over spans as in span-based constituency parsers that score
every span and let dynamic programming pick the best tree: Stern, Andreas and Klein 2017; Kitaev and Klein 2018). The
same critic gives every group of a long text a certainty, which is how long texts are decoded block by block. Honest
risk: rVSS's beam fit (prototypes of closed constellations, then learned against the beam's own wrong ones) lowered
accuracy at every weight; the differences here are many more and harder negatives (judged rejections and boundary
shifts), a context star, and calibration of its probability on judged circuits. Measured: AUC of real versus not on the
wires of a fresh sample; then exact grouping when the critic picks the groups, against a19b's grouping. Control: the
same classifier over bag-of-word stars without binding.

**B3r. Few candidates, chosen by verification (owner's proposal, 2026-11-29).** Searching every grouping finds the
verifier's own errors (B3c: 76% of its failures are groupings the critic scores at least as high as the truth), so the
reader proposes at most about 10 candidates and the verifiers choose among them (parse reranking: Collins and Koo 2005;
Charniak and Johnson 2005). Candidates: spaCy's circuit, the rVSS beam's n-best (beam widened to 10), and one-edit
variants of them (boundary moves, merge, split, attachment). First measured: oracle@k, the share of messages whose
right circuit is among the candidates (the ceiling); then the choice by ModernBERT, by brainVSS B2, by both, against
spaCy alone and a19b alone, on judged held-out circuits. The verifier must be trained on near misses of this kind,
since choosing among close candidates is harder than flagging a suspect one (calibration: picking the higher ModernBERT
score of spaCy and rVSS is right 80%, spaCy alone 86%).

**B2c. Learned cleanup of constellation stars (owner's proposal, 2026-11-29).** Wrong candidates pass because a near
miss shares most bound terms with the right circuit, so their stars differ by less than the bundling noise; B1's mean
per-wire cosine to S* is only 0.24 and per-wire cosine alone separates poorly (AUC 0.49-0.63). The book cleans up keys
against named stars but not condensed constellation stars, for which no codebook exists. A learned cleanup after
condensing (per wire type: an attractor memory of learned prototypes, as a modern Hopfield layer, Ramsauer et al. 2021;
or a learned bind/projection, as in learned HRR, Ganesan et al. 2021; factorisation as in resonator networks, Frady et
al. 2020) is trained with two terms: raise cos(cleaned star, S*) for right wires, and keep near-miss wires apart by a
margin (contrastive). The margin is the aim, not the raw similarity: a cleanup that snaps a wrong constellation onto
the nearest right-looking prototype would hide errors and make verification worse. Measured: margin right vs near
miss, B2's AUC with and without cleanup, B3r's choice.

**B4. Gates from the cosine alone.** B3's setting without the gate cross-entropy. Control: B3 with it. Measured: agreement of the emergent openers with the oracle's conventions; open and close decisions under teacher forcing. Expected: openers at markers and conjunctions emerge; clause openings at verbs are less likely to.

**B5. Embeddings on messages.** Section 5's measures, with the controls listed there. Can run beside B3.

**B6. Free running, as a strategy** (only if B3 passes). Beam of 4, roll-in as rVSS, read-back; `index.mjs` with the contract of every strategy. Control: rVSS a19b on the same fresh sample, both judged. Expected, honestly: level with a19b at best at first; a gain would show first on long messages and on nominal boundaries.

**B7. Long texts.** The hierarchy of states on the long-texts set: validity, time and memory per text, `cos(S, S*)` and soft subtree match against length, judged windows. Control: paragraph-by-paragraph reading with no blocks.

## 7. Open questions for the owner

**Decided by the owner (2026-11-28):** questions 1, 3, 4 and 8 as proposed: kinds keep the station-HMM posteriors (a
clean comparison with a19b); brainVSS starts as verifier and embedder and becomes a writer only if B3 passes; negatives
are the judges' rejections plus circuits corrupted by one edit; D = 1024 with blocks for long texts. **Questions 9 and 10
are deferred:** the focus now is verifying the formalization (is a circuit right for its text); word stars with
similarity of meaning and the normalisation of structure variants need dictionaries or transformers and come later.
Start with B0 and B1.

1. **Kinds.** Keep the station-HMM posteriors in the kinds, as rVSS a19b does (its legend names only function words), or kinds from letters and neighbours only, closer to the book? Keeping them makes B3 a clean comparison with a19b.
2. **Block boundaries for long texts.** Fixed blocks by count (a storage structure, no claim about the language), blocks closed by learned gates over top-wire stars, or paragraph breaks taken as evidence in those gates?
3. **Writer or not.** Should brainVSS start as verifier and embedder only and become a writer only if B3 passes, given the cap of four strategies?
4. **Negatives.** The book had none ("equivalence is induced by the shared targets"). Are corrupted circuits allowed beside the judges' rejections, and which edits count as corruptions?
5. **Emergent gates.** If the gates learned from the cosine alone (B4) settle on conventions that differ from the schema's adopted ones, which wins: the schema's conventions, or a question to the judges' rules?
6. **Embedding test data.** Which paraphrase and retrieval sets are acceptable (licences), and should the data session mine same-structure pairs from the dataset as a task?
7. **The verifier's operating point.** Report at the baseline's flag share (42.9%), or at a fixed catch rate (for example 95% of bad circuits)?
8. **D for long texts.** Keep 1024 with blocks, or 2048 (twice the terms per constellation, twice the cost per step)?
9. **Word stars with similarity of meaning.** Word stars are fixed random identities from the letters, so "delete" and "remove" are orthogonal and two texts that say the same with synonyms share no term. For partial semantic equivalence the embedding needs word stars that are close for close words (distributional vectors, or the semantic layer), at least as a second star beside the identity (as S2match does for Smatch). Which source?
10. **Structure variants of the same meaning.** Active and passive, "give Anna a book" and "give a book to Anna", "delete X" and "the deletion of X" have different syntactic circuits, so different shapes. Normalise them in brainVSS's embedding (learned, from paired examples), or leave that to the semantic layer?

Related work for the embedding use: distributed tree kernels (Zanzotto and Dell'Arciprete 2012: trees coded into vectors so the dot product approximates a tree kernel), Smatch and S2match on AMR (Cai and Knight 2013; Opitz et al. 2020), MEANT (Lo and Wu 2011: matching semantic role frames), tree edit distance (Zhang and Shasha 1989; Kouylekov and Magnini 2005), Tree-LSTM (Tai et al. 2015).

## References

Plate 1995 (FHRR) and 1994 (thesis, chunks); Hinton 1990 (reduced descriptions); Hinton 2002 (products of experts); Hawkins, Ahmad and Cui 2017 (voting columns); Lewis et al. 2019 (locations, grid and displacement cells); Frady, Kleyko and Sommer 2018-2021 (fractional power encoding, capacity); Ramsauer et al. 2021 (attention as associative memory); LeCun 2022 and Assran et al. 2023 (JEPA); Collins and Duffy 2002 (subtree kernels). Inside this repository: [rVSS DESIGN.md](../rvss/DESIGN.md), [rVSS README.md](../rvss/README.md), [rvss as an HMM plus a VSA memory](../../docs/rvss/hmm-plus-vsa.md), [improvements-ideas.md](../../docs/history/improvements-ideas.md) (one space for text and circuit; jepa variants a and b; long texts).
