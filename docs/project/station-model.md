[Home](../README.md) › [Project](README.md) › The station model

# The station model

This page: what the station model is, who uses it, the two models there are, the commands, and what is still to do. Kind: Explanation and How-to.

## What it is

The station model sorts words into 25 classes, called stations (determiner, noun, the two verb positions, preposition, conjunction, and so on). It is a [hidden Markov model](https://en.wikipedia.org/wiki/Hidden_Markov_model) (HMM): each word is emitted by a hidden station, and each station is followed by the next with a learned probability. It is learned from raw text with no labels, by Baum–Welch (an expectation–maximization method). Only the legend, `strategies/hmm-rules/legend.sop`, is written by hand, and it names only function words ([The stations](../hmm-rules/stations.md), [Training: the station HMM](../hmm-rules/training-hmm.md)).

For a message, the model gives every word a probability for each station (the posterior, computed by forward–backward over each sentence). A word the model never saw in training is read only through a class for unseen words, so its posterior is a guess from its neighbours and its shape.

## Who uses it

| Reader | How |
| --- | --- |
| hmm-rules | Its own reader is built on the same kind of model, with hand-written rules on top. |
| rVSS | Each word's posterior enters the word's kind (`--hmm`, 7 learned weights). |
| brainVSS | The posterior is one input per word of the E1 records. |

The shared door is `lib/stations.mjs`. A model is a folder of `models/stations/` with `model.json` and `manifest.json` (what it was learned from, its sha256, how it was made). A model is chosen by name; an unknown name is an error, never a silent default.

## The two models

| Name | What it is |
| --- | --- |
| `webmeet-2026-11-27` | The default. Learned from the WebMeet messages only; every installed reader was trained with it. |
| `general-2026-11-30` | Learned from all of `webmeet-dataset/syntactic/`: the WebMeet tabs and the 18 general corpora. No reader is trained with it yet. |

| Measure | webmeet-2026-11-27 |
| --- | --- |
| Training text | 183,497 messages, 2.6 M tokens |
| Vocabulary | 9,073 symbols, 3.3 MB |

| Measure | general-2026-11-30 |
| --- | --- |
| Training text | 1,125,892 messages, 13.4 M tokens |
| Vocabulary | 32,011 symbols, 9.95 MB |
| Training | 18 min, 6.0 GB, one CPU process |
| nlu overlap | 0 messages of `nlu/`; 2 short document paragraphs ("Yes I do.") |

The same options for both: 25 rounds, words seen at least 3 times. `nlu/`, the official benchmark's pool, was never read; the check is by exact text ([overlap.json](../../eval-results/2026-11-30-station-model-general/overlap.json)).

Words each model does not know (punctuation, numbers, dates and codes not counted):

| Set | Unknown words, old → general |
| --- | --- |
| Official sample | 10.5% → 1.1% (1,600 messages) |
| rVSS texts | 2.8% → 0.5% (251,532 texts) |
| Fresh f | 2.7% → 0.2% (2,592 messages) |

Words whose most probable station changes between the two models: 20.5% of the official sample, 13.8% of the rVSS training texts, 13.4% of fresh f. The largest change is between the two verb stations (`predicate` → `following`): the general model draws that line elsewhere. So a reader trained on the old stations reads the new ones as different inputs; it must be retrained, not just given the new file. Per set: the `compare-*.json` files in [the results folder](../../eval-results/2026-11-30-station-model-general/compare-official-1.json).

## Commands

Train a model (CPU, about 18 minutes and 6 GB for the general text). The text folder holds one CSV per source, first column `text`:

```sh
node eval-results/2026-11-30-hmm-rules-retrain/make-corpus.mjs \
  .local-data/stations/corpus-general-2026-11-30
node --max-old-space-size=8000 strategies/hmm-rules/train.mjs \
  --dataset .local-data/stations/corpus-general-2026-11-30 \
  --out .local-data/stations/general-2026-11-30/model.json
```

Then copy `model.json` into `models/stations/<name>/`, write its `manifest.json`, add a fixture in `tests/fixtures/stations/` and run `node --test tests/stations.test.mjs`. A changed model takes a new name.

Write the stations of every distinct text of some inputs (lines with `text`):

```sh
node --max-old-space-size=8000 lib/stations.mjs \
  --model general-2026-11-30 <out.jsonl> <in.jsonl>...
```

Choose a model in code with `openStations(name)`, or for the default exports with the environment variable `SOP_STATIONS=<name>`. `tokenKinds(text)` tells which words a model does not know.

## The station files written with the general model

Beside each old file, never over it:

| Set | New file, from |
| --- | --- |
| rVSS texts | `.local-data/rvss/model/stations.general.jsonl`, from the 251,532 texts of `stations.jsonl` |
| Fresh f | `.local-data/rvss/model/stations-fresh-f.general.jsonl`, from `fresh-f-inputs.jsonl` |
| Official sample | `stations-fresh.general.jsonl` in `.local-data/official/2026-11-30-official-1/`, from its `inputs.jsonl` |

`stations.jsonl` was built in several appends, and not every input file is kept. Its texts were recovered line by line ([recover-inputs.mjs](../../eval-results/2026-11-30-station-model-general/recover-inputs.mjs)): a candidate text counts only when the old model gives it exactly the line's posteriors. With the recovered texts the old model writes the old file again byte for byte, so the key sets of old and new are equal.

## Retraining the readers

brainVSS: the E1 records `v6g` are `v6` with the new station files (`.local-data/brainvss/e1/v6g/`, `commands.log` and `manifest.json` there).

rVSS: the recipe is [rvss-retrain-g.sh](../../eval-results/2026-11-30-station-model-general/rvss-retrain-g.sh), not run yet. It has two chains into new folders with the suffix `-g`:

| Chain | What |
| --- | --- |
| A | The installed a19b: d9f, ft12, roll-in, dag12, g15, a17, a19b. About 85 min of GPU. |
| B | The held-out rVSS (`b3/runs/heldout-e8`): 8 epochs on d19nf. About 80 min of GPU. |

The prepared sets hold no station posteriors (`train.py` reads them from `--hmm`), so they are reused. Only the roll-in set must be made again. Chain A also needs two sets deleted on 2026-11-28 (`d9f2`, `d12`) prepared again with today's code; compare their counts with the old logs first.

A reader must read with the stations it was trained with. `decode.py` and `rollin.py` take them from `SOP_RVSS_STATIONS` (default: the old file); the rVSS strategy module computes them through `lib/stations.mjs` (`SOP_STATIONS`). A mismatch gives no error.

## Still to do

- Move the HMM's code (tokeniser, legend, model reader) out of `strategies/hmm-rules/src`; today `lib/stations.mjs` imports it, and only it does.
- Change the default model only together with retrained readers. Until then `webmeet-2026-11-27` stays the default.
- Measure the retrained readers on the official benchmark, beside the old ones.

---

Next: [Decisions D1–D15](decisions.md) · Up: [Project](README.md)
