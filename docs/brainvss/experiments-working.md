[Home](../README.md) › [brainVSS](README.md) › What works

# What works: B0, B1, B2, E7's chooser, and since 2026-12-01

This page: the brainVSS experiments that worked and are kept: B0 blocks for long texts, B1 placement with the
grouping given, B2 the verifier, what was learned about the beacon, E7's chooser, and the changes since 2026-12-01
that made E1 the library reader. Kind: Reference.

Full tables and commands: [strategies/brainvss/README.md](../../strategies/brainvss/README.md).

## B0: blocks for long texts (nothing learned)

**What it is.** One constellation per wire, condensed into a star; above the top wires, blocks of at most k_b
consecutive top-wire stars, condensed and gathered again up to one text star. Read back with one 5σ threshold at
D = 1024. No long-text circuits existed, so long texts were concatenations of consecutive labelled messages of one
file.

| Texts | Exact: no blocks / k_b = 8 |
| --- | --- |
| Messages (103,827) | 99.995% / same |
| 16-message windows | 98.80% / 99.93% |
| 64-message windows | 0% / 99.50% |
| Whole files (574) | 0% / 99.48% |

**Result.** Without blocks a text star fails from about 17 top wires and always past 32 (the design expected about
48). k_b = 8 reads long texts back almost exactly; k_b = 16, the design's default, loses a few terms; k_b = 32
fails. Median 42 ms for a whole file. **Cause of the earlier limit**: a bundle of k terms loses terms at the 5σ
threshold earlier than the mean similarity suggests, because crosstalk spreads each term's similarity.

## B1: the route book with the grouping given

**What it is.** rVSS's M2a test again, at full scale: every word placed in its (given) wire gets its key from five
drawings (opener, pair, path, backward at a claim, beacon), each with a memory of 256 slots and a distance term; a
weighted vote; cleanup against the named key stars of the wire's type. Trained by key cross-entropy plus per-wire
cosine on 241,898 messages without the fresh-f texts. Control: M2a's logistic regression on the same rows.

| Fresh f, in order | Route book / control |
| --- | --- |
| Keys right, 3 seeds | 97.31% / 95.80% (+1.5) |
| Messages all right | 75.4% / 57.1% |
| Depth 4, from ≤ 2 | 94.9% / 92.2% |
| Depth 5+, from ≤ 2 | 95.4% / 90.5% |

**Result.** Inside the expected +1.5 to +2 points, and a large, stable gain in whole messages. The relative
drawings carry to deeper levels than they were trained on (the repository's "trained on two levels, reads three",
here read to 5+). Ablations: retrained without one drawing the others make up most of it; the distance terms add
nothing measurable; the per-wire cosine does not raise keys but makes the built constellations close to the compiled
ones (mean cosine 0.24 against 0.08), which B2 needs. Margins are calibrated: 99.4% right where the margin is ≥ 5.

## The beacon

Removing the beacon raised keys right at 60,000 messages; the owner asked to keep it and find out why.

- **Negation read as a marker** (19.7% right): the beacon depends only on the wire type and the distance, and a
  relation almost always starts with a marker. At full scale the other drawings outvote it (94.4%).
- **Its strength could not be learned**: `phase()` turned tiny learned weights (±0.01) into a full-strength vote.

The repair `--beacon-raw` keeps the pull at its learned size. Three seeds each: keys right 97.31% with it, 97.41%
without (inside the seed spread); per-wire cosine 0.63 against 0.55. Owner's decision: the beacon stays, repaired,
as a mechanism of the book. As a confidence signal for the verifier it adds nothing (AUC 0.778 to 0.781).

## B2: the verifier

**What it is.** The candidate circuit's grouping is replayed, B1's route book places every star, and twelve
features (lowest and mean key log-probability, per-wire cosine, drawing agreement, residual, size) enter one
logistic regression. To avoid seen-data features, the route book was retrained without half the registry's texts
(set A), and the calibration trained on set A.

| Scorer (fresh f) | AUC |
| --- | --- |
| brainVSS B2 | 0.778 |
| Size features only | 0.657 |
| ModernBERT (holdout) | 0.829 |
| Mean of the two | 0.856 |

