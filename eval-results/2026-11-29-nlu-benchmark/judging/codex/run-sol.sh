#!/usr/bin/env bash
# Judges every part-<k>.csv of this folder with Codex gpt-6.2-sol (judge-batch.mjs --mode full --rows 150), 4 Codex
# processes at most: worker i takes the parts whose k mod 4 = i, one after another. A part already judged is skipped
# by judge-batch.mjs itself (it keeps the verdicts it has). Run again to fill gaps.
#   bash eval-results/2026-11-29-nlu-benchmark/judging/codex/run-sol.sh [first k] [last k]
cd /home/salboaie/work/sopworlds/soplang-nlu
D=eval-results/2026-11-29-nlu-benchmark/judging/codex; first=${1:-1}; last=${2:-9999}
worker() {
  for f in $(ls $D/part-*.csv | sed 's/.*part-\([0-9]*\)\.csv/\1/' | sort -n); do
    [ $f -lt $first ] || [ $f -gt $last ] && continue
    [ $((f % 4)) -ne $1 ] && continue
    node tests/benchmark/syntax/codex/judge-batch.mjs $D/part-$f.csv --mode full --rows 150 >> $D/run-sol.out 2>&1
  done
}
for i in 0 1 2 3; do worker $i & done
wait
echo "run-sol done $(date)" >> $D/run-sol.out
