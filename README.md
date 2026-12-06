# soplang-nlu

soplang-nlu reads one English message typed to an application and writes how the sentence is built, as a
**circuit** in the SOP Lang notation, in the `syntax` schema (`schemas/syntax/schema.sop`). It uses only the
words of the message. Several formalizers (the code says *strategies*, one folder each under `strategies/`) do
this from different sources of knowledge; their circuits are judged and become the labels of the WebMeet
dataset. Four strategies are supported (owner decision 2026-12-06): rVSS, brainVSS, combVSS and spaCy as the reference.
The others are archived: see the table below.

## Supported strategies (2026-12-06)

Each is measured on its own and has its own use. Numbers: [official benchmark](docs/validation/official-benchmark.md),
one reading per text, one judge (DeepSeek Flash). v3 = the frozen sample (1,600 NLU messages, 4,991 normal-text real
pieces); v4 = a fresh 30% draw per run, all four on the same draw.

<!-- strategies-table -->
| Strategy | Use | v4 NLU / normal text (2026-12-06, seed 230325456) | v3 NLU / normal text |
| --- | --- | --- | --- |
| rVSS (`strategies/rvss`) | **Fastest** (median 103 ms per text on one CPU thread). A trained vector-symbolic reader (model `vsa2k2hmm-d22seg-e1`). | 95.4% / 82.9% | 94.9% / 82.4% |
| brainVSS (`strategies/brainvss`) | **Explainable** (725 ms). The reader of the owner's book made recursive (model `v20-ka-c22-slim`, first-reading selector, piece cuts). | 95.9% / 85.2% | 96.1% / 84.8% |
| combVSS (`strategies/combvss`) | **Most accurate** (792 ms). brainVSS + rVSS, one fitted chooser picks among both readers' candidates. | 96.7% / 88.4% | 97.0% / 87.4% |
| spaCy (`strategies/spacy`) | **Reference** (150 ms). A pretrained transformer parser plus this project's circuit writer. | 92.3% / 87.7% | 92.1% / 86.9% |
<!-- /strategies-table -->

Archived (too weak; the code stays and runs by name, not measured): DistilBERT, Prolog, Z3, spacy-direct, spacy-beam,
neural-dependencies, neuro-selector, selector-distilbert, neuro-prolog, neuro-z3, prolog-example-transfer
([docs/formalizers/retired.md](docs/formalizers/retired.md)). hmm-rules retired 2026-12-03; see git history.

The numbers in [docs/STATUS.md](docs/STATUS.md) were built on 2026-11-27 on the old benchmark; the current work is
recorded in `improvements-ideas.md` and `eval-results/2026-11-30-official-1/`.

**Documentation: [docs/README.md](docs/README.md)**: what the project is, reading paths, and sections from the
concepts to the reference.

## Use

The package is not published (`"private": true` in `package.json`). Run code from a file inside this
checkout, where a module can import the package by its own name:

```js
import {createReader} from 'soplang-nlu'
import {combvss} from 'soplang-nlu/strategies/combvss'   // or brainvss, rvss, spacy

const reader = await createReader({strategy: combvss})
try {
  const {candidates, error} = await reader.propose('move it')
  if (error) console.error(error)
  for (const {sop} of candidates) console.log(sop)
} finally {
  await reader.close()
}
```

The reader checks the circuit with `validateSyntax` (`lib/syntax.mjs`) and returns it in `candidates` only
when it is valid; otherwise `error` says why. spaCy, rVSS, brainVSS and combVSS need Python.
Details: [Run a formalizer](docs/guides/run-a-formalizer.md) and [Library API](docs/reference/library.md).

### Trained models (where a reader finds them)

The trained readers load their model from a folder outside git, under `.local-data/` of this checkout; another
checkout or a copy of the package must point to it with an environment variable. Models are not in git yet
(the best one will be committed when the work settles).

| Reader | Default model folder | Environment variable | What it is |
| --- | --- | --- | --- |
| brainVSS | `.local-data/brainvss/model/current` (link to `v20-ka-c22-slim`, 46 MB, with `first-reading.json` and `first-reading-ens.json`) | `SOP_NLU_BRAINVSS_MODEL`; Python with PyTorch: `SOP_NLU_BRAINVSS_PYTHON` (on this machine `~/nlp-venv/bin/python`, found by default) | c22: the syntacticSegmenter as word-role channel; selector and ensemble chooser fitted on dev texts |
| rVSS | `.local-data/rvss/model/current` (link to `vsa2k2hmm-d22seg-e1`) | `SOP_NLU_RVSS_MODEL`, `SOP_NLU_RVSS_PYTHON` (`~/nlp-venv/bin/python`) | d22seg: reads with the syntacticSegmenter's per-word hints |
| combVSS | the brainVSS and rVSS folders above (no files of its own) | the variables of both | |
| spaCy | `~/models/sop-nlu-trf` (the transformer parser) | `SOP_NLU_SYNTAX_PYTHON`, `SOP_NLU_SYNTAX_MODEL` | `en_core_web_trf` 3.8 |

brainVSS and rVSS also read the station model (`models/stations/`, in git), the shared HMM of 25 word classes
learned from raw text ([docs/project/station-model.md](docs/project/station-model.md)).

```js
import {createReader} from 'soplang-nlu'
import {brainvss} from 'soplang-nlu/strategies/brainvss'
const reader = await createReader({strategy: brainvss, readings: 1})   // readings: 3 gives 1-3 circuits, best first
const {candidates, error} = await reader.propose('show me my meetings for tomorrow')
await reader.close()
```

## Commands

- `npm test`: the library tests (`node --test tests/*.test.mjs`).
- The syntax benchmark and the conversion tools are in `tests/benchmark/syntax/`:
  [Run the benchmark](docs/guides/run-benchmark.md). (`npm run benchmark` runs the older
  `tests/benchmark/port-run.mjs`, not the syntax benchmark.)
- `node docs/status/build.mjs` rebuilds the status page; `node docs/tools/check-docs.mjs` checks the
  documentation.

## Licenses

The ported formalizer sources include their license files under `strategies/`. The WebMeet evaluation
comparator carries its license under `tests/benchmark/webmeet/`.