**Result.** Real signal (0.778 against 0.657 for size alone); weaker than ModernBERT alone but complementary; 9-17
ms per circuit on the CPU, 10-20 times faster. The strongest single feature is the lowest key log-probability (AUC
0.761). How B2 is used beside the other checks: [The verifiers](../validation/verifiers.md).

## E7 and E7b: the text's star by soft reading

**What it is.** The owner's direction (2026-11-29). brainVSS gives a text one star, built from the text alone: its
reader keeps a weighted set of coherent stack histories (beam 8) and mixes their circuit stars by probability. The star
is trained to land near the star S* of the accepted circuit (B0's compile) and far from near misses. A chooser picks the
candidate circuit closest to the text's star. Records: [strategies/brainvss/e7/README.md](../../strategies/brainvss/e7/README.md),
[strategies/brainvss/e7b/README.md](../../strategies/brainvss/e7b/README.md).

| Fresh f (2,592 texts held out) | E7b | ModernBERT | always spaCy |
| --- | ---: | ---: | ---: |
| The label, among about 39 near misses | 54.0% | 30.0% | 80.3% |
| Accepted, between spaCy and the held-out rVSS | 90.4% | 92.9% | 92.8% |
| Verifier AUC (spaCy/rVSS) | 0.766 | 0.847 | |
| Its own reading: top-1 is the label; 1–3 readings hold it | 45.0%; 60.6% | | |

**Result.** It works as a chooser among near misses: it finds the exact label about twice as often as ModernBERT,
the case the guided verifier B2 could not handle. It does not beat always taking spaCy, and as a verifier it is weaker
than ModernBERT.

**Why: the reader.** When the reader's beam holds an accepted circuit, the text star picks right 87% of the time;
when it does not, 29%. Branching the decoder's greedy decisions (`decode.py --branch-atoms`) raised coverage by 7–10
points, but the choice did not follow, because the reader puts little weight on the histories it newly finds. More
star training did not change that. The next step re-runs the star on the repaired E1 reader
([handover](../../strategies/brainvss/e7b/HANDOVER.md)).

## Missing parts of B1 and B2

From the README's parts table: the message-star cosine, the drawings' agreement score as a separate output, the
margin against negatives inside the route book's own training, B2's free score (needs a brainVSS pilot), B2's
per-wire localisation against the judge's note.

## Since 2026-12-01

What was kept, with its measured effect. Model names (c9, c17ns ...) are explained in [The models](models.md);
the inputs in [How the reader reads](reader.md).

| Change | Effect |
| --- | --- |
| Per-word tables `--kind-lex 5` and `--lex 5` (from 2026-11-30) | Dev messages with every move right +86 of 2,443, key errors -25%. In every model since. |
| `--loss-share`: each loss term weighted by its share of records (2026-12-01) | Dev every move right 55.81% → 58.91%; official v1 known rejections 188 → 160. |
| Attention over the message, `--kind-attn 4` (2026-12-02) | A tie at first, then the best line: v8b-ka-c2 91.9% GOAL with 1-3 readings, c4 92.50%. |
| Label repairs, records v9 to v11 (2026-12-02/03) | Official v1 with 1-3 readings 92.94% (c5) → 93.88% (c9). |
| Part-by-part reading of a turn (2026-12-03) | Public prompts 33.7% → 39.3%. |
| List label tied to its item (2026-12-04) | Official v3 real pieces +6.4 to +7.0 points (c11 59.5% → 65.9%). |
| Real-segment labels (records v12, v14) | Real pieces 59.9% (c9) → 65.9% (c11) → 69.0% (c14). |
| Clause pieces with circuits derived from judged labels (records v16ns) | c17ns: NLU 91.0%, real pieces 70.6%, both best at the time; installed. |
| Contextual word-role channel, `--ctx-role` (c19) | NLU 91.6%, real pieces 73.1%, normal text 74.7%; wrong-clause rejections -30%; installed. |
| First-reading ranker (c7, c9) | Small: official v1 first reading +2 messages (c7); dev +16 (c9). |
| Faster decoding `--fast` and the slim model file | The same readings; beam 4x faster; model file 610 MB → 24 MB. |
| Cutting long texts before reading (experiment) | brainVSS on 50 long texts: 22% whole → 36-42% cut ([Long texts](long-texts.md)). |

---

Next: [What failed as tried, and why](experiments-failed.md) · Up: [brainVSS](README.md)
