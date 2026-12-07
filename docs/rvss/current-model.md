[Home](../README.md) › [rVSS](README.md) › The current model

# rVSS: the current model and what is next

This page: the model a19b and what changed since 2026-12-01 (d20 installed, shared reader input and station model),
what changed on 2026-11-28 and 2026-11-29, the judged results, the honest held-out curve, the two-reading rule, and
the owner's direction for what comes next. Kind: Explanation.

Every run and setting is in [strategies/rvss/README.md](../../strategies/rvss/README.md); this page is the summary.

## The model now: a19b

This section describes a19b, the model until 2026-12-01. Since then the installed model is d20: see
[Changes since 2026-12-01](#changes-since-2026-12-01).

| Item | What |
| --- | --- |
| Name | `vsa2k2hmm-a19b`, the target of `.local-data/rvss/model/current`. |
| Pilot | The VSA pilot (D = 1024 phases), view 2, two levels of learned kinds (`--k2 64`), station-HMM posteriors (`--hmm`). |
| Reading | Beam of 4, on the CPU; 42.3 ms per message on fresh f (4 workers). |
| Chain | d9f, then dag12, g15, a17, a19b: about 8 epochs in all. |
| Last data | Set `d19s`: 245,713 messages, nothing held out; judged circuits weigh 3, else spaCy's circuit. |
| Last step | From a17, 2 epochs at a low learning rate, with the hard-half level-4 corrections in the targets. |

## Changes since 2026-12-01

rVSS's machinery did not change after 2026-12-01; its installed model, its station model and its reader input did.
Work since then went to [brainVSS](../brainvss/README.md).

| Change | What, and the effect |
| --- | --- |
| d20 installed (2026-12-01) | `.local-data/rvss/model/current` → `vsa2k2hmm-d20-e8`: a19b's recipe, 8 epochs on d20, the large set of every labelled row of `webmeet-dataset/syntax/train/` ([d20](../../eval-results/2026-11-30-rvss-d20/README.md)). Official v1 GOAL 88.7% against 73.8% for a19b. Back: `ln -sfn vsa2k2hmm-a19b current`. |
| Reader input (2026-12-02) | Words and gaps now come from `readerInput` of `lib/syntax.mjs`, shared with brainVSS and the training export: the dot of an abbreviation and the colon of a spaced clock time are no longer gaps. |
| Station model (2026-12-03) | Read from the shared, versioned component `models/stations/webmeet-2026-11-27` instead of the retired hmm-rules folder ([Station model](../project/station-model.md)). The same numbers. |
| Part-by-part reading (2026-12-03) | The library reads a turn sentence by sentence for every reader, rVSS included. |

| Measure (d20, one reading) | Result |
| --- | --- |
| Official v2, NLU / whole real turns | 86.50% / 29.81% ([v2](../../eval-results/2026-12-04-official-2/README.md)) |
| Official v3, NLU / real pieces | 86.8% / 60.1% (brainVSS c17ns 91.0% / 70.6%; [v3](../../eval-results/2026-12-04-official-3/README.md)) |
| Speed on the CPU, median per message | 56.1 ms, the fastest reader; 9.1 MB model plus 3.3 MB stations ([speed](../../eval-results/2026-12-03-speed-and-combination/README.md)) |

Not measured yet: streaming of long texts (`stream.py`) with d20.

## What changed on 2026-11-28

- **The general corpora** (CLINC150, SGD, SNIPS, generated) added to training: equality with spaCy outside webmeet
  from 40.2% to 57.8% (dev-G, g15).
- **HMM kinds** (`--hmm`): the station HMM's posterior per word enters the kinds; exact 56.2% to 57.8% on dev-B.
- **Roll-in and a beam of 4**: +0.3 and +0.8 points exact; every beam fit tried lowered equality.
- **The route book inside the pilot** (`--rb`) and the path drawing (a18p): no measurable gain.
- **Train on all data** (sprint 4, owner): dev-B and dev-G became seen data; measurement moved to fresh random
  samples.
- **Verified labels first** (`--spacy-first`): a label a judge accepted or wrote comes before spaCy's circuit;
  agreement labels after it.
- **Hard-half corrections** (a19, a19b): level-4 rows equal to their target from 16.9% to 26.0%; 17 fewer rejected on
  the general head-to-head.

The owner asked that rVSS follow the constellation-of-constellations design and that every learned weight have a
role in it: devices that only add memorising capacity (`--lex`, `--C 256`, `--P 16`) were dropped
([the owner's direction](../../strategies/rvss/README.md#the-owners-direction-2026-11-28-and-what-of-designmd-is-built)).

## Judged results

| Sample | GOAL (webmeet / general) |
| --- | --- |
| Fresh f, a19b | 91.5% (92.0% / 90.0%) |
| Fresh f, spaCy | 93.1% (92.2% / 95.3%) |
| Fresh e, rVSS a17 | webmeet 90.9% (spaCy 88.6%) |
| Fresh f, held-out | 87.0% (86.6% / 88.1%) |

On webmeet a19b and spaCy were level; on the general corpora rVSS is 5 points behind. **But a19b had trained on
every text of fresh e and fresh f**, so its numbers there are seen-data numbers. The last row is the honest one.

## The honest held-out curve

The a19b recipe repeated without the fresh-f texts, decoded after every epoch
([Held-out measurement](../validation/held-out.md)):

| Epoch | Exact (webmeet / general) |
| --- | --- |
| 2 | 63.9% / 70.4% |
| 4 | 67.4% / 71.4% |
| 8 | 67.4% / 72.3% |
| a19b, seen | 81.4% / 79.9% |

The curve is flat from epoch 4: about 9 points (webmeet) and 4 (general) of a19b's exact figures come from having
seen the texts, and more epochs of the same recipe do not change that. Judged, the held-out rVSS reaches GOAL 87.0%:
exact match undercounts it by about 20 points on webmeet (67.1% exact, 86.6% accepted). Its rejections are mostly a
wrong verb or auxiliary, a clause missing or merged, the clause form and coordination
([analysis.md](../../eval-results/2026-11-29-fresh-f-four-readers/analysis.md)).

## rVSS with spaCy: the two-reading rule

One reading when spaCy and rVSS write the same core, both otherwise. With the held-out rVSS, judged: an acceptable
circuit is among the readings for 96.3% of webmeet and 96.7% of general messages, at 1.39 and 1.29 readings; single
readings are acceptable 99.4% and 98.0% of the time. Details: [The two-reading rule](../validation/two-readings.md).

rVSS's circuit also serves as the second opinion of the calibrations: on the unverified webmeet messages rVSS was
right 87.4% against spaCy's 86.1% on the same judged rows
([Calibration](../validation/calibration.md)).

## What is next

Owner's decisions of 2026-11-29 (afternoon):

- **No neural model for now.** rVSS stays a VSA reader. A reader on a small pretrained encoder is a backup idea
  only, not to spend time on now.
- **More and more varied data.** The new general corpora (about 872,000 messages, see
  [The datasets](../evaluation/datasets.md)) are labelled by the readers and Codex so that rVSS can train on many
  cases; the general corpora are where rVSS is furthest behind spaCy.
- **Re-judge the old agreement labels.** Their conventions differ from today's judges (one group over a whole
  multi-sentence message in 37.3% of agreement labels, 6.3% of fresh-f judged labels), and rVSS learns them.
- **Long texts.** A streaming reader with safe cuts is being built around rVSS
  (`tests/benchmark/syntax/longtext/`; [Splitting long texts](../validation/official-benchmark.md#splitting-long-texts-in-v1)).
- **Measure on the official benchmark** (NLU, never trained on), by GOAL, with 1-3 readings.

Parts of the design still missing: re-placement, the bottom-up reader, judged weights with negatives from rejected
circuits ([parts table](../../strategies/rvss/README.md#the-owners-direction-2026-11-28-and-what-of-designmd-is-built)).

---

Next: [brainVSS](../brainvss/README.md) · Up: [rVSS](README.md)
