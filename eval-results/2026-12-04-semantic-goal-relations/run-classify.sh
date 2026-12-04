#!/bin/bash
# The DeepSeek role classifier on every item, 3 Vibe jobs (resumable).
cd "$(dirname "$0")/../.."
R=eval-results/2026-12-04-semantic-goal-relations
for p in 0 1 2; do
  node tests/benchmark/semantic-goal/classify-roles.mjs $R/items.jsonl $R/answers.jsonl --guide --effort low --part $p/3 < /dev/null > $R/answers-$p.out 2>&1 &
done
wait
