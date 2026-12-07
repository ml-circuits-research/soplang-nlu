# Tests of archived strategies

These tests belong to strategies that are archived (owner decision 2026-12-07): DistilBERT, Prolog, Z3, spacy-direct,
spacy-beam, neural-dependencies, neuro-selector, selector-distilbert, neuro-prolog, neuro-z3, prolog-example-transfer.
One folder per strategy; `native-world-overlay` is under `prolog/` (it only exercises the Prolog and Z3 strategies).

They do not run with `npm test` (`node --test tests/*.test.mjs` does not enter this folder). Running tests of
strategies nobody uses wastes time, and several of them already fail because the code moved on.

To reactivate a strategy: move its code back as active, move its test files from `tests/archived/<strategy>/` to
`tests/` (`git mv`), fix the relative imports (one `../` level less: `../../../lib` becomes `../lib`), and run them.
To run one folder without reactivating: `node --test tests/archived/<strategy>/*.test.mjs`.
