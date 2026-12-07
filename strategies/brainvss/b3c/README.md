# brainVSS B3c: the constellation critic

This page: milestone B3c of [DESIGN.md](../DESIGN.md) (section 6): a classifier that reads the star of any candidate
group of words (a temporary constellation, at any depth) and the star of its context, and gives the probability that
the group is real (a wire of an acceptable circuit); then a first grouping search that picks the groups with it.
Kind: Reference. Nothing of B0, B1, r0 or rVSS is changed: B1's stars are imported from `../stars.py`; B0's tree
builder is copied into `export.mjs`.

**In short.** The critic separates real groups from near misses well (AUC 0.972 against all generated negatives,
0.847 against the wires of circuits judges rejected), clearly above the bag-of-words control (0.935 and 0.817) at
every depth and for every kind of negative, and its probability is roughly calibrated (ECE 0.024). But a grouping
chosen with it is right as a whole on only 29.8% of fresh-f messages (rVSS a19b 84.4%, spaCy 83.4%, with caveats
below). In three of four failures the critic itself prefers the wrong grouping to the label's; a better search would
fix at most the other quarter. As it stands, the critic is not a grouping reader.

**v2 (below).** Trained over whole groupings (structured hinge with the chart in the loop, as span-based parsers),
v1's structured stars with a 4-best chart reach 36.5% ± 0.2 exact grouping on fresh f over three seeds (webmeet
37.8%, general 33.0%; group F1 0.812; development split 58.7% against v1's 46.9%), up from v1's 29.8%; the search now
accounts for only 4% of the wrong groupings, so what remains is the critic's. Still far below rVSS a19b (84.4%) and
spaCy (83.4%). Part of the gap is a label-convention drift: fresh-f judges split multi-sentence messages far more
often than the training labels do.

## Files

| File | What |
| --- | --- |
| `export.mjs` | every message with an accepted circuit: all its accepted and rejected circuits as holding trees; fresh-f messages also with rVSS a19b's and spaCy's circuits |
| `stars3c.py` | the group star, the context star, the bag-of-words control, the size features |
| `groups.py` | positives and negatives of every message, compiled (3 shards, one CPU process each) |
| `critic.py` | the critic and its controls: training, measurement on fresh f |
| `search.py` | the grouping search: a chart over spans scored by the critic |
| `diagnose.py` | why the search fails: search error or critic error, and what differs |
| `summarize.py` | the tables below |
| `prep2.py`, `accepted-by.mjs` | v2: the messages as arrays (words, marks, capitals, label spans), and who accepted each label |
| `train2.py` | v2: flat span stars, exact chart, structured hinge and per-span loss |
| `train3.py` | v2s: v1's structured stars, K-best chart batched on the GPU, structured hinge; `--evaluate` measures a run again with another K |
| `summarize2.py` | v2 tables |
| `run.sh` | every step in order (the critic as one GPU job through `tools/gpu-run.sh`) |

