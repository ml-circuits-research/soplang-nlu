# brainVSS c20 and c21, rVSS d21ft: official v3 under the one-judge protocol (2026-12-06 night)

The night of 2026-12-06 trained three models, one after the other on the GPU:

| Model | What it is | One difference against |
| --- | --- | --- |
| **c20** (`v20-ka-c20`) | The c19 recipe (one epoch from c14, `--ctx-role` with the c19 word-role tagger) on the v20 records: the c19 records plus webmeet-dataset `syntax/train/general/real-text-qa` at commit 9c1daaf41 (real, hard text formalised step by step; `../2026-12-06-real-text-qa/`) | c19: the added rows |
| **c21** (`v20-ka-c21`) | The c20 recipe with the syntacticSegmenter (`../2026-12-06-syntactic-segmenter/`) as the word-role channel in place of the c19 tagger | c20: the channel model |
| **rVSS d21ft** (`vsa2k2hmm-d21ft-e1`) | The installed rVSS d20 plus one epoch on set d21r (d20's data plus the real-segment and piece rows; `../2026-12-05-rvss-new-data/`) | d20: one more epoch with the new data |

Each brainVSS model was measured twice. "Greedy" is the reader's one-pass decoding. "+ selector" adds the model's own
first-reading selector. The selector is a small weighted choice among the greedy circuit and the beam circuits
(`../2026-12-06-reranker/`). It is fitted on non-evaluation dev texts with `fit-model.sh`, exactly as for c19.

## Result

Official benchmark v3 (`../2026-12-04-official-3/`), one judge (DeepSeek Flash `deepseek-v4-1-flash-1017` through Vibe,
thinking low, `tests/benchmark/syntax/rules.md`, 50 rows per call). Scored by `score-v3.mjs --verdicts
verdicts-scored.jsonl`. That file holds the one-judge verdict set `../2026-12-05-one-judge/verdicts.jsonl` (which wins
for a circuit judged twice) plus the c19 selector's verdicts of `../2026-12-06-reranker/`. Full tables:
`results-one-judge.md`, `.json`.

| Measure | c19 | **c19 + sel (installed)** | c20 | c20 + sel | c21 | **c21 + sel** | rVSS d20 (installed) | rVSS d21ft | spaCy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| NLU messages (1,600) | 95.1% | **96.4%** | 94.5% | 95.6% | 95.2% | 96.1% | 90.3% | 91.4% | 92.1% |
| Real pieces (5,250) | 76.9% | 80.1% | 76.6% | 80.7% | 78.9% | **82.1%** | 68.5% | 73.1% | 85.7% |
| **Normal text (4,991)** | 78.6% | 81.8% | 77.8% | 81.6% | 79.8% | **82.9%** | 69.8% | 73.9% | 86.9% |
| Real pieces 1-5 words (864) | 93.4% | 93.5% | 92.6% | 92.6% | 94.4% | 94.0% | 88.1% | 89.7% | 91.7% |
| 6-10 words (1,587) | 85.3% | 86.3% | 86.2% | 88.7% | 87.5% | 88.9% | 78.0% | 83.6% | 89.4% |
| 11-20 words (2,001) | 76.0% | 81.2% | 75.4% | 80.9% | 78.6% | 82.2% | 65.8% | 70.2% | 87.5% |
| 21-40 words (705) | 49.1% | 55.2% | 47.4% | 56.9% | 49.5% | 60.4% | 38.6% | 45.4% | 71.3% |
| 41+ words (93) | 14.0% | 16.1% | 12.9% | 12.9% | 16.1% | 18.3% | 7.5% | 11.8% | 36.6% |
| Real turns, every piece accepted (1,533) | 57.3% | 62.6% | 55.8% | 62.1% | 59.0% | 65.4% | 46.1% | 50.9% | 71.4% |

Accepted counts: NLU c19 1,522, c19+sel 1,542, c20 1,512, c20+sel 1,530, c21 1,523, c21+sel 1,538, d20 1,444,
d21ft 1,463, spaCy 1,474. Normal text: c19 3,921, c19+sel 4,082, c20 3,881, c20+sel 4,073, c21 3,981, c21+sel 4,136,
d20 3,484, d21ft 3,689, spaCy 4,338. Every circuit of these readers has a verdict (0 not judged).

c19 + selector reads 96.4% / 81.8% here, against 96.2% / 82.0% on the reranker page. The two pages use the same verdicts,
but here the one-judge set wins where a circuit was judged twice (some circuits were judged again in tonight's packets).
The ±0.2 shows how far one judge's repeat verdicts move a total.

What it means:

- **c20: the real-text-qa rows did not help.** Greedy c20 is at or a little under c19 on every line (NLU -10 messages,
  normal text -40). With its selector it is level with c19 + selector (NLU -12, normal text -9). Both differences are within
  judge noise (one DeepSeek verdict flips in about 8.5% of re-judgements, about ±1 point on a total). The 9,544 left-out
  segments of checkpoint 9c1daaf41 (formalised by one engine, with no judge) neither moved real text nor hurt it.
- **c21: the syntacticSegmenter channel helps real text.** Greedy c21 against greedy c20 is the one-difference
  comparison: +100 normal-text occurrences (+2.0 points), +11 NLU messages. Against greedy c19: +60 normal text (+1.2),
  +1 NLU. With its selector, c21 is the best brainVSS on real text: normal text 82.9% (+54 over c19 + selector, +1.1
  points), 21-40 words 60.4% (+5.2), real turns 65.4% (+2.8). On NLU it is 4 messages under c19 + selector (1,538
  against 1,542).
- **rVSS d21ft: the new data moves rVSS a lot on real text.** Against d20 under the same judge: real pieces +241
  occurrences (+4.6 points), normal text +4.1, NLU +19 messages (+1.2), 21-40 words +6.8. rVSS is still about 4 points
  under brainVSS greedy on NLU and 5-6 points under on real text. The README of `../2026-12-05-rvss-new-data/` guessed "mid
  to high 60s after ft" for real pieces: d21ft gives 73.1%. The full d21 recipe (`train-d21.sh a`, about 4 h 40 min) has
  not been run (not tonight, as briefed).
- spaCy still leads on real text: +4.0 points of normal text over c21 + selector and +11 points at 21-40 words. It
  trails by 4 points on NLU.

## Install decision

The rule for tonight: install the best of c20 and c21 only if it beats the installed model on **both** NLU and normal
text, by more than about 1 point on normal text. After the coordinator's update the comparison is model + selector
against c19 + selector.

| | NLU | normal text | verdict |
| --- | ---: | ---: | --- |
| c20 + sel against c19 + sel | -12 (-0.8) | -9 (-0.2) | not better |
| c21 + sel against c19 + sel | **-4 (-0.25)** | +54 (+1.1) | better on normal text, not on NLU |

**Nothing was installed. `current` still points to `v16ns-ka-c19-slim` (with its selector).** c21 + selector misses the
rule only on NLU, by 4 messages, which is well inside judge noise. Its normal-text gain is just over the 1-point
threshold. Points for a later decision by the owner or the coordinator:

- c21 + selector is ahead on every real-text line: +71 real pieces, +2.8 points of real turns, +5.2 at 21-40 words.
- c21 carries the segmenter inside its `model.pt` as its word-role channel. Its selector uses that copy (`segmenter: "."`,
  below), so the c21 model folder is **47.7 MB in all**. c19 + selector is 64.8 MB, because the segmenter is copied
  next to the c19 tagger. The size goal is under about 50 MB.
- The folder `$SOP_NLU_LOCAL_DATA/brainvss/model/v20-ka-c21-slim` is ready to install: `first-reading.json` = the c21 selector
  with `segmenter: "."`. A smoke read through `strategies/brainvss/index.mjs` `brainvss.open({modelPath}).analyse` read
  "Please book a table for two at the Italian place tomorrow evening." in 0.85 s (beam and selector). On one other text
  ("Susan orders the seminal works that the library posts every week, ...") c21 gives no valid reading, greedy or beam,
  where c19 reads it. On official v3 c21 leaves 3 texts with no reading, c19 6.
- To install: point `$SOP_NLU_LOCAL_DATA/brainvss/model/current` to `v20-ka-c21-slim`.

### The selector for c21 uses the segmenter inside the model

`strategies/brainvss/seg_scores.py` `load(dir)`: when `dir` has no `tagger.pt` but has a `model.pt` whose
`ck['ctx_role']` is a syntacticSegmenter checkpoint, the segmenter is built from that copy. `loadSelector` in
`strategies/brainvss/index.mjs` accepts `segmenter: "."` (the model folder itself). The copy inside c21's `model.pt` is
identical to `$SOP_NLU_LOCAL_DATA/syntactic-segmenter/f0/tagger.pt`: same keys, every tensor equal, same vocabulary. So the
official measure, which scores with f0 (`segscore.py --f0`), is what the reader computes with the copy.

### Selector fits (held out, two halves by text hash; `$SOP_NLU_LOCAL_DATA/brainvss/reranker/<model>/fit.json`)

| Model | dev records exact: greedy -> selector | real-segment dev accepted (663): greedy -> selector | fixed / broken (real-segment dev) |
| --- | --- | --- | --- |
| c19 (reranker page) | 1,649 -> 1,677 | 479 -> 520 | 52 / 11 |
| c20 | 1,638 -> 1,678 | 485 -> 514 | |
| c21 | 1,655 -> 1,673 | 487 -> 522 | 44 / 9 |

The fitting texts leave out official v3 and the model's own training texts (`scope.mjs` with `TRAIN_TEXTS` = the v20
`train.texts.json`): 25 dev records and 10 real-segment dev rows were in v20's training, against 28 and 10 for c19.

## Long rows end to end (validity only)

`strategies/cutter/e2e.mjs` on the 50 rows of 21+ words of `../2026-12-05-qa-formaliser/measure.jsonl`. Pieces were
merged back up to 20 words (`--max=20`), every attach answer was used (`--attach-all=1`), and greedy brainVSS read the
pieces (no selector, no standalone forms: the local Qwen server was stopped for the trainings). Not judged.

| Cut | Reader | Joined circuits valid | Pieces | With a problem |
| --- | --- | ---: | ---: | ---: |
| tiny cutter (tiny-circ, `$SOP_NLU_LOCAL_DATA/cutter/from-circuits/ckpt`) | c20 | 50 of 50 | 170 | 3 |
| tiny cutter | c21 | 50 of 50 | 170 | 3 |
| syntacticSegmenter cut head (f0) | c21 | 50 of 50 | 154 | 1 |

Outputs: `$SOP_NLU_LOCAL_DATA/e2e-night/{c20-tiny,c21-tiny,c21-segmenter}/` (not in git).

## How it was judged

The one-judge protocol of `../2026-12-05-one-judge/`, applied to each new reader:

1. Read the 1,600 NLU messages and the 5,250 real pieces (`read.csv`) in 3 CPU shards
   (`webmeet-dataset tools/real-turns/read-segments.mjs`). For a model + selector, decode greedy and beam with
   `../2026-12-06-reranker/decode.mjs` and apply the selector (`apply.py`). When the selector keeps greedy, the
   official greedy circuit is kept, as for c19.
2. List the reader's distinct (text, circuit core) pairs, with their old-protocol verdict where one exists.
3. First pass: judge every pair that no earlier one-judge packet holds.
4. Where the first verdict disagrees with an old verdict, judge twice more in other random batches and keep the
   majority (as the one-judge page did for c19).
5. `finalize.mjs` rebuilds `verdicts.jsonl`. It now takes every first-pass packet `p<N>` and the extra votes
   `r2-<name>`, `r3-<name>`. Its output for the earlier packets is byte-identical.

| Packet | Reader | Circuits judged | 3 votes |
| --- | --- | ---: | ---: |
| p3 | brainvss-c20 | 912 | 59 |
| p4 | brainvss-c21 | 733 | 47 |
| p5 | rvss-d21ft | 2,034 | 219 |
| p6 | brainvss-c20-sel | 537 | none (no old verdict) |
| p7 | brainvss-c21-sel | 341 | none |
| p8 | rvss-lab (d20, existing readings, never judged by the one judge) | 1,402 | 197 |

The selector fits also judged the new real-segment dev candidates (`../2026-12-06-reranker/packets/seg-c20`, `seg-c21`).

Scripts: `judge-reader.sh` (read + judge one reader), `judge-existing.sh` (judge a reader that is already read),
`steward.sh` (the night chain: export, read, judge, e2e, selector fit, queue d21ft).

## Cost

DeepSeek Flash, priced from the logged tokens at $0.30 per million input tokens, $0.03 per million cached input tokens and
$1.20 per million output tokens:

| Item | Calls | $ |
| --- | ---: | ---: |
| One-judge packets p3-p8, r2-*/r3-* (`node ../2026-12-05-one-judge/cost.mjs`) | 147 | 5.54 |
| Selector fits: real-segment dev candidates (seg-c20, seg-c21) | 39 | 1.59 |
| Label jobs of real-text-qa (shared ledger, 02:35 -> stop at its $100 cap; includes the retry pass) | | 39.31 |
| **Total tonight** | | **about 46.4** |

## Night log (what ran when)

| Time (CET) | Event |
| --- | --- |
| 02:32-04:38 | c20 trained (7,426 steps) |
| 04:38-06:41 | c21 trained |
| 04:54 | c20 exported (46.1 MB); reading and judging began. The first watchers had died with the launching shell and were relaunched detached (`setsid`) |
| 06:41-07:17 | rVSS d21ft trained (queued behind c21 through `tools/gpu-run.sh`), plus its by-decision pass |
| 06:41 | `night.sh` could not restart the local Qwen server (the GPU lock was held by d21ft) |
| 07:18 | Qwen server and its label job restarted by hand, the way `night.sh` would have (label job, then `chain.sh` for the new-source pieces) |
| 08:44 | all judging done |

## Files

| File | What it holds |
| --- | --- |
| `results-one-judge.md`, `.json` | score-v3 tables for the nine readers |
| `verdicts-scored.jsonl` | the verdicts the tables use (one-judge set + c19 selector verdicts) |
| `judge-reader.sh`, `judge-existing.sh`, `steward.sh` | the night chain |
| `logs/` | steward log, read logs, selector fit logs, e2e logs |
| `../2026-12-04-official-3/readers/brainvss-c20*.jsonl`, `brainvss-c21*`, `rvss-d21ft*` | the readings |
| `../2026-12-05-one-judge/packets/p3-p8`, `r2-*`, `r3-*` | the judged circuits |

## Installed (2026-12-06 09:00)

The coordinator installed c21 + selector (`current` -> `v20-ka-c21-slim`) against the strict rule: it misses c19 + selector on NLU by 4 messages, which is inside judge noise (flip rate 8.5%), and it gains on the target, normal text (+1.1), long pieces (21-40 words +5.2) and whole turns (+2.8), and it is 46 MB instead of 64.8 MB. c19 + selector stays on disk (`v16ns-ka-c19-slim`) for a one-line rollback.
