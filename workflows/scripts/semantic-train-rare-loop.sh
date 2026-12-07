#!/usr/bin/env bash
# Training rows for the rare semantic-goal types (owner 2026-12-08): batches of
# tests/benchmark/semantic-goal/write-rare.mjs (mined candidates, Qwen yes/no pre-check, Qwen writes the full goals of
# the turn, schema/form/completeness checks with one rewrite, the Qwen wire-by-wire judge, accepted goals stored as
# training rows) until every rare type has its target of accepted goals, the candidates are used up, or the file STOP
# appears in $SOP_NLU_LOCAL_DATA/semantic-goal/train-rare/. Local Qwen only, through pworker (purpose
# sop:semantic-train-rare, priority 50: above the background loop semantic-train-loop.sh at 40). After each batch its
# own paths are committed (no push; the coordinator pushes). A batch stopped half way is continued (it is resumable).
# Usage: semantic-train-rare-loop.sh [maxBatches=500] [size=40] [jobs=8]
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
maxBatches=${1:-500}; size=${2:-40}; jobs=${3:-8}
export SOP_LLM_URL=http://127.0.0.1:18080/u/qwen SOP_LLM_PURPOSE=sop:semantic-train-rare SOP_LLM_PRIORITY=50
work=$SOP_NLU_LOCAL_DATA/semantic-goal/train-rare
run=2026-12-08-train-rare
trailer=$'\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01VCvMG5a8E7rQ8Xiby4yw2k'
tool=tests/benchmark/semantic-goal/write-rare.mjs
mkdir -p "$work"
for ((k = 0; k < maxBatches; k++)); do
  [ -e "$work/STOP" ] && { echo "STOP file found ($(date -Is))"; break; }
  node "$tool" status > /dev/null && status=0 || status=$?
  [ "$status" = 3 ] && { echo "targets reached or candidates used up ($(date -Is))"; break; }
  # the next batch: the first one without a report (a batch stopped half way is continued)
  n=1; while [ -e "$SOP_NLU_RUNS/$run/batches/b$(printf %04d "$n").json" ]; do n=$((n + 1)); done
  name=b$(printf %04d "$n")
  echo "batch $name ($(date -Is))"
  if ! node --max-old-space-size=8000 "$tool" batch "$n" --size "$size" --jobs "$jobs"; then
    fails=$((${fails:-0} + 1)); echo "batch $name failed ($fails in a row; $(date -Is))"
    [ "$fails" -ge 3 ] && exit 1
    continue
  fi
  fails=0
  node tools/results-record.mjs "$run" > /dev/null
  git add docs/results/$run
  git commit -q -m "Semantic-goal rare types written by the local Qwen, batch $name: counts and progress$trailer" -- docs/results/$run || true
  (cd ../webmeet-dataset && git add semantic-goal/train semantic-goal/verdicts 2>/dev/null || true
   git commit -q -m "Semantic-goal rare types, batch $name: goals written by the local Qwen for mined training turns, checked and accepted wire by wire by the Qwen judge; verdicts in the store$trailer" -- semantic-goal/train semantic-goal/verdicts || true)
done
echo "done ($(date -Is))"
