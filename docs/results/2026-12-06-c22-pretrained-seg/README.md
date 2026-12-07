[Home](../../../README.md) › [brainVSS](../../brainvss/README.md) › Pretrained segmenter as the word-role channel (c22, d22seg)

# brainVSS c22 and rVSS d22seg: the pretrained syntacticSegmenter as the word-role channel (2026-12-06)

This page records one change to both VSS readers and how it scores on official benchmark v3 under the one-judge
protocol. Kind: Reference (measurement record). Nothing was installed. `current` still points to `v20-ka-c21-slim` and
`vsa2k2hmm-d21seg-e1`.

## The change

Both installed readers take per-word hints from the syntacticSegmenter (the small neural syntax model). The hints are
word roles, value starts and clause forms. The pretrained segmenter p0 (`../2026-12-06-segmenter-pretrain/`) reads
held-out real text better than f0: role 95.5% → 96.3%, exact cut 79.1% → 81.3%. This page swaps the segmenter that
supplies the hints and changes nothing else.

| Model | What it is | One difference against |
| --- | --- | --- |
| **p1** (`$SOP_NLU_LOCAL_DATA/segmenter-pretrain/p1`) | f1's recipe (fold 1, 5 epochs, seed 1) with the masked-word pretraining that p0 has (11,500 batches of 16,384 words on the same plain-prose corpus) | f1: the pretraining |
| **c22** (`v20-ka-c22`, slim `v20-ka-c22-slim`) | the c21 recipe (snapshot fcf47577, one epoch of the v20 records from c14), with p0/p1 as the word-role channel | c21: f0/f1 → p0/p1 |
| **c22 + selector** | c22 with its own first-reading selector, fitted as c21's was | c21 + selector |
| **c22 + selector + cut** (reader `brainvss-c22-cut`) | c22 + selector, with long pieces cut as the reader does by default (`lib/long-piece-cut.mjs`) | `brainvss-c21-cut` |
| **rVSS d22seg** (`vsa2k2hmm-d22seg-e1`) | the d21seg recipe with the p0/p1 channel | d21seg: f0/f1 → p0/p1 |

The channel works as it did for c21 and d21seg. A training message gets its hints from the fold model that never saw
its text: p0 for fold-1 texts, p1 for fold-0 texts. The dev records and the reader use p0. Its copy is carried inside
`model.pt`, and the selector uses that copy too (`segmenter: "."`).

### Why p1 has its own pretraining

The brief said to start p1 from p0's pretrained encoder. That is not possible. Each fold builds its own vocabulary from
its training rows:

| Fold | Words | Gaps |
| --- | ---: | ---: |
| fold 0 (f0, p0) | 17,383 | 198 |
| fold 1 (f1, p1) | 17,259 | 215 |

The two vocabularies share 15,017 words, so p0's encoder does not fit fold 1. `segmenter.py --init-pretrained` refuses
such an encoder. So p1 was pretrained from scratch with p0's exact settings: p1 is to f1 what p0 is to f0. This took
34 minutes of GPU instead of about 10.

| Segmenter | Dev role accuracy | Dev attach accuracy |
| --- | ---: | ---: |
| f1 | 97.80% | 96.66% |
| **p1** | **97.96%** | **96.74%** |

## Result

Official benchmark v3 (`../2026-12-04-official-3/`), one judge: DeepSeek Flash `deepseek-v4-1-flash-1017` through Vibe,
thinking low, `tests/benchmark/syntax/rules.md`. Verdicts: `union.mjs`, which reproduces the c21 diagnosis union, so
`brainvss-c21-cut` and `rvss-d21seg` score exactly as on their own pages (96.1% / 83.4% and 94.7% / 81.5%). Every
circuit of every reader below has a verdict. Full tables: `results.md`, `results.json`.

### brainVSS

