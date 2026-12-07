#!/usr/bin/env bash
# Background filler (owner 2026-12-07): when nothing trains, keep the machine useful by judging our own readings.
# Each pass = one official v4 run on a fresh random 10% draw (run-v4.mjs all): four readers, local Qwen judge through
# pworker at background priority, DeepSeek only for Qwen's rejections (cap --max-usd), accepted circuits published as
# L10 variants, verdicts in the dataset store. The run's own paths are committed (no push; the coordinator pushes).
# Usage: background-v4-loop.sh [passes=3] [shards=6]
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
passes=${1:-3}; shards=${2:-6}
export SOP_LLM_URL=http://127.0.0.1:18080/u/qwen SOP_LLM_PURPOSE=sop:background-syntax-judge SOP_LLM_PRIORITY=background
trailer=$'\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01VCvMG5a8E7rQ8Xiby4yw2k'
for ((i = 1; i <= passes; i++)); do
  seed=$(( (RANDOM << 15 | RANDOM) ))
  echo "pass $i of $passes: seed $seed ($(date -Is))"
  node --max-old-space-size=8000 tests/benchmark/syntax/official/run-v4.mjs all --seed "$seed" --shards "$shards" --max-usd 2
  run=$(ls -d $SOP_NLU_RUNS/*-official-4-s"$seed" | head -1)
  (cd ../webmeet-dataset && node tools/layers.mjs check | tail -1)
  git add "$run" && git commit -q -m "Official v4 seed $seed (background pass): results$trailer" -- "$run" || true
  (cd ../webmeet-dataset && git add syntax && git commit -q -m "Official v4 seed $seed (background pass): verdicts in the store, accepted circuits as L10 variants$trailer" || true)
done
echo "done ($(date -Is))"
