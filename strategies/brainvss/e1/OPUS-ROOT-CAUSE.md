# Why brainVSS E1c groups words into wires worse than rVSS: the owner's three hypotheses, measured

This page tests the owner's three hypotheses about E1c's grouping gap against the held-out rVSS, using exact counts on
fresh sample f. It gives a verdict on each, names the root cause that the counts point to, and proposes fixes. Kind:
Explanation (diagnosis). Written by the Opus root-cause agent on 2026-11-30, alongside the Fable agent's
[ROOT-CAUSE.md](ROOT-CAUSE.md), which covers the first-divergence classification and the oracle checks. Scripts are in
[rootcause-opus/](rootcause-opus/); data is in `.local-data/brainvss/rootcause-opus/`.

Short names used on this page:

| Name | What it is |
| --- | --- |
| E1c | the best E1 reader (run `e1c-s1`); E1 is brainVSS's book reader made recursive ([README.md](README.md)) |
| fresh f | 2,581 messages never trained on, with labels |
| teacher forcing | the reader's decisions taken along the label's own moves, each with its context as it stands at that moment |
| close decision | E1's close gate on the open wire on top of the stack, before the incoming word: close or stay |
| open decision | E1's open gate for the incoming word: open nothing, or a wire of one of four types |
| premature / missed close | the gate closes where the label stays / stays where the label closes |
| kind | a word's learned category, a soft cleanup of its window of word stars over 64 learned kind stars |
| G1, G2 | E1's two pair memories: key-value memories with 256 slots, read by attention. G1 reads the code T_X ⊗ kind(opener) ⊗ kind(incoming) ⊗ Zs(distance to origin); G2 reads the same with the previous member in place of the opener |
| gl | the linear part of the gates (word kind, beacon state = the keys of X still empty, held-aside count, distances, types) |
| G3, G4, G5, gs | E1c's additions: G3 reads the stack summary (top, holder and ancestor, each as role-bound stars); G4 and G5 read the next word and the word after it; gs reads features of the route book's vote, with the incoming word tried in the top wire X and in its holder H |
| B0 compile, S* | the fixed star of a circuit: per wire, phase(Σ R_key ⊗ T ⊗ Z(p − a) ⊗ star), condensed ([../b0/b0.py](../b0/b0.py)) |
| cascade index | how many closes the label has already made at the same word, before this decision |

## The measured gap (from [results/rvss-vs-e1c-breakdown.md](results/rvss-vs-e1c-breakdown.md))

About 13.6 of the 15 points between rVSS (73.1% all right at the moves level) and E1c (58.1%) are grouping: the wire
count accounts for 10.2 points and the boundaries for 3.4. This page looks at the open and close decisions that make the
grouping.

**E1c under teacher forcing on fresh f** (`anatomy.py`): 34,636 close decisions, of which the label closes at 10,410;
48,539 open decisions, of which the label opens at 18,726.

| E1c errors | Count |
| --- | ---: |
| premature closes | 461 |
| missed closes | 368 |
| opens where the label places | 91 |
| no open where the label opens | 170 |
| wrong type opened | 183 |

**First skeleton divergence in free running** (`h3count.py`). The skeleton is the operations, the types opened, and the
items claimed or held, without keys or close atoms. E1c is the beam-8 decode; rVSS is the held-out rVSS decode turned
into moves.

| Divergence at the first differing word | E1c | rVSS | Excess |
| --- | ---: | ---: | ---: |
| messages with no skeleton divergence | 1,552 | 1,902 | |
| closes too many (a wire the label keeps open) | 352 | 190 | **+162** |
| closes too few: the close gate chose to stay | 244 | 194 | +50 |
| closes too few: the stay was forced by a declared constraint (a nominal with no head, ...) | 82 | 30 | +52 |
| same closes, opens too few | 138 | 115 | +23 |
| same closes, opens too many | 82 | 66 | +16 |
| same closes, other (type, claim, gather, held) | 131 | 73 | +58 |

Of the 82 forced stays, 78 come after an earlier wrong word key: a word keyed `dependent` where the label has `head`
leaves the nominal unable to close. The declared constraints are on in E1's decoder and off in rVSS
(`RVSS_LEGAL_OFF`), so rVSS's 30 are its own wrong keys followed by a stay the gate chose.

## Hypothesis 1: vector cleanup or normalisation in reading is weak or wrong

