# First-reading selector for brainVSS c19 (2026-12-06)

The c19 diagnosis (`../2026-12-06-c19-diagnosis/`) found that for 29% of the normal-text pieces c19 gets rejected, an
accepted circuit is already among the other beam readings. This run fits a small selector that picks the first reading
among the greedy circuit and the beam circuits, measures it on official benchmark v3 under the one-judge protocol, and
installs it for c19. CPU only; no retraining.

**Result (official v3, one judge): NLU 95.1% -> 96.2% (+1.1), real pieces 76.9% -> 80.3% (+3.4), normal text 78.6% ->
82.0% (+3.4). Installed** as `first-reading.json` in `$SOP_NLU_LOCAL_DATA/brainvss/model/v16ns-ka-c19-slim`.

Short names used below:

| Name | Meaning |
| --- | --- |
| greedy / beam | the reader's one-pass decoding / the 8 best partial readings kept at each step (beam 8, branch 4) |
| pool | the distinct valid circuits that greedy and the beam give for one text (up to 9) |
| window | the candidates the selector may choose: greedy, and every candidate within 3 nats (log probability) of the best one |
| segmenter | the syntacticSegmenter (`strategies/syntactic-segmenter/`), a separate small model that scores, per word, the role, noun-phrase limits, how a wire is pointed to (slot) and the ties of linking words |
| one judge | DeepSeek Flash `deepseek-v4-1-flash-1017` through Vibe, thinking low, `tests/benchmark/syntax/rules.md`, 50 rows per call (`../2026-12-05-one-judge/judge-dir.sh`) |

## Fitting data (no evaluation text)

| Set | Texts | What counts as right |
| --- | ---: | --- |
| brainVSS development records (`$SOP_NLU_LOCAL_DATA/brainvss/e1/v11/dev.inputs.jsonl`, the dev set of every build from v11 to v16ns; the c7 exclusion already removed webmeet-dataset `nlu/` and official-1 texts) | 2,414 of 2,443 | the core of the record's own moves (exact match) |
| real-segment dev set (`../2026-12-04-real-segments-dev/segments.csv`, 677 real pieces left out of the training export) | 663 of 677 | accepted by the one judge (2,610 window candidates judged, $1.86) |

`scope.mjs` removed every text that is also in official v3 (`read.csv`, `nlu.csv`, `pieces.csv`, `labels.csv`, whole or
sentence by sentence, letters and digits only) or in c19's training texts (`v16ns/train.texts.json`): dev records 1 in
official v3 and 28 in training; real-segment dev 4 in official v3 and 10 in training. No official v3 piece and no NLU
message was used for fitting. For the segmenter features of the fitting texts, each text is scored by the segmenter fold
that was not trained on it (f0 and f1 are trained on the two halves of the data by text hash); official texts, which
both folds leave out, use f0, as the reader does.

## Features and fit

A weighted sum over the candidates of one text; the highest score is read first (greedy wins a tie).

| Feature | Value for a candidate |
| --- | --- |
| margin | its log probability minus the best one in the pool |
| greedy | 1 if it is the greedy circuit |
| wires, clauses, coordinations, relations, fragments | counts of wires by type and of fragment clauses |
| parts | groups of wires joined by any reference (more than 1 = pieces left untied to each other) |
| cosine | the star cosine of the c7 selector (agreement within the beam) |
| segTag, segStart, segNp, segSlot, segTie | the segmenter's log probability of the candidate's own per-word labels (role, value start, noun-phrase limit, slot, tie pointers), summed over words |

Conditional logistic regression over the candidates of each text (several right candidates allowed), L2 penalty on
standardised features (`fit.py`). Agreement with rVSS was not tried: it needs a second reader per text, and for c7 and c9
it fixed and broke about as many readings as it gained.

Held-out counts (two halves by text hash, each half scored with weights fitted on the other):

