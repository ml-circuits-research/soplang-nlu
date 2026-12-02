# Auditing syntax labelling conventions

Run these commands from the soplang-nlu repository. Give each baseline its own output directory. The Python interpreter needs spaCy 3.8 and en_core_web_lg 3.8.0. The final argument to the tagger is the WordNet 3.0 dict directory containing index.adj and index.adv.

```sh
audit=tests/benchmark/syntax/conventions
data=../webmeet-dataset
out=.local-data/conventions-2026-12-02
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
