# rVSS on d20: the large labelled dataset (prepared, not trained)

d20 is the training set of rVSS (the trained vector-symbolic reader, `strategies/rvss`) built from every labelled row of `webmeet-dataset/syntax/train/` at dataset commit `a951fc30d`. The target is always the row's own label (its `sop` column), and `accepted_by` is kept per message.

The CPU work is done. The GPU trainings are written in `train-d20.sh` and have not been run.

## How d19s and d19nf were made

| Step | d19s (2026-11-28) |
| --- | --- |
| Targets | `strategies/rvss/data/build-labels.mjs --all --spacy-first`: a label a judge accepted or wrote first, then spaCy's circuit, then the agreement label. Nothing was held out. 245,713 lines. |
| Moves | `data/moves.mjs --threads 4` (`oracle2.mjs`, which derives each circuit and replays it). |
| Export | `model/export.mjs --name distill19s --no-labels`. Every line that has moves is kept, including replays that differ. Lines with no derivation are dropped. |
| Arrays | `model/prep.py … --workers 4 --view 2`. Messages whose moves fail the state machine are dropped ("bad"). Result: 244,486 messages, 7.18 M decisions, 2.1 GB `.npz`. |
| Stations | Not stored in the `.npz`. `train.py --hmm <stations.jsonl>` reads them at load time. |
| d19nf | `distill19s.jsonl` without the fresh-f texts (matched by exact text) plus `b1/fresh-f.jsonl` as split `fresh-f`. |
| Held-out recipe | `brainvss/b3/train.py --data d19nf --dev-split fresh-f --k2 64 --hmm stations.jsonl,stations-fresh-f.jsonl`: 2 epochs from scratch, then 6 stages of 1 epoch each (`--lr 0.005 --lr-scalar 0.002`). About 9.5 min per epoch. |

## What d20 holds

The build script is `strategies/rvss/data/build-d20.mjs`. The steps are in `prepare.sh`, and the counts in `build-d20.log`.

### Left out

Texts were matched up to case and spaces.

| Reason | Rows |
| --- | ---: |
| brainVSS E1 dev text (`$SOP_NLU_LOCAL_DATA/brainvss/e1/dev.jsonl`) | 2,452 |
| nlu text (official benchmark): exact CSV rows | 0 |
| nlu text: sentences of the long-text documents and cuts | 13 |
| no label | 212 |
| label fails `validateSyntax` | 0 |
| fresh-f texts: moved to part `f` (the dev split), not trained on | 2,604 |
| E1's future dev rule (sha1 = 0 mod 100): part `e`, in the export only | 8,727 |

### Parts

| Part | Content |
| --- | --- |
| `d20a`, `d20b`, `d20c` | Every non-pick label, split by a hash of the text. About 222 k messages each, 1.83 GB each. |
| `d20p` | 25% of the picks, chosen by a hash of the text. 109,698 messages, 0.73 GB. |
| `d20f` | The fresh-f texts as split `fresh-f`: 2,595 messages. |
| `e`, `q` | The E1 dev-rule rows, and the other 75% of the picks. Export only, no arrays (disk). |

### Training rows by accepted_by

These are parts a, b, c and p, before derivation.

| accepted_by | Rows |
| --- | ---: |
| judge | 335,019 |
| written | 152,870 |
| agreement | 136,607 |
| codex | 46,908 |
| pick (25%) | 109,742 |
| plausible | 613 |
| **all** | **781,759** |

781,759 rows go in; 777,024 messages come out in the arrays (21.3 M decisions, 686 M view terms, 8.9 M words). That is about 3x d19s.

| Lost at | Count |
| --- | --- |
| no derivation | 4,684 (0.6%): written 2,389, codex 1,252, judge 992, pick 42, plausible 5, agreement 4 |
| `prep.py` "bad" | 51 |
| replay differs | 5 |

Rows by corpus are in `build-d20.log` (`byCorpus`). The largest are taskmaster 202,885, topv2 88,206 and sgd 87,514. The webmeet areas (calendar, diagram, document, drawing) total 175,733.