Large files are in `$SOP_NLU_LOCAL_DATA/brainvss/b3c/` (git-ignored): `messages.jsonl`, `groups/shard<i>.*.npy` (11 GB),
`runs/<variant>-s<seed>/` (`model.pt`, `fresh.npy`, `result.json`), `search-*.json` (and `.per-message.jsonl`),
`dev/` (the search's penalty on development messages), `diagnose-*.json`.

```sh
strategies/brainvss/b3c/run.sh        # export 75 s; groups 9 min on 3 processes; critic 15-20 s per epoch on the GPU; search 100 s per critic
/home/salboaie/nlp-venv/bin/python strategies/brainvss/b3c/summarize.py
```

## Data

**Circuits.** Texts with a label (`webmeet-dataset/syntax/train`, `readLabels`: accepted_by judge 21,263, agreement
80,012, written 8,390, plausible 623) or a line in the judged registry (`syntax/verdicts/*.jsonl`,
`readRegistry`: the newest line per text and core counts): 111,616 texts; 110,557 have at least one accepted circuit
(1,059 have none and are left out). Accepted circuits: the label (110,276) and every registry circuit accepted with
another core (8,289), 118,565 in all. Rejected circuits: registry circuits rejected whose core no accepted circuit has,
13,901. Invalid circuits skipped: 24 accepted, 30 rejected. Each circuit becomes its holding tree as in B0.

**Groups.** A group is a wire's own words plus its child groups (pointers are not members); its identity is its word
set, one group per word set per message.

| Kind | What | Train (107,956 messages) | Fresh f (2,601 messages) |
| --- | --- | ---: | ---: |
| pos | every wire, at every depth, of every accepted circuit | 753,088 | 18,880 |
| rejected | a wire of a rejected circuit whose word set no accepted circuit has | 34,257 | 845 |
| add | one word added at the left or right end of an accepted wire (as an own word) | 345,159 | 11,124 |
| remove | one word removed at the left or right end (from the wire or the child holding it) | 456,538 | 14,431 |
| merge | two neighbouring children of one wire (or two neighbouring top wires) made one group | 167,311 | 4,228 |
| split | an accepted wire cut in two between two of its words that no child straddles; both halves | 680,881 | 14,716 |
| random | **added**: two random contiguous spans per message; children = the largest label wires inside | 201,114 | 4,676 |

Every negative is kept only if no accepted circuit of the message has its word set; negatives are deduplicated by word
set in the order of the table. Per accepted wire, the four add/remove variants are tried in a random order and the
first that qualifies is kept; a split uses one random cut per wire. Fresh f (the texts of
`$SOP_NLU_RUNS/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz`, by text and equal up to case and spaces: 2,601
messages) is held out of training and of every choice, and generated by the same procedure (other random draws).
Fresh f has more `general` messages (4,478 of 18,880 positives) than training (13,455 of 753,088).

**Stars** (`stars3c.py`, D = 1024, B1's word stars `f(w)`, `T_word`, exact positions `Z^d`, condensing
`c = ρ(phase(Σ))`):

| Star | Terms |
| --- | --- |
| group star `c(X)` | own word p: `T_word ⊗ Z^(p − a_X) ⊗ f(w_p)`; child group Y: `T_group ⊗ Z^(a_Y − a_X) ⊗ c(Y)` (recursive); a mark between two of its words not inside one child: `T_mark ⊗ Z^(g − ½ − a_X) ⊗ f(mark)`; a word starting in capitals also `V_cap ⊗ T_word ⊗ Z^(p − a_X)` |
| context star | the rest of the message seen from the group's edges: a word left of the group at `Z^(p − a_X)`, right of it at `Z^(p − e_X)`, inside its span but not in it with `T_hole`; marks the same way; capitals |
| control (bag of word stars) | group: `phase(Σ f(w) + Σ f(mark) + V_cap per capitalised word)` over the group; context: the same over the rest. No keys, no order, no binding |
| size features (both) | log(1 + x) of: group words, own words, children, height, words left, words right, holes, message words |

Stars are stored as 8-bit phases (1,024 bytes each).

## The critic

**Definition** (`critic.py`, variant `vsa-mlp`): a one-hidden-layer perceptron. Input: the group star and the context
star as cos and sin of their 1,024 phases each (4,096 reals) plus the 8 size features = 4,104 inputs; 256 ReLU units;
one output logit, P(real) = sigmoid. 4,104 × 256 + 256 + 256 + 1 = **1,051,137 weights**. Binary cross-entropy,
unweighted (P is calibrated to the generated mix: 28.5% positives in training, 27.4% on fresh f), Adam lr 1e-3, batch
1,024, 4 epochs; the epoch kept is the one with the lowest loss on a development split (3% of the training messages,
by message). One GPU job through `tools/gpu-run.sh`, 15-20 s per epoch.

**Controls**: `bow-mlp`, the same classifier over the bag-of-words stars and the same sizes (the control of DESIGN
B3c); `size-mlp`, the same classifier over the 8 size features alone (2,561 weights); `vsa-lr` and `bow-lr`, logistic
regression over the same inputs (4,105 weights).

| Variant | Weights | Seeds | Epoch (dev) |
| --- | ---: | ---: | --- |
| vsa-mlp | 1,051,137 | 3 | 2,2,2 |
| bow-mlp | 1,051,137 | 3 | 4,3,4 |
| size-mlp | 2,561 | 1 | 4 |
| vsa-lr | 4,105 | 1 | 4 |
| bow-lr | 4,105 | 1 | 4 |

**AUC on fresh f**, real against each kind of negative (mean ± sd over seeds)

| Negatives | n | vsa-mlp | bow-mlp | size-mlp | vsa-lr | bow-lr |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| all | 50020 | 0.972 ± 0.000 | 0.935 ± 0.001 | 0.763 | 0.866 | 0.792 |
| all but random | 45344 | 0.970 ± 0.000 | 0.932 ± 0.002 | 0.756 | 0.858 | 0.786 |
| rejected | 845 | 0.847 ± 0.005 | 0.817 ± 0.006 | 0.628 | 0.736 | 0.716 |
| add | 11124 | 0.980 ± 0.001 | 0.943 ± 0.001 | 0.689 | 0.876 | 0.811 |
| remove | 14431 | 0.972 ± 0.000 | 0.918 ± 0.001 | 0.762 | 0.865 | 0.738 |
| merge | 4228 | 0.956 ± 0.002 | 0.919 ± 0.002 | 0.854 | 0.812 | 0.797 |
| split | 14716 | 0.973 ± 0.001 | 0.947 ± 0.002 | 0.779 | 0.859 | 0.816 |
| random | 4676 | 0.989 ± 0.000 | 0.965 ± 0.001 | 0.829 | 0.937 | 0.848 |
| add+remove | 25555 | 0.976 ± 0.000 | 0.929 ± 0.001 | 0.730 | 0.870 | 0.770 |

**AUC by depth** (random spans have no depth and are left out)

| Depth | positives / negatives | vsa-mlp | bow-mlp | size-mlp | vsa-lr | bow-lr |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 3138 / 7281 | 0.984 ± 0.000 | 0.968 ± 0.003 | 0.897 | 0.908 | 0.874 |
| 2 | 5584 / 13958 | 0.973 ± 0.001 | 0.934 ± 0.001 | 0.712 | 0.862 | 0.784 |
| 3 | 3509 / 8931 | 0.966 ± 0.001 | 0.914 ± 0.004 | 0.717 | 0.836 | 0.740 |
| 4 | 2882 / 6735 | 0.955 ± 0.002 | 0.903 ± 0.004 | 0.737 | 0.831 | 0.752 |
| >=5 | 3767 / 8439 | 0.969 ± 0.000 | 0.928 ± 0.002 | 0.720 | 0.849 | 0.779 |

**AUC by area**

| Area | vsa-mlp | bow-mlp | size-mlp | vsa-lr | bow-lr |
| --- | ---: | ---: | ---: | ---: | ---: |
| webmeet | 0.975 ± 0.000 | 0.945 ± 0.001 | 0.761 | 0.874 | 0.803 |
| general | 0.961 ± 0.002 | 0.896 ± 0.002 | 0.767 | 0.836 | 0.756 |

**Calibration**, vsa-mlp seed 1 (ECE 0.0240, Brier 0.0567)

| Predicted P | Groups | Mean P | Observed real |
| --- | ---: | ---: | ---: |
| 0.0-0.1 | 45126 | 0.009 | 0.026 |
| 0.1-0.2 | 2639 | 0.144 | 0.240 |
| 0.2-0.3 | 1641 | 0.247 | 0.348 |
| 0.3-0.4 | 1215 | 0.349 | 0.449 |
| 0.4-0.5 | 1063 | 0.449 | 0.513 |
| 0.5-0.6 | 1021 | 0.550 | 0.584 |
| 0.6-0.7 | 1044 | 0.651 | 0.663 |
| 0.7-0.8 | 1263 | 0.753 | 0.743 |
| 0.8-0.9 | 1821 | 0.855 | 0.829 |
| 0.9-1.0 | 12067 | 0.982 | 0.969 |

**Calibration**, bow-mlp seed 1 (ECE 0.0442, Brier 0.0901)

| Predicted P | Groups | Mean P | Observed real |
| --- | ---: | ---: | ---: |
| 0.0-0.1 | 41930 | 0.011 | 0.045 |
| 0.1-0.2 | 3901 | 0.145 | 0.248 |
| 0.2-0.3 | 2700 | 0.248 | 0.340 |
| 0.3-0.4 | 2136 | 0.348 | 0.400 |
| 0.4-0.5 | 1817 | 0.449 | 0.471 |
| 0.5-0.6 | 1580 | 0.550 | 0.547 |
| 0.6-0.7 | 1570 | 0.649 | 0.603 |
| 0.7-0.8 | 1629 | 0.751 | 0.641 |
| 0.8-0.9 | 2053 | 0.853 | 0.743 |
| 0.9-1.0 | 9584 | 0.981 | 0.943 |

What it says:

- **Binding carries information a bag of words does not**: the critic beats the control by 3.7 points of AUC overall,
  by 4.7 against add/remove, 3.7 against merges, 2.6 against splits, and 3.0 against the judges' rejections; the gap
  grows with depth (1.6 points at depth 1, 5.2 at depth 4) and is largest on `general` (6.5 points).
- **The judges' rejections are the hard negatives** (0.847): their wires are whole constellations a strategy wrote
  and a judge turned down, not programmatic one-word shifts; they are also few in training (34,257).
- **The stars carry most of it, and the hidden layer matters**: the size features alone give 0.763 (they do best on
  merges, 0.854, where the merged group is simply too big); a logistic regression over the same stars gives 0.866
  (control 0.792): the evidence is in conjunctions of terms (which word at which place, with what around it), which a
  linear readout of a bundle cannot form.
- **Calibration is fair** (ECE 0.024): the critic is somewhat overconfident at the low end (groups given 0.1-0.4 are
  real 10 points more often than said) and close above 0.5. No separate calibration on judged circuits was fitted
  (see simplifications).

## A first grouping search

`search.py`: a chart over every contiguous span of the message, scored by increasing width; a span's structure is the
best set of chosen sub-spans inside it (its children), so the critic sees a constellation built as in training;
dynamic programming picks the set of nested spans with the largest sum of log-odds, with every word inside some
chosen group (span-based constituency parsing: Stern, Andreas and Klein 2017; Kitaev and Klein 2018). A penalty λ
(a span is chosen only if its log-odds exceed λ) was tried on 3,244 development messages (the critic's development
split, not trained on): exact grouping 46.9% at λ = 0, 44.6% at 1, 37.3% at 2, 28.6% at 3, so λ = 0. Measured: exact
grouping (the set of the wires' word sets equal to the label's) and group precision, recall, F1, against the label;
rVSS a19b's and spaCy's circuits on the same messages (`rvss.jsonl`, `spacy.jsonl` of fresh f) measured the same way.

| Area (messages; label all contiguous) | Reader | Exact grouping | Group precision | Recall | F1 |
| --- | --- | ---: | ---: | ---: | ---: |
| webmeet (1891; 1752) | chart + critic (vsa-mlp) | 590 (31.2%) | 0.797 | 0.763 | 0.780 |
|  | chart + control (bow-mlp) | 476 (25.2%) | 0.721 | 0.718 | 0.719 |
|  | chart + sizes only (size-mlp) | 104 (5.5%) | 0.445 | 0.269 | 0.335 |
|  | rVSS a19b | 1598 (84.5%) | 0.958 | 0.948 | 0.953 |
|  | spaCy | 1530 (80.9%) | 0.947 | 0.949 | 0.948 |
| general (699; 671) | chart + critic (vsa-mlp) | 182 (26.0%) | 0.791 | 0.733 | 0.761 |
|  | chart + control (bow-mlp) | 105 (15.0%) | 0.645 | 0.644 | 0.644 |
|  | chart + sizes only (size-mlp) | 17 (2.4%) | 0.482 | 0.323 | 0.387 |
|  | rVSS a19b | 589 (84.3%) | 0.962 | 0.953 | 0.958 |
|  | spaCy | 631 (90.3%) | 0.974 | 0.972 | 0.973 |
| all (2590; 2423) | chart + critic (vsa-mlp) | 772 (29.8%) | 0.796 | 0.756 | 0.775 |
|  | chart + control (bow-mlp) | 581 (22.4%) | 0.702 | 0.699 | 0.701 |
|  | chart + sizes only (size-mlp) | 121 (4.7%) | 0.455 | 0.282 | 0.348 |
|  | rVSS a19b | 2187 (84.4%) | 0.959 | 0.949 | 0.954 |
|  | spaCy | 2161 (83.4%) | 0.954 | 0.955 | 0.954 |

rVSS has no circuit for 12 messages (counted as wrong). The chart takes 37 ms per message on one CPU thread (vsa-mlp).

The critic chooses better groupings than its control (29.8% against 22.4% exact, F1 0.775 against 0.701) and far
better than sizes alone (4.7%), so the stars help the search too; all three are far below rVSS and spaCy. Development
messages (labels settled by agreement for 2,393 of 3,244, a judge's for 584) come out 46.9% exact; fresh f (a
judge's label for 2,087 of 2,590, agreement for 413) 29.8%: the critic learned mostly the conventions of the circuits
spaCy and rVSS agree on.

**Why it fails** (`diagnose.py`, vsa-mlp seed 1, the 1,651 wrong messages whose label groups are all contiguous):
in 1,259 (76%) the critic's objective scores the found grouping at least as high as the label's (a critic error: no
search would pick the label); in 392 (24%) the label scores higher and the chart missed it (the inside-dependent
scores make the chart approximate). Missed label groups: 1,923 of 4 or more words, 1,273 of 2-3, 456 of one word;
extra groups: 1,432 of 4 or more words, 863 of 2-3, 337 of one word, and 308 spans of the whole message (two top
wires joined into one group: a whole-message span has an empty context star, and most training messages have one top
wire covering everything, so such spans look real). Exact grouping needs every one of about 7 groups right: at the
critic's error rate per group, few messages come out whole, even though its AUC on near misses is high.

**Caveats on the comparison.** rVSS a19b was trained on sets that contain every fresh-f text (B1's README), and many
labels are circuits settled by agreement of spaCy and rVSS, so both references are favoured; the critic never saw a
fresh-f text. The label of a message is one accepted circuit; a grouping equal to another accepted circuit of the
message counts as wrong here. 167 of 2,590 labels have a group that is not contiguous, which the chart cannot produce.

## B3c v2: span scores trained over whole groupings

Why: v1's diagnosis (three quarters of the wrong groupings are critic errors) points at how the critic was trained:
one group at a time against near misses, while the chart adds up the log-odds of every span. The established remedy
for span-based parsers (Stern, Andreas and Klein 2017; Kitaev and Klein 2018) is to train the span scores over whole
trees: decode with the chart in the training loop, loss-augmented, and require the label's tree to beat the best wrong
tree by its Hamming loss over spans (structured hinge). Files: `prep2.py` (arrays), `train2.py` (flat span stars,
exact chart), `train3.py` (v1's structured stars, approximate chart), `accepted-by.mjs` (judged labels),
`summarize2.py` (tables). Data and runs: `$SOP_NLU_LOCAL_DATA/brainvss/b3c/v2/`.

**What was built.**

| Piece | What |
| --- | --- |
| structured hinge in the loop | per message `max(0, max_T [score(T) + Hamming(T, T*)] − score(T*))`; the max found by decoding with `s + 1 − 2·[span ∈ T*]` (Hamming loss over spans decomposes over spans); score(T) = sum of the critic's logits of T's spans; per-span BCE kept as an auxiliary term where the development split said it helps |
| v2 flat (`train2.py`) | a span's star does not depend on the groups chosen inside it, so the chart is **exact** (no search errors by construction; checked: the label never outscores the decoded grouping). Group star of [i, j] from prefix sums (words at `Z^(p − i)`, marks, capitals); `vsa2` adds the same group read from its right edge (`Z^(p − j)`), so the last word has a fixed place like the first; context star with the message's two edges (`T_bos ⊗ Z^(−1−i)`, `T_eos ⊗ Z^(n−j)`); sizes. MLP 4,100 or 6,148 inputs → 256 or 512 ReLU → 1 |
| v2s structured (`train3.py`) | v1's own stars (child groups bound as `T_group ⊗ Z^(a−i) ⊗ c(child)`, condensed with ρ), checked equal to v1's (cosine 1.0); started from v1's critic (1,051,137 weights); chart computed width by width for a whole batch on the GPU; a span's inside depends on what was chosen, so the chart is approximate; **K-best**: the K best covers of each span's inside are kept and the span is scored with each (a beam over partial constellations), in training and in decoding |
| judged labels weigh 3 | DESIGN 6 (as rVSS d19s): a message whose label a judge accepted (`accepted-by.mjs`, 16,979 of the 95,871 training messages) weighs 3 in the loss (`jw=3`) |
| whole-message spans | the context star now carries the two edges of the message, so it is never empty |
| non-contiguous labels | a label group that is not contiguous cannot be a span: those messages (8.4% of training, 167 of 2,590 on fresh f) are left out of training and every result is also given apart for them |

All choices (epoch, auxiliary term, learning rate, K) were made on the development split (3,244 messages, line % 100 < 3,
never trained on); fresh f was measured once per run.

**Results on the development split and fresh f** (seed 1 unless said; exact = the set of the wires' word sets equal
to the label's; F1 over groups; fresh f: 2,590 messages, webmeet 1,891, general 699):

Runs (all trained on the 95,871 training messages whose label groups are contiguous): `bce`, `hinge` flat stars,
256 hidden units, 3-4 epochs; `vsa2-*` flat stars with the right-edge star, 512 hidden units (`-bce` per-span loss,
`-hinge-aux` hinge + BCE, 8 epochs; `-jw1-e14`, `-jw3` 14 epochs, judged weight 1 or 3); `bow-jw3` the bag-of-words
control in the `vsa2-jw3` setting; `v2s-*` v1's structured stars from v1's critic, learning rate 3e-4 (`hinge-lr3`: 4
epochs of 40,000 messages, judged weight 1, K = 1; `K1-jw3`, `K4-jw3`: 6 epochs of 48,000 messages, judged weight 3,
K = 1 or 4).

| Reader | Dev exact | webmeet exact | webmeet F1 | general exact | general F1 | all exact | all F1 | label contiguous: exact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v1: chart + critic (vsa-mlp-s1) | 46.9% | 31.2% | 0.780 | 26.0% | 0.761 | 29.8% | 0.775 | 31.9% |
| v2 bce | 38.1% | 23.9% | 0.766 | 15.2% | 0.713 | 21.5% | 0.753 | 23.0% |
| v2 hinge | 41.6% | 25.5% | 0.777 | 17.6% | 0.731 | 23.4% | 0.766 | 25.0% |
| v2 vsa2-bce | 52.0% | 30.8% | 0.815 | 25.8% | 0.788 | 29.4% | 0.808 | 31.4% |
| v2 vsa2-hinge-aux | 52.7% | 31.6% | 0.815 | 26.6% | 0.790 | 30.2% | 0.809 | 32.3% |
| v2 vsa2-jw1-e14 | 55.4% | 32.5% | 0.820 | 26.3% | 0.790 | 30.8% | 0.813 | 32.9% |
| v2 vsa2-jw3 | 53.7% | 34.6% | 0.821 | 26.5% | 0.798 | 32.4% | 0.815 | 34.6% |
| v2 bow-jw3 | 20.8% | 16.1% | 0.666 | 10.3% | 0.593 | 14.6% | 0.648 | 15.6% |
| v2 v2s-hinge-lr3 | 55.4% | 36.5% | 0.798 | 28.5% | 0.772 | 34.3% | 0.792 | 36.7% |
| v2 v2s-K1-jw3-s1 | 54.6% | 37.1% | 0.799 | 30.6% | 0.777 | 35.3% | 0.794 | 37.8% |
| v2 v2s-K4-jw3-s1 | 58.9% | 37.6% | 0.816 | 32.8% | 0.800 | 36.3% | 0.812 | 38.8% |
| rVSS a19b | - | 84.5% | 0.953 | 84.3% | 0.958 | 84.4% | 0.954 | 85.5% |
| spaCy | - | 80.9% | 0.948 | 90.3% | 0.973 | 83.4% | 0.954 | 84.0% |

Over seeds (mean ± standard deviation; the flat setting has one seed: its seeds 2 and 3 waited for the GPU behind
other agents' jobs and were dropped):

| Setting (seeds) | Dev exact | webmeet exact | webmeet F1 | general exact | general F1 | all exact | all F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| flat vsa2, hinge + aux, judged x3, 14 epochs (1) | 53.7 | 34.6 | 0.821 | 26.5 | 0.798 | 32.4 | 0.815 |
| structured v2s, hinge, K = 4, judged x3, from v1 (3) | 58.7 ± 0.3 | 37.8 ± 0.2 | 0.815 ± 0.000 | 33.0 ± 0.4 | 0.802 ± 0.002 | 36.5 ± 0.2 | 0.812 ± 0.000 |

**What it says.**

- **Structured training helps, and helps most where the critic sees structure.** On flat span stars, the hinge beats
  the per-span loss on the same features (v2 `hinge` 23.4% against `bce` 21.5% exact on fresh f; `vsa2-hinge-aux`
  30.2% against `vsa2-bce` 29.4%), a small gain. On v1's structured stars, fine-tuning v1's critic with the hinge
  raises exact grouping from 29.8% to 34.3-35.3% (K = 1), and to 36.5% ± 0.2 (three seeds) when the chart keeps the 4
  best insides of every span in training and decoding (`v2s-K4-jw3`; webmeet 37.8%, general 33.0%; development split
  58.7% against v1's 46.9%).
- **The search must be the one trained with.** A critic trained with the 1-best chart loses when decoded with a wider
  chart (v2s-hinge-lr3: development 55.4% at K = 1, 53.0% at K = 2, 50.7% at K = 4) although the label outscores the
  decoded grouping less often (fresh-f search errors 515 of 1,532 wrong, 151 of 1,578, 67 of 1,625): its 1-best search errors were hiding groupings it
  had never been trained against. Trained with K = 4, the same search gives the best results; decoding that critic
  with K = 8 changes nothing (development 58.7% against 58.9%, fresh f 36.3% both; search errors 40 against 55 of 1,483).
- **Critic against search errors.** v1: 76% critic errors, 24% search errors. Flat stars (exact chart): 100% critic
  errors by construction. v2s at K = 1: 514 of 1,534 wrong groupings are search errors (34%, `v2s-hinge-lr3`; 523 of
  1,508 for `v2s-K1-jw3`); at K = 4: 55-66 of 1,472-1,483 over the three seeds (4%). With structured training and a 4-best chart the remaining failures are almost all the critic's.
- **The right edge matters for flat stars**: reading the group from its last word as well (`vsa2`, with 512 hidden
  units and 8 epochs) lifts the flat critic from 21.8-23.4% to 30.2% exact; the runs differ in more than the right edge
  (hidden 256 and 4 epochs before), but after one epoch, on development, `vsa2-hinge-aux` is at 35.7% against 26.4% for
  `hinge-aux`.
- **Judged labels weighing 3** lower the development score (mostly agreement labels: 55.4% → 53.7%, flat, 14 epochs)
  and raise fresh f (mostly judged labels: 30.8% → 32.4%): the weight moves the critic toward the judges' conventions.
  It is the design's setting (DESIGN 6), not chosen on fresh f; both are reported.
- **The bag-of-words control** stays far below (bow-jw3: 14.6% exact, F1 0.648, against 32.4% and 0.815 for the same
  flat critic with binding).
- **Still far from rVSS and spaCy** (84.4% and 83.4% exact). Group F1 0.81-0.82 against 0.95.
- **Non-contiguous labels**: 167 fresh-f messages; no chart reader can be exact on them (0%), their group F1 is
  0.74-0.75 for v2 against 0.73 for v1.

**A label-convention drift behind the whole-message spans.** The edge markers did not remove the extra whole-message
groups (v1 308, v2 flat 201-311, v2s 145-166 on the wrong fresh-f messages; judged weight 3 lowers them: flat 245 → 201). Part of them likely comes from the labels:
among messages with a sentence-ending mark inside (counted only for this analysis, never used by any reader), the
training labels have one group covering the whole message in 37.3% of the labels settled by agreement and 26.0% of the
judged ones, but the fresh-f labels in only 6.3% (judged) and 1.9% (others). The judges of fresh f split
multi-sentence messages into separate top wires far more often than the labels the critic learned from. This is a
question for the data session (are the older labels to be re-judged under the newer convention?), not something a
reader can learn from these labels.

**Keys from B1's route book (asked, not done).** The route book keys the stars of a wire given the wire's type, its
opener and the station-HMM posteriors of the message (B1 `train.py`: `wt`, `wo`, `post`); a candidate span has no type
yet, and the posteriors exist only for the messages of rVSS's sets (`stations.jsonl`), not for all 110,557 messages
here. Keying every candidate would mean scoring each span under each of the four wire types with the route book in the
chart's inner loop, after computing the posteriors for every message: not feasible in this run. The group stars stay
unkeyed (v1's simplification, still listed below).

## Design parts: built, simplified, missing

| Design part (DESIGN B3c) | State |
| --- | --- |
| positives: every wire at every depth of accepted circuits (labels and judged registry) | built |
| negatives: wires of rejected circuits no accepted circuit has | built (34,257 train, 845 fresh f: few, the registry holds 13,901 rejected circuits) |
| negatives: one word added or removed at either end, two neighbouring groups merged, one split | built; **simplified**: one add/remove variant and one split cut per wire (sampled, not all), to keep 2.7 M groups; a merge is the flat union of the two groups (not a new parent holding both) |
| random spans as negatives | **added** (not in the design): the chart scores every span, most of them far from any wire; without such negatives the critic would never have seen them |
| group star "with the same stars and keys as B1" | **simplified: no keys and no type in the group star.** A candidate group's keys and type are chosen after the group (by B1's route book, given a grouping); at decoding time they do not exist. Compiling positives with the label's keys and negatives with made-up keys would let the critic read the label through the keys. B1's reader keys a whole circuit replayed from oracle moves and cannot yet key a group that is not part of a valid circuit. Members are bound to their place (`Z^(p − a_X)`) and child groups to theirs, with B1's word stars and condensing; keying every candidate with the route book is the next step |
| context star: "the rest of the message, or the parent constellation" | the rest of the message (the parent is not known while groups are chosen bottom-up) |
| punctuation and capitals | **added** as evidence terms (mark stars, a capital star) in the group, context and control stars; never a rule |
| classifier, size features | built: MLP 1,051,137 weights; controls bag-of-words MLP, sizes only, logistic regressions |
| calibration of its probability on judged circuits | **simplified**: calibration measured on fresh f (table); no separate calibration fitted on judged circuits |
| three seeds before a conclusion | v1: MLP critic and bag-of-words control 3 seeds; size-only, logistic regressions, the v1 search 1 seed. v2: the structured setting (v2s, K = 4) 3 seeds; every other v2 run, the flat setting included, 1 seed (its seeds 2 and 3 were dropped: the GPU was busy with other agents' jobs) |
| decoding as a search with backtracking: beam over partial constellations, or a chart over spans | v1: the chart over spans (contiguous spans only). v2: the chart trained in the loop (structured hinge, loss-augmented); exact for flat stars; for structured stars a K-best chart (the K best insides of every span, a beam over partial constellations), K = 4 |
| scores calibrated as probabilities (v1) / as tree scores (v2) | v2's span scores are trained as log-potentials of whole groupings (hinge), not as probabilities: they are not calibrated and v1's calibration table does not apply to them |
| keys from B1's route book in the group star | **missing** (asked again for v2): the route book needs the wire's type and the station posteriors, which a candidate span does not have (see v2) |
| non-contiguous label groups | v1 and v2: a chart over contiguous spans cannot produce them; v2 leaves those messages out of training and reports them apart (167 fresh-f messages, exact 0%) |
| exact grouping against a19b's grouping, split webmeet/general | built (above) |
| a certainty for every group of a long text, decoding long texts block by block | **missing** (no long-text circuits exist yet, as in B0) |
