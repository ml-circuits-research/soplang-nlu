# Scripts of past runs still in use

The measurement runs live outside the repository (`SOP_NLU_RUNS`, [Folders](../docs/reference/folders.md#outside-the-repository));
their light record is in [docs/results/](../docs/results/README.md). A few scripts written for a run are still called by
live workflows and by the official benchmark, so they are kept here, in git, under the run's name and at the same depth
as before (their relative imports of `lib/`, `strategies/` and `tests/` are unchanged). They read and write data
through `lib/local-paths.mjs` (`SOP_NLU_LOCAL_DATA`, `SOP_NLU_RUNS`).

| Script | Called by |
| --- | --- |
| `2026-12-05-one-judge/make-packets.mjs`, `judge-dir.sh` | `tests/benchmark/syntax/official/run-v4.mjs` (packets), `2026-12-06-noise-revisit/hybrid-judge.sh` |
| `2026-12-06-reranker/scope.mjs`, `decode.mjs`, `seg-pairs.mjs`, `join-verdicts.mjs`, `features.mjs`, `compare.mjs`, `segscore.py` | `workflows/scripts/brainvss-eval.sh` |
| `2026-12-06-reranker/fit.py` | `workflows/jobs/selector-fit.md`, `2026-12-06-ensemble-chooser/fit-ens.py` |
| `2026-12-06-noise-revisit/todo.mjs` | `workflows/scripts/brainvss-eval.sh` |
| `2026-12-06-noise-revisit/read-full.mjs` | `workflows/jobs/official-v3-read.md` |
| `2026-12-06-noise-revisit/hybrid-judge.sh` | `workflows/jobs/syntax-hybrid-judge.md` |
| `2026-12-06-noise-revisit/train-links.sh` | `workflows/jobs/segmenter-links-train.md` |
| `2026-12-06-ensemble-chooser/augment.mjs`, `features-ens.mjs`, `seg-pairs.mjs` | `workflows/scripts/brainvss-eval.sh` |
| `2026-12-06-ensemble-chooser/fit-ens.py` | `workflows/jobs/chooser-fit.md` |

The other scripts of those runs (and of every other run) stay in the run folders as the record of how the run was
made; they are not maintained.
