# brainVSS capacity diagnosis (2026-12-04)

**Question.** Does brainVSS (model `v14-ka-c13`, D = 1024 complex components) fail on long sentences because its fixed-size vectors saturate (crosstalk grows with the text), so that a larger D would help?

**Answer: no.** Step 1 (no training) found no sign of saturation, so step 2 (D = 2048) was not run. The long-sentence errors come from real-text constructions the model has not learned (attachment far from the opener, open and close decisions), not from the vector size.

## Method

The test is teacher forcing: the model sees the gold state before each decision. Gold means the judged circuit, and only circuits a judge accepted (grades L8 to L10) were used. They come from two places:

- the real-segments dev set: 576 texts;
- the official benchmark v3 pieces: 4,235 texts.

The circuits went through the same move oracle, export, station model and `prep.py` flags as records v11 to v14 (`make-records.sh`, `select.mjs`). 4,805 of the 4,811 texts could be turned into moves, and none of them is trained on. For contrast, the same measures were taken on the internal dev set of v11 (2,443 messages from the training distribution).

`analyze.py` loads the model the way `decode.py` does and runs `train.forward`, the training code. A gold move counts as right when every record it needs is right, as in `train.evaluate`. The memory reads are captured with hooks. Results are in [step1-c13.json](step1-c13.json). The run took about 1 minute on the GPU (through `tools/gpu-run.sh`).

## Evidence

### (a) Move accuracy by sentence length

The per-move accuracy is the share of gold moves the model gets right.

| Words | Real: per move | Real: messages with every move right | Internal dev: per move | Internal dev: messages all right |
| --- | --- | --- | --- | --- |
| 1-5 | 90.1% | 54.3% | 97.7% | 84.7% |
| 6-10 | 96.6% | 63.6% | 97.9% | 74.9% |
| 11-20 | 97.2% | 50.0% | 98.0% | 60.2% |
| 21-40 | 95.8% | 18.7% | 98.2% | 37.5% |
| 41+ | 93.7% | 0% (44) | 98.4% | 27.5% |

- On the internal dev set, D = 1024 holds per-move accuracy steady, and even slightly higher, up to 41+ words. Saturation would hurt long messages whatever their source.
- On real text, per-move accuracy drops by only 1.4 points (11-20 to 21-40). Whole-message accuracy collapses because every extra decision is another chance to fail.
- Wrong messages also carry more wrong moves as length grows: 3.2 per wrong message at 21-40 words and 7.9 at 41+ on real text, against 1.9 and 2.5 on the internal dev set.

### (b) Word position and where the first wrong move falls

- **No decay toward the end.** In real 21-40-word pieces, accuracy by tenth of the sentence is 97.9, 95.8, 96.4, 94.6, 95.1, 95.0, 95.4, 95.5, 95.3 and 96.2%. It is flat after the first tenth.
- **The first wrong move falls early as often as late.** In 21-40-word pieces it falls in the first seven tenths about evenly (59, 66, 66, 66, 55, 58, 40, then 30, 19, 46). A state that fills up would push errors toward the end, so this looks like a constant risk per decision.
- **The same position is harder only inside a long sentence.** Words 10-19 are right 96.9% of the time in an 11-20-word piece and 95.0% in a 21-40-word piece. This points to harder constructions in long sentences, not to anything that builds up with position.

### (c) Crosstalk: margins of the memory reads

The memory reads are G1 and G2 (the gate pair memories) and A and B (the route book's opener and pair memories). They read bindings of a few stars, so their crosstalk does not depend on sentence length. The kind window covers only ±3 words.

- **Wrong reads have the same margin at every length.** The gap between the best and second-best slot cosine is about 0.0015 to 0.002 at every length, on both data sets. On the internal dev set, the G1 top attention weight is 0.67, 0.65, 0.63, 0.61 and 0.63 from short to long. It stays flat.
- **On real text, margins shrink with length because the queries are less familiar.** The G1 top attention weight falls from 0.59 to 0.48 between 1-5 and 41+ words, and the cosine gap falls with it. The query's size |q| falls too, from 0.135 to 0.088 for G1/A. The query size reflects how confident the word-kind reading is. On the internal dev set |q| stays between 0.11 and 0.14 at 41+ words.
- **The model's cosines are above random noise.** The noise floor for random unit stars at D = 1024 is 1/sqrt(2D) = 0.0221 (times |q|). The spread of the slot cosines is about 1.4 times that floor, and right reads stand above the spread.
- **Wires with many members are rare in training, not crowded.** The one superposition that grows with the text is a wire's bundle of members, where a wire is a phrase or clause under construction. The cosine between the soft star and the label's star holds at 0.75 to 0.83 for 2 to 9 members on the internal dev set. On real text it falls at 7-9 members (0.62) and at 10+ (0.16, 218 wires). The internal dev set has only 2 wires with 10+ members, so these are unseen constructions such as long lists. At n = 10, a member's cosine with the bundle is about 0.32 against noise of 0.022, so this is not a capacity limit.

### What the errors are

Accuracy falls with the distance from the word to the opener of the phrase it attaches to (rVSS's distance buckets). For real 21-40-word pieces it is 98.1% at distance 0, 96.4% at 1, 94.1% at 2-3, 91.8% at 4-7 and 90.1% at 8+. The same buckets in 11-20-word pieces give 98.4, 97.1, 95.8, 94.3 and 92.0%. Long sentences have more far moves: 14.7% of them are at distance 4 or more, against 8.7% for 11-20 words.

Wrong moves by kind, in real 21-40-word pieces:

| Kind of move | Accuracy | Wrong moves |
| --- | --- | --- |
| open | 93.7% | about 620 |
| place | 97.3% | about 445 |
| close | 95.9% | about 425 |
| coordination | 87.9% | about 70 |
| reopen | 46% | (rare) |
| point | 36% | (rare) |

## Decision

Step 1 points to unseen real constructions and far attachment (open and close decisions, long lists and coordinations), with errors that compound over more decisions. It does not point to saturation of D = 1024. Step 2 (re-expressing the keys or warm-starting at D = 2048) was therefore not run.

A finding for any future D change: the seeded permutations `qperm`, `cperm` and `rho` are redrawn in full at another D. The learned keys K, K2 and KC read windows permuted by `rho`, so copying the first 1024 components would not carry them over unless the permutations at 2048 are made to extend the ones at 1024.

## Files

| File | Contents |
| --- | --- |
| `select.mjs` | The accepted judged circuits of the real pieces (evaluation only), as one `moves.mjs` part. |
| `make-records.sh` | Oracle, export, join, stations and `prep.py eval`; records in `$SOP_NLU_LOCAL_DATA/brainvss/e1/capacity/` (about 100 MB). |
| `analyze.py` | The teacher-forced measures by length and position, the first wrong move, and the margins of the memory reads. |
| `step1-c13.json` | The results for `v14-ka-c13`. |

To rerun on another model:

```sh
tools/gpu-run.sh python -c '...core, runpy...' analyze.py --run <run> --code <snap>/strategies/brainvss/e1 --set real=$SOP_NLU_LOCAL_DATA/brainvss/e1/capacity/real --set internal-dev=$SOP_NLU_LOCAL_DATA/brainvss/e1/v11/dev --origin $SOP_NLU_LOCAL_DATA/brainvss/e1/capacity/real.jsonl --out <json>
```

The exact invocation is in this commit's message.