| Measure | c21 | c22 | c21 + sel | c22 + sel | **c21 + sel + cut** | **c22 + sel + cut** |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| NLU messages (1,600) | 95.2% | 95.0% | 96.1% | 96.1% | **96.1%** (1,538) | **96.1%** (1,538) |
| **Normal text (4,991)** | 79.8% | 79.5% | 82.9% | 84.2% | **83.4%** (4,162) | **84.8%** (4,230), +68 |
| Real pieces (5,250) | 78.9% | 78.5% | 82.1% | 83.5% | 83.0% (4,357) | 84.0% (4,412), +55 |
| 1-5 words (864) | 94.4% | 92.6% | 94.0% | 94.9% | 94.0% | 94.9% |
| 6-10 words (1,587) | 87.5% | 86.1% | 88.9% | 89.9% | 88.9% | 89.9% |
| 11-20 words (2,001) | 78.6% | 79.2% | 82.2% | 84.4% | 82.2% | 84.4% |
| 21-40 words (705) | 49.5% | 50.8% | 60.4% | 60.7% | **66.0%** | 63.3% (-19) |
| 41+ words (93) | 16.1% | 11.8% | 18.3% | 23.7% | 26.9% | **34.4%** (+7) |
| Non-prose pieces (259) | 61.4% | 58.3% | 67.2% | 69.9% | **75.3%** | 70.3% (-13) |
| Real turns, every piece accepted (1,533) | 59.0% | 57.1% | 65.4% | 66.5% | 66.7% | **67.8%** (+17) |
| Texts with no valid reading (NLU, real occurrences) | 3 (0, 21) | 6 (0, 42) | 3 (0, 21) | 6 (0, 42) | 2 (0, 2) | 3 (0, 21) |

For reference, the reader installed during this run is c21 + sel + cut with the ensemble chooser
(`../2026-12-06-ensemble-chooser/`). It reads NLU 96.6% and normal text 84.6%. c22 was read **without** the ensemble
(`SOP_NLU_BRAINVSS_ENSEMBLE=0`), so that only the segmenter differs from c21-cut.

What it means:

- **Greedy c22 is level with greedy c21** (NLU -3 messages, normal text -11). On the teacher-forced dev set, too, the two
  are level: moves right 98.00% against 97.99%, messages with every move right 68.5% against 68.7%.
- **The gain appears with the selector.** c22 + selector reads +67 normal-text occurrences over c21 + selector
  (+1.3 points), with NLU equal. The selector scores candidates partly by their agreement with the segmenter, and p0
  is the better segmenter. The fit shows it too: real-segment dev 484 → 525 accepted (c21: 487 → 522), dev records
  1,645 → 1,682 exact (c21: 1,655 → 1,673).
- **With the long-piece cut: normal text 83.4% → 84.8% (+68, +1.4 points), NLU unchanged (1,538 = 1,538).** Judge noise
  is about ±1 point on a total (one verdict in about 8.5% flips on re-judging). So the normal-text gain is just above noise.
  The 11-20 band and the 41+ band gain, and so do whole turns (+17).
- **The cut adds less for c22 than it did for c21:** 21-40 words gains +18 for c22 against +39 for c21, and non-prose
  gains +1 against +21. So c22-cut is 19 under c21-cut at 21-40 words and 13 under on non-prose, though 7 over at 41+
  words. The cut's code joins the parts' circuits. c22's readings of the parts seem to suit that join less often. This
  page does not diagnose it.
- c22 leaves 20 more occurrences with no valid reading at 11-20 words (3 distinct texts against 2 for c21-cut, so most likely one text repeated among the real pieces). The cut
  removes the 41+ cases, as it did for c21.

### rVSS