**What E1 normalises and cleans up during reading.**

- The word window is phase-normalised, then cleaned up softly over 64 kind stars (softmax, β about 30). The kind vector
  is the softmax mixture plus a second-level mixture. It is never normalised again.
- A closed wire's kind-track sum Σ R_key ⊗ Zs ⊗ kind is phase-normalised and cleaned up softly over 64 constellation
  kinds. Every decision's context is rebuilt from the symbolic stack (rVSS's `core.State`). No vector is carried from
  word to word, so magnitudes or phases cannot drift with message length or stack depth.
- The pair codes q1 and q2 are products of these unnormalised kind mixtures. G1 and G2 read them by attention
  softmax(β Re⟨q, Q_i⟩/√D) with a learned β of about 25.

**Measured** (`anatomy.py`, `analyze_anatomy.py`, `strata.py`; every close and open decision of fresh f):

| Vector | Mean | p10 | p90 |
| --- | ---: | ---: | ---: |
| top kind probability (of 64) | 0.111 | 0.059 | 0.178 |
| rms modulus of the incoming kind vector (1 = a unit phasor) | 0.27 | 0.23 | 0.31 |
| rms modulus of the opener's kind vector | 0.34 | 0.24 | 0.39 |
| rms modulus of pair code q1 / q2 | 0.095 / 0.135 | 0.058 / 0.056 | 0.117 / 0.28 |
| G1 attention: top slot weight / effective number of slots | 0.73 / 3.2 | 0.41 / 1.1 | 0.98 / 6.1 |
| G2 attention: top slot weight / effective number of slots | 0.79 / 2.7 | 0.46 / 1.0 | 1.00 / 4.3 |

So the kind cleanup barely cleans: a word's kind is close to a uniform mixture of 64 stars, and its vector has about a
quarter of a phasor's modulus. **That softness does not predict the errors, though.** The close error rate by quintile
of the kind's top probability goes 1.72%, 1.96%, 2.63%, 2.74%, 2.92%: the most confident kinds err most. By the kind
vector's norm it is flat (2.56% to 1.82%). rVSS uses the same kind formula, and its kinds are nearly as soft
(`kinds_compare.py`, all 29,813 fresh-f tokens). E1c: top kind probability 0.115 on average, entropy 3.67 nats (4.16 =
uniform), rms modulus 0.28. The held-out rVSS: 0.139, 3.54 nats, 0.34. Softness cannot be the difference between the
two.

**What does predict the errors is how well the pair code meets a slot of the gate memories.**

| Close decisions | n | Errors | Premature | Missed | Error rate |
| --- | ---: | ---: | ---: | ---: | ---: |
| G1 and G2 both sharp (top slot weight > 0.6) | 15,286 | 105 | 56 | 49 | 0.69% |
| one sharp, one diffuse | 14,112 | 376 | 223 | 153 | 2.66% |
| both diffuse (top slot weight < 0.6) | 5,238 | 348 | 182 | 166 | 6.64% |

By quintile of G1's top weight, the close error rate is 5.41%, 2.99%, 2.25%, 0.98%, 0.33%; for G2 it is 4.91% down to
0.48%. Is this only because hard decisions are both diffuse and frequent? The pattern holds inside every stratum of
cascade index × members so far. With no closes yet at the word and 3 or more members, the error rate is 1.18% when sharp
and 10.0% when diffuse. At cascade index 2 or more with 3 or more members, it is 3.13% vs 21.8%. **87% of the close
errors (724 of 829) are decisions where at least one pair memory is diffuse.**

Errors also grow with position: by wire depth, 1.05% at depth 1 against 3.26% at depth 4; by message length, 0.94%
under 6 words against 4.27% at 26-40 words; by cascade index, 1.99% at the first close decision at a word, 0.91% at the
second, 7.73% at the third (104 premature, 51 missed of 2,006); by members so far, 0.91% with one member and 8.74% with
5-7. Open decisions show the same tie to G2's sharpness (2.19% in the least sharp quintile, 0.23-0.56% in the sharpest
three).

