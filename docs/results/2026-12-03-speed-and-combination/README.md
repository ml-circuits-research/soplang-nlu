# CPU reading speed and first-reading acceptance

**Use agreement first across all three readers.** Count one vote per reader for a distinct circuit. If no two readers agree, use the highest-scoring valid brainVSS beam circuit among its published readings, falling back to its first published reading. This policy won on the 800-message selection half. On the other 800 messages it accepted **749 (93.63%)** first, compared with **725 (90.63%)** for brainVSS alone. It gained 30 accepted first readings and lost six. Using the greedy-first fallback after agreement also accepted 749 on that half.

Across all 1,600 messages the selected policy accepted **1,486 (92.88%)** first, up 42 from brainVSS's **1,444 (90.25%)**. Keeping up to three readings raised GOAL to **1,566 (97.88%)**, up from **1,499 (93.69%)**. On 822 messages the three-reader combination offered only one distinct circuit. Two of those 822 were wrong.

## End-to-end speed

Each row covers **all 1,600 messages** in the locked official sample, in the same seeded order. One persistent inference worker processed one message at a time. Its Node.js caller and Python worker shared logical CPU 16 on the 20-core Arm host. GPU training, another Codex run and other CPU readers were active on the same host. The last column gives the host's one-minute load average immediately before loading and at the end of each run. Timing output (`$SOP_NLU_RUNS/2026-12-03-speed-and-combination/timings.jsonl`) includes the unrounded measurements, the full load averages and the number of circuits returned.

| Installed reader | Median ms/message | p90 ms/message | Load, seconds | Model on disk, MB | Load average, start → end |
| --- | ---: | ---: | ---: | ---: | ---: |
| spaCy transformer | 144.0 | 186.9 | 3.95 | 500.71 | 8.69 → 3.65 |
| rVSS d20 | 56.1 | 121.4 | 1.26 | 9.08 + 3.34 stations | 3.65 → 2.88 |
| brainVSS c7, greedy only | 160.6 | 366.3 | 1.19 | 24.02 + 3.34 stations | 2.88 → 4.59 |
| brainVSS c7, greedy + beam 8 (1–3) | 524.1 | 2009.9 | 1.70 | 24.02 + 3.34 stations | 4.59 → 11.04 |

- **Models.** spaCy used the official `en_core_web_trf-3.8.0` pipeline (spaCy 3.8.16, writer through rule 101), with the transformer interpreter and model paths used by `run-official.mjs`. The trained readers used PyTorch 2.14.0 on CPU. The installed links resolved to `vsa2k2hmm-d20-e8` and `v10-ka-c7-slim`. rVSS used its shipped `reading.json` (beam 4, fit 0, sync false). Both trained readers used `webmeet-2026-11-27`. Sizes sum regular file lengths in each installed model folder in decimal MB, including metadata. The shared station file is counted once when deploying both readers. Python and library binaries are excluded.
- **Timing.** Node 22.23.2 and Python 3.12.3. Load is one wall-clock observation per fresh process, from library/strategy import through worker readiness, with the host filesystem cache as found. After 12 untimed warm-up messages, each timer covered `createReader().propose(text)`, including tokenization, station posteriors where used, IPC, decoding, circuit writing and validation. No batching. All calls, including empty results, count. Median averages the two central observations and p90 is nearest-rank. Messages are sorted by SHA-256 of `speed-20261203`, a NUL byte and the message ID.
- **Inputs.** The original text is read verbatim from [the locked sample](../2026-11-30-official-1/sample.lock.json). All 1,600 texts were distinct and single-line. The library input function matched every word and gap sequence in the c7 decode archive (`v10-ka-c7-inputs.jsonl`). CPU affinity, an empty `CUDA_VISIBLE_DEVICES`, and one-thread torch/OpenMP/BLAS settings were used for every mode. The timings describe the installed library. The acceptance measurements below use the archived circuits, including the original `spacy` row.

## First-reading policies

Each cell is **selection / held-out / all** accepted first readings, with denominators **800 / 800 / 1,600**. The split sorts unique message IDs by SHA-256 of `first-20261203`, a NUL byte and the ID. The first 800 select the highest count for each reader combination. Policy declaration order breaks selection ties. Every policy sees the same published candidates for its combination. This split tests the ordering rule within the official sample. The readers’ development history still applies to their absolute acceptance rates.

| First-reading policy | brainVSS + rVSS | brainVSS + spaCy | All three |
| --- | ---: | ---: | ---: |
| brainVSS greedy first | 719 / 725 / 1444 | 719 / 725 / 1444 | 719 / 725 / 1444 |
| rVSS first | 715 / 709 / 1424 | — | 715 / 709 / 1424 |
| spaCy first | — | 697 / 692 / 1389 | 697 / 692 / 1389 |
| Agreement, then greedy | 721 / 738 / 1459 | 724 / 736 / 1460 | 733 / 749 / 1482 |
| Best brainVSS beam, then greedy | 722 / 728 / 1450 | 722 / 728 / 1450 | 722 / 728 / 1450 |
| Confident beam, then agreement, then greedy | 721 / 737 / 1458 | 724 / 736 / 1460 | 729 / 743 / 1472 |
| **Agreement, then best beam, then greedy** | 725 / 737 / 1462 | 727 / 736 / 1463 | 737 / 749 / 1486 |
| Agreement, then confident beam, then peer | 724 / 727 / 1451 | 726 / 721 / 1447 | 733 / 738 / 1471 |

On the held-out 800, the selected policy gained 12 accepted first readings by adding rVSS alone, 11 by adding spaCy alone and 24 by adding both. For brainVSS + rVSS, the simpler agreement-then-greedy rule accepted one more on the held-out half (738 vs. 737).

