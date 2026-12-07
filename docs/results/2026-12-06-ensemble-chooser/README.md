[Home](../../../README.md) › [brainVSS](../../brainvss/README.md) › [Reader](../../brainvss/reader.md) › Ensemble chooser

# A learned chooser over brainVSS's beam and rVSS's readings (2026-12-06)

This page: lever 1 of the [c21 diagnosis](../2026-12-06-c21-diagnosis/README.md). rVSS reads every text next to
brainVSS. Its readings join brainVSS's candidates, and one fitted chooser ranks them all. The page gives the fit, the
measure on official benchmark v3 under the one-judge protocol, the cost in speed and size, and the decision. CPU only.
No reader was retrained. Kind: Reference (measurement record).

**Result: normal text 83.4% → 84.6% (+60 occurrences, +1.2 points), NLU 96.1% → 96.6% (+7), real pieces 83.0% →
83.8%. About 0.8 s more per text. Installed, on by default for c21** (`SOP_NLU_BRAINVSS_ENSEMBLE=0` turns it off).

Short names:

| Name | Meaning |
| --- | --- |
| pool | the distinct valid circuits from brainVSS's greedy pass and its beam (beam 8), as the installed selector sees them |
| rVSS readings | the finished hypotheses of rVSS's own beam of 4 (installed d21seg). The best one is rVSS's reading, the "pick". |
| outside | an rVSS reading that is not in brainVSS's pool |
| installed selector | c21's `first-reading.json` ([reranker](../2026-12-06-reranker/README.md)): weights over the pool window only |
| one judge | DeepSeek Flash `deepseek-v4-1-flash-1017` through Vibe, thinking low, `tests/benchmark/syntax/rules.md`, 50 rows per call (`../2026-12-05-one-judge/judge-dir.sh`, `< /dev/null`) |

## How it works

| Step | What happens |
| --- | --- |
| 1. Read | brainVSS decodes greedy + beam as before. At the same time an rVSS worker reads the same text and returns every finished beam hypothesis (`strategies/rvss/worker.py`, request `alts`). |
| 2. Candidates | The pool window (greedy, and pool circuits within 3 nats of the best), plus every rVSS reading. An outside reading is appended. |
| 3. Features | The installed selector's 14 features (margin, greedy, shape counts, star cosine, the five segmenter-agreement scores), plus the cross-reader features below |
| 4. Choose | The highest weighted sum is the first reading (`strategies/brainvss/ensemble.mjs` `chooseIndex`). |

| Cross-reader feature | Value for a candidate |
| --- | --- |
| rvssPick | 1 if it is rVSS's reading |
| rvssAlt | 1 if it is another rVSS beam reading |
| rvssGap | rVSS's log score minus its best one (floor −10, which is also the value when the candidate is not in rVSS's beam) |
| rvssOverlap | the share of core lines it has in common with rVSS's reading (intersection over union) |
| outside | 1 if brainVSS's pool does not hold it. Its margin is then fixed at −20. |
| greedyAgree | 1 if it is brainVSS's greedy reading and also rVSS's reading |

Weights (`chooser.json`, per unit of the raw feature): outside +4.95, rvssPick −3.21, rvssAlt −3.16, rvssGap +0.45,
rvssOverlap −0.57, greedyAgree +0.31, parts −1.43, fragments −0.75, margin +0.30. The rVSS terms combine as follows. A
candidate outside rVSS's beam loses 4.5 (rvssGap = −10). rVSS's pick loses 3.2, so it gains 1.3 over a candidate rVSS
did not read. An outside candidate gets +4.95 − 6.0 (its margin of −20) = −1.05, and the other features decide.

**Forced decoding.** brainVSS's worker can now score any circuit by forced decoding. It holds the reader to the
circuit's moves (`worker.py` request `force`, the `Reader.oracle` loop of `rootcause/parity_check.py`). On pool circuits it
gives exactly the beam's log probabilities. As a feature it did not help: held out, `ens` with the forced margin gets
1,698 / 549 and `ens-noforce` gets 1,699 / 547 (table below). The installed chooser uses mode `all-noforce`, so the
reader never runs the extra forced pass. The request stays in the worker for experiments.

## Fitting data (no evaluation text)

The same texts as the installed selector. No official v3 text and no NLU evaluation message is among them.

| Set | Texts | Right |
| --- | ---: | --- |
| brainVSS dev records (`$SOP_NLU_LOCAL_DATA/brainvss/reranker/c21/dev.texts.jsonl`, scope.mjs: official v3 and c21 training texts removed) | 2,417 | the candidate equals the record's gold core |
| real-segment dev (`../2026-12-04-real-segments-dev/`, scope.mjs as above) | 663 | accepted by the one judge |

