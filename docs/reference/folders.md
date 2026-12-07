[Home](../README.md) › [Reference](README.md) › Folders and repositories

# Folders and repositories

This page: a map of this repository's folders, of the shared model and status files, and the sibling repositories. Kind: Reference.

Where data and run outputs are stored, file by file: [Where everything is stored](storage.md).

## This repository

| Folder | What it holds |
| --- | --- |
| `lib/` | the common reader, the generic schema checker `schema.mjs` and the checkers of the syntax and semantic-goal layers ([Library API](library.md)) |
| `bin/` | `soplang-nlu`, the command line: `check --schema` ([Namespaces and the schema of schemas](namespaces.md)) |
| `schemas/core/` | `schema.sop`: the schema of schemas ([Namespaces and the schema of schemas](namespaces.md)) |
| `schemas/syntax/` | `schema.sop`: the syntax schema, version 3 |
| `schemas/semantic-goal/` | `schema.sop`: the semantic-goal schema, 20 wire types |
| `schemas/nlu/` | the earlier nlu schema, with more than 50 keys |
| `strategies/` | one folder per formalizer ([below](#strategies)) |
| `tests/` | the tests; `npm test` runs `tests/*.test.mjs` |
| `docs/results/` | the light record of every run: its `README.md`, its `.md` reports and its small `results.json` (each under 200 KB), copied from the run folder by `tools/results-record.mjs`; the documentation links here |
| `run-scripts/` | the scripts of past runs that live workflows and the official benchmark still call (`run-scripts/<run>/`), kept in git; the rest of each run folder is outside the repository ([below](#outside-the-repository)) |
| `experiments/` | measured prototypes: `syntax-learned/` (two learned methods, not adopted) and older ones |
| `docs/` | this documentation ([below](#docs)); `docs/models/` says which models are installed and how to install them |
| (outside the repo) `../local-data/soplang-nlu/models-archived/`, `frozen-runs/` | models of archived strategies (DistilBERT, native-verifier, sequence-graph) and the frozen-ownership evaluation snapshots (git worktrees), moved out on 2026-12-07 |

In `lib/`:

- `index.mjs`: the exports of the package.
- `reader.mjs`: `createReader`, the common reader.
- `local-paths.mjs`: where the installed models, the installed lexicon and the run folders are (outside the repository; [below](#outside-the-repository)).
- `syntax.mjs`: the syntax contract: `wordsOf`, `parseCircuit`, `validateSyntax`, `writeCircuit`, `coreOf`.
- `measure-strategy.mjs`: `measureStrategy`, for speed.
- `check-analysis.mjs`, `compare-alternatives.mjs`: the old checker and comparison of the nlu-schema period.
- `directed-graph.mjs`: a comparison of circuits of the nlu schema, imported by older tools and experiments.
- `verb-frames.mjs`: reads the verb frames of `en.valency` in the installed lexicon (`$SOP_NLU_LOCAL_DATA/lexicon`, from webmeet-dataset/lexicon); the prolog and z3 strategies import it.

In `tests/`: `tests/benchmark/syntax/` holds the evaluation and labelling tools ([Benchmark tools](run-tools.md), [Conversion tools](conversion-tools.md)). The other files of `tests/benchmark/` are older evaluation tools; those that need the sop-knowledge-worlds checkout (`port-run.mjs`, `fresh-eval.mjs`, `grade.mjs`, `model-matrix.mjs`, `analysis-breadth.mjs` and their tests) are archived in `tests/archived/nlu-analysis/`.

In `experiments/`: `syntax-learned/` with its README, and the older prototypes `distilbert/`, `native-curation/`, `native-teacher/`, `proposal-selection/`, `sequence-graph/` and `spacy-adaptation/`.

## Outside the repository

Models, training data, caches and run outputs are not in git. Two folders beside the checkout hold them; the code reaches
them only through `lib/local-paths.mjs` (Python: `lib/local_paths.py`, shell: `tools/local-paths.sh`), and an
environment variable moves each one:

| Folder | What it holds |
| --- | --- |
| `SOP_NLU_LOCAL_DATA`, default `../local-data/soplang-nlu` | the installed models (`brainvss/model/current`, `brainvss/model/combvss-current`, `rvss/model/current`), the installed lexicon (`lexicon/`), training records, caches, logs and the source corpora (`sources/`, see its README). The scripts kept there are historical experiment files, not maintained; the live tools are in the repository |
| `SOP_NLU_RUNS`, default `../runs/soplang-nlu/eval-results` | one folder per measurement run or conversion round: its sample, packets, readings, verdicts and logs, so that each number can be checked again. Its light record is in `docs/results/` |

In docs and comments, `$SOP_NLU_LOCAL_DATA/...` and `$SOP_NLU_RUNS/...` name files in these folders. In a shell,
`. tools/local-paths.sh` sets both variables to their defaults when they are not set.

## Strategies

Active, worked on:

- `spacy/`: the spaCy dependency parse written as a circuit. It is spacy-beam under one name; its code stays in `spacy-beam/` (the beam), `spacy-direct/` (the repairs) and `neural-dependencies/` (the Python transport and the circuit writer).
- `rvss/` and `brainvss/`: the trained vector-symbolic readers. Both use `lib/stations.mjs` and the shared models in `models/stations/`.

Experimental: still measured and a voice in agreement, not improved for now (called parked for prolog and z3 until 2026-11-27):

- `distilbert/`: DistilBERT fine-tuned on syntax circuits; `retrain.mjs` trains it.
- `prolog/`: a hand-written grammar in SWI-Prolog.
- `z3/`: a hand-written grammar written as constraints and solved by the Z3 solver; it has its own `package.json` and `node_modules/`.

Retired: left out of rounds and benchmark, and still run by name with `run.mjs --only`:

- `spacy-beam/`: the parse with repairs and the parser's beam; now `spacy`.
- `spacy-direct/`: the parse with repairs, no beam; spacy uses its repair files.
- `neural-dependencies/`: the parse written as it stands; spacy uses its transport and writer.
- `neuro-selector/`: four parse-based strategies each write a circuit, and a fitted ranker returns the best one.
- `selector-distilbert/`: the circuit of neuro-selector, read against the circuit of distilbert.
- `neuro-prolog/`: a Prolog program that turns the spaCy parse into a circuit; the grammar of `prolog` takes no part.
- `neuro-z3/`: the Z3 model of `z3`, with the parser's word classes, nominals and attachments as weighted evidence.
- `prolog-example-transfer/`: the Prolog grammar plus patterns learned from labelled examples.


Each one: [Formalizers](../formalizers/README.md) and [Retired formalizers](../formalizers/retired.md).

## docs

- `README.md`: the home page of this documentation, and the section folders `concepts/`, `schema/`, `formalizers/`, `evaluation/`, `guides/`, `reference/`, `project/`.
- The three full reports in HTML: `vss-architecture.html`, `syntax-work-2026-11-27.html`, `syntax-evaluation-and-conversion.html` ([The full reports](../project/reports.md)). GitHub shows HTML from a private repository only as source: open them from a local checkout.
- `STATUS.md` and `status.html`: the status page, generated. `STATUS.md` holds the main figures and links one page per section under `status/`; `status.html` holds everything on one page with charts (open it from a local checkout).
- `status/`: the generator, its hand-written inputs and the generated section pages ([below](#the-status-files)).
- Pointer pages: short pages kept at the old paths, so that old links still lead somewhere. Each says where its content now lives and how to read its old text from git:
  - [syntax-schema.md](../syntax-schema.md), the former single-file specification of the schema;
  - [history/nlu-schema-period.md](../history/nlu-schema-period.md), the former notes of the nlu period;
  - `strategies/`, the former strategy pages: [spacy](../strategies/spacy.md), [distilbert](../strategies/distilbert.md), [prolog](../strategies/prolog.md), [z3](../strategies/z3.md), [spacy-direct](../strategies/spacy-direct.md), [spacy-beam](../strategies/spacy-beam.md), [neural-dependencies](../strategies/neural-dependencies.md), [neuro-selector](../strategies/neuro-selector.md), [selector-distilbert](../strategies/selector-distilbert.md), [prolog-example-transfer](../strategies/prolog-example-transfer.md).
- `tools/`: the check of this documentation, `check-docs.mjs` (links, anchors, tables, the page template, reachability). How to run it: [Refresh the status page and check the docs](../guides/refresh-status.md).

## The status files

| File | What it is |
| --- | --- |
| `build.mjs` | the generator: `node docs/status/build.mjs` writes `docs/status.html`, `docs/STATUS.md` and the section pages from the repositories as they are |
| `now.md` | written by hand, with no scores: the latest steps and what comes next; shown under "Working on now" |
| `history.json` | written by hand: one entry per judged measurement, `{time, strategy, goal, commit, note, sample, trial?}` |
| `last-build.json` | kept by `build.mjs`: the numbers of the last build that changed, for the "Since the build of" line |
| Section pages | generated: [benchmark.md](../status/benchmark.md), [progress.md](../status/progress.md), [speed.md](../status/speed.md), [dataset.md](../status/dataset.md), [agreement.md](../status/agreement.md), [journal.md](../status/journal.md) (the journal with its wide tables as lists), [commits.md](../status/commits.md) |

The generator changes nothing else. What STATUS.md records about itself:

- in its first line, the time it was generated, the soplang-nlu commit with the number of uncommitted paths (entries of `git status`; a new folder counts once), and the webmeet-dataset commit;
- in the "Since the build of …" line, what changed since the last build;
- in its footer, how long the build took and which hand-written files it read.

## Sibling repositories

They stand beside this one, in the same parent folder; the tools find `../webmeet-dataset` from the `soplang-nlu` folder, not from the working directory.

**soplang-nlu depends only on `webmeet-dataset`** (owner decision 2026-12-07). `tests/no-external-repos.test.mjs` fails
when live code (`lib/`, the strategies that are not archived, `tests/` outside `tests/archived/`, `tools/`, `bin/`,
`workflows/`) names a path into another sibling folder. Runtime tools are not code dependencies: the local language
model in `../local-llm/` is reached only through `tools/local-llm.sh`, and pworker through its URL (an environment
variable of `tests/benchmark/local-llm-endpoint.mjs`). Data once read from other repositories is copied into the
dataset or local data: the word tables are `webmeet-dataset/lexicon/`, installed by `npm run lexicon:sync` into
`$SOP_NLU_LOCAL_DATA/lexicon/` ([Models](../models/README.md)); the WildChat shards are in
`$SOP_NLU_LOCAL_DATA/sources/wildchat/`. Archived code may still name the old paths.

- `webmeet-dataset/`: the data: the messages, the syntax and semantic-goal layers, the verdict caches, `tools/layers.mjs`. The only dependency.
- `soplang-words-lib/`: SOP Lang's definition (`docs/language.md`) and the sopworld library that runs worlds; not read by soplang-nlu.
- `sop-knowledge-worlds/`: worlds of knowledge in SOP Lang; only archived code reads it (`tests/archived/nlu-analysis/`, the archived Z3 strategy).
- `vsa-semantic-space/`: the earlier vector-symbolic reader whose name VSS kept until it was renamed hmm-rules ([History in brief](../project/history.md)).

Next: [Project](../project/README.md) · Up: [Reference](README.md)
