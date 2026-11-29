#!/usr/bin/env bash
# After run-write.sh: the parts left (magicbrush, and rows that still lack a valid circuit), then the judge pass
# (judge-batch.mjs --mode full) on every part. At most 4 Codex processes at a time.
cd "$(dirname "$0")/../.." || exit 1
W=eval-results/2026-11-29-nlu-codex
while pgrep -f "run-write.sh" >/dev/null; do sleep 30; done
ls $W/parts/*-[0-9][0-9].csv | xargs -P 4 -I{} node tests/benchmark/syntax/codex/write-batch.mjs {} --rows 125
node tests/benchmark/syntax/codex/nlu-label.mjs judge-parts $W
ls $W/parts/*.judge.csv | xargs -P 4 -I{} node tests/benchmark/syntax/codex/judge-batch.mjs {} --mode full --rows 200
echo ALL-DONE
