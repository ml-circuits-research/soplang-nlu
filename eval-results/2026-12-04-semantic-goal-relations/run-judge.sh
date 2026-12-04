#!/bin/bash
# The Codex judge on 200 sampled converted train rows, 2 jobs of 30 rows per call (resumable).
cd "$(dirname "$0")/../.."
R=eval-results/2026-12-04-semantic-goal-relations
for p in 0 1; do
  node tests/benchmark/semantic-goal/judge.mjs $R/sample-rows.jsonl $R/sample-verdicts-$p.jsonl --rows 30 --part $p/2 < /dev/null > $R/judge-$p.out 2>&1 &
done
wait
