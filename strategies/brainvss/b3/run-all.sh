#!/usr/bin/env bash
# brainVSS B3: every run, one GPU job at a time through tools/gpu-run.sh (a finished run is skipped).
#   strategies/brainvss/b3/run-all.sh [run names...]
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
B3=$SOP_NLU_LOCAL_DATA/brainvss/b3; PY=/home/salboaie/nlp-venv/bin/python; R=$SOP_NLU_LOCAL_DATA/rvss/model
T="strategies/brainvss/b3/train.py --data d19nf --dev-split fresh-f --k2 64 --hmm $R/stations.jsonl,$R/stations-fresh-f.jsonl --epochs 2"
declare -A RUN=(
  [a19b]="--eval-only --by-decision --eval-from $R/vsa2k2hmm-a19b"
  [control-s1]="--seed 1" [control-s2]="--seed 2" [control-s3]="--seed 3"
  [vote-s1]="--seed 1 --vote" [vote-s2]="--seed 2 --vote" [vote-s3]="--seed 3 --vote"
)
ORDER=(a19b control-s1 vote-s1 control-s2 vote-s2 control-s3 vote-s3)
[ $# -gt 0 ] && ORDER=("$@")
mkdir -p $B3/runs
for r in "${ORDER[@]}"; do
  [ -n "${RUN[$r]+x}" ] || { echo "unknown run $r"; continue; }
  { [ -f $B3/runs/$r/by-decision.json ] || [ -f $B3/runs/$r/by-decision-d19nf-fresh-f.json ]; } && { echo "skip $r"; continue; }
  echo "$(date +%T) start $r: ${RUN[$r]}"
  tools/gpu-run.sh $PY $T --out $B3/runs/$r ${RUN[$r]} > $B3/runs/$r.log 2>&1; rc=$?; echo "$(date +%T) end $r exit $rc"
done
