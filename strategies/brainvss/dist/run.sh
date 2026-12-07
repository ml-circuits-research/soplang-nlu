#!/usr/bin/env bash
# brainVSS dist: the whole experiment on CPU (no GPU, at most 4 processes of one thread each for the probes).
#   strategies/brainvss/dist/run.sh [probes]      (with "probes": only the probes, the data being there)
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
PY=/home/salboaie/nlp-venv/bin/python; D=$SOP_NLU_LOCAL_DATA/brainvss/dist; S=strategies/brainvss/dist
export CUDA_VISIBLE_DEVICES=
if [ "${1:-}" != probes ]; then
  node $S/tokens.mjs
  $PY $S/vectors.py $D/tokens.txt $D
  $PY $S/probe_data.py $D
fi
rm -rf $D/probes; mkdir -p $D/probes
# feature set and vector size; S, S+V, S+I, S+V+I are the asked ones; S+Vt, S+I3, S+Vw, V, S+R are added (README.md) (README.md)
SETS="S:64 S+V:64 S+V:128 S+Vt:64 S+I:64 S+V+I:64 S+V+I:128 S+I3:64 S+Vw:64 V:64 S+R:64"
for seed in 1 2 3; do for t in key first last opens closes; do for s in $SETS; do
  echo "--feat ${s%%:*} --dim ${s##*:} --target $t --seed $seed"
done; done; done | xargs -P 4 -L 1 $PY $S/probe.py $D > $D/probes/log.txt 2>&1
$PY $S/tables.py $D > $D/tables.md
cp $D/tables.md $D/probes/results.jsonl $D/vectors.json $D/neighbours.txt $D/probe-data.json $D/tokens.count.json $S/results/
