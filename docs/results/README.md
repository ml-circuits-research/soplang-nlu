[Home](../README.md) › Results

# Results of the measurement runs

This page: the light record of every measurement run and conversion round, and where the rest of each run is. Kind: Reference.

Each run has a folder here with its `README.md` (what was measured, how, the numbers), its other reports (`.md`) and
its small `results.json`, each under 200 KB. Everything else of the run (the sample, the judging packets, the readings,
the verdicts, the logs) is in the run's folder outside the repository, in `SOP_NLU_RUNS` (default
`../runs/soplang-nlu/eval-results`, [Folders](../reference/folders.md#outside-the-repository)); the pages name those
files as `$SOP_NLU_RUNS/<run>/<file>`.

A new run writes into `SOP_NLU_RUNS`; then `node tools/results-record.mjs <run>` copies its light record here (and
rewrites its links for this place). The scripts of past runs that live workflows still call are in
[`run-scripts/`](../../run-scripts/README.md).

| Run | Record |
| --- | --- |
| 2026-11-26-constituent-development-audit | [README](2026-11-26-constituent-development-audit/README.md) |
| 2026-11-26-curated-graph-training | [README](2026-11-26-curated-graph-training/README.md) |
| 2026-11-26-deepseek-flash-conversion-pilot | [README](2026-11-26-deepseek-flash-conversion-pilot/README.md) |
| 2026-11-26-distilbert-expanded-study-100 | [README](2026-11-26-distilbert-expanded-study-100/README.md) |
| 2026-11-26-distilbert-hard-supervision | [README](2026-11-26-distilbert-hard-supervision/README.md) |
| 2026-11-26-distilbert-native-study-100 | [README](2026-11-26-distilbert-native-study-100/README.md) |
| 2026-11-26-distilbert-native-training | [README](2026-11-26-distilbert-native-training/README.md) |
| 2026-11-26-distilbert-ownership-study-100 | [README](2026-11-26-distilbert-ownership-study-100/README.md) |
| 2026-11-26-fresh-locked-one-percent | [README](2026-11-26-fresh-locked-one-percent/README.md) |
| 2026-11-26-native-draft-edit-audit | [README](2026-11-26-native-draft-edit-audit/README.md) |
| 2026-11-26-native-draft-repair-development | [README](2026-11-26-native-draft-repair-development/README.md) |
| 2026-11-26-native-graph-verifier | [README](2026-11-26-native-graph-verifier/README.md) |
| 2026-11-26-native-nlu-first-pass | [README](2026-11-26-native-nlu-first-pass/README.md) |
| 2026-11-26-native-nlu-paired | [README](2026-11-26-native-nlu-paired/README.md) |
| 2026-11-26-native-sequence-graph | [README](2026-11-26-native-sequence-graph/README.md) |
| 2026-11-26-native-sop-teacher-pilot | [README](2026-11-26-native-sop-teacher-pilot/README.md) |
| 2026-11-26-neural-dependency-dev100 | [README](2026-11-26-neural-dependency-dev100/README.md) |
| 2026-11-26-neural-native-dev100 | [README](2026-11-26-neural-native-dev100/README.md) |
| 2026-11-26-neuro-prolog-historical-diagnostic-250 | [README](2026-11-26-neuro-prolog-historical-diagnostic-250/README.md) |
| 2026-11-26-neuro-prolog-roles-dev100 | [README](2026-11-26-neuro-prolog-roles-dev100/README.md) |
| 2026-11-26-neuro-selector-proposal-pools | [README](2026-11-26-neuro-selector-proposal-pools/README.md) |
| 2026-11-26-neuro-selector-ranker | [README](2026-11-26-neuro-selector-ranker/README.md) |
| 2026-11-26-paired-symbolic-transfer | [README](2026-11-26-paired-symbolic-transfer/README.md) |
| 2026-11-26-property-result-projector-pilot | [README](2026-11-26-property-result-projector-pilot/README.md) |
| 2026-11-26-prospective-ownership-one-percent | [README](2026-11-26-prospective-ownership-one-percent/README.md) |
| 2026-11-26-selector-distilbert-pair | [README](2026-11-26-selector-distilbert-pair/README.md) |
| 2026-11-26-selector-provider-ablation | [README](2026-11-26-selector-provider-ablation/README.md) |
| 2026-11-26-selector-train-miss-audit | [README](2026-11-26-selector-train-miss-audit/README.md) |
| 2026-11-26-sol-native-curation-pilot | [README](2026-11-26-sol-native-curation-pilot/README.md) |
| 2026-11-26-sol-terra-native-curation-pair | [README](2026-11-26-sol-terra-native-curation-pair/README.md) |
| 2026-11-26-spacy-beam-refresh-diagnostic-250 | [README](2026-11-26-spacy-beam-refresh-diagnostic-250/README.md) |
| 2026-11-26-spacy-compact-adaptation-pilot | [README](2026-11-26-spacy-compact-adaptation-pilot/README.md) |
| 2026-11-26-spacy-dependency-beam-pilot | [README](2026-11-26-spacy-dependency-beam-pilot/README.md) |
| 2026-11-26-spacy-direct-dev100 | [README](2026-11-26-spacy-direct-dev100/README.md) |
| 2026-11-26-spacy-direct-historical-one-percent | [README](2026-11-26-spacy-direct-historical-one-percent/README.md) |
| 2026-11-26-spacy-direct-historical-refresh-one-percent | [README](2026-11-26-spacy-direct-historical-refresh-one-percent/README.md) |
| 2026-11-26-spacy-direct-nominal-dev100 | [README](2026-11-26-spacy-direct-nominal-dev100/README.md) |
| 2026-11-26-spacy-direct-refinement-dev100 | [README](2026-11-26-spacy-direct-refinement-dev100/README.md) |
| 2026-11-26-spacy-direct-sequence-dev100 | [README](2026-11-26-spacy-direct-sequence-dev100/README.md) |
| 2026-11-26-spacy-transformer-head-adaptation-pilot | [README](2026-11-26-spacy-transformer-head-adaptation-pilot/README.md) |
| 2026-11-26-symbolic-hybrid-diagnostic-250 | [README](2026-11-26-symbolic-hybrid-diagnostic-250/README.md) |
| 2026-11-26-symbolic-z3-adjuncts-genitives | [README](2026-11-26-symbolic-z3-adjuncts-genitives/README.md) |
| 2026-11-26-terra-rescue-first-sol-batch | [README](2026-11-26-terra-rescue-first-sol-batch/README.md) |
| 2026-11-26-terra-sol-rework-001 | [README](2026-11-26-terra-sol-rework-001/README.md) |
| 2026-11-26-terra-sol-rework-002 | [README](2026-11-26-terra-sol-rework-002/README.md) |
| 2026-11-26-training-graph-projection-diagnostic | [README](2026-11-26-training-graph-projection-diagnostic/README.md) |
| 2026-11-26-transformer-dependency-dev100 | [README](2026-11-26-transformer-dependency-dev100/README.md) |
| 2026-11-26-transformer-hybrids-dev100 | [README](2026-11-26-transformer-hybrids-dev100/README.md) |
| 2026-11-26-uniform-development-100 | [README](2026-11-26-uniform-development-100/README.md) |
| 2026-11-26T13-57-27.883Z | [README](2026-11-26T13-57-27.883Z/README.md) |
| 2026-11-27-rejudge-conversion | [judging/RULES.md](2026-11-27-rejudge-conversion/judging/RULES.md) |
| 2026-11-27-rejudge-fixed-sample | [judging/RULES.md](2026-11-27-rejudge-fixed-sample/judging/RULES.md) |
| 2026-11-27-round-01 | [judging/RULES.md](2026-11-27-round-01/judging/RULES.md) |
| 2026-11-27-round-02 | [judging/RULES.md](2026-11-27-round-02/judging/RULES.md) |
| 2026-11-27-rules-consistency | [rejudge-summary.md](2026-11-27-rules-consistency/rejudge-summary.md) |
| 2026-11-27-silver-audit | [judging/RULES.md](2026-11-27-silver-audit/judging/RULES.md) |
| 2026-11-27-syntax-benchmark-1 | [judging/RULES.md](2026-11-27-syntax-benchmark-1/judging/RULES.md) |
| 2026-11-27-syntax-benchmark-dry | [agreement.md](2026-11-27-syntax-benchmark-dry/agreement.md) |
| 2026-11-27-syntax-benchmark-random | [judging/RULES.md](2026-11-27-syntax-benchmark-random/judging/RULES.md) |
| 2026-11-27-vss-frozen-one-percent | [README](2026-11-27-vss-frozen-one-percent/README.md) |
| 2026-11-27-vss-frozen-one-percent-round3 | [README](2026-11-27-vss-frozen-one-percent-round3/README.md) |
| 2026-11-27-vss-lever-trials | [judging/RULES.md](2026-11-27-vss-lever-trials/judging/RULES.md) |
| 2026-11-28-calibration | [README](2026-11-28-calibration/README.md) |
| 2026-11-28-general-batches | [generated-glm-2026-11-28/RULES.md](2026-11-28-general-batches/generated-glm-2026-11-28/RULES.md) |
| 2026-11-28-h2h-general | [judging/RULES.md](2026-11-28-h2h-general/judging/RULES.md) |
| 2026-11-28-hard-half | [codex-l3/spotcheck/RESULT.md](2026-11-28-hard-half/codex-l3/spotcheck/RESULT.md) |
| 2026-11-28-label-conflicts | [judging/RULES.md](2026-11-28-label-conflicts/judging/RULES.md) |
| 2026-11-28-levels-rvss-vsa2k2hmm-dag12-b4 | [judging/RULES.md](2026-11-28-levels-rvss-vsa2k2hmm-dag12-b4/judging/RULES.md) |
| 2026-11-28-levels-spacy-rvss | [judging/RULES.md](2026-11-28-levels-spacy-rvss/judging/RULES.md) |
| 2026-11-28-syntax-benchmark-fresh | [README](2026-11-28-syntax-benchmark-fresh/README.md) |
| 2026-11-28-syntax-benchmark-fresh-b | [judging/RULES.md](2026-11-28-syntax-benchmark-fresh-b/judging/RULES.md) |
| 2026-11-28-syntax-benchmark-fresh-c | [judging/RULES.md](2026-11-28-syntax-benchmark-fresh-c/judging/RULES.md) |
| 2026-11-28-syntax-benchmark-fresh-d | [judging/RULES.md](2026-11-28-syntax-benchmark-fresh-d/judging/RULES.md) |
| 2026-11-28-syntax-benchmark-fresh-e | [judging/RULES.md](2026-11-28-syntax-benchmark-fresh-e/judging/RULES.md) |
| 2026-11-28-syntax-benchmark-fresh-f | [judging/RULES.md](2026-11-28-syntax-benchmark-fresh-f/judging/RULES.md) |
| 2026-11-28-vibe-advanced-pilot | [README](2026-11-28-vibe-advanced-pilot/README.md) |
| 2026-11-28-vibe-batches | [calendar/RULES.md](2026-11-28-vibe-batches/calendar/RULES.md) |
| 2026-11-28-vibe-pilot | [deepseek-v4-1-flash-1017/RULES.md](2026-11-28-vibe-pilot/deepseek-v4-1-flash-1017/RULES.md) |
| 2026-11-29-bulk-general | [README](2026-11-29-bulk-general/README.md) |
| 2026-11-29-codex-remaining | [README](2026-11-29-codex-remaining/README.md) |
| 2026-11-29-fresh-f-four-readers | [analysis.md](2026-11-29-fresh-f-four-readers/analysis.md) |
| 2026-11-29-long-texts-codex | [README](2026-11-29-long-texts-codex/README.md) |
| 2026-11-29-longtext-cuts | [README](2026-11-29-longtext-cuts/README.md) |
| 2026-11-29-nlu-benchmark | [analysis.md](2026-11-29-nlu-benchmark/analysis.md) |
| 2026-11-29-nlu-codex | [README](2026-11-29-nlu-codex/README.md) |
| 2026-11-30-hmm-rules-retrain | [README](2026-11-30-hmm-rules-retrain/README.md) |
| 2026-11-30-long-texts-astra-check | [README](2026-11-30-long-texts-astra-check/README.md) |
| 2026-11-30-official-1 | [README](2026-11-30-official-1/README.md) |
| 2026-11-30-rvss-d20 | [README](2026-11-30-rvss-d20/README.md) |
| 2026-11-30-spacy-errors | [README](2026-11-30-spacy-errors/README.md) |
| 2026-11-30-station-model-general | [compare-official-1.json](2026-11-30-station-model-general/compare-official-1.json) |
| 2026-12-03-first-reading | [README](2026-12-03-first-reading/README.md) |
| 2026-12-03-nbest-analysis | [README](2026-12-03-nbest-analysis/README.md) |
| 2026-12-03-public-prompts | [README](2026-12-03-public-prompts/README.md) |
| 2026-12-03-speed-and-combination | [README](2026-12-03-speed-and-combination/README.md) |
| 2026-12-04-brainvss-capacity | [README](2026-12-04-brainvss-capacity/README.md) |
| 2026-12-04-first-reading-c9 | [README](2026-12-04-first-reading-c9/README.md) |
| 2026-12-04-official-2 | [README](2026-12-04-official-2/README.md) |
| 2026-12-04-official-3 | [README](2026-12-04-official-3/README.md) |
| 2026-12-04-real-segments-dev | [README](2026-12-04-real-segments-dev/README.md) |
| 2026-12-04-semantic-goal-1 | [README](2026-12-04-semantic-goal-1/README.md) |
| 2026-12-04-semantic-goal-relations | [README](2026-12-04-semantic-goal-relations/README.md) |
| 2026-12-04-semantic-goal-route2 | [README](2026-12-04-semantic-goal-route2/README.md) |
| 2026-12-04-semantic-goal-rules-and-deepseek | [README](2026-12-04-semantic-goal-rules-and-deepseek/README.md) |
| 2026-12-04-semantic-goal-train | [README](2026-12-04-semantic-goal-train/README.md) |
| 2026-12-04-v12-real-segments | [README](2026-12-04-v12-real-segments/README.md) |
| 2026-12-05-c17ns-diagnosis | [README](2026-12-05-c17ns-diagnosis/README.md) |
| 2026-12-05-c18 | [README](2026-12-05-c18/README.md) |
| 2026-12-05-c19-ctx-role | [README](2026-12-05-c19-ctx-role/README.md) |
| 2026-12-05-ceiling | [README](2026-12-05-ceiling/README.md) |
| 2026-12-05-cut-from-circuits | [README](2026-12-05-cut-from-circuits/README.md) |
| 2026-12-05-cut-then-read | [README](2026-12-05-cut-then-read/README.md) |
| 2026-12-05-deepseek-decomposed | [README](2026-12-05-deepseek-decomposed/README.md) |
| 2026-12-05-local-qwen4 | [README](2026-12-05-local-qwen4/README.md) |
| 2026-12-05-long-labels | [README](2026-12-05-long-labels/README.md) |
| 2026-12-05-one-judge | [README](2026-12-05-one-judge/README.md) |
| 2026-12-05-pieces-c17 | [README](2026-12-05-pieces-c17/README.md) |
| 2026-12-05-qa-formaliser | [README](2026-12-05-qa-formaliser/README.md) |
| 2026-12-05-qa-pipeline | [README](2026-12-05-qa-pipeline/README.md) |
| 2026-12-05-rvss-new-data | [README](2026-12-05-rvss-new-data/README.md) |
| 2026-12-05-tiny-cutter | [README](2026-12-05-tiny-cutter/README.md) |
| 2026-12-06-c19-diagnosis | [README](2026-12-06-c19-diagnosis/README.md) |
| 2026-12-06-c20-c21 | [README](2026-12-06-c20-c21/README.md) |
| 2026-12-06-c21-diagnosis | [README](2026-12-06-c21-diagnosis/README.md) |
| 2026-12-06-c22-pretrained-seg | [README](2026-12-06-c22-pretrained-seg/README.md) |
| 2026-12-06-ensemble-c22 | [README](2026-12-06-ensemble-c22/README.md) |
| 2026-12-06-ensemble-chooser | [README](2026-12-06-ensemble-chooser/README.md) |
| 2026-12-06-link-question | [README](2026-12-06-link-question/README.md) |
| 2026-12-06-links-column | [README](2026-12-06-links-column/README.md) |
| 2026-12-06-local-judge | [README](2026-12-06-local-judge/README.md) |
| 2026-12-06-long-piece-cuts | [README](2026-12-06-long-piece-cuts/README.md) |
| 2026-12-06-noise-revisit | [README](2026-12-06-noise-revisit/README.md) |
| 2026-12-06-official-4-s230325456 | [README](2026-12-06-official-4-s230325456/README.md) |
| 2026-12-06-real-text-qa | [README](2026-12-06-real-text-qa/README.md) |
| 2026-12-06-reranker | [README](2026-12-06-reranker/README.md) |
| 2026-12-06-rvss-segmenter | [README](2026-12-06-rvss-segmenter/README.md) |
| 2026-12-06-segmenter-pretrain | [README](2026-12-06-segmenter-pretrain/README.md) |
| 2026-12-06-short-cuts-abbr | [README](2026-12-06-short-cuts-abbr/README.md) |
| 2026-12-06-small-fixes-stack | [README](2026-12-06-small-fixes-stack/README.md) |
| 2026-12-06-speed | [README](2026-12-06-speed/README.md) |
| 2026-12-06-syntactic-segmenter | [README](2026-12-06-syntactic-segmenter/README.md) |
| 2026-12-06-targeted-data | [README](2026-12-06-targeted-data/README.md) |
| 2026-12-07-brainvss-long-errors | [README](2026-12-07-brainvss-long-errors/README.md) |
| 2026-12-07-c24 | [README](2026-12-07-c24/README.md) |
| 2026-12-07-official-4-s53835861 | [README](2026-12-07-official-4-s53835861/README.md) |
| 2026-12-07-oracle-hints | [README](2026-12-07-oracle-hints/README.md) |
| 2026-12-07-rules2-semantic-goal-official-s544599748 | [README](2026-12-07-rules2-semantic-goal-official-s544599748/README.md) |
| 2026-12-07-segmenter-hints | [README](2026-12-07-segmenter-hints/README.md) |
| 2026-12-07-semantic-goal-official-s544599748 | [README](2026-12-07-semantic-goal-official-s544599748/README.md) |
| 2026-12-07-semantic-goal-step1 | [README](2026-12-07-semantic-goal-step1/README.md) |
| 2026-12-07-semantic-goal-step2 | [README](2026-12-07-semantic-goal-step2/README.md) |
| 2026-12-07-semantic-goal-step3 | [README](2026-12-07-semantic-goal-step3/README.md) |
| 2026-12-08-learning-curve-and-ranker | [README](2026-12-08-learning-curve-and-ranker/README.md) |
| 2026-12-08-colab-vs-rules | [page](2026-12-08-colab-vs-rules.md) |
| 2026-12-08-engine-tasks | [README](2026-12-08-engine-tasks/README.md) |
| 2026-12-08-ref-filters | [README](2026-12-08-ref-filters/README.md) |
| 2026-12-08-nounkind-in-rules | [README](2026-12-08-nounkind-in-rules/README.md) |
| 2026-12-08-segmenter-hints-h4 | [README](2026-12-08-segmenter-hints-h4/README.md) |
| 2026-12-08-segmenter-heads-clean | [README](2026-12-08-segmenter-heads-clean/README.md) |
| 2026-12-08-swe2-flash-judge | [README](2026-12-08-swe2-flash-judge/README.md) |
| 2026-12-08-train-data-audit | [README](2026-12-08-train-data-audit/README.md) |
| 2026-12-08-train-ds-filter | [README](2026-12-08-train-ds-filter/README.md) |
| conversion-audit | [RULES.md](conversion-audit/RULES.md) |
| conversion-audit-02 | [RULES.md](conversion-audit-02/RULES.md) |
| conversion-audit-03 | [RULES.md](conversion-audit-03/RULES.md) |
| conversion-audit | [RULES.md](conversion-audit/RULES.md) |
| conversion-audit-02 | [RULES.md](conversion-audit-02/RULES.md) |
| conversion-audit-03 | [RULES.md](conversion-audit-03/RULES.md) |

Up: [Documentation home](../README.md). Next: [Folders and repositories](../reference/folders.md).
