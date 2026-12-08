#!/usr/bin/env bash
# Semantic-goal training rows by ASKING (owner idea 2026-12-08): batches of tests/benchmark/semantic-goal/train-ask.mjs
# (lines of webmeet-dataset/syntax/train found by ask-select.mjs; the goal rules read them from their judged syntax
# circuits; the local Qwen answers a few short questions per line, each twice with the things in two orders, through the
# pworker workflow workflows/pworker/sg-ask.md; the agreed answers complete the rules' circuits, the checks run, the Qwen
# judge checks the touched wires; accepted goals and agreed reference answers are stored as training rows) until the
# candidates are used up or the file STOP appears in $SOP_NLU_LOCAL_DATA/semantic-goal/train-ask/. Local Qwen only, through
# pworker (purpose sop:semantic-train-ask, priority 50, as the rare-types loop). After each batch its own paths are
# committed by train-ask.mjs --commit (no push; the coordinator pushes). A batch stopped half way is asked again (its
# verdicts already in the store are not written twice).
# Needs the candidates first: node tests/benchmark/semantic-goal/ask-select.mjs --shards 10 (about 2 minutes).
# Usage: semantic-train-ask-loop.sh [maxBatches=500] [size=200]
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
maxBatches=${1:-500}; size=${2:-200}
export SOP_LLM_URL=http://127.0.0.1:18080/u/qwen SOP_LLM_PURPOSE=sop:semantic-train-ask SOP_LLM_PRIORITY=50
work=$SOP_NLU_LOCAL_DATA/semantic-goal/train-ask
run=2026-12-08-train-ask
tool=tests/benchmark/semantic-goal/train-ask.mjs
[ -s "$work/candidates.jsonl" ] || { echo "no candidates: run ask-select.mjs first"; exit 1; }
for ((k = 0; k < maxBatches; k++)); do
  [ -e "$work/STOP" ] && { echo "STOP file found ($(date -Is))"; break; }
  node "$tool" status > /dev/null && status=0 || status=$?
  [ "$status" = 3 ] && { echo "candidates used up ($(date -Is))"; break; }
  # the next batch: the first one without a report (a batch stopped half way is asked again)
  n=1; while [ -e "$SOP_NLU_RUNS/$run/batches/b$(printf %04d "$n").json" ]; do n=$((n + 1)); done
  echo "batch b$(printf %04d "$n") ($(date -Is))"
  if ! node --max-old-space-size=8000 "$tool" batch "$n" --size "$size" --commit; then
    fails=$((${fails:-0} + 1)); echo "batch $n failed ($fails in a row; $(date -Is))"
    [ "$fails" -ge 3 ] && exit 1
    continue
  fi
  fails=0
done
echo "done ($(date -Is))"
