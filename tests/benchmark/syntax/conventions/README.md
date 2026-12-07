# Auditing syntax labelling conventions

Run these commands from the soplang-nlu repository. Give each baseline its own output directory. The Python interpreter needs spaCy 3.8 and en_core_web_lg 3.8.0. The final argument to the tagger is the WordNet 3.0 dict directory containing index.adj and index.adv.

```sh
audit=tests/benchmark/syntax/conventions
data=../webmeet-dataset
out=$SOP_NLU_LOCAL_DATA/conventions-2026-12-02
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python3 "$audit/postpositive.py" "$data" "$out" "$WORDNET_DICT"
node "$audit/audit.mjs" scan "$data" "$out"
node "$audit/audit.mjs" plan "$data" "$out"
node "$audit/audit.mjs" apply "$data" "$out"
(cd "$data" && node tools/layers.mjs check)
```

The CPU tagger reads message text to locate a possible adjective attached to “something”. The lexical check narrows which of those words can be moved. Both split-specific intermediates use exact message text and character offsets. No model is trained.

The scanner reads one CSV at a time. It aligns every candidate with the syntax validator and examines all populated circuit columns. The graph keeps original wire order for the opening-fragment probe. A form records selected grammatical features of an occurrence. Wire names and the order of interchangeable keys carry no vote. Each form keeps an occurrence count, a distinct-text count and up to two example texts. See `patterns.mjs` for the surface probes and `representations.mjs` for their graph signatures.

Planning uses a strict majority of training occurrences. The report includes any non-leading form seen on at least 20 texts and 5% of the matching texts within either split. It also includes the seed cases and measurable, mechanically safe repairs below the reporting threshold. Broad probes can find a mixture of readings. Only explicitly handled local graphs are rewritten. Every edit must reach the recorded majority and preserve the word positions of every intended slot, including repeated words. The plan checks the finished circuit with the benchmark normal form.

Applying the reviewed plan addresses each circuit by split, exact text and circuit column. It checks the original circuit digest or recognizes an already-applied edit. Each file is replaced atomically. Only the planned CSV cells are serialized. The report and affected-row JSONL retain the original counts after application. Different accepted variants that converge keep their original columns and provenance.

To check repeatability, scan and plan the resulting dataset in a fresh directory with the same tagger intermediates. The second plan should be empty.

## Probing the installed reader

The December 3 audit uses the fixed c6 training export, its internal-dev hash from e1/prep.py and first published reading. Keep the sample, shard outputs and pre-edit votes together in a new directory. The CPU tagger needs the same pinned English spaCy model as the December 2 detector. It locates named entities by exact offsets in the full message. Only primary syntactic labels vote. Alternative cells and held-out rows are eligible for repairs.

```bash
audit=tests/benchmark/syntax/conventions
data=../webmeet-dataset
out=$SOP_NLU_LOCAL_DATA/conventions-2026-12-03
base=$(git -C "$data" rev-parse HEAD)
mkdir -p "$out"
export CUDA_VISIBLE_DEVICES= OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
python3 "$audit/sample-training.py" $SOP_NLU_LOCAL_DATA/rvss/model/distill23s.jsonl "$out"
for shard in 0 1 2; do node "$audit/probe-training.mjs" "$out" "$shard" & done
wait
"$HOME/spacy-venv/bin/python" "$audit/tag-names.py" "$data" "$out"
node "$audit/cluster-training.mjs" "$out" "$data"
node "$audit/possessive-review.mjs" "$data" "$out"
for shard in 0 1 2 3; do node "$audit/census.mjs" "$data" "$out" "$shard" 4 & done
wait
node "$audit/merge-census.mjs" "$out" 4
node "$audit/plan-probe.mjs" count "$data" "$out"
node "$audit/plan-probe.mjs" plan "$data" "$out"
node "$audit/apply-probe.mjs" apply "$data" "$out" "$base"
node "$audit/apply-probe.mjs" verify "$data" "$out" "$base"
(cd "$data" && node tools/layers.mjs check)
```

The diff ledger records normalized core facts and a role for each word on each side. The cluster and census scripts share the feature extractor. The repair pass preserves the original wire and slot order where possible and checks each proposed word placement. The verification pass reconstructs the expected contents of each changed file using the committed baseline. A repeat plan in a fresh output directory (fourth argument to plan-probe.mjs) checks idempotence. The final report uses the frozen counts, edits and verification.md from that run.