| Feature set | dev records, exact (2,414) | real-segment dev, accepted (663) | fixed / broken (real-segment dev) |
| --- | ---: | ---: | ---: |
| greedy first (c19 today) | 1,649 (68.3%) | 479 (72.2%) | - |
| base (the five c7 features) | 1,653 | 495 (74.7%) | 23 / 7 |
| base + shape | 1,663 | 497 (75.0%) | 24 / 6 |
| base + segmenter | 1,666 | 519 (78.3%) | 49 / 9 |
| **all (installed)** | **1,677 (69.5%)** | **520 (78.4%)** | 52 / 11 |
| best candidate in the window (upper limit) | 1,976 | 592 (89.3%) | |

The segmenter agreement is what makes the difference on real text (+3.6 points over the beam-only features). The
installed weights are fitted on all 3,077 texts (`fit-c19.json`, `selector-c19.json`). The largest weights (per unit of the raw
feature): parts -1.35, fragments -0.47, segStart 0.42, coordinations 0.34, margin 0.77.

## Official benchmark v3, one judge

Reader `brainvss-c19-sel` (`../2026-12-04-official-3/readers/brainvss-c19-sel.jsonl`). Every text was decoded with c19
on the CPU (`decode.mjs`, the same decoding as `strategies/brainvss/index.mjs`) and the selector applied (`apply.py`).
When the selector keeps the greedy circuit, the official c19 circuit is kept. 506 texts (8%) were read by the library
along another path (for example `lib/index.mjs` splitting a text at a sentence end, so the pool's first circuit differs from
the official one). For those the official c19 circuit is also kept, so the measure slightly understates the selector.
The selector changed 1,106 first readings. 644 of the new circuits had no verdict. They were judged once with the
one-judge command ($0.52). 58 more came from the c19-diagnosis packet `a1`, judged by the same command. They had no
earlier verdict, so no 3-vote round applies. Scored with `score-v3.mjs --verdicts` over the one-judge verdicts plus these.

| Measure | c19 | c19 + selector | change |
| --- | ---: | ---: | ---: |
| NLU messages (1,600) | 1,522 (95.1%) | 1,539 (96.2%) | +17 (27 fixed, 10 broken) |
| Real pieces (5,250) | 4,039 (76.9%) | 4,215 (80.3%) | +176 (258 fixed, 82 broken) |
| **Normal text (4,991)** | 3,921 (78.6%) | **4,091 (82.0%)** | **+170 (251 fixed, 81 broken)** |
| Real pieces 1-5 / 6-10 / 11-20 words | 93.4 / 85.3 / 76.0% | 93.5 / 86.6 / 81.4% | |
| Real pieces 21-40 / 41+ words | 49.1 / 14.0% | 55.3 / 16.1% | |
| Real turns, every piece accepted | 57.3% | 62.9% | +5.6 |

Full tables: `results-one-judge.md`. Fixed / broken per text: `node compare.mjs <verdicts> brainvss-c19 brainvss-c19-sel`.

**What it breaks.** 81 normal-text occurrences (80 texts) that c19 reads acceptably are rejected with the selector, 2.1%
of c19's accepted normal text; 10 NLU messages (0.7%). Fixed exceeds broken about 3 to 1 in every part. One DeepSeek
verdict flips in about 8.5% of re-judgements (`../2026-12-05-one-judge/`), and both the fixed and the broken counts rest on
new single verdicts. So part of both counts is judge noise. The net +170 is well beyond that noise. The gain is in the
11-40 word pieces, where the diagnosis found the beam alternatives (coordination, where a nominal ends).

**Live reader check.** The library reader with the installed selector (`createReader` + `strategies/brainvss`) read 300
official texts (150 whose first reading the selector changes, 150 it keeps). It matched the offline choice on 298. The 2
differences are texts of the other library path above.

**Cost of the gain: speed.** With a selector the reader always runs the beam (c19 without one ran it only when greedy
failed) and scores the candidates with the segmenter. On this loaded machine (load about 25 on 20 cores), 120 official texts took
**3.3 s on average (median 1.7 s) against 0.65 s (median 0.44 s)** for greedy alone. `beam: 1`
(`SOP_NLU_BRAINVSS_BEAM=1`) still gives the fast greedy reading. The model folder grows from 45.5 MB to 64.8 MB, above the 50 MB aim (the
segmenter checkpoint, 19 MB, is copied into `segmenter/`).

