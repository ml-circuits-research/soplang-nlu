#!/bin/bash
# Judges the six parts of this run with Codex in full mode, at most four at a time.
#   bash eval-results/2026-11-29-fresh-f-four-readers/judging/codex/run.sh
cd "$(dirname "$0")/../../../.." || exit 1
dir=eval-results/2026-11-29-fresh-f-four-readers/judging/codex
ls $dir/part-*.csv | xargs -P 4 -I{} node tests/benchmark/syntax/codex/judge-batch.mjs {} --mode full --rows 150
