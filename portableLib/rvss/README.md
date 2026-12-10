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
