# Choosing one brainVSS reading

**The standalone c7 selector accepted 1,446 of 1,600 first readings (90.38%) on the locked official decode.** Greedy-first accepted 1,444 (90.25%). The selector fixed 16 messages and broke 14. It also improved held-out dev exact matches by 16. The installed c7 reader now returns one selected reading by default. The official runner explicitly asks for up to three.

## Official acceptance

| Policy | Accepted first | Fixed | Broken | First choice changed | First from outside old list | Any of up to three |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Published greedy-first | 1,444 (90.25%) | — | — | — | — | 1,499 (93.69%) |
| Standalone selector, installed | 1,446 (90.38%) | 16 | 14 | 91 | 2 | 1,499 (93.69%) |
| Selector with rVSS agreement | 1,455 (90.94%) | 27 | 16 | 139 | 4 | 1,500 (93.75%) |

The denominator includes the one message with no valid archived reading. A fix turns a rejected first choice into an accepted one. A break does the reverse. The standalone net gain is two messages (0.125 percentage points). For context, the previously measured best-valid-beam policy accepted 1,450 first on this sample. The installation decision used the requested comparison with greedy-first. [Earlier ranking comparison](../2026-12-03-speed-and-combination/README.md)

The final measurement replayed the saved c7 greedy and beam paths and reproduced every published candidate list in order before reranking. It looked up the text and normalized core in the official pre-run labels and verdicts, the judged registry and the earlier NLU run. L8, L9 and L10 count as accepted. Existing verdicts covered every returned circuit from both fits. The official labels and verdicts entered only at grading. Per-message ranks and levels (`$SOP_NLU_RUNS/2026-12-03-first-reading/official.jsonl`) · [Locked benchmark](../2026-11-30-official-1/README.md)

**Installed reader verification.** The library reproduced all 1,600 archived first choices in three-reading mode. Two lists differed in later positions. Each offered one previously unjudged alternative. Codex `gpt-6.2-sol` rejected both using the official full-mode batch judge. Live acceptance was **1,446 first and 1,499 with up to three**, with zero waiting. The default one-reading API also matched the first element on 117 checks covering every changed first choice, empty result, differing list, and every 64th sample row. A separate `run-official.mjs read` smoke test returned all three alternatives for two messages even with the parent environment requesting one. Live differences (`$SOP_NLU_RUNS/2026-12-03-first-reading/live.jsonl`) · New verdicts (`$SOP_NLU_RUNS/2026-12-03-first-reading/live-new-verdicts.jsonl`)

The full library test run reported 199 passed, 27 skipped and 27 failed. A baseline run using the pre-change reader, strategy and tests at `14804b1` reproduced the same 27 failing test names. Both new reading-budget tests passed.

## Development results

| Exact match to the dev label | Fit half (1,221) | Held-out half (1,222) | All dev (2,443) |
| --- | ---: | ---: | ---: |
| Raw greedy | 742 | 713 | 1,455 |
| Greedy-first with beam fallback | 742 | 714 (58.43%) | 1,456 (59.60%) |
| Published up-to-three oracle | 804 | 803 | 1,607 (65.78%) |
| Full candidate oracle | 899 | 885 (72.42%) | 1,784 (73.02%) |
| Standalone selector | 757 | 730 (59.74%) | 1,481 (60.62%) |
| With rVSS agreement | 753 | 715 (58.51%) | 1,473 (60.29%) |

The half-fitted standalone selector fixed 25 and broke 9 on held-out dev. Adding agreement fixed 37 and broke 36. The all-dev column uses refitted coefficients. It includes the fit data and supplies a descriptive measure. On all dev, 11,827 valid beam paths produced 11,826 distinct message/core pairs. Greedy added two more pairs and retained the same oracle count. Greedy had no valid reading on 12 messages. Three had no valid candidate at all. [Full counts and coefficients](dev.json)

## Development data and selection rule

The c7 checkpoint and d20 peer ran on CPU with CUDA hidden and one thread per worker. The source was the locked `dev.inputs.jsonl` named in the [v11 records README](../../models/brainvss-records/v11.md). The c7 training export, `distill23s.jsonl`, contains no rows with `split:"dev"`. A text-only exclusion checked normalized development messages against the benchmark CSV rows, long documents, cuts, their individual sentences and the locked official sample. All 2,443 dev messages survived and had distinct normalized text. Each gold label came from replaying that record's moves with `circuitOf` and taking its `normalForm` core. The v11 labels include the December 3 convention repairs.

For each message the installed c7 worker decoded greedy (branch 3) and beam 8 (n-best 8, branch 4), with the recorded words and gaps, station posteriors and the worker's validity and end-gather rules. Each path had to replay, validate and produce a normal-form core. Each distinct core received one binary label from exact equality with gold. Greedy-first uses the best valid beam path if greedy fails. The full oracle includes all valid beam cores and a valid greedy core even if it fell off the beam. The published oracle additionally enforces the historical one-nat cutoff and three-reading limit.