- **rVSS's training data.** None of the 3,080 fitting texts is in rVSS's training data (d21r, 861,348 messages,
  compared word for word). So rVSS's agreement is not inflated on the fitting texts.
- **Judging.** 1,480 competing seg-dev candidates had no verdict: rVSS readings and pool circuits that the earlier
  window had left out. They were judged once (packet `packets/seg-ens`, $1.04).
- **Segmenter scores.** As for the selector, the segmenter scores of the fitting texts come from the fold that was not
  trained on the text.
- **The fit.** Conditional logistic regression with L2, as `../2026-12-06-reranker/fit.py`. A seg-dev text counts twice
  as much as a dev record, because real text is the target. Weight 2 was chosen on held-out dev counts (1, 2 and 3 tried).

Held-out counts (two halves by text hash, each half chosen with weights fitted on the other):

| Feature set (candidates) | dev records, exact (2,417) | real-segment dev, accepted (663) | seg fixed / broken |
| --- | ---: | ---: | ---: |
| installed selector (fitted on all of these texts, so in-sample) | 1,684 | 524 (79.0%) | - |
| selector features refitted (pool window) | 1,676 | 523 | 2 / 3 |
| + rVSS agreement features (pool window only) | 1,689 | 536 | 18 / 6 |
| + rVSS's pick as a candidate (`ens-pick`) | 1,692 | 541 | 23 / 6 |
| + every rVSS beam reading, forced margin (`ens`) | 1,698 | 549 | 35 / 10 |
| **+ every rVSS beam reading, no forced pass (`ens-noforce`, installed)** | **1,699** | **547 (82.5%)** | 33 / 10 |
| a perfect chooser over the same candidates | 2,072 | 629 | |

A small non-linear chooser (one hidden layer, `fit-mlp.py`) overfitted: held out, it got 1,670 / 514.

## Official benchmark v3, one judge

**Method.**

- **Reading.** Reader `brainvss-c21-cut-ens`: the installed c21 + selector + long-piece cut, with the chooser on. All
  6,352 texts were read live through `lib/segmented-reader.mjs` (`read-ens.mjs`, 12 CPU shards). The chooser changed the
  first reading of 1,057 texts (93 of them read part by part by the long-piece cut). The reader file is
  `brainvss-c21-cut` with those 1,057 replaced (`make-reader.mjs`).
- **Offline check.** The whole-text pools predict 983 of the 1,057 changes. The others come from the library's
  sentence and piece paths. On 40 texts the live and offline change flags matched 40 of 40.
- **Verdicts.** The base is the union of `../2026-12-06-c21-diagnosis/union.mjs` (it reproduces brainvss-c21-cut 4,162).
  The same official texts' pool circuits judged by the diagnosis (packet b1) and the c19 selector packets fill the pairs
  the union lacks.
- **New circuits.** 295 circuits had no verdict. They were judged once (`packets/off-ens`). The 94 whose verdict
  changed the text's acceptance against the c21-cut reading were judged twice more (`r2-ens`, `r3-ens`), and the majority
  was kept. 17 flipped back.
- **Scoring.** `score-v3.mjs --verdicts scratch/verdicts-scored.jsonl`. Full tables: `results-one-judge.md`, `.json`.

| Measure | c21 + sel + cut | **+ ensemble chooser** | rVSS d21seg | spaCy |
| --- | ---: | ---: | ---: | ---: |
| NLU messages (1,600) | 1,538 (96.1%) | **1,545 (96.6%)** | 1,515 (94.7%) | 1,474 (92.1%) |
| **Normal text (4,991)** | 4,162 (83.4%) | **4,222 (84.6%)** | 4,067 (81.5%) | 4,338 (86.9%) |
| Real pieces (5,250) | 4,357 (83.0%) | 4,398 (83.8%) | 4,208 (80.2%) | 4,498 (85.7%) |
| Non-prose pieces (259) | 195 (75.3%) | 176 (68.0%) | 141 (54.4%) | 160 (61.8%) |
| Real pieces 1-5 words (864) | 812 (94.0%) | 815 (94.3%) | 817 | 792 |
| 6-10 words (1,587) | 1,411 (88.9%) | 1,427 (89.9%) | 1,392 | 1,419 |
| 11-20 words (2,001) | 1,644 (82.2%) | 1,668 (83.4%) | 1,593 | 1,750 |
| 21-40 words (705) | 465 (66.0%) | 464 (65.8%) | 386 | 503 |
| 41+ words (93) | 25 (26.9%) | 24 (25.8%) | 20 | 34 |
| Real turns, every piece accepted (1,533) | 1,022 (66.7%) | 1,052 (68.6%) | 956 | 1,095 |

Fixed and broken against c21 + sel + cut (`node ../2026-12-06-reranker/compare.mjs scratch/verdicts-scored.jsonl
brainvss-c21-cut brainvss-c21-cut-ens`):