**Verdict: kept, in a narrower form.** Normalisation does no harm. Nothing drifts, because no vector is carried; the kind
vectors are unnormalised mixtures, but their norm does not predict errors. The cleanup that matters is the readout of
the pair codes. G1 and G2 act as near-hard quantisers with 256 cells: on average 3.2 effective slots, and 1.1 at p10.
Where a code falls between cells, the gate number is a blurred average of unrelated cells, and that is where the
errors are. In VSA terms, binding makes the codes of two (opener, word, distance) combinations that differ in any factor
nearly orthogonal (similarity is the product of the factor similarities). So a slot memory answers well only for
combinations it has a slot for. With 4 wire types × 64 × 64 kinds × about 13 distances, it cannot have slots for most.
The cleanup is not too weak: it is a slot lookup where the information calls for a graded reading.

## Hypothesis 2: reading composes more by bundling than the star compile, through some drawing

**What the gates see.** The open and close gates never see a constellation vector. The constellation E1 builds while
reading, C̃_X = Σ addr ⊗ T ⊗ Z ⊗ star with addr the route book's voted address, exists only in the per-wire cosine loss
during training. The decoder does not build it. E7's unit test (cos 1.000) compiles the star from a history afterwards,
outside reading. The gates see the incoming word's kind, G1 and G2, gl, and E1c's G3/G4/G5/gs.

**Where reading bundles more than the compile.** The compile places a star at one key, R_key. Reading places it at
addr = phase(Σ_d g_d D_d), a bundle of five drawings: opener, pair, path, backward and beacon. The beacon drawing
(`--beacon-raw`) is itself an unnormalised bundle of every empty key star of the wire, and the path drawing is a
learned phase with no key in it. This is the extra bundle. With the route book's key superpositions in place of its own
keys, E7 found cos 0.949 to S* instead of 1.000. In reading, though, this bundle reaches a decision only after cleanup:
as the argmax key, and in E1c as scalar features in gs (the best key log-probability, the margin, and each drawing's best
key similarity).

**Measured.**

1. **Mean ablation of each gate term** (its contribution replaced by its mean over the decisions, so its information is
   removed but not its average offset; no retraining). Errors are counted against 829 close and 444 open errors.

| Term removed | Close errors added | Open errors added |
| --- | ---: | ---: |
| beacon state (gl: empty keys of X) | +879 | +780 |
| G2 (previous member × incoming) | +713 | +1,220 |
| G1 (opener × incoming) | +475 | +1,067 |
| held-aside count | 0 | +242 |
| G3 (stack summary) | +93 | +41 |
| G4 (next word) | +43 | +67 |
| every gs term (the route book's vote, in X and H) | +61 | +103 |
| gs, drawing features only | +59 | +88 |
| gs: pair drawing in X / beacon drawing in X / path drawing in H | +17 / +17 / +12 | +82 / +15 / −5 |
| most helpful single removal: gs best key logp in X; gl distance to origin | −8; −8 | +11; +9 |

No drawing and no bundle term hurts: the best single removal saves 8 of 829 close errors (1%) and costs open errors.
The route book's vote features help a little; taking them all out adds 61 close and 103 open errors.

2. **Does the reading's constellation push the gates the wrong way in training?** (`gradcheck.py`, 480 fresh-f
   messages.) This compares the gradient of the per-wire cosine loss (C̃_X with the voted addresses and soft receivers,
   against the compiled C*_X) with the gradient of the gate cross-entropy, for each gate parameter group:

| Group | Cosine-loss gradient / gate CE gradient (norm) | cos(cosine-loss gradient, gate CE gradient) | cos with the close CE alone |
| --- | ---: | ---: | ---: |
| G1 | 0.15 | +0.61 | +0.10 |
| G2 | 0.15 | +0.86 | +0.51 |
| gl | 0.24 | +0.94 | +0.26 |
| G3 / G4 / G5 | 0.14 / 0.11 / 0.10 | +0.71 / +0.55 / +0.42 | +0.44 / +0.20 / +0.34 |
| gs | 0.23 | +0.92 | −0.01 |

The cosine loss pushes the gates the same way as their cross-entropy, with a sixth to a quarter of its strength. It
never pulls them against it. (Without any gate loss, the cosine alone opens too often, as `e1-nogate` showed. That is a
missing cost for opening, not a wrong push: here it is aligned with the opens the label wants.)