The score is a weighted sum of these features.

| Feature | Value for a candidate |
| --- | --- |
| Margin | Best log probability of its paths, including greedy, minus the highest valid candidate's log probability. Subtracting a message-wide constant gives the same ranking as raw log probability. |
| Greedy | 1 if the core matches a valid greedy reading. |
| Wires and clauses | Number of circuit wires and number of clause wires, with separate coefficients. |
| Star cosine | Real cosine of the canonical circuit's 1,024-dimensional FHRR star with the probability-weighted sum of valid c7 beam stars. Every beam path contributes its probability, including multiple paths to one core. The compiler binds words, positions, roles and child wires recursively. This measures agreement within c7's own beam and requires no second reader. |
| rVSS agreement | In the comparison fit only, 1 if the valid d20 first reading has the same core. |

Every ranked circuit passed the same schema checks, so validity has no fitted coefficient. The model maximizes the conditional log probability of the gold circuit within its message with an L2 penalty of half the squared coefficient norm. A message with no gold candidate or a single candidate supplies no ranking gradient and still counts in the reported accuracy. There is no intercept. Ties retain greedy-first order. In multiple-reading mode the chosen first circuit is followed by the historical greedy-first, one-nat alternatives, deduplicated and capped at the requested number.

The first 1,221 messages in SHA-256 order of `first-reading-dev`, a NUL byte and lowercase whitespace-normalized text were used for fitting. The remaining 1,222 measured generalization. Both feature sets and the penalty were fixed before checking that half. The final fits use all 2,443 dev messages. Only the standalone fit is eligible for installation.

## Fitted weights

| Feature | Standalone, fit half | With rVSS, fit half | Standalone, all dev | With rVSS, all dev |
| --- | ---: | ---: | ---: | ---: |
| Log-probability margin | 1.129167 | 0.990667 | 1.039312 | 0.942619 |
| Greedy indicator | 0.041445 | −0.101881 | 0.017835 | −0.046180 |
| Wire count | 0.417347 | 0.482960 | 0.228025 | 0.266530 |
| Clause count | −1.095687 | −1.064913 | −0.826156 | −0.838359 |
| Beam-star cosine | −0.659514 | −0.565858 | −0.122049 | −0.086619 |
| rVSS agreement | — | 0.809441 | — | 0.528815 |

The beam-star cosine receives a small negative coefficient after accounting for log probability and circuit structure. The installed standalone reader uses five full-precision coefficients in `first-reading.json` beside the c7 checkpoint. Set `readings: 2` or `readings: 3` to include alternatives. Set `beam: 1` for raw greedy decoding. [Installed weights source](../../../strategies/brainvss/selectors/v10-ka-c7.json)

## Reproduction

Run from the repository root with the pinned local model and data archives. The c7 slim checkpoint SHA-256 was `27a98a7a50fabf8ca906852d9da18a6df68100f28945090ad0229c6a66b1dfd2` and the v11 dev JSONL SHA-256 was `123adf944fcd15b86bc735dc40bdb47a5a63447f80063585c130b533a1dcfc75`. The verdict lookup used the official run files at `a8567dc` and dataset registry at `4d613c9f9`.

```bash
set -euo pipefail
D=$SOP_NLU_RUNS/2026-12-03-first-reading
L=$SOP_NLU_LOCAL_DATA/brainvss/first-reading
export CUDA_VISIBLE_DEVICES="" OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
export SOP_NLU_BRAINVSS_PYTHON="$HOME/nlp-venv/bin/python"
mkdir -p "$L"
node "$D/dev-scope.mjs" > "$L/allowed.jsonl"
# Each shard can run independently on one CPU core.
for shard in {0..5}; do
    node "$D/decode-dev.mjs" "$shard" 6 > "$L/dev.$shard.jsonl"
done
cat "$L"/dev.[0-5].jsonl | node "$D/features.mjs" |
    "$SOP_NLU_BRAINVSS_PYTHON" strategies/brainvss/star_scores.py > "$L/dev.features.jsonl"
"$SOP_NLU_BRAINVSS_PYTHON" "$D/fit.py" "$L/dev.features.jsonl" "$L/allowed.jsonl" "$D/dev.json"
node "$D/official-inputs.mjs" > "$L/official.inputs.jsonl"
node "$D/features.mjs" < "$L/official.inputs.jsonl" |
    "$SOP_NLU_BRAINVSS_PYTHON" strategies/brainvss/star_scores.py > "$L/official.features.jsonl"
node "$D/official.mjs"
for shard in {0..5}; do
    node "$D/verify-live.mjs" "$shard" 6 > "$L/live.$shard.jsonl"
done
node "$D/official.mjs" --live
```

For the two missing live verdicts the judging command was `node tests/benchmark/syntax/codex/judge-batch.mjs "$D/live-new-candidates.csv" --model gpt-6.2-sol --effort medium --mode full --out "$D/live-new-verdicts.jsonl"`. The replay checks the packet rows before reusing the saved verdicts.
