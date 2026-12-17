[Home](../README.md) › Models

# Installed models and lexicon

This page: which trained models and which lexicon the readers use, where they are installed, and how to install them on another machine. Kind: How-to guide.

## Reader release of 17 December 2026

The Git tag `readers-2026-12-17.1` pins both readers, their native ZIPs and SHA-256 checksums, the shared lexicon, the station model, the portable build scripts and the browser dependency lockfile. Check out the tag on a new machine. Use Node 22, Python with NumPy and PyTorch, and run these commands from that checkout.

```sh
npm run models:check
node --test tests/reader-exclusions.test.mjs
npm ci --prefix portableLib
npm run build --prefix portableLib
npm test --prefix portableLib
```

The release reproduces inference and the browser build. `models/exclusions/` also pins the 2,592 exact and 2,591 case and whitespace normalized SHA-256 keys of the fresh-f split. The training filters for rVSS d20 and brainVSS b2, b3r and e7 use these keys without consulting a historical run. To verify against the original sample, set `FRESH_F_SAMPLE` to its gzip path when running the test. Regenerate only for a new split using `node tools/freeze-exclusions.mjs <sample.json.gz>`.

The portable parity fixture is a fixed test copy of `semantic-goal/examples/0001.csv` from webmeet-dataset at `aa5035690b`, SHA-256 `55cec1f9e3d34d32761a24829485801e6d48360bc499b0097890020db8bc7a1a`. The full benchmarks still read the dataset repository.

Historical training still needs the corresponding data, earlier checkpoints, and training records such as brainVSS v24. They are outside this inference release. Scripts that evaluate original prompts or replay earlier judgments still need the retained records.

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
