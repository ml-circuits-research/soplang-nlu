[Home](../../../README.md) › [brainVSS](../../brainvss/README.md) › [Reader](../../brainvss/reader.md) › Ensemble chooser for c22

# The ensemble chooser refitted for brainVSS c22 + rVSS d22seg (2026-12-06)

The [ensemble chooser](../2026-12-06-ensemble-chooser/README.md) (one fitted chooser over brainVSS's candidates and
rVSS's beam readings), refitted for the pair c22 + d22seg ([c22 and d22seg](../2026-12-06-c22-pretrained-seg/README.md)).
Same procedure, fitting texts, features, fit and measure as the c21 run; only the two models change. CPU only.
Kind: Reference (measurement record).

**Result: normal text 87.2% (c21 ensemble, installed until now: 84.6%; c22 + selector + cut: 84.8%), NLU 97.0%
(96.6%, 96.1%). Above spaCy on normal text (86.9%) for the first time. Installed.**

## Fit (no evaluation text)

- **Fitting texts.** c22's own decoded pools (`$SOP_NLU_LOCAL_DATA/brainvss/reranker/c22/`, from its selector fit): 2,417 brainVSS
  dev records + 663 real-segment dev texts, official v3 and the v20 training texts removed (scope.mjs). The same texts as
  the c21 chooser. None is in rVSS's training data (d22seg = d21r data, as d21seg).
- **rVSS readings.** d22seg's beam of 4, added by `augment.mjs` (`augment.sh`, 8 shards).
- **Segmenter scores.** p0/p1 (c22's word-role channel), each text scored by the fold that did not train on it (`--oof`).
- **Judging.** 424 seg-dev candidates had no verdict in any earlier file (c19-c22 seg verdicts, the c21 ensemble's):
  judged once (packet `packets/seg-ens`).
- **The fit.** `fit-ens.py` unchanged, compared with c22's own selector (`INSTALLED_SELECTOR`). Seg weight 1, 2, 3 tried;
  2 kept (as for c21: best seg count of ens-noforce, dev level).

Held-out counts (two halves by text hash):

| Feature set | dev records, exact (2,417) | real-segment dev, accepted (663) | seg fixed / broken |
| --- | ---: | ---: | ---: |
| c22's selector (in-sample) | 1,686 | 530 (79.9%) | - |
| selector features refitted | 1,683 | 526 | 4 / 8 |
| + rVSS agreement features | 1,683 | 535 | 16 / 11 |
| + rVSS's pick (`ens-pick`) | 1,698 | 553 | 33 / 10 |
| + every rVSS beam reading, forced margin (`ens`) | 1,707 | 561 | 44 / 13 |
| **+ every rVSS beam reading, no forced pass (`ens-noforce`, installed)** | **1,700** | **564 (85.1%)** | 44 / 10 |
| a perfect chooser | 2,070 | 627 | |

Weights: `chooser.json` (outside +4.64, rvssPick −2.81, rvssAlt −3.05, rvssGap +0.43, rvssOverlap −0.75, parts −1.17,
coordinations +0.99, margin +0.30).

## Official benchmark v3, one judge

**Method** (as the c21 run): all 6,352 texts read live with c22 + selector + long-piece cut and the chooser on, rVSS
d22seg beside it (`read.sh`, 12 shards). The chooser changed 1,107 first readings; `make-reader.mjs` builds
`brainvss-c22-cut-ens` from `brainvss-c22-cut` with those replaced. Verdict base: `../2026-12-06-c22-pretrained-seg/union.mjs`
(reproduces brainvss-c22-cut 4,230), plus earlier one-judge verdicts for pairs it lacks (`merge-verdicts.mjs base`).
197 new circuits judged once (`packets/off-ens`); the 72 whose verdict changed the text's acceptance against c22-cut were
judged twice more (`r2-ens`, `r3-ens`), majority kept (11 flipped back). Scored by `score-v3.mjs` (`judge.sh`).
Full tables: `results-one-judge.md`, `.json`.

| Measure | c21 + sel + cut | c21 ensemble (was installed) | c22 + sel + cut | **c22 ensemble** | rVSS d22seg | spaCy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| NLU (1,600) | 96.1% | 96.6% | 96.1% | **97.0%** | 94.9% | 92.1% |
| **Normal text (4,991)** | 83.4% | 84.6% | 84.8% | **87.2%** | 82.4% | 86.9% |
| Real pieces (5,250) | 83.0% | 83.8% | 84.0% | **86.4%** | 81.4% | 85.7% |
| Non-prose (259) | 75.3% | 68.0% | 70.3% | 71.0% | 62.2% | 61.8% |
| 1-5 words (864) | 94.0% | 94.3% | 94.9% | 95.4% | 95.3% | 91.7% |
| 6-10 words (1,587) | 88.9% | 89.9% | 89.9% | 91.9% | 90.0% | 89.4% |
| 11-20 words (2,001) | 82.2% | 83.5% | 84.4% | 86.6% | 80.5% | 87.5% |
| 21-40 words (705) | 66.0% | 65.8% | 63.3% | 69.5% | 55.6% | 71.3% |
| 41+ words (93) | 26.9% | 26.9% | 34.4% | 33.3% | 20.4% | 36.6% |
| Real turns, every piece accepted (1,533) | 66.7% | 68.6% | 67.8% | 72.5% | 63.6% | 71.4% |

(c21 ensemble 4,224 and d22seg 4,111 here against 4,222 and 4,109 on their own pages: two pairs that were open there have
a verdict in this union.)

Fixed / broken (`../2026-12-06-reranker/compare.mjs`):

| Against | NLU | Normal text, occurrences (texts) |
| --- | ---: | ---: |
| c22 + sel + cut | 27 / 13 (+14) | 206 / 84 (+122; 198 / 84 texts) |
| c21 ensemble (was installed) | 21 / 14 (+7) | 262 / 134 (+128; 241 / 134 texts) |

**Reading the result.**

- The gain over c22 + sel + cut is about twice the c21 chooser's (+122 against +60), with fewer breaks (84 against 107).
  Fixed beat broken 206 to 84, about 7 standard deviations in a sign test; it is spread over 198 texts.
- Unlike the c21 chooser, it also gains at 21-40 words (+44) and does not hurt non-prose (70.3% → 71.0%). d22seg is
  stronger than d21seg on non-prose (62.2% against 54.4%).
- NLU nvbench (chart instructions) rises 102 → 105 (the c21 chooser lost 3 there).
- spaCy still leads at 11-20 (87.5%), 21-40 (71.3%) and 41+ words (36.6%).

**Decision: installed.** The rule: beat 84.6% normal text without NLU loss beyond ~0.5. It gives 87.2% and NLU +0.4.

## Speed and size

Speed (`../2026-12-06-ensemble-chooser/speed.mjs 120`, installed c22, machine load about 2; `logs/speed.json`):

| Reader | Mean per text | Median |
| --- | ---: | ---: |
| c22 + selector + cut | 1.58 s | 0.88 s |
| + ensemble chooser | 1.90 s (+0.32 s) | 0.96 s |

The c21 pair measured 1.73 → 2.49 s mean, 0.75 → 0.96 s median, at a higher load: about the same cost.

Size: as for c21 (brainVSS 47.7 MB + rVSS 28.4 MB, of which 19.3 MB is rVSS's own copy of a segmenter; d22seg's copy is
p0, the same as c22's word-role channel, so the sharing plan of the c21 page applies).

## Installation and rollback

| Piece | Now | Rollback |
| --- | --- | --- |
| brainVSS | `$SOP_NLU_LOCAL_DATA/brainvss/model/current` → `v20-ka-c22-slim` (`first-reading.json` = c22 selector, `first-reading-ens.json` = `chooser.json`) | `ln -sfn v20-ka-c21-slim current` (c21 + its d21seg chooser) |
| rVSS | `$SOP_NLU_LOCAL_DATA/rvss/model/current` → `vsa2k2hmm-d22seg-e1` | `ln -sfn vsa2k2hmm-d21seg-e1 current` |

Roll back both together: c21's chooser was fitted on d21seg readings. `SOP_NLU_BRAINVSS_ENSEMBLE=0` gives c22 + selector
+ cut (84.8%). Smoke test (`smoke.mjs`, `SOP_NLU_RVSS_PYTHON=~/nlp-venv/bin/python`): both readers give valid circuits
through `createReader`; brainVSS reports `ensembleChoice` (the chooser ran).

**Cost:** DeepSeek, 765 circuits judged (424 seg-dev, 197 official, 2 × 72 re-judged), about $0.6 at the c21 run's rate.
No GPU.

## How to rebuild

```sh
E=$SOP_NLU_LOCAL_DATA/brainvss/ensemble-c22; D=$SOP_NLU_RUNS/2026-12-06-ensemble-chooser; H=$SOP_NLU_RUNS/2026-12-06-ensemble-c22
L=$SOP_NLU_LOCAL_DATA/brainvss/reranker/c22; P=$SOP_NLU_LOCAL_DATA/segmenter-pretrain
cat $L/dev.[0-9].jsonl $L/seg.[0-9].jsonl > $E/fit.pools.jsonl; bash $H/augment.sh
cat $E/fit.aug.*.jsonl | node $D/features-ens.mjs > $E/fit.features.jsonl
~/nlp-venv/bin/python $SOP_NLU_RUNS/2026-12-06-reranker/segscore.py --f0 $P/p0 --f1 $P/p1 --oof < $E/fit.features.jsonl > $E/fit.scored.jsonl
node $D/seg-pairs.mjs $E/fit.features.jsonl $(cat $E/known-verdicts.txt) all > $E/seg-pairs-all.jsonl
node $SOP_NLU_RUNS/2026-12-05-one-judge/make-packets.mjs $H/packets/seg-ens --pairs $E/seg-pairs-all.jsonl && bash $SOP_NLU_RUNS/2026-12-05-one-judge/judge-dir.sh $H/packets/seg-ens
node $SOP_NLU_RUNS/2026-12-06-reranker/join-verdicts.mjs $E/seg-pairs-all.jsonl $H/packets/seg-ens > $E/seg-ens-verdicts.jsonl
INSTALLED_SELECTOR=$SOP_NLU_LOCAL_DATA/brainvss/model/v20-ka-c22-slim/first-reading.json ~/nlp-venv/bin/python $D/fit-ens.py $E/fit.scored.jsonl $(cat $E/known-verdicts.txt),$E/seg-ens-verdicts.jsonl $H/fit.json ens-noforce 2
# chooser of fit.json -> chooser.json -> $SOP_NLU_LOCAL_DATA/brainvss/model/v20-ka-c22-slim/first-reading-ens.json
bash $H/read.sh; bash $H/judge.sh
```

`known-verdicts.txt` lists the c22, c21, c20, c19 seg verdicts and `$SOP_NLU_LOCAL_DATA/brainvss/ensemble/seg-ens-verdicts.jsonl`.

## Files

| File | What it holds |
| --- | --- |
| `augment.sh`, `read.sh` | rVSS d22seg readings for the fitting pools; the live official read |
| `fit.json`, `chooser.json` | the fit (held-out counts per feature set), the installed chooser |
| `make-reader.mjs`, `merge-verdicts.mjs`, `judge.sh` | c22 copies of the c21 run's scripts (reference reader and verdict base changed) |
| `results-one-judge.md`, `.json` | score-v3 tables |
| `verdicts-new.jsonl` | the 197 new official verdicts (majority of three where re-judged) |
| `packets/` | seg-ens, off-ens, r2-ens, r3-ens |
| `smoke.mjs`, `logs/` | smoke test; logs, speed |
| `scratch/` (not in git), `$SOP_NLU_LOCAL_DATA/brainvss/ensemble-c22/` | verdict base and scored files; augmented pools, features, live reads |

---

Up: [Reader](../../brainvss/reader.md) · Earlier: [ensemble chooser (c21)](../2026-12-06-ensemble-chooser/README.md) ·
[c22 and d22seg](../2026-12-06-c22-pretrained-seg/README.md)
