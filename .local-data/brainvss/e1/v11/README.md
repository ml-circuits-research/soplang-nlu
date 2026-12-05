# brainVSS E1 records v11

The v11 train archive contains **805,173 messages and 68,556,274 decision records**, 18,048 fewer records than v10. Its 5,796 internal-dev messages leave 799,377 messages for fitting.

| Split | v10 messages | v11 messages | v10 records | v11 records |
| --- | ---: | ---: | ---: | ---: |
| train | 805,173 | 805,173 | 68,574,322 | 68,556,274 |
| dev | 2,443 | 2,443 | 223,567 | 223,563 |
| fresh-f | 2,581 | 2,581 | 206,451 | 206,447 |

| Train archive | v10 | v11 |
| --- | ---: | ---: |
| tokens | 9,878,764 | 9,878,764 |
| wires | 11,167,685 | 11,159,827 |
| rows | 24,043,733 | 24,031,349 |
| terms | 18,708,006 | 18,703,786 |
| factors | 48,140,560 | 48,123,617 |
| dev split | 5,796 | 5,796 |
| evals | 155,086 | 155,073 |

## Inputs and label changes

The build uses code snapshot `f634bbd274f7774aef32d38696d297c056a7792e` and dataset commit `4d613c9f9928c88247dbdc8e28c5d0e201cba411`. The latter includes the 2026-12-03 name and greeting repairs at `a2abab650`. Removing `attachment=ambiguous` preserved every relation start. The dataset byte audit found changes in 134,816 training circuit cells and 3,338 held-out circuit cells, including 52 and 175 duplicate variants respectively. Each edited circuit passed `validateSyntax`, and the dataset layer check passed.

The exporter reads primary labels from `syntactic/`. It uses the v10 part order, 25% pick rule, late oracle, supplemental corpus order, reader tokenization and station model `webmeet-2026-11-27`. All 805,173 exported word sequences were covered by the six v10 station tables. The v11 station supplement is empty. The benchmark CSV texts, whole documents and their sentences, locked dev and fresh-f texts are excluded from training. The train archive also marks its internal dev messages with the v10 hash rule.

The locked evaluation inputs retain v10 message IDs, text and order. On dev, one gold reading took a convention repair and 378 other readings lost the flag. On fresh-f, one gold reading took a convention repair and 367 others lost the flag. One dev reading of “Is Three Dots and a Dash cheaper than Lost Lake?” already represented “Lost Lake” as dependent plus head. It retains its original coordinated subject. Each changed evaluation reading replayed to its intended circuit.

## Verification

The train archive contains **zero `attachment=ambiguous` targets**. The array check scanned all 1,467,333 relation FORM records and the ambiguity column of all 11,159,827 wires. The export also contains zero attachment atoms and zero normalized overlaps with the benchmark, locked dev or fresh-f.

Of 6,199 training primary cells with a convention repair, 6,040 occur in the export. Every one of those 6,040 move sequences replayed to its repaired primary circuit. The remaining 799,133 exported readings match v10 after removing the flag. The comparison checked the source order and metadata of all retained examples and found zero gained or lost rows.

All three archives passed ZIP CRC, array-length, decision-count and split-flag checks. There were zero missing stations and zero replay errors. Sample train rows were checked against the exported words, gaps and PLACE targets. Train preparation peaked at 25.3 GiB resident memory.

## Rebuild and verify

Run from the repository root with the v10 locked inputs, station tables, `distill23s.jsonl` and the original dev and fresh-f message lists present. The export recipe creates the sparse dataset checkout and archives the pinned code. Its stage logs are in `.local-data/rvss/at-d24/`. Record preparation uses one CPU worker for each evaluation split and two for train. The three builds run in sequence.

```bash
set -euo pipefail
export CUDA_VISIBLE_DEVICES=
R=.local-data/rvss/model
V=.local-data/brainvss/e1/v11
"$R/make-distill24s.sh"
"$V/make.sh"
export SNAP="$PWD/.local-data/brainvss/e1/snap-f634bbd"
export NODE_OPTIONS="--import=$PWD/.local-data/rvss/at-d24/frozen-imports.mjs"
node "$V/check-export.mjs" > "$V/check-export.json"
/home/salboaie/nlp-venv/bin/python "$V/check-records.py" > "$V/check-records.log"
```

Deleted 2026-12-05 to free disk: train.npz (rebuildable with this folder's build command; the dev set is kept).
