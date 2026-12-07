#!/usr/bin/env bash
# brainVSS E7b: a model's own beam on the 400 traced dev messages (length-stratified), its records and its dev measures
# (coverage, chooser, reader).   dev400.sh <tag> <model dir> [decode.py args]   (NPROC CPU processes, default 2, then one GPU job)
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e7; E2=$SOP_NLU_LOCAL_DATA/brainvss/e7b; PY=/home/salboaie/nlp-venv/bin/python
tag=$1; model=$2; shift 2
in=$E2/inputs-dev400.jsonl; out=$E2/decode/dev400-$tag
K=${NPROC:-2}
for i in $(seq 0 $((K-1))); do CUDA_VISIBLE_DEVICES= $PY strategies/brainvss/e1/decode.py $model $in $E/stations-e7.jsonl $out.part$i --shard $i/$K --beam 8 --nbest 8 --branch 4 "$@" > $out.part$i.log 2>&1 & done
wait; cat $(for i in $(seq 0 $((K-1))); do echo $out.part$i; done) > $out.jsonl
CUDA_VISIBLE_DEVICES= $PY strategies/brainvss/e7/prep_inst.py $in $out.jsonl $E/stations-e7.jsonl $E2/inst-dev400-$tag --workers 2 > /dev/null
tools/gpu-run.sh $PY strategies/brainvss/e7/train.py --eval-only --dev $E2/inst-dev400-$tag --dev-targets $E/targets-r1.npz --init $model --out $E2/runs/dev400-$tag > $E2/runs/dev400-$tag.log 2>&1