### Why not every row

The full set (12.2 M words) would need about 8.7 GB of arrays. Every other file comes on top of that, which leaves too little of the 12 GB disk floor.

Training memory matters more: `train.py` puts every view term on the device as int64 (26 bytes per term). d20 as prepared already means about 18 GB of tensors plus about 30 GB of host memory while loading. The full set would be about 1.4x that.

The other 75% of the picks are moved and exported (part `q`), so they can be prepared later if memory allows.

## brainVSS export

`$SOP_NLU_LOCAL_DATA/rvss/model/distill20.jsonl` has 1,115,769 lines and is 1.4 GB. It holds parts a, b, c, p, e and q, all with split `train`, and includes every pick.

- **Format:** the keys of `distill19s.jsonl` (`text, file, row, split, origin, words, gaps, moves`), plus `accepted_by` and `area: "general"` on syntax/train/general rows. E1's `prep.py` reads `o.area` for its corpus flag; d19s marked those rows with `origin: general` instead.
- **Origins:** `origin` equals `accepted_by`. E1 gives weight 3 to `judge` and `written`, as before.
- **Fresh-f:** the texts are not in this file.

## Station posteriors

`$SOP_NLU_LOCAL_DATA/rvss/model/stations-d20.jsonl` (236 MB) holds the default model `webmeet-2026-11-27` for the 880,139 d20 texts that `stations.jsonl` and `stations-fresh-f.jsonl` lack. 243,076 texts were already in those files. It took 38 s with 4 processes, and every word has a station.

## Trainer changes

Each change is behind a flag, and the old defaults are unchanged.

| File | Change |
| --- | --- |
| `model/prep.py` | Origin codes `codex` = 6 and `pick` = 7. |
| `model/train.py` | `WEIGHT` extended to 8 origins (new ones 1.0). `--origin-weight pick=0.5` overrides `WEIGHT`. `--hmm` takes a comma list. |

`brainvss/b3/train.py` was not touched, so it cannot read the d20 arrays: its `WEIGHT` covers only 6 origins.

## The trainings

`train-d20.sh a` runs the held-out recipe on d20, into `vsa2k2hmm-d20-e2` … `-e8`. `train-d20.sh b` runs the same with `--origin-weight pick=0.5`, into `vsa2k2hmm-d20pw-e*`.

Both use `--data d20a,d20b,d20c,d20p --dev d20f --dev-split fresh-f --k2 64 --hmm stations.jsonl,stations-fresh-f.jsonl,stations-d20.jsonl`. Every job goes through `tools/gpu-run.sh`.

**GPU time:** about 28 min per epoch, which is 3x the 9.5 min of d19nf. Each chain takes about 4 h (8 epochs plus loading), so both take about 8 h.

## CPU check

The check trained 5 steps on `d20p`, with `--dev d20f`, all three station files and `pick=0.5`. It ran in 82 s.

- **Loading:** the files load, and all 1,130,476 station keys are read.
- **Loss:** 6.29 at step 0, finite. The fresh-f decision accuracy was 0.52 after 5 steps.
- **Memory:** the peak was 18.2 GB of host memory, above the ~10 GB per-process aim. Most of it is the station dictionary (1.13 M keys as Python lists). Expect about 45–50 GB for the full GPU run on this shared-memory machine.

A smaller footprint would need `train.py` to keep only the keys of the loaded sets, or to pack the posteriors as arrays. That is not done.

## Result on the official benchmark (2026-12-01)

Model `$SOP_NLU_LOCAL_DATA/rvss/model/vsa2k2hmm-d20-e8` (recipe a, 8 epochs on d20), read on the seed-1 official sample
(docs/results/2026-11-30-official-1, reader `rvss-d20`), judged by Codex: **GOAL 88.7%** (L9 796, L10 204, L8 419,
rejected 174, no circuit 6), against 73.8% for the installed rVSS (a19b). With spaCy (two-reading rule): 94.9%.
Not yet installed as `current`.