| Part | Fixed | Broken | Net |
| --- | ---: | ---: | ---: |
| NLU | 20 | 13 | +7 |
| Normal text, occurrences (texts) | 167 (165) | 107 (107) | +60 (+58) |
| Real pieces | 173 | 132 | +41 |

**Reading the result.**

- **The gain is spread out.** The net +60 normal-text occurrences come from 58 more distinct texts; no repeated text
  carries it. Fixed beat broken 167 to 107, which is about 3.6 standard deviations in a sign test. Judge noise (about
  ±1 point on a total) cannot fully explain it, and the 3-vote round already removed 17 flips.
- **Where it helps.** Pieces of 6-20 words gain, where coordination, attachment and noun-phrase choices dominate (the
  diagnosis found the pool already held an accepted circuit there). The long bands (21+) do not move: there, the parts
  are already chosen inside the long-piece cut, and rVSS is weak on long text (54.8% at 21-40).
- **Where it loses.** Non-prose pieces (code, tables; outside the normal-text goal) fall from 75.3% to 68.0%: rVSS is
  much weaker there (54.4%). NLU nvbench (chart instructions) drops from 102 to 99.
- **Against the ceiling.** It reaches about a tenth of lever 1's measured ceiling (+539), below the plausible
  +130-210 of the diagnosis. Its held-out real-segment gain (+23 against the in-sample installed selector, +24 against
  the refit) came through on official text: +1.2 points against the +3.5 points held out. Most of the remaining ceiling
  is cases where the features do not separate the right circuit. Neither margin, rVSS's scores nor segmenter agreement
  rank it first.

**Decision: installed, on by default.** The rule was: normal text up by more than 1 point and NLU not down beyond
noise. Normal text rose 1.2 points (+60) and NLU rose 7. The margin over the rule is small, and the cost is real (next
section). If speed matters more, `SOP_NLU_BRAINVSS_ENSEMBLE=0` gives back the previous reader exactly, and
`SOP_NLU_BRAINVSS_BEAM=1` stays the fast greedy path.

## Cost: speed and size

**Speed.** 120 official texts (every 50th), one process each, the same texts, through `createReader` (`speed.mjs`). The
machine was lightly loaded (load about 2-7).

| Reader | Mean per text | Median |
| --- | ---: | ---: |
| c21 + selector + cut | 1.73 s | 0.75 s |
| + ensemble chooser | 2.49 s (+0.76 s, +44%) | 0.96 s |

rVSS itself takes about 65 ms per text and runs while brainVSS decodes. The added time is in the larger candidate list:
the segmenter scores and star cosines of up to four more candidates, and some candidates the selector window used to
leave out. Over the 6,352-text live read on 12 shards, the mean was 2.07 s per text (median 1.20 s).

**Size.** The reader now loads rVSS's `model.pt` (28.4 MB) next to brainVSS's (47.7 MB). 19.3 MB of rVSS's file is its
copy of the syntacticSegmenter (`ck['seg_role']`). Its 95 tensors are identical to brainVSS c21's word-role channel
(`ck['ctx_role']`, both the f0 checkpoint). Without that copy, rVSS is 9.1 MB. How to share one copy (not done here):

1. Save rVSS's checkpoint without `seg_role`, with a pointer instead (for example `seg_role_from: "../brainvss/.../model.pt"`).
2. In `strategies/rvss/model/decode.py`, where it builds `segrole.Channel(ck['seg_role'])`, load `ctx_role` from that
   file when `seg_role` is missing. `seg_scores.load` already reads it that way for the selector.
3. Check parity on the d20f dev set with `segrole_parity.py` before installing.

The pair would then take 47.7 + 9.1 = 56.8 MB in place of 76.1 MB.

## Installation

| Piece | Where |
| --- | --- |
| chooser | `$SOP_NLU_LOCAL_DATA/brainvss/model/v20-ka-c21-slim/first-reading-ens.json` = `chooser.json` (`{weights, window: 3, mode: "all-noforce", segmenter: "."}`) |
| reader | `strategies/brainvss/index.mjs`: option `ensemble` / `SOP_NLU_BRAINVSS_ENSEMBLE`. Default on when the model folder has `first-reading-ens.json`. Opens an rVSS worker (`rvssModel` / `SOP_NLU_RVSS_MODEL`, `rvssPython` / `SOP_NLU_RVSS_PYTHON`). Diagnostics `ensembleChoice: {changed, outside, rvssAgrees}`. |
| shared code | `strategies/brainvss/ensemble.mjs` (candidates, features, choice; used by the reader and by the fitting scripts) |
| workers | brainVSS `worker.py` request `force`; rVSS `worker.py` request `alts` (`decode.py` keeps the final beam as `last_final`); `strategies/rvss/index.mjs` exports `openWorker` |