- **Agreement** compares the official normal-form cores. Any of brainVSS's published candidates can match another reader. Choose the core with most distinct readers, with at least two votes. Ties keep the first core encountered in rank order (rank 1 from brainVSS, rVSS, spaCy, then rank 2, then rank 3, omitting absent readers). The test can therefore promote a lower-ranked brainVSS reading, or a reading that only rVSS and spaCy share.
- **Greedy first** means the first published brainVSS reading. The archived raw greedy pass had no circuit for ten messages. The beam supplied the first published circuit for nine of those, two accepted. Raw greedy alone accepted 1,442. When the preferred reader has no published reading, use the first available fallback (brainVSS, then rVSS, then spaCy among the participating readers).
- **Beam confidence** uses the difference between the top two log probabilities of distinct valid beam cores. A margin of at least one nat, or a sole valid beam core, qualifies as confident. One nat is also the official beam inclusion window. A missing beam falls through. A peer is rVSS, then spaCy when both participate. rVSS exposes no per-circuit confidence score. The brainVSS worker computes beam log probabilities, but the public candidates expose only circuits and their validation. The beam fallback would need the worker to pass its best valid core to the combination. Agreement then greedy works directly with today’s public candidates and tied the winning rule on the held-out half.
- **Verdicts** come from the [official run](../2026-11-30-official-1/), including its pre-run label variants, checked judging packets and the [earlier verdicts it reused](../2026-11-29-nlu-benchmark/). Acceptance is L9/L10/L8, rejection L1–L6. A missing or waiting first reading earns zero accepted. Exactly one rVSS reading was still waiting. No winning policy selected it first. Replaying the official report's full memory lookup gave the same levels for every candidate as these saved inputs, without obtaining any new judgments. With the saved verdicts through packet 73, standalone rVSS has 1,421 accepted, versus 1,419 in the older aggregate row. The original spaCy row has 1,389.

## How many readings the selected policy returns

Promote the selected first circuit, then fill any remaining places in round-robin order as above, skipping duplicate cores. The official benchmark caps combinations at three distinct readings. The last two columns also measure the complete union before that cap. The wrong-single denominator is the number of messages with exactly one distinct output from the combination.

| Readers | Sample | First accepted | GOAL, up to 3 | Readings/message, up to 3 | Wrong / single | GOAL, full union | Full union readings/message |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| brainVSS | Held-out | 725 | 758 (94.75%) | 1.370 | 20 / 578 (3.46%) | 758 (94.75%) | 1.370 |
| brainVSS | All | 1444 | 1499 (93.69%) | 1.371 | 47 / 1157 (4.06%) | 1499 (93.69%) | 1.371 |
| brainVSS + rVSS | Held-out | 737 | 778 (97.25%) | 1.549 | 7 / 483 (1.45%) | 778 (97.25%) | 1.597 |
| brainVSS + rVSS | All | 1462 | 1547 (96.69%) | 1.559 | 17 / 956 (1.78%) | 1548 (96.75%) | 1.611 |
| brainVSS + spaCy | Held-out | 736 | 782 (97.75%) | 1.611 | 2 / 447 (0.45%) | 784 (98.00%) | 1.666 |
| brainVSS + spaCy | All | 1463 | 1554 (97.12%) | 1.607 | 7 / 898 (0.78%) | 1557 (97.31%) | 1.666 |
| All three | Held-out | 749 | 788 (98.50%) | 1.715 | 1 / 412 (0.24%) | 790 (98.75%) | 1.851 |
| All three | All | 1486 | 1566 (97.88%) | 1.720 | 2 / 822 (0.24%) | 1572 (98.25%) | 1.859 |

The three-reader result supplied at least one candidate for every message. On the held-out half, adding rVSS and spaCy reduced wrong single readings from 20/578 for brainVSS alone to 1/412. Six of the 1,600 messages have an acceptable candidate only beyond the three-reading limit under this ordering.

## Reproduce

From the repository root on this host, with the installed model links above:

```sh
D=$SOP_NLU_RUNS/2026-12-03-speed-and-combination
for mode in spacy rvss greedy beam; do
  taskset -c 16 node "$D/speed.mjs" "$mode" 1600
done
node "$D/combination.mjs"
```

`$SOP_NLU_RUNS/2026-12-03-speed-and-combination/speed.mjs` sets CPU-only thread limits before importing the strategy. `$SOP_NLU_RUNS/2026-12-03-speed-and-combination/combination.mjs` prints counts for every policy and split. Its compact beam scores (`$SOP_NLU_RUNS/2026-12-03-speed-and-combination/beam-scores.jsonl`) record the top beam's zero-based published index (−1 if unavailable), the best-to-runner-up margin in nats (null for fewer than two valid cores), and whether raw greedy produced a valid circuit. They let a fresh checkout reproduce the ordering without model weights. To verify the input words and gaps and rebuild the scores from the original local greedy and beam decodes:

```sh
node "$D/combination.mjs" --extract > /tmp/c7-beam-scores.jsonl
cmp /tmp/c7-beam-scores.jsonl "$D/beam-scores.jsonl"
```

The evidence snapshot is commit `961b4fa`. To replay after additional judging, extract the two saved run folders from that revision and point the script at them:

```sh
snapshot=$(mktemp -d)
git archive 961b4fa $SOP_NLU_RUNS/2026-11-30-official-1 \
  $SOP_NLU_RUNS/2026-11-29-nlu-benchmark | tar -x -C "$snapshot"
RESULTS_DIR="$snapshot/eval-results" node "$D/combination.mjs"
```
