# brainVSS E1 records v9

The train archive contains 803,535 messages and 68,423,951 decision records. Its internal dev split contains 5,776 of those messages. The separate dev and fresh-f archives use the locked v8 message lists.

## Counts

| Split | v8 messages | v9 messages | v8 records | v9 records |
| --- | ---: | ---: | ---: | ---: |
| Train archive, including internal dev | 785,484 | 803,535 | 67,133,346 | 68,423,951 |
| Locked dev | 2,443 | 2,443 | 223,547 | 223,547 |
| Locked fresh-f | 2,581 | 2,581 | 206,451 | 206,451 |

| Train count | v8 | v9 |
| --- | ---: | ---: |
| Tokens, including end tokens | 9,665,898 | 9,857,697 |
| Wires | 10,930,241 | 11,143,180 |
| Rows | 23,540,817 | 23,990,452 |
| Terms | 18,320,688 | 18,667,574 |
| Factors | 47,162,540 | 48,035,419 |
| Internal dev messages | 5,612 | 5,776 |
| Internal dev move evaluations | 150,598 | 154,527 |

All three v9 archives kept every input row, with zero replay errors and zero messages missing stations. The per-split `*.count.json` files include decision-kind counts and the oracle/reader conflicts recorded by prep.

## Inputs and exclusions

The code snapshot is `snap-6caec66`, a Git archive of `6caec66f835d110e8403505daf290fbdcdc3958c`. The dataset is a local sparse checkout of `7bf6f7dd0d3f32023a0b79393fe4ac1a8af9d172` under `.local-data/rvss/at-d22/dataset`.

The d20 recipe exports derivable primary labels from `syntactic/`. It excludes locked E1 dev texts, fresh-f texts and benchmark texts after folding case and whitespace. Benchmark exclusions cover CSV messages, JSONL document texts and their individual sentences. The distill20s join retains all non-pick labels and the deterministic 25% sample of pick labels. Distill21s appended the derivable nvBench rows in source order, skipping exact texts already exported.

V9 ran the frozen d20 selector, moves oracle and rVSS exporter on the pinned labels. It joined d20 parts in the original order, applied the pick filter to part `e`, then appended nvBench, Banking77 and MASSIVE using the d21 rule. The current `readerInput(text)` produced the words and gaps on every exported row. The station inputs are the four v8 files plus `.local-data/rvss/model/stations-d22.jsonl`. The default `webmeet-2026-11-27` model supplied the 18,052 missing word-sequence keys, covering 173,759 words.

| Appended corpus | Source rows | Without an oracle derivation | Exact duplicates skipped | Rows exported |
| --- | ---: | ---: | ---: | ---: |
| nvbench-train | 2,991 | 162 | 0 | 2,829 |
| banking77-train | 9,574 | 235 | 0 | 9,339 |
| massive-train | 8,758 | 45 | 0 | 8,713 |

Of the v8 rows, 785,483 remain. The hesitation update changed the moves in 564 of them. One previous pick, `general/presto/0382.csv#89` (“Pay my umm Consumer's Energy bill with my debit card.”), has the oracle result `no derivation: re-entry: a held or unplaced wire` after relabelling. The exporter omitted it. The 18,052 additions and this one loss account for the net gain of 18,051 messages.

## Rebuild

Run these commands from the repository root with the v8 station files, locked eval JSONLs and fresh-f exclusion list present. The distill script creates the snapshot and a pinned dataset checkout when needed. It writes its intermediate partitions and logs under `.local-data/rvss/at-d22/`. Both build scripts run on CPU and execute their large steps sequentially.

```bash
R=.local-data/rvss/model
V=.local-data/brainvss/e1/v9
"$R/make-distill22s.sh"
"$V/make.sh"
node "$V/check-export.mjs" > "$V/check-export.json"
CUDA_VISIBLE_DEVICES= /home/salboaie/nlp-venv/bin/python "$V/check-records.py"
```

The export writes `distill22s.jsonl`, `stations-d22.jsonl` and refreshed copies of the locked eval inputs. The record build runs the snapshot's `prep.py` with `--live --rp --mwire --parity2 --valid-rules 1 --held-conjuncts`. It uses one worker for each eval and two for the train archive, with `--exclude .local-data/rvss/model/fresh-f-inputs.jsonl`. The outputs have prefixes `v9/train`, `v9/dev` and `v9/fresh-f`.

## Checks on the saved data

- The full export matched the snapshot reader's words and gaps on every row. Among retained v8 rows, 3,963 have different gaps. Every inherited row outside the changed primary labels preserved its moves. The normalized intersection of the full train export with the benchmark, locked dev and fresh-f texts was empty.
- None of the 1,134 changed primary-label texts in `syntactic/` appeared in either locked eval set. Refreshing eval inputs changed the internal dot in “What movie times are there for 5 p.m. ?” on dev. Fresh-f had zero changed gaps.
- The saved train archive contains Banking77 messages “Can I top up my account with a check?” and “Top up keeps failing”, with the general-corpus flag and Codex weight of 1. The saved PLACE records assign `discourse` to “um” in “Send a um email.” and to “uh” in “Get a uh costume.”.
- MASSIVE row `general/massive-train/0002.csv#63` (“c. n. n.”) has gaps `["","","","."]`, preserving the final period. Taskmaster row `general/taskmaster/0703.csv#23` (“i need to see movies earlier, at 7: 10”) has an empty gap between `7` and `10`. The literal reader probe “Meet at 10: 30 am” has five words and six empty gaps. The archive check compared the before/after gap arrays, tokens and PLACE labels with the export on all selected examples.
- All ZIP member CRCs passed in each NPZ. The array lengths, per-kind record totals and internal-dev flags agree with each split's count file.

## Resources

Selection took 2m 38s, re-derivation through the station and eval-input exports took 2m 14s, and E1 record preparation took 8m 50s, including 8m 25s for the train archive. That is approximately 13m 42s of build stages, or 19m 56s from the start of selection to the completed archives including the interval between stages. Peak RSS for train preparation was 26,486,552 KiB (25.26 GiB), measured by GNU time. The `*.time` files contain the per-stage measurements. No model training ran.

Deleted 2026-12-05 to free disk: train.npz (rebuildable with this folder's build command; the dev set is kept).