**Judging cost:** 67 calls, 1.82M input and 1.58M output tokens, **about $2.38** ($1.86 real-segment dev, $0.52 official).

## Installation

`$SOP_NLU_LOCAL_DATA/brainvss/model/v16ns-ka-c19-slim/first-reading.json` = `selector-c19.json`
(`{weights, window: 3, segmenter: "segmenter"}`) and `segmenter/tagger.pt` = `$SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0/tagger.pt`.
`strategies/brainvss/index.mjs` `loadSelector` reads both formats: the old five weights (c7, c9) and this one. The
worker (`worker.py`) answers a new `seg` request with `seg_scores.py`. `current` still pointed to c19 when installed
(2026-12-06).

## Fitting for another model (c20, c21, ...)

```sh
# TRAIN_TEXTS: the train.texts.json of the model's build (for the scope check)
TRAIN_TEXTS=$SOP_NLU_LOCAL_DATA/brainvss/e1/<build>/train.texts.json bash $SOP_NLU_RUNS/2026-12-06-reranker/fit-model.sh $SOP_NLU_LOCAL_DATA/brainvss/model/<model> <c20>
```

It writes `$SOP_NLU_LOCAL_DATA/brainvss/reranker/<name>/selector.json` and judges only the real-segment dev candidates that no
`packets/seg-*` holds yet. To measure it on official v3 as above (here for c19):

```sh
L=$SOP_NLU_LOCAL_DATA/brainvss/reranker/c19; D=$SOP_NLU_RUNS/2026-12-06-reranker; R=$SOP_NLU_RUNS/2026-12-04-official-3/readers
OFF=$R/brainvss-c19.0-of-3.jsonl,$R/brainvss-c19.1-of-3.jsonl,$R/brainvss-c19.2-of-3.jsonl
for i in 0 1 2 3 4; do node $D/decode.mjs $SOP_NLU_LOCAL_DATA/brainvss/model/v16ns-ka-c19-slim $SOP_NLU_LOCAL_DATA/brainvss/reranker/official.texts.jsonl $L/official.$i.jsonl $i/5 & done; wait
cat $L/official.[0-9].jsonl | node $D/features.mjs $OFF > $L/derived/official.features.jsonl
~/nlp-venv/bin/python $D/segscore.py --f0 $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0 --f1 $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f1 < $L/derived/official.features.jsonl > $L/derived/official.scored.jsonl
~/nlp-venv/bin/python $D/apply.py $L/selector.json $L/derived/official.scored.jsonl $OFF $R/brainvss-c19-sel.jsonl
node tests/benchmark/syntax/official/score-v3.mjs $SOP_NLU_RUNS/2026-12-04-official-3 --readers brainvss-c19-sel --verdicts <verdicts> --pairs $L/sel-pairs.jsonl --out ../2026-12-06-reranker/scratch
# judge the pairs without a grade: make-packets.mjs packets/off-<name> --pairs <those>; judge-dir.sh; join-verdicts.mjs
```

The c19 run did the same steps one by one: its dev pools are `fit.N.jsonl`, not `dev.N.jsonl`. Pools and features are kept in
`$SOP_NLU_LOCAL_DATA/brainvss/reranker/` (not in git).

## Files

| File | What it holds |
| --- | --- |
| `scope.mjs` | the fitting texts and their separation from official v3 and the model's training texts |
| `decode.mjs` | greedy + beam pool and star cosines of a model for a list of texts (CPU) |
| `features.mjs`, `segscore.py` | candidate features; segmenter agreement (through `strategies/brainvss/seg_scores.py`) |
| `seg-pairs.mjs`, `join-verdicts.mjs` | real-segment dev candidates to judge; packet verdicts keyed by text and core |
| `fit.py` | the fit, held-out counts per feature set, the selector |
| `apply.py`, `compare.mjs` | the selector on official pools -> reader file; fixed / broken per part |
| `fit-model.sh` | the whole fit for another model |
| `fit-c19.json`, `selector-c19.json` | counts and weights for c19; the installed selector |
| `results-one-judge.md`, `.json` | score-v3 tables, c19 against c19 + selector |
| `packets/seg-c19`, `packets/off-c19sel` | the judged circuits (CSV, verdicts, logs) |