| Measure | **rVSS d21seg (installed)** | **rVSS d22seg** |
| --- | ---: | ---: |
| NLU messages (1,600) | 94.7% (1,515) | **94.9%** (1,519), +4 |
| **Normal text (4,991)** | 81.5% (4,067) | **82.4%** (4,111), +44 |
| Real pieces (5,250) | 80.2% (4,208) | 81.4% (4,272), +64 |
| 1-5 / 6-10 / 11-20 words | 94.6 / 87.7 / 79.6% | 95.3 / 90.0 / 80.5% |
| 21-40 / 41+ words | 54.8 / 21.5% | 55.6 / 20.4% |
| Non-prose pieces (259) | 54.4% | 62.2% (+20) |
| Real turns, every piece accepted (1,533) | 62.4% | 63.6% (+19) |
| Dev (d20f, teacher forcing): acts right / messages all acts right | 97.81% / 66.9% | 97.78% / 67.1% |

d22seg is ahead on almost every line of real text: +0.9 points of normal text, +1.2 of real pieces, +2.3 at 6-10
words. NLU is +4 messages. Every gain is inside the about ±1-point judge noise except the short bands and non-prose.

## Sizes

| Folder | Size |
| --- | ---: |
| `v20-ka-c22-slim` (with `first-reading.json`, segmenter inside `model.pt`) | 46 MB, same as c21 |
| `vsa2k2hmm-d22seg-e1/model.pt` | 28 MB, same as d21seg |

## To install (owner's decision)

**Done 2026-12-06 17:10:** both installed, brainVSS c22 with a refitted ensemble chooser (normal text 87.2%, NLU
97.0%): [ensemble c22](../2026-12-06-ensemble-c22/README.md). The steps as written before:

| Reader | Step |
| --- | --- |
| brainVSS | Point `$SOP_NLU_LOCAL_DATA/brainvss/model/current` to `v20-ka-c22-slim`. Its `first-reading.json` is the c22 selector with `segmenter: "."`. For the ensemble chooser, c22 would need its own `first-reading-ens.json` (`../2026-12-06-ensemble-chooser/` fitted it for c21 only). Without one, `SOP_NLU_BRAINVSS_ENSEMBLE=0` must stay set, or the reader stops with an error. |
| rVSS | Point `$SOP_NLU_LOCAL_DATA/rvss/model/current` to `vsa2k2hmm-d22seg-e1`. Its `reading.json` is beam 4, as d21seg's. The ensemble chooser also reads rVSS beams, so its chooser would want a refit. |

## How it ran

The GPU work ran in one pause of the local Qwen server (`pause-qwen-train.sh`). The script found Qwen's clients with
`ps` and stopped them by exact PID: links chain 2330274, label job 2330272, links ask 2330285. Then it ran
`tools/local-llm.sh stop` and the steps below. At the end it restarted Qwen (PID 21091), its label job (PID 21186) and
the links chain (PID 21188), with the same commands as `../2026-12-06-segmenter-pretrain/pause-qwen-train.sh`.

| Time (CET) | Step |
| --- | --- |
| 11:14 | Qwen stopped, GPU free |
| 11:14-11:49 | p1 trained (`train-p1.sh`, through `tools/gpu-run.sh`) |
| 11:49-11:55 | channels, on CPU side by side: c22 (`prepare-c22.sh`, 12.0 M words) and d22seg (`prepare-d22seg.sh`) |
| 11:55-13:48 | c22 trained (`train-c22.sh`, 7,426 steps) |
| 13:48-14:21 | d22seg trained, plus its by-decision pass (`train-d22seg.sh`) |
| 14:21 | Qwen, label job and links chain restarted (pause 3 h 07 min) |
| 14:21-16:14 | `evaluate.sh` on CPU: export, selector fit, reads, judging, scores |

The rVSS channel files of d22seg sit beside d21seg's under aliases. `train.py` reads its sets by name from
`$SOP_NLU_LOCAL_DATA/rvss/model/`. So `prepare-d22seg.sh` links each d21r part and d20f as `pseg-<set>` (same `.npz`,
`.words.json` and `.meta.json`) and writes that alias's own `.segrole.npy`. The d21seg files were not touched.

`evaluate.sh` follows the earlier pages step by step:

