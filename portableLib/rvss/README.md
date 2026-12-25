# Portable rVSS

The browser reader uses the installed rVSS VSA checkpoint, including the
segmenter's 15-channel output, station HMM posteriors, learned action and
candidate scores, and the constellation atlas. It reads the beam configuration
from the checkpoint directory.

The build exports the trusted PyTorch checkpoint to a ZIP with numerical
tensors, vocabulary and configuration. The browser reads the ZIP and runs the
pilot in JavaScript. The exporter supports VSA checkpoints using the installed
model's heads and beam search. Route and situation heads, constellation fitness
reranking and the log-regression baseline require the native reader.

```sh
~/nlp-venv/bin/python tools/portable-build/rvss.py \
  ../local-data/soplang-nlu/rvss/model/current portableLib/dist
SOP_NLU_RVSS_PYTHON=~/nlp-venv/bin/python \
  node --test portableLib/rvss/parity.test.mjs
```

Serve `rvss.zip` alongside the portable bundle, or pass its URL as `modelUrl`
to `rvss.open`. Reuse the returned session for multiple calls to `analyse` or
`propose`. Both return syntax SOP and readback diagnostics.

## Prototype scoring performance

Action and candidate prototype dot products use the portable matrix kernel's WebAssembly SIMD path when available. The scalar fallback supports hosts without SIMD. Each reader prepares a prototype block the first time it is scored.

The eight parity messages ran six times per variant after warmup on Node v22.23.2. Variants ran in rotating order with the same installed model. The benchmark passed `readings: 3` to all readers. The rVSS strategy returns its selected circuit, and the worker parity test separately compares all checkpoint beam hypotheses.

| Reader | Warm median per message |
| --- | ---: |
| Native reference | 49.2 ms |
| Previous portable scalar scoring | 144.2 ms |
| Portable SIMD scoring | 79.5 ms |

All 48 selected circuits per variant matched native. The worker parity test also matched every beam hypothesis, readback status and forced-move count. The maximum rounded beam score delta was 0.0001. These are warm timing measurements from a single machine. The benchmark excludes model loading and initial kernel preparation.

To reproduce, create a detached checkout of the previous portable implementation and use the same ZIP for both portable readers.

```sh
git worktree add --detach /tmp/rvss-scalar d1a1bba
node portableLib/rvss/benchmark.mjs /tmp/rvss-scalar portableLib/dist/rvss.zip 6
node --test portableLib/rvss/parity.test.mjs
```

The ZIP used here has SHA-256 `96372719faaa5947e0b7ceed1b586066ec0d742c577202f0ff4d08f66c46c978`. Set `SOP_NLU_LOCAL_DATA` when the checkpoint and installed lexicon are outside the checkout's normal workspace paths.

## Reusing scores across a beam

The portable pilot reuses ordered feature bundles, rounded bound vectors, and
the per-part action scores that beam hypotheses share. Each cache belongs to a
single input and keeps the vectors used last: a cache that took nothing more
once its 512 places were full made 5,734 of the 7,511 bundles of an 81-word
message again. The calculation keeps the original floating-point operation
order. The rVSS segmenter computes the two heads consumed by its pilot. The
dedicated brainVSS path still computes its full segment output.

A CPU profile of the previous SIMD revision put feature bundling first and
prototype dots second, followed by segment projection and attention. The
table reports six warm repetitions on nine independently written probes with
three inputs per length group. Node v22.23.2 and the native NumPy worker shared
one pinned NVIDIA GB10 CPU core. Each input ran through all three variants in
rotating order while other host jobs were active.

| Probe group | Native median | Previous SIMD median | Current median | Median paired current / native | Median paired current / previous |
| --- | ---: | ---: | ---: | ---: | ---: |
| Short | 32.8 ms | 49.9 ms | 41.8 ms | 1.27 | 0.81 |
| Medium | 59.7 ms | 107.8 ms | 81.8 ms | 1.30 | 0.77 |
| Long | 181.0 ms | 346.4 ms | 208.2 ms | 1.17 | 0.62 |
| All | 62.8 ms | 107.8 ms | 81.8 ms | 1.25 | 0.71 |

The 54 selected circuits matched across all variants. A separate exact comparison
against the previous portable revision matched all 17 probe and fixture replies,
including 68 beam hypotheses and their rounded scores. The native parity suite
matched beam hypotheses and retained a maximum rounded score delta of 0.0001.
Current portable wall time remains 25% above native in the pooled paired
measurement. The result reflects this checkpoint and probe set.

```sh
git worktree add --detach /tmp/rvss-previous f4ce9c1
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 taskset -c 19 \
  node portableLib/rvss/benchmark.mjs /tmp/rvss-previous portableLib/dist/rvss.zip 6 --lengths
```

## The recent-use cache and four rows at a time, 26 December 2026

The caches of a reading drop what was used longest ago. The matrix kernel, the
context windows and the attention of the segmenter do four rows side by side,
each row in the order of its own additions. A vector that is already made is
used at once, without a promise. No value changes:

| Checked | Result |
| --- | --- |
| Readings of 16,553 messages, before and after | the same, byte for byte |
| Built package against the one on the WebMeet page, with source order, 2,220 messages | the same, byte for byte |
| Native reference (`parity.test.mjs`), brainVSS and goals (`../parity.test.mjs`) | pass |
| Kernel against one row at a time (`same-values.test.mjs`) | bit for bit |

Time in headless Chromium, both packages in one page and turn about on every
message, median of three readings each:

| Messages | Before and after, each |
| --- | --- |
| 44 of the replay stories, about 12 words | 93 ms, 83 ms |
| 30 short requests | 169 ms, 148 ms |
| 8 of more than 45 words | 731 ms, 484 ms |
| 3 of about 80 words | 736 ms, 609 ms |

With the processor slowed six times, one reading each: 737 and 580 ms on 14
story messages, 5,516 and 3,542 ms on three of more than 45 words. The whole
wait on the page did not show the gain: two runs of the same page and model
differ by more than it.

Time in Node v22.23.2, best of two runs in turn, on one Cortex-X925 core of a
machine that was training at the same time. This overstates the gain in the
browser:

| Message | Before and after |
| --- | --- |
| About 80 words | 1,575 ms, 917 ms |
| Three sentences | 966 ms, 608 ms |
| 8 to 20 words | 184 ms, 132 ms |
