[Home](../../docs/README.md) › [Formalizers](../../docs/formalizers/README.md) › combVSS

# combVSS: brainVSS + rVSS with the ensemble chooser

This page: what the combVSS strategy is, how to use it, what it costs and how it was measured. Kind: Reference.

combVSS is one of the four supported strategies (owner decision 2026-12-06): rVSS (fastest), brainVSS (explainable;
**the default, recommended strategy** since the owner's decision of 2026-12-07), combVSS (highest on NLU messages) and
spaCy (the reference). On the latest official run (v4, seed 53835861) combVSS had NLU 97.9% against brainVSS's 97.4%,
but normal text 87.1% against 87.9% and 41+ word pieces 36.4% against 63.6%; it stays supported and measured. It is a thin wrapper (`index.mjs`): it opens
[brainVSS](../brainvss/README.md) with the ensemble chooser on. No model files of its own.

| Step | What |
| --- | --- |
| brainVSS pool | the installed brainVSS model (`$SOP_NLU_LOCAL_DATA/brainvss/model/current`, `SOP_NLU_BRAINVSS_MODEL`) decodes greedy + beam 8; its first-reading selector scores the candidates |
| rVSS readings | an rVSS worker (installed model `$SOP_NLU_LOCAL_DATA/rvss/model/current`, `SOP_NLU_RVSS_MODEL`; Python `SOP_NLU_RVSS_PYTHON`) reads the same text with its beam of 4 |
| Chooser | `<brainVSS model>/first-reading-ens.json` (fitted on dev texts only, [ensemble chooser for c22](../../docs/results/2026-12-06-ensemble-c22/README.md); since 2026-12-07 c23's own chooser, [noise revisit](../../docs/results/2026-12-06-noise-revisit/README.md)) picks one reading among all candidates |
| Cuts | as brainVSS: pieces of 21+ words cut at quotes, brackets, colons and lines; short pieces at bracketed passages and bracketed lines |

## Use

```js
import {createReader} from 'soplang-nlu'
import {combvss} from 'soplang-nlu/strategies/combvss'

const reader = await createReader({strategy: combvss})
try {
  const {candidates, error} = await reader.propose('Show me my meetings for tomorrow.')
  for (const {sop} of candidates) console.log(sop)
} finally { await reader.close() }
```

| Option | Meaning |
| --- | --- |
| every brainVSS option | `modelPath`, `python`, `readings`, `delta`, `beam` (must stay above 1), `timeoutMs`: see [brainVSS](../brainvss/README.md#use-from-the-library) |
| `rvssModel` | rVSS model folder; default `SOP_NLU_RVSS_MODEL`, else the installed one |
| `rvssPython` | Python for rVSS; default `SOP_NLU_RVSS_PYTHON`, else brainVSS's Python |

`SOP_NLU_BRAINVSS_ENSEMBLE` does not apply: combVSS always chooses with both readers. Diagnostics carry
`projector: 'combvss'` and `ensembleChoice` (`changed`: the chooser picked another reading than brainVSS alone would).

## Accuracy and speed

Official v3 (frozen sample), one judge: NLU 97.0%, normal text 87.4% (brainVSS alone 96.1% / 84.8%, rVSS 94.9% / 82.4%,
spaCy 92.1% / 86.9%). Fresh-draw results: [official benchmark](../../docs/validation/official-benchmark.md). It runs two
CPU workers and is the slowest of the four (about 1 s median per text on one thread).

Test: `tests/combvss.test.mjs` (the switch logic with a fake worker, and a smoke read with the installed models).

**Its own model link (2026-12-07).** Each strategy installs the brainVSS model that is best for it. combVSS reads
`SOP_NLU_COMBVSS_MODEL`, else `SOP_NLU_BRAINVSS_MODEL` (evaluation runs), else `$SOP_NLU_LOCAL_DATA/brainvss/model/combvss-current`,
else brainVSS's `current`. Now `combvss-current` → `v20-ka-c23-slim` (official v3: NLU 97.2%, normal text 89.1%), while
brainVSS alone uses c24. c24 inside combVSS tied on normal text (112 fixed / 112 broken) and lost NLU (2 / 12):
`docs/results/2026-12-07-c24/README.md`.