1. Export the slim c22 (`export-slim.py`).
2. Fit c22's selector with `../2026-12-06-reranker/fit-model.sh`, using `TRAIN_TEXTS` = the v20 training texts.
   `fit-model.sh` now takes `SEG0`/`SEG1`, here p0/p1; the default stays f0/f1.
3. Read v3 greedily and judge (`judge-reader.sh`, a copy of `../2026-12-06-c20-c21/judge-reader.sh`): rVSS d22seg
   (packet p11, then r2/r3-d22seg) and c22 (p12, then r2/r3-c22). The greedy read had no selector and no long cut, as
   c21 was read.
4. Build c22 + selector as `steward.sh sel` built c21's: `decode.mjs`, `features.mjs`, `segscore.py` with p0, and
   `apply.py`. Judge its 360 new circuits (p13).
5. Build c22 + selector + cut as `../2026-12-06-long-piece-cuts/` built c21's. `read-cut.mjs` read the texts of its
   `changed.csv` with the full reader: 194 were cut, 6 fell back to a whole reading. Then `make-reader.mjs`. Judge the
   115 new circuits (p14). The 35 whose verdict changes the text's acceptance against c22 + selector were judged twice
   more (r2/r3-c22cut), and 5 flipped back by majority (`merge-cut.mjs` → `verdicts-cut.jsonl`).
6. Score with `union.mjs` and `score-v3.mjs`.

Two d22seg circuits were held only by the abbreviation page's packet p-abbr. `make-packets.mjs` skips circuits that
any `packets/p*` holds. `union.mjs` therefore takes `../2026-12-06-short-cuts-abbr/verdicts-abbr.jsonl` first, so
those verdicts only fill circuits that no other file has.

All reads set `SOP_NLU_SHORT_CUTS=0` and `SOP_NLU_BRAINVSS_ENSEMBLE=0`. These are the opt-in reader changes that
other sessions were developing at the same time. No evaluation text was trained on: v3 texts are outside both
segmenter folds and outside v20, and `scope.mjs` removes them from the selector's fitting texts.

## Cost

DeepSeek Flash, priced from the logged tokens as `../2026-12-05-one-judge/cost.mjs` does:

| Item | Calls | $ |
| --- | ---: | ---: |
| One-judge packets p11-p14, r2/r3-d22seg, r2/r3-c22, r2/r3-c22cut | 32 | 1.51 |
| Selector fit: real-segment dev candidates (`../2026-12-06-reranker/packets/seg-c22`) | 15 | 0.65 |
| **Total** | | **2.16** |

## Files

| File | What it holds |
| --- | --- |
| `results.md`, `results.json` | score-v3 tables for the nine readers |
| `train-p1.sh`, `prepare-c22.sh`, `train-c22.sh`, `prepare-d22seg.sh`, `train-d22seg.sh` | the recipes |
| `pause-qwen-train.sh`, `pause.log` | the one Qwen pause and its log |
| `evaluate.sh`, `judge-reader.sh`, `make-reader.mjs`, `merge-cut.mjs`, `union.mjs` | the evaluation |
| `read-cut.jsonl`, `verdicts-cut.jsonl` | the cut reads of c22 and their verdicts |
| `logs/` | step log, fit, read, judge and score logs |
| `../2026-12-04-official-3/readers/brainvss-c22*.jsonl`, `rvss-d22seg.*.jsonl` | the readings |
| `../2026-12-05-one-judge/packets/p11-p14`, `r2-*`/`r3-*` (`c22`, `c22cut`, `d22seg`) | the judged circuits |
| `$SOP_NLU_LOCAL_DATA/segmenter-pretrain/p1`, `$SOP_NLU_LOCAL_DATA/brainvss/e1/runs/v20-ka-c22`, `$SOP_NLU_LOCAL_DATA/brainvss/model/v20-ka-c22-slim`, `$SOP_NLU_LOCAL_DATA/rvss/model/vsa2k2hmm-d22seg-e1`, `$SOP_NLU_LOCAL_DATA/brainvss/reranker/c22` | the models and the selector (not in git) |
