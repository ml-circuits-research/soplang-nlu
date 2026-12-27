# soplang-nlu

[Known reader failures and reproductions](known-failures.md) · [Research history](docs/history/improvements-ideas.md)

soplang-nlu reads one English message typed to an application and writes how the sentence is built, as a
**circuit** in the SOP Lang notation, in the `syntax` schema (`schemas/syntax/schema.sop`). It uses only the
words of the message. Several formalizers (the code says *strategies*, one folder each under `strategies/`) do
this from different sources of knowledge; their circuits are judged and become the labels of the WebMeet
dataset. Four strategies are supported (owner decision 2026-12-06): rVSS, brainVSS, combVSS and spaCy as the reference.
**brainVSS is the default, recommended syntax strategy** (owner decision 2026-12-07). The others are archived: see the table below.

**[Syntax status and open ideas](docs/brainvss/status-and-ideas.md)**: where the readers stand, why brainVSS fails on
long pieces, and the open ideas with cost and expected gain.

**[Map of the dataset](../webmeet-dataset/README.md)**: what is where in `webmeet-dataset` (training and evaluation data, verdicts, legacy), and the one rule that keeps evaluation data out of training.

soplang-nlu **depends only on webmeet-dataset** (the data, beside this checkout); no other repository is read
(`tests/no-external-repos.test.mjs`, [Folders and repositories](docs/reference/folders.md#sibling-repositories)).

## Supported strategies (2026-12-07)

Each is measured on its own and has its own use. Numbers: the latest run of the
[official benchmark](docs/validation/official-benchmark.md) v4,
[2026-12-07, seed 53835861](docs/results/2026-12-07-official-4-s53835861/README.md): a fresh 10% draw (1,600 NLU
messages, 488 normal-text real pieces), all four on the same draw, one reading per text, one judge (local Qwen, then
DeepSeek Flash for Qwen's rejections). Speed: median ms per text on one CPU thread.

<!-- strategies-table -->
| Strategy | Use | NLU / normal text | 21-40 / 41+ words | ms |
| --- | --- | --- | --- | ---: |
| **brainVSS** (`strategies/brainvss`) | **Default, recommended** (owner decision 2026-12-07). The explainable reader of the owner's book made recursive (model `v24-ka-c24-slim`, 49 MB, with its first-reading selector and long-piece cuts). | 97.4% / **87.9%** | **78.6% / 63.6%** | 654 |
| combVSS (`strategies/combvss`) | brainVSS + rVSS: one fitted chooser picks among both readers' candidates (brainVSS model `v20-ka-c23-slim`). Highest NLU. | **97.9%** / 87.1% | 77.1% / 36.4% | 614 |
| rVSS (`strategies/rvss`) | **Fastest**. A trained vector-symbolic reader (model `vsa2k2hmm-d22seg-e1`, 28 MB). | 96.9% / 80.3% | 54.3% / 27.3% | 107 |
| spaCy (`strategies/spacy`) | **Reference**, and a reader to use wherever it makes sense on a server, also to label training data (owner, 2026-12-27). A pretrained transformer parser (478 MB, so not for the browser) plus this project's circuit writer. | 90.9% / 85.9% | 64.3% / 54.5% | 147 |
<!-- /strategies-table -->

Why brainVSS is the default: on the latest run it is first on normal text and on long pieces (41+ words: 7 of 11
against combVSS's 4 of 11) and needs one model; combVSS is 0.5 points higher on NLU (8 messages of 1,600) and stays
supported and measured. The draw is small (70 pieces of 21-40 words, 11 of 41+), so single-run differences of 1-2
points are noise; on the frozen v3 sample, c24 (brainVSS training run 24) alone scored NLU 96.5% / normal text 87.9%
([c24](docs/results/2026-12-07-c24/README.md)).

Archived (too weak; the code stays and runs by name, not measured): DistilBERT, Prolog, Z3, spacy-direct, spacy-beam,
neural-dependencies, neuro-selector, selector-distilbert, neuro-prolog, neuro-z3, prolog-example-transfer
([docs/formalizers/retired.md](docs/formalizers/retired.md)). hmm-rules retired 2026-12-03; see git history. Their tests are in `tests/archived/` and do not run with `npm test`.

The numbers in [docs/STATUS.md](docs/STATUS.md) were built on 2026-11-27 on the old benchmark; the current work is
recorded in `docs/history/improvements-ideas.md` and `docs/results/2026-11-30-official-1/`.

**Documentation: [docs/README.md](docs/README.md)**: what the project is, reading paths, and sections from the
concepts to the reference.

## Use

The package is not published (`"private": true` in `package.json`). Run code from a file inside this
checkout, where a module can import the package by its own name:

```js
import {createReader} from 'soplang-nlu'
import {brainvss} from 'soplang-nlu/strategies/brainvss'   // the default; or combvss, rvss, spacy

const reader = await createReader({strategy: brainvss})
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

A fresh checkout includes versioned native ZIPs in `models/release/`, outside the Pages tree. Run
`npm run models:check` with Python 3, NumPy and PyTorch to verify the hashes and both syntax readers.
Only the selected inference files are included. [Packaging and overrides](docs/models/README.md).

| Reader | Default model folder | Environment variable | What it is |
| --- | --- | --- | --- |
| brainVSS | `models/release/brainvss.zip` (`v24-ka-c24-slim`, 49 MB, with `first-reading.json` and `first-reading-ens.json`) | `SOP_NLU_BRAINVSS_MODEL`; Python with PyTorch: `SOP_NLU_BRAINVSS_PYTHON` (on this machine `~/nlp-venv/bin/python`, found by default) | c24: c23's recipe plus 28,627 targeted real-text rows; the syntacticSegmenter as word-role channel; selector fitted on dev texts |
| rVSS | `models/release/rvss.zip` (`vsa2k2hmm-d22seg-e1`) | `SOP_NLU_RVSS_MODEL`, `SOP_NLU_RVSS_PYTHON` (`~/nlp-venv/bin/python`) | d22seg: reads with the syntacticSegmenter's per-word hints |
| combVSS | `$SOP_NLU_LOCAL_DATA/brainvss/model/combvss-current` (link to `v20-ka-c23-slim`, 48 MB, with its chooser `first-reading-ens.json`) and the rVSS folder | `SOP_NLU_COMBVSS_MODEL`, else the variables of both | c23 inside combVSS: c24 there tied on normal text and lost NLU |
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
  [Run the benchmark](docs/guides/run-benchmark.md). The tools of the older `nlu` analysis period (`port-run.mjs`,
  `fresh-eval.mjs`, `grade.mjs`, ...) are archived in `tests/archived/nlu-analysis/`.
- `node docs/status/build.mjs` rebuilds the status page; `node docs/tools/check-docs.mjs` checks the
  documentation.

## Licenses

The ported formalizer sources include their license files under `strategies/`. The WebMeet evaluation
comparator carries its license under `tests/benchmark/webmeet/`.
