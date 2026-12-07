[Home](../README.md) › [Evaluation and labels](README.md) › Measure a formalizer

# Measure spaCy on 20 messages

This page: run a small syntax benchmark and inspect its readings and verdicts. Kind: Tutorial.

## Read the sample

Configure the Python interpreter and transformer model as described in [Run a formalizer](../guides/run-a-formalizer.md#spacy). From the repository root, create a fresh scratch folder and read the first 20 messages of the archived random sample.

```sh
RUN=$(mktemp -d)
SAMPLE=$SOP_NLU_RUNS/2026-11-27-syntax-benchmark-random/sample.json.gz
node tests/benchmark/syntax/run.mjs "$RUN" --only spacy \
  --sample "$SAMPLE" --limit 20 --jobs 1
```

Each line of `$RUN/spacy.jsonl` gives the message ID, text, circuit or error, and elapsed milliseconds. The startup time, valid count, errors and median latency are in `$RUN/summary.json`.

## Inspect the verdicts

Use an empty scratch registry to see which readings match existing label variants and which still need a judge.

```sh
S=tests/benchmark/syntax
DATA=../webmeet-dataset/syntax/train
node "$S/judge-prepare.mjs" "$RUN" --size 10 \
  --registry "$RUN/trial-registry" --syntactic "$DATA"
node "$S/table.mjs" "$RUN" \
  --registry "$RUN/trial-registry" --syntactic "$DATA"
```

Inspect `key/items.jsonl` and the packets under `judging/` inside the run folder. A reading awaiting judgment remains waiting. The [levels and GOAL](levels.md) page explains how the table counts it.

Next: [Agreement between formalizers](agreement.md) · Up: [Evaluation and labels](README.md)
