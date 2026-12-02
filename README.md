# soplang-nlu

soplang-nlu reads one English message typed to an application and writes how the sentence is built, as a
**circuit** in the SOP Lang notation, in the `syntax` schema (`schemas/syntax/schema.sop`). It uses only the
words of the message. Several formalizers (the code says *strategies*, one folder each under `strategies/`) do
this from different sources of knowledge; their circuits are judged and become the labels of the WebMeet
dataset. Three formalizers are worked on now: spaCy, rVSS and brainVSS. The others are frozen, on hold or
retired: see the table below.

## Which formalizers are active (2026-12-01)

GOAL is the share of messages whose circuit a judge accepts. "Official" is the official benchmark
([docs/validation/official-benchmark.md](docs/validation/official-benchmark.md)), a fresh 10% sample of the NLU
part of the dataset (run of 2026-11-30, seed 1). "Old benchmark" is the 1,831 WebMeet messages used until
2026-11-27; the two are not comparable.

| Formalizer | State |
| --- | --- |
| spaCy (`strategies/spacy`, with the repair files of `strategies/spacy-direct`) | **Active.** A pretrained transformer parser plus the layer that writes its circuits. Official GOAL 86.8%. |
| rVSS (`strategies/rvss`) | **Active.** A trained vector-symbolic reader: one decision per step over a stack of open wires. Installed model `vsa2k2hmm-d20-e8` (retrained on the large set d20, installed 2026-12-01): official GOAL 88.7% (the earlier model a19b: 73.8%). spaCy and rVSS together (both readings when they differ) 94.9%. |
| brainVSS (`strategies/brainvss`) | **Active, the priority.** The reader of the owner's book made recursive, trained on the same labels. Behind the library API since 2026-12-01: `import {brainvss} from 'soplang-nlu/strategies/brainvss'`, then `createReader({strategy: brainvss})`; it gives 1-3 readings (`candidates`, best first). Needs Python with PyTorch (CPU only), median 0.33 s per message for 3 readings, 0.1 s for one (`readings: 1`; decode `--fast`). Installed model `.local-data/brainvss/model/current` (v8b-ka-c2, 24 MB): official GOAL 91.9% with 1-3 readings, all readings judged (2026-12-02; greedy 88.3%). Usage: [strategies/brainvss/README.md](strategies/brainvss/README.md#use-from-the-library). |
| hmm-rules (`strategies/hmm-rules`, called vss until 2026-11-27) | **The baseline of the official benchmark** (owner, 2026-11-30); its rules are not improved since 2026-11-28. It is not rVSS: it is an HMM (hidden Markov model, 25 stations) learned from raw text, plus hand-written general rules. Official GOAL 56.3% as it is (old benchmark 79.0%): it does not know 10.5% of the sample's words, since it learned only from the WebMeet text. Retrained on the text of all of `syntactic/` (no labels), it knows all but 1.1% and writes 599 instead of 524 circuits equal to the label (`eval-results/2026-11-30-hmm-rules-retrain/`; not installed). Still in use in two ways: its station HMM is an input of rVSS and brainVSS, and it is the only formalizer that needs only Node.js. |
| DistilBERT, Prolog, Z3 (`strategies/distilbert`, `prolog`, `z3`) | **On hold** since 2026-11-27. They run, write the `syntax` schema, and took part in the conversion rounds that made the first labels. Old benchmark 76.8%, 61.6%, 59.0%. Not improved and not in the official benchmark. |
| spacy-direct, spacy-beam, neural-dependencies, neuro-selector, selector-distilbert, neuro-prolog, neuro-z3, prolog-example-transfer | **Retired** ([docs/formalizers/retired.md](docs/formalizers/retired.md)): each is too close to one of the above. The code stays and runs by name. |

The numbers in [docs/STATUS.md](docs/STATUS.md) were built on 2026-11-27 on the old benchmark; the current work is
recorded in `improvements-ideas.md` and `eval-results/2026-11-30-official-1/`.

**Documentation: [docs/README.md](docs/README.md)**: what the project is, reading paths, and sections from the
concepts to the reference.

## Use

The package is not published (`"private": true` in `package.json`). Run code from a file inside this
checkout, where a module can import the package by its own name:

```js
import {createReader} from 'soplang-nlu'
import {hmmRules} from 'soplang-nlu/strategies/hmm-rules'

const reader = await createReader({strategy: hmmRules})
try {
  const {candidates, error} = await reader.propose('move it')
  if (error) console.error(error)
  for (const {sop} of candidates) console.log(sop)
} finally {
  await reader.close()
}
```

The reader checks the circuit with `validateSyntax` (`lib/syntax.mjs`) and returns it in `candidates` only
when it is valid; otherwise `error` says why. hmm-rules needs only Node.js. The other formalizers need more:
spaCy and DistilBERT need Python, Prolog needs SWI-Prolog, Z3 needs `npm ci --prefix strategies/z3`.
Details: [Run a formalizer](docs/guides/run-a-formalizer.md) and [Library API](docs/reference/library.md).

### Trained models (where a reader finds them)

The trained readers load their model from a folder outside git, under `.local-data/` of this checkout; another
checkout or a copy of the package must point to it with an environment variable. Models are not in git yet
(the best one will be committed when the work settles).

| Reader | Default model folder | Environment variable | What it is |
| --- | --- | --- | --- |
| brainVSS | `.local-data/brainvss/model/current` (link to `v8b-ka-c2-slim`, 24 MB) | `SOP_NLU_BRAINVSS_MODEL`; Python with PyTorch: `SOP_NLU_BRAINVSS_PYTHON` (on this machine `~/nlp-venv/bin/python`, found by default) | v8b-ka-c2: records v8, loss terms weighted by share, learned attention over the message's kinds (`--kind-attn 4`), 3 epochs; official GOAL 91.9% with 1-3 readings, all judged (the earlier v8a-ls-slim stays in the folder) |
| rVSS | `.local-data/rvss/model/current` (link to `vsa2k2hmm-d20-e8`) | `SOP_NLU_RVSS_MODEL`, `SOP_NLU_RVSS_PYTHON` | d20, 8 epochs on the large set: official GOAL 88.7% (one reading) |
| spaCy | `~/models/sop-nlu-trf` (the transformer parser) | `SOP_NLU_SYNTAX_PYTHON`, `SOP_NLU_SYNTAX_MODEL` | official GOAL 86.8% |
| hmm-rules | in git (`strategies/hmm-rules`) | none | official GOAL 56.3% |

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