**Verdict: not the cause, refuted with these counts.** The extra bundle exists, and it is the vote: the raw beacon
bundle plus the path drawing inside addr. But it never reaches the open and close decisions as a vector. Its cleaned-up
traces help the gates (+61/+103 errors when removed), and its training signal is aligned with theirs. **The opposite
holds: the gates see too little of the constellation, not an extra bundle of it.** For the open wire they see the
opener, the last member and the set of empty keys; nothing of the other members, their keys or their positions. The
kind-track sum of a wire (the compile's structure, with kinds in place of word stars) is computed only when the wire
closes, and then cleaned up to one of 64 constellation kinds.

## Hypothesis 3: multiple opens or closes at one word, and their level, are found badly; what rVSS does differently

**Can E1 express the needed actions?**

- In the labels of fresh f, a word opens at most 3 wires (12,366 words open none, 16,169 one, 1,277 two, 1 three).
  E1's limit of 3 opens per word is never binding.
- Closes come in cascades: 4,457 words close one wire before them, 1,240 two, 1,098 three, 1,598 four or more. E1
  expresses each cascade as repeated close decisions, innermost first, so every cascade is expressible.
- 114 messages (132 segments) need reopen or point, which E1 lacks (known, 4.4%).
- What goes wrong is the level, not the expressibility. Under teacher forcing, the third close decision at a word errs
  7.73% of the time (104 premature of 786 stays, 51 missed of 1,220 closes), against 1.99% for the first. In free
  running, "closes too many" is the largest excess over rVSS (+162 messages).

**What rVSS's pilot has that E1's gates lack** (from `rvss/model/core.py` `view()` and `net.py`):

| | rVSS pilot (a19b recipe) | E1c gates |
| --- | --- | --- |
| action set | one softmax over 45 moves at every step; `close` competes directly with `place:key` and `open:type:key`; the close atoms come with the close | a binary close gate per level, then a 5-way open gate (type only), then the key; atoms after |
| where a wire will go | decided at open (`open:nominal:subject`), and seen afterwards in the wire's view (`at:nominal:subject`) | decided only when the wire closes (the placement of its condensed star) |
| the open wire | type, opener with offset, **the last 6 word members with their keys and offsets, the last 5 children with key and type**, filled keys, size, held count | type, opener kind, **the last member only**, empty keys; E1c adds the last child |
| the holder and beyond | the parent's last 3 words and 2 children; the grandparent's opener and its last 2 word keys; the types of the top 3 | E1c: summary stars of holder and ancestor |
| history | the last move and the last two moves (`h1`, `h12`), moves since the last place | none |
| last closed wire, held items | type, where it went, its opener offset; each held item's type, depth and opener | the held-aside count |
| how the view is read | each part is a **bundle** of its terms (atom ⊗ Zs(offset) ⊗ kind), divided by √n, not phase-normalised; three parts are also bound with the incoming word's kind; a linear prototype score per part (4 prototypes per move, log-sum-exp), summed over parts | two 256-slot near-hard lookups over bound pair codes, plus a linear map of symbolic features |

The decisive difference is the last row. rVSS reads a superposition of about 20 terms per part with linear prototypes,
so its evidence is additive over terms: a member, key or offset counts the same in a combination never seen before. E1
reads its conjunctions through a slot lookup, which answers only for the combinations its slots cover (hypothesis 1).

**Is the missing information the "where it will go" key or the move history?** A probe tests this (`probe.py`, then
`probe2.py`). Logistic regressions are fitted on E1c's own gate logits plus one extra block of features, and their errors
on fresh f are counted. In the 2-fold probe on fresh f, the label's holder key of X (`at`) gives 842 close errors and
the cascade index 830, against 829 for E1c's logits alone. Neither adds anything a linear readout can use. The
high-dimensional blocks (rVSS's bundle of the top wire bound with the incoming kind, and the wire's kind-track star)
over-fitted in that small 2-fold setting (985-1,123 close errors), so they were measured again with a residual probe
fitted on 2,500 training messages:

| Extra block (residual probe: E1c's own logits plus a learned linear correction that starts at zero; L2 weight chosen on held-out training messages) | Close errors (premature / missed) | Open errors (opens where the label places / no open / wrong type) |
| --- | ---: | ---: |
| none (E1c as trained) | 829 (461 / 368) | 444 (91 / 170 / 183) |
| none, recalibrated | 830 (465 / 365) | 443 (91 / 169 / 183) |
| `at`: where X goes in its holder (the label's key) | 825 (456 / 369) | 448 |
| `casc`: the cascade index | 830 (464 / 366) | 444 |
| `at` + `casc` | 827 (469 / 358) | 444 |
| `pairlin`: the two pair codes G1 and G2 read, read linearly | 829 (zero correction chosen) | 444 (zero correction chosen) |
| `rvss`: rVSS's "cur" part of X (last 6 words, last 5 children, type, opener; key ⊗ Zs(offset) ⊗ kind; bundle / √n) bound with the incoming kind | 848 (483 / 365) | 478 |
| `star*s`: the kind-track star of X so far (B0's structure with kinds), bound with the incoming kind | 829 (zero correction chosen) | 482 |
| `rvss` + `at` + `casc` | 847 (507 / 340) | 437 (98 / 159 / 180) |

No fixed extra block, read linearly on top of E1c from 2,500 training messages (34,000 close decisions), recovers its
errors. The best result is 7 fewer open errors with `rvss` + `at` + `casc`, at the cost of 18 more close errors. This
does not show that the information is useless. A linear readout of a 2,048- or 4,096-dimensional bound code needs far
more data than 34,000 decisions to learn conjunctions, and E1c's logits already carry what is easy. It does rule out
the cheap explanations: the holder key and the move history, which rVSS has and E1 lacks, do not explain E1c's open
and close errors.

**Verdict: kept as a description of where the errors fall, not as a separate cause.** Multi-close cascades and their
level are where E1 errs most (the third close decision at a word, +162 messages closing too many). E1 can express every
needed action. What it lacks is evidence at those decisions: the pair memories are diffuse there (at cascade index 2 or
more with 3 or more members, 454 diffuse decisions err 21.8% of the time) because deep cascades bring rare (opener,
word, distance) combinations. The second mechanism, specific to E1, is the declared `can_close` constraint turning an
earlier key error into a forced stay: +52 first divergences over rVSS, 78 of the 82 after a wrong key.

## The owner's question: do the learned kinds carry what open and close need?

The kinds were learned mostly for placing keys. `kindprobe.py` measures them on fresh f under teacher forcing
(29,813 words; E1c).

**1. Kind purity.** For each target: the normalised mutual information between the top kind and the label
(I / H(label)), the purity of the top kind, and a linear probe (2-fold over messages) on the 64-kind posterior and on
the 2,048-real kind vector the gates use.

| Label at the word | Majority baseline | I(top kind; label) / H(label) | Top-kind purity | Linear probe, posterior | Linear probe, kind vector |
| --- | ---: | ---: | ---: | ---: | ---: |
| gold key (17 keys) | 32.8% | 0.64 | 77.5% | 92.0% | 94.1% |
| head vs dependent (nominal words) | 55.9% | 0.54 | 86.3% | 94.8% | 96.9% |
| closes before the word (0 / 1 / 2+) | 78.7% | 0.27 | 82.2% | 88.0% | 91.0% |
| opens at the word (0 / 1 / 2+) | 58.6% | 0.29 | 76.1% | 82.7% | 86.7% |
| what the word opens (none, or its first type) | 36.8% | 0.50 | 73.4% | 85.5% | 89.8% |
| closes × opens | 44.1% | 0.31 | 64.5% | 77.3% | 83.6% |

The kinds carry the word's role well (94% of keys from the kind vector alone). They carry what happens at the word
only partly (closes: 91% against a 79% baseline), which is expected: whether a wire closes before a word depends on the
wire, not only on the word.

**2. Oracle-kind upper bound for the gates.** A residual probe on E1c's logits (2-fold over fresh-f messages) is given
one-hots of the gold key of the incoming word, of the opener, and of the previous member, the type of X, and their
conjunctions. These are probe inputs only, never a reader's.

| Probe inputs | Close errors (premature / missed) | Open errors (opens where the label places / no open / wrong type) |
| --- | ---: | ---: |
| none (E1c recalibrated) | 824 (443 / 381) | 443 (102 / 160 / 181) |
| incoming word's gold key | 833 | 275 (72 / 111 / 92) |
| incoming + opener gold keys | 829 | 261 |
| incoming, opener, previous member gold keys, type of X | 825 | 264 |
| all, with the conjunctions incoming × opener, incoming × previous, incoming × type of X | **780** (414 / 366) | **235** (53 / 101 / 81) |

**For closes, perfect word kinds remove at most 44 of 824 errors (5%)**, and none without the conjunctions. The
information the close gate lacks is not in the word categories: it lies in the state of the wires and in lexical
attachment. For opens, the gold key of the incoming word removes 168 of 443 errors (38%), mostly wrong types (181 →
92). This upper bound is inflated, though: a word's gold key largely names the type of the wire it lands in (`marker`
only in a relation, `verb` in a clause, `head` in a nominal), so the key partly contains the open decision itself.

**3. Label convention drift** (`drift.py`, over E1's training labels with the fresh-f texts left out: 162,454 spaCy,
63,661 general, 13,451 judge, 2,316 written, 16 agreement). The boundary outcome at a word is the number of closes
before it and the types it opens. For each local pattern seen at least 20 times, the table gives the share of
occurrences whose outcome is not the pattern's majority outcome. Context outside the pattern legitimately changes
outcomes, so this is an upper bound on inconsistency.

| Origin | Pattern (previous word, punctuation, word): minority outcome | Pattern (two words before, punctuation, word, next word): minority outcome |
| --- | ---: | ---: |
| judge | 4.00% of 88,645 words | 2.41% of 30,297 |
| written | 4.68% of 21,712 | 1.93% of 9,732 |
| general | 5.34% of 322,099 | 1.61% of 103,548 |
| spaCy | 5.62% of 1,550,580 | 3.13% of 731,827 |

The two known conventions:

- **A message with sentence punctuation inside, read as one top wire.** Judge labels do this in 434 of 1,942 such
  messages (22%), written in 73 of 290 (25%), general in 767 of 8,797 (8.7%), spaCy in 1,204 of 21,798 (5.5%).
- **"5 PM": the clock time and am/pm in the same wire.** This holds in every case found (judge 19, general 348,
  spaCy 1); no label splits them.

So with a four-word context, at most 2-3% of word boundaries are inconsistent. The judged labels, which weigh 3 in
training, are no cleaner than the rest (2.41%). The one large inconsistency is message-level: 22-25% of judged and
written multi-sentence messages keep a single top wire. That is a level the close gate decides when it closes the last
clause at a sentence end. The amount is of the same order as E1c's close error rate (2.4% of close decisions), so
inconsistent conventions can account for part of the irreducible error of both readers. They do not separate E1c from
rVSS, which trains on the same labels.

## Root cause

**What the counts establish:**

1. **The gap sits in a small set of hard close decisions, not in the vector machinery.**
   - 603 of the 829 close errors are on nominals (356 premature, 247 missed) and 198 on clauses.
   - They concentrate where the gate's evidence is weakest: the third close decision at a word (7.7%), wires with 5-7
     members (8.7%), depth 4+ (3.3%), messages of 26+ words (4.3%).
   - In free running these become E1c's largest excess over rVSS: closing a wire the label keeps open (+162 messages).
2. **E1's open/close evidence comes almost entirely from two 256-slot pair memories and the beacon state**, read as
   near-hard lookups. 87% of the close errors fall where at least one of the two lookups is diffuse. In every stratum the
   diffuse cases err 5 to 20 times as often as the sharp ones.
3. **The fixed features that rVSS has and E1 lacks do not, read linearly, recover these errors**: the holder key, the
   move history, rVSS's bundle of the top wire, the wire's kind-track star, and a linear readout of the pair codes
   themselves (probe2). Diffuse lookups therefore mark decisions where E1's context does not decide, more than decisions
   that a better readout of the same codes would decide.
4. **One E1-specific mechanism converts key errors into grouping errors**: the declared `can_close` constraint (a
   nominal must have a head) forces a stay after a wrong word key. That gives 82 first divergences against rVSS's 30.
5. **Not the cause**: the vote's extra bundle (H2); kind softness, which rVSS shares; drift, since no vector is
   carried; the action set, since every needed action is expressible.

**The root cause as the counts support it.** E1's gate is a pair-wise conjunction lookup: (opener or last member) ×
incoming word × distance, through 256 slots, plus symbolic features. rVSS's pilot instead scores one softmax over 45
moves from a jointly trained reading of the whole view: about 1.8 M prototype phases (45 moves × 10 parts × 4 × 1,024),
against E1's 0.5 M in G1 and G2 and 0.8 M in E1c's additions. Its parts carry the wire's recent members with keys and
offsets, the parent, the last closed wire and the last moves, and three of them are bound with the incoming word. The
decisions E1 misses are the ones where that wider context is needed and the pair lookup has no matching slot. Adding
features to a frozen E1c (probe2) is not enough to show whether jointly trained capacity closes the gap; the night runs
test that directly (section "Night runs").

## Night runs (2026-11-30, owner's decision)

Each run is one epoch from e1c (v3 records, bs 128, lr 0.005), trained through `rootcause-opus/night.sh`. Teacher
forcing comes from train.py's evaluation. Free running is greedy (beam 1), decoded with today's decode.py; the e1c
baseline decoded the same way reproduces the README's numbers. `compare_night.py` writes the table to
`.local-data/brainvss/rootcause-opus/night-compare.md`. The linear readout of the pair codes (`--pairlin`) was dropped
before it ran, because both agents' probes found that it adds nothing.

NIGHT_TABLE

## Fixes

1. **More training, before anything else.** One more epoch from e1c (the control `e1c-cont-s1`) cuts fresh-f close
   errors from 829 to 742 (−10.5%) and open errors from 444 to 393 under teacher forcing. 76 of those 87 fewer close
   errors are in decisions where a pair memory is diffuse: both diffuse 348 → 316, one diffuse 376 → 332, both sharp
   105 → 94. E1c has had 5 epochs of training in all (e1 2, e1b 2, e1c 1); the held-out rVSS had 8. A matched-budget
   run is the first thing to settle, and the coordinator has queued one on the live records. No design change.
2. **Proposal for the owner (design change, in the book's spirit): a gate that reads the wire's own star.** The book's
   gate is a number per word category. DESIGN made it a gate on the pair (opener, incoming). The counts say the close
   decision needs the wire's state, not only word categories: perfect word kinds remove at most 5% of the close errors.
   The proposal: the close and open gates read the condensed kind-track star of the open wire (the compile's structure,
   Σ R_key ⊗ Zs(offset) ⊗ kind over its members), of its holder and of the last closed wire, each bound with the
   incoming word's kind, through jointly trained prototypes (rVSS's way of reading a view: a linear score per part,
   log-sum-exp over a few prototypes). This keeps the book's representation (the constellation under construction is
   what decides whether it is finished). It replaces only the pair lookup as the gate's main evidence. Probe2 shows that
   bolting this on to a frozen E1c is not enough, so it must be trained with the gates. The Fable agent is running an
   overlapping variant ("gates with rVSS's view parts"); this proposal is the same idea in brainVSS's own terms.
3. **Forced stays after a wrong head key: fix at the key, not at the close.** Relaxing `can_close` changes nothing (0 of
   2,443 dev decodes differ), because the gate has learned the constraint from its beacon-state input. The 82 forced
   stays (rVSS 30) need the head decision itself to change. One option (a proposal, it changes when a key is decided):
   a nominal's head is chosen when the nominal closes, as the member with the best head log-probability, instead of
   word by word. The gate's beacon state would then not carry "head still empty", and the close gate would decide on
   the wire's evidence.

## Reproduce

```sh
P=/home/salboaie/nlp-venv/bin/python; O=.local-data/brainvss/rootcause-opus; R=.local-data/brainvss/e1/runs/e1c-s1
export CUDA_VISIBLE_DEVICES=
$P strategies/brainvss/e1/rootcause-opus/anatomy.py $R .local-data/brainvss/e1/v3/fresh-f $O/anatomy-e1c-ff.npz
$P strategies/brainvss/e1/rootcause-opus/analyze_anatomy.py $O/anatomy-e1c-ff.npz $O/anatomy-e1c-ff.json
$P strategies/brainvss/e1/rootcause-opus/strata.py $O/anatomy-e1c-ff.npz $O/anatomy-strata.json
$P strategies/brainvss/e1/rootcause-opus/gradcheck.py $R .local-data/brainvss/e1/v3/fresh-f $O/gradcheck-e1c-ff.json --limit 480
$P strategies/brainvss/e1/rootcause-opus/h3count.py .local-data/brainvss/b1/fresh-f.jsonl $O/h3count.json \
  e1c=.local-data/brainvss/e1/decode/e1c-s1-fresh-f-b8n-decoded.jsonl rvss=.local-data/brainvss/rootcause/rvss-nf.moves.jsonl
$P strategies/brainvss/e1/rootcause-opus/probe2.py $R .local-data/brainvss/e1/v3/train .local-data/brainvss/e1/v3/fresh-f $O/probe2-e1c.json --train-msgs 2500
```
