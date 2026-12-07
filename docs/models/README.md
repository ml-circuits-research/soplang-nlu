[Home](../README.md) › Models

# Installed models and lexicon

This page: which trained models and which lexicon the readers use, where they are installed, and how to install them on another machine. Kind: How-to guide.

Nothing on this page is in git. The readers find their resources in the local data folder,
`SOP_NLU_LOCAL_DATA` (default `../local-data/soplang-nlu` beside the checkout; `lib/local-paths.mjs`).

## What is installed

| Resource | Where (in `SOP_NLU_LOCAL_DATA`) |
| --- | --- |
| brainVSS model | `brainvss/model/current`, a link to the model folder (`v24-ka-c24-slim` since 2026-12-07: `model.pt`, `manifest.json`, `result.json`, the first-reading selector `first-reading.json`, the chooser `first-reading-ens.json`; 49 MB) |
| combVSS model | `brainvss/model/combvss-current`, a link (`v20-ka-c23-slim`, 48 MB) and the rVSS model below |
| rVSS model | `rvss/model/current`, a link (`vsa2k2hmm-d22seg-e1`: `model.pt`, `reading.json`, `log.json`; 28 MB) |
| lexicon | `lexicon/`: the English word tables (`en.goal/`, `en.valency/`, `en.forms/`), a generated copy of `webmeet-dataset/lexicon/` |

An environment variable overrides each model folder: `SOP_NLU_BRAINVSS_MODEL`, `SOP_NLU_COMBVSS_MODEL`,
`SOP_NLU_RVSS_MODEL` ([the main README](../../README.md#trained-models-where-a-reader-finds-them)). The station
models that brainVSS and rVSS read are in git (`models/stations/`). spaCy's parser is installed apart
(`~/models/sop-nlu-trf`).

## The lexicon

The word tables are curated in the dataset, `webmeet-dataset/lexicon/` (the source of truth). The library never reads
the dataset for them: `npm run lexicon:sync` copies the `.sop` files and the licence into `SOP_NLU_LOCAL_DATA/lexicon/`
and writes `GENERATED.md` (do not edit) and `manifest.json` (the dataset commit and a checksum per file).
`lib/lexicon.mjs` reads only that copy; when it is missing, the library stops with a message that names the command.

- After a change of the tables in the dataset, run `npm run lexicon:sync` again.
- `tests/lexicon.test.mjs` fails when the installed copy differs from the dataset (and is skipped, with the reason,
  when either is missing). It also reports the frequent words of the dataset's texts that no table knows; that list
  is information, not a failure.
- The model export step (`workflows/jobs/brainvss-export-slim.md`) runs the sync too, so a newly installed model
  always comes with the current lexicon.

## Install on another machine

1. Clone soplang-nlu and webmeet-dataset side by side.
2. Copy the model folders the links point to, then make the links again:

```bash
SRC=user@host:work/sopworlds/local-data/soplang-nlu
DST=../local-data/soplang-nlu   # or $SOP_NLU_LOCAL_DATA
mkdir -p $DST/brainvss/model $DST/rvss/model
rsync -a $SRC/brainvss/model/v24-ka-c24-slim \
  $SRC/brainvss/model/v20-ka-c23-slim $DST/brainvss/model/
rsync -a $SRC/rvss/model/vsa2k2hmm-d22seg-e1 $DST/rvss/model/
ln -sfn v24-ka-c24-slim $DST/brainvss/model/current
ln -sfn v20-ka-c23-slim $DST/brainvss/model/combvss-current
ln -sfn vsa2k2hmm-d22seg-e1 $DST/rvss/model/current
```

3. Install the lexicon from the dataset: `npm run lexicon:sync`. Without the dataset, copy the folder
   `lexicon/` of an installed machine instead (it carries its `manifest.json`).
4. Python with PyTorch for brainVSS and rVSS (`SOP_NLU_BRAINVSS_PYTHON`, `SOP_NLU_RVSS_PYTHON`).
5. Check: `npm test` (the lexicon test compares the copy with the dataset).

## Records of the models

The records of the brainVSS training data versions that were kept with the models until 2026-12-07:
[records v9](brainvss-records/v9.md), [v10](brainvss-records/v10.md) and its
[review](brainvss-records/v10-review.md), [v11](brainvss-records/v11.md). Each model folder carries its own
`manifest.json` and `result.json`; the training runs are described in `strategies/brainvss/e1/RUNS.md`.

Up: [Documentation home](../README.md). Next: [Results of the measurement runs](../results/README.md).
