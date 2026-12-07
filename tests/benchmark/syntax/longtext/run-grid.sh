#!/bin/bash
# The k x margin grid on the dev half of the file-consecutive texts, in 3 CPU processes (one shard each).
#   bash tests/benchmark/syntax/longtext/run-grid.sh [texts.jsonl] [out folder]
set -e
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
R=/home/salboaie/work/sopworlds/soplang-nlu; PY=/home/salboaie/nlp-venv/bin/python
T=${1:-$SOP_NLU_LOCAL_DATA/longtext/files/texts.jsonl}; O=${2:-$SOP_NLU_LOCAL_DATA/longtext/files}
CFG="k=0,m=0;k=0,m=1;k=0,m=2;k=0,m=4;k=2,m=0;k=2,m=1;k=2,m=2;k=2,m=4;k=4,m=0;k=4,m=1;k=4,m=2;k=4,m=4;k=8,m=0;k=8,m=1;k=8,m=2;k=8,m=4"
export CUDA_VISIBLE_DEVICES=""
for i in 0 1 2; do
  $PY $R/tests/benchmark/syntax/longtext/stream.py $T $O/dev-grid-$i.jsonl --half dev --shard $i/3 --configs "$CFG" > $O/dev-grid-$i.log 2>&1 &
  echo "shard $i pid $!"
done
wait
