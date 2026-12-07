#!/usr/bin/env bash
# brainVSS B1: every run of the README's tables, one GPU job at a time through tools/gpu-run.sh.
#   strategies/brainvss/b1/run-all.sh [run names...]     (default: all, in this order; a finished run is skipped)
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
B=$SOP_NLU_LOCAL_DATA/brainvss/b1; PY=/home/salboaie/nlp-venv/bin/python
T="strategies/brainvss/b1/train.py --train $B/train --eval $B/fresh-f"
declare -A RUN=(
  [full-s1]="--epochs 2 --seed 1"
  [full-rollin-s1]="--epochs 2 --seed 1 --rollin 0.5"
  [depth2-s1]="--epochs 2 --seed 1 --max-depth 2"
  [s60k-base]="--limit 60000 --epochs 2"
  [s60k-no-opener]="--limit 60000 --epochs 2 --drop opener"
  [s60k-no-pair]="--limit 60000 --epochs 2 --drop pair"
  [s60k-no-path]="--limit 60000 --epochs 2 --drop path"
  [s60k-no-backward]="--limit 60000 --epochs 2 --drop backward"
  [s60k-no-beacon]="--limit 60000 --epochs 2 --drop beacon"
  [s60k-no-distance]="--limit 60000 --epochs 2 --no-dist"
  [s60k-M64]="--limit 60000 --epochs 2 --M 64"
  [s60k-no-cos]="--limit 60000 --epochs 2 --cos 0"
  [full-s2]="--epochs 2 --seed 2"
  [full-s3]="--epochs 2 --seed 3"
  [full-rollin-s2]="--epochs 2 --seed 2 --rollin 0.5"
  [full-rollin-s3]="--epochs 2 --seed 3 --rollin 0.5"
  [s60k-base-s2]="--limit 60000 --epochs 2 --seed 2"
  [s60k-base-s3]="--limit 60000 --epochs 2 --seed 3"
  [s60k-no-beacon-s2]="--limit 60000 --epochs 2 --seed 2 --drop beacon"
  [s60k-beacon-kind]="--limit 60000 --epochs 2 --beacon-kind"
  [s60k-beacon-filled]="--limit 60000 --epochs 2 --beacon-filled"
  [s60k-beacon-kind-filled]="--limit 60000 --epochs 2 --beacon-kind --beacon-filled"
  [full-no-beacon-s1]="--epochs 2 --seed 1 --drop beacon"
  [full-beacon-kind-filled-s1]="--epochs 2 --seed 1 --beacon-kind --beacon-filled"
  [s60k-beacon-raw]="--limit 60000 --epochs 2 --beacon-raw"
  [full-beacon-raw-s1]="--epochs 2 --seed 1 --beacon-raw"
  [full-beacon-raw-s2]="--epochs 2 --seed 2 --beacon-raw"
  [full-beacon-raw-s3]="--epochs 2 --seed 3 --beacon-raw"
  [full-no-beacon-s2]="--epochs 2 --seed 2 --drop beacon"
  [full-no-beacon-s3]="--epochs 2 --seed 3 --drop beacon"
)
ORDER=(full-s1 full-rollin-s1 depth2-s1 s60k-base s60k-no-opener s60k-no-pair s60k-no-path s60k-no-backward s60k-no-beacon
       s60k-no-distance s60k-M64 s60k-no-cos full-s2 full-s3 s60k-beacon-kind-filled s60k-beacon-kind s60k-beacon-filled
       s60k-base-s2 s60k-base-s3 s60k-no-beacon-s2 s60k-beacon-raw full-no-beacon-s1 full-beacon-raw-s1 full-beacon-raw-s2 full-beacon-raw-s3 full-no-beacon-s2 full-no-beacon-s3)
[ $# -gt 0 ] && ORDER=("$@")
mkdir -p $B/runs
for r in "${ORDER[@]}"; do
  [ -f $B/runs/$r/result.json ] && { echo "skip $r"; continue; }
  [ -n "${RUN[$r]+x}" ] || { echo "unknown run $r"; continue; }
  echo "$(date +%T) start $r: ${RUN[$r]}"
  tools/gpu-run.sh $PY $T --out $B/runs/$r ${RUN[$r]} > $B/runs/$r.log 2>&1; rc=$?; echo "$(date +%T) end $r exit $rc"
done
