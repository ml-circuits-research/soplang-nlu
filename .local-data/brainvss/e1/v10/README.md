# brainVSS E1 records v10

The train archive holds **805,173 messages and 68,574,322 decision records**. Training uses 799,377 messages after setting aside its 5,796 internal-dev messages.

| Split | v9 messages | v10 messages | v9 records | v10 records |
| --- | ---: | ---: | ---: | ---: |
| train | 803,535 | 805,173 | 68,423,951 | 68,574,322 |
| dev | 2,443 | 2,443 | 223,547 | 223,567 |
| fresh-f | 2,581 | 2,581 | 206,451 | 206,451 |

| Train archive | v9 | v10 |
| --- | ---: | ---: |
| tokens | 9,857,697 | 9,878,764 |
| wires | 11,143,180 | 11,167,685 |
| rows | 23,990,452 | 24,043,733 |
| terms | 18,667,574 | 18,708,006 |
| factors | 48,035,419 | 48,140,560 |
| dev split | 5,776 | 5,796 |
| evals | 154,527 | 155,086 |

## Build inputs

The code snapshot is `1f0a0b3d3e79519b5983eab7f3f1b1571eef9a00`. The sparse dataset checkout is `d74e41e6b6e067a1c51916d797656e9768f2831c`. The exporter reads primary labels under `syntactic/`. It uses the v9 part order, 25% pick rule, oracle, locked evaluation message lists and benchmark exclusions. The supplemental folders are appended in v9 order followed by `general/gaps-2026-12-02`. The default station model is `webmeet-2026-11-27`. V10 reuses all five v9 station tables and supplies 1,638 additional word-sequence keys.

The data revision includes the convention repairs on 4,066 training texts and the gap import of 1,855 self-checked texts. The exporter derived and retained 1,638 gap rows. There were 217 unexported gap rows. The original-probe and construction-level counts and row attributions are in the dataset folder's README and sources.jsonl.

Comparing pinned primary cells to v9 found 4,065 changed rows. 2,692 retained examples changed moves. 0 rows gained a derivation and 0 lost one. Every inherited row outside the primary-label changes retained its full v9 export and relative order.

The independent locked evaluation archives preserve every v9 message and its order. Of their source gold circuits, 5 on dev and 0 on fresh-f had relabelled primary targets. The builder replayed the original moves against the old label before replacing them and verified each new derivation against the new label. V10 uses the same reader tokenization as v9.

## Rebuild and verify

Run from the repository root with the v9 exports and station files present.

```bash
R=.local-data/rvss/model
V=.local-data/brainvss/e1/v10
"$R/make-distill23s.sh"
"$V/make.sh"
node "$V/check-export.mjs" > "$V/check-export.json"
CUDA_VISIBLE_DEVICES= /home/salboaie/nlp-venv/bin/python "$V/check-records.py"
```

The CPU build uses the v9 prep flags, one worker per evaluation archive and two for train. The full train export has zero normalized intersections with the benchmark, locked dev or fresh-f (including whole benchmark documents and their sentences). Every exported word and gap matches the snapshot reader. All three NPZ files passed CRC, array-length, decision-count and split-flag checks. There were zero missing stations or replay errors. Sampled archive rows also matched the exported tokens, gaps and PLACE labels. The stage logs and count files are beside the archives and under `.local-data/rvss/at-d23/`.

## Official sample labels

The convention update affected 37 of the 1,600 sample messages. The additional corrected third variant affects one more. Comparing all current variant lists with the original run key gives 748 differences, including variants published since the run began. The primary label differs on 36 messages. The official runner preserves an existing `key/labels-before.jsonl`. Its scorer consults current variants only after checking the frozen labels, this run's verdicts and its registry. Both readers use this official scoring order and the original key.

The [dispute and reader-input review](review.md) records the decisions before training.

Deleted 2026-12-05 to free disk: train.npz (rebuildable with this folder's build command; the dev set is kept).