When rVSS has no valid reading, the reader falls back to the installed selector. When brainVSS has none but rVSS has
one, rVSS's reading is returned.

**Cost:** DeepSeek **$1.50** (seg-dev candidates $1.04, official new circuits $0.31, two re-judging rounds $0.15). No GPU.

## How to rebuild

```sh
E=$SOP_NLU_LOCAL_DATA/brainvss/ensemble; D=$SOP_NLU_RUNS/2026-12-06-ensemble-chooser; M=$SOP_NLU_LOCAL_DATA/brainvss/model/v20-ka-c21-slim
L=$SOP_NLU_LOCAL_DATA/brainvss/reranker/c21     # c21's decoded pools (../2026-12-06-reranker/fit-model.sh and its official decode)
cat $L/dev.[0-9].jsonl $L/seg.[0-9].jsonl > $E/fit.pools.jsonl; cat $L/official.[0-9].jsonl > $E/official.pools.jsonl
for i in $(seq 0 7); do node $D/augment.mjs $M $E/fit.pools.jsonl $E/fit.aug.$i.jsonl $i/8 & done; wait
cat $E/fit.aug.*.jsonl | node $D/features-ens.mjs > $E/fit.features.jsonl
~/nlp-venv/bin/python $SOP_NLU_RUNS/2026-12-06-reranker/segscore.py --f0 $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0 --f1 $SOP_NLU_LOCAL_DATA/syntactic-segmenter/f1 --oof < $E/fit.features.jsonl > $E/fit.scored.jsonl
# verdicts: the verdict store of the dataset (webmeet-dataset/syntax/verdicts/; since 2026-12-07 no
# verdict file is kept here); the candidates it lacks are judged by the owner's scheme and written into it
node $D/seg-pairs.mjs $E/fit.features.jsonl /dev/null all > $E/seg-pairs-all.jsonl
V="node --max-old-space-size=16000 tests/benchmark/syntax/verdicts.mjs"
$V todo $E/seg-pairs-all.jsonl $E/seg-todo.jsonl
bash $SOP_NLU_RUNS/2026-12-06-noise-revisit/hybrid-judge.sh $E/seg-todo.jsonl $E/judge-seg-ens $(date +%F)-chooser
~/nlp-venv/bin/python $D/fit-ens.py $E/fit.scored.jsonl <($V lookup $E/seg-pairs-all.jsonl) $D/fit.json ens-noforce 2
# install: the "chooser" of fit.json -> $M/first-reading-ens.json (= chooser.json)
for i in $(seq 0 11); do node $D/read-ens.mjs $SOP_NLU_LOCAL_DATA/brainvss/reranker/official.texts.jsonl $i/12 $E/read/read.$i.jsonl & done; wait
# official check: score-v3.mjs --pairs <pairs.jsonl> (every distinct reading), $V todo, hybrid-judge.sh, then
# score-v3.mjs --verdicts <($V lookup --labels <pairs.jsonl>); judge.sh is the 2026-12-06 record, with its side files
node $D/speed.mjs 120
```

The offline official check (optional) is `augment.mjs` on `official.pools.jsonl`, `features-ens.mjs`, then
`segscore.py` (f0 only), then `apply.py chooser.json`.

## Files

| File | What it holds |
| --- | --- |
| `augment.mjs` | rVSS readings (and brainVSS forced log probabilities of the outside ones) added to decoded pools |
| `features-ens.mjs`, `seg-pairs.mjs` | ensemble candidate features; seg-dev candidates to judge |
| `fit-ens.py`, `fit.json`, `chooser.json` | the fit, held-out counts per feature set, the installed chooser |
| `fit-mlp.py` | the non-linear variant (not used) |
| `apply.py` | the chooser on scored official pools, offline |
| `read-ens.mjs`, `make-reader.mjs`, `merge-verdicts.mjs`, `judge.sh` | the official measure |
| `speed.mjs`, `logs/speed.json` | speed with and without the chooser |
| `results-one-judge.md`, `.json` | score-v3 tables |
| `verdicts-new.jsonl` | the 295 new official verdicts (majority of three where re-judged) |
| `packets/` | seg-ens, off-ens, r2-ens, r3-ens: judged circuits, verdicts and logs |
| `scratch/` (not in git) | verdict base and scored files, pairs, reader summary |
| `$SOP_NLU_LOCAL_DATA/brainvss/ensemble/` (not in git) | augmented pools, features, live reads |

---

Up: [Reader](../../brainvss/reader.md) · Earlier: [c21 diagnosis](../2026-12-06-c21-diagnosis/README.md) ·
[Reranker](../2026-12-06-reranker/README.md) · [Long-piece cuts](../2026-12-06-long-piece-cuts/README.md)
