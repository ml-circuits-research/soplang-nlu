#!/usr/bin/env bash
# Judge pass (judge-batch.mjs --mode full) on run/judge/<prefix>-NN.csv: a file is started whenever fewer than 4 Codex
# jobs of this run (writers and judges) are running.  usage: run-judge.sh <prefix: heldout|training-sample|...>
cd "$(dirname "$0")/../.." || exit 1
W=eval-results/2026-11-29-long-texts-codex/run
for p in $W/judge/$1-[0-9][0-9].csv; do
  while [ "$(pgrep -fc 'codex/(write|judge)-batch.mjs eval-results/2026-11-29-long-texts-codex/ru[n]')" -ge 4 ]; do sleep 30; done
  node tests/benchmark/syntax/codex/judge-batch.mjs "$p" --mode full --rows 20 > "${p%.csv}.out" 2>&1 &
  sleep 10
done
wait
echo JUDGE-DONE $1
