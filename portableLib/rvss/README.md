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
~/nlp-venv/bin/python portableLib/rvss/export.py \
  ../local-data/soplang-nlu/rvss/model/current portableLib/dist
SOP_NLU_RVSS_PYTHON=~/nlp-venv/bin/python \
  node --test portableLib/rvss/parity.test.mjs
```

Serve `rvss.zip` alongside the portable bundle, or pass its URL as `modelUrl`
to `rvss.open`. Reuse the returned session for multiple calls to `analyse` or
`propose`. Both return syntax SOP and readback diagnostics.
