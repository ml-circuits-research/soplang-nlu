[Home](../README.md) › Models

# Installed models and lexicon

This page: which trained models and which lexicon the readers use, where they are installed, and how to install them on another machine. Kind: How-to guide.

## Reproduce the selected readers

Run `npm run models:check` with Node 22, Python 3, NumPy and PyTorch. The command verifies SHA-256 digests,
uses an empty local data folder and reads through the public API. The archives in `models/release` are native
Python checkpoints for trusted use. The browser build converts them into its separate typed-array ZIPs
(`npm ci --prefix portableLib && npm run build --prefix portableLib`). Only the browser files belong on Pages.

| Archive | Inference assets |
| --- | --- |
| rvss.zip | vsa2k2hmm-d22seg-e1 and beam settings |
| brainvss.zip | v24-ka-c24-slim and the two selectors |
| shared.zip | Synced lexicon with provenance, three goal scorers and noun/time heads. The heads share c24's segmenter. |

The station model remains in `models/stations`. At first use the loader verifies each archive and extracts it
into a directory named by its digest under `$XDG_CACHE_HOME/soplang-nlu` (default `~/.cache/soplang-nlu`).
Removing the cache permits a clean reinstall. `SOP_NLU_PYTHON` selects the Python used for extraction.
Reader-specific Python and model directory overrides remain available in [the README](../../README.md#trained-models-where-a-reader-finds-them).
Local lexicon and goal files still override shared defaults. Optional research heads and combVSS's preferred
c23 checkpoint remain separate. Without c23, combVSS uses the installed brainVSS as before.

## Freeze a milestone

1. Select trained folders through `SOP_NLU_RVSS_MODEL` and `SOP_NLU_BRAINVSS_MODEL` or the training workspace's
   `rvss/model/current` and `brainvss/model/current` under `SOP_NLU_LOCAL_DATA`. Sync the lexicon with
   `npm run lexicon:sync`. The selected goal scorers and noun/time heads must also be installed there.
2. Run `npm run models:freeze`. Review `versions.json` and `SHA256SUMS`. Test with `npm run models:check`
   and the portable build and parity suite with an empty `SOP_NLU_LOCAL_DATA`.
3. Commit only the current snapshot. Git history keeps earlier versions. Keep training runs and intermediate
   checkpoints outside Git. Publish the browser build separately at a demo release.

## Records of the models

The records of the brainVSS training data versions that were kept with the models until 2026-12-07:
[records v9](brainvss-records/v9.md), [v10](brainvss-records/v10.md) and its
[review](brainvss-records/v10-review.md), [v11](brainvss-records/v11.md). Each model folder carries its own
`manifest.json` and `result.json`; the training runs are described in `strategies/brainvss/e1/RUNS.md`.

Up: [Documentation home](../README.md). Next: [Results of the measurement runs](../results/README.md).
