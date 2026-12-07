# Tests of archived strategies

These tests belong to strategies that are archived (owner decision 2026-12-07): DistilBERT, Prolog, Z3, spacy-direct,
spacy-beam, neural-dependencies, neuro-selector, selector-distilbert, neuro-prolog, neuro-z3, prolog-example-transfer.
One folder per strategy; `native-world-overlay` is under `prolog/` (it only exercises the Prolog and Z3 strategies).

They do not run with `npm test` (`node --test tests/*.test.mjs` does not enter this folder). Running tests of
strategies nobody uses wastes time, and several of them already fail because the code moved on.

To reactivate a strategy: move its code back as active, move its test files from `tests/archived/<strategy>/` to
`tests/` (`git mv`), fix the relative imports (one `../` level less: `../../../lib` becomes `../lib`), and run them.
To run one folder without reactivating: `node --test tests/archived/<strategy>/*.test.mjs`.

## nlu-analysis: the tools of the old `nlu` analysis period

`nlu-analysis/` (archived 2026-12-07) holds the tools and tests of the `nlu` schema period that need the
sop-knowledge-worlds checkout beside soplang-nlu (or `SOP_KNOWLEDGE_DIR`); soplang-nlu now depends only on
webmeet-dataset (`tests/no-external-repos.test.mjs`). They are kept for history and reproduction of the old runs.

| File | What it was |
| --- | --- |
| `port-run.mjs`, `port-child.mjs`, `port-worker.mjs`, `record.mjs` | The paired benchmark of the `nlu` period (was `npm run benchmark`) and its workers |
| `grade.mjs` | The WebMeet `w.request` comparator run after `port-run.mjs` |
| `fresh-eval.mjs`, `fresh-eval.md` | The fresh candidate-level workflow over `port-run.mjs` and `tests/benchmark/meaning-review/` |
| `model-matrix.mjs` | The model matrix of the neural-dependencies strategy |
| `analysis-breadth.mjs`, `analysis-breadth.md`, `analysis-breadth.test.mjs` | The breadth fixtures of the Z3 and Prolog strategies |
| `check-analysis.test.mjs` | Tests of the old checker `lib/check-analysis.mjs` |
| `reader-nlu.test.mjs` | The two reader tests of the `nlu` path (moved from `tests/reader.test.mjs`) |
| `convert-nlu-run.mjs` | The command that rewrote judged `nlu` circuits into `syntax` reference circuits (the rules stay live in `tests/benchmark/syntax/convert-nlu.mjs`) |

These files sit one folder deeper than `tests/benchmark/`: they reach the live helpers as `../../benchmark/...` and
the package as `../../../`. Run the tests with `node --test tests/archived/nlu-analysis/*.test.mjs` (20 pass, one
skipped without `SOP_KNOWLEDGE_DIR`).
