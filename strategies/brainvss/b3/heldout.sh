#!/usr/bin/env bash
# The honest a19b: rVSS's pilot trained without the fresh-f texts, following a19b's chain (d9f from scratch, then one or
# two epochs per stage, each fine-tuned from the previous with lr 0.005 / 0.002: dag12 +1, g15 +1, a17 +2, a19b +2, about
# 8 epochs in all). Here: control-s1 (2 epochs from scratch on d19nf) is epoch 2; every further epoch is one stage from
# the previous (heldout-e<k>). After each epoch fresh f is decoded in free running (beam 4, CPU, 1 worker) and measured
# with the two-reading rule (two-readings.mjs); the decode of epoch k runs while epoch k+1 trains.
#   strategies/brainvss/b3/heldout.sh [last epoch, default 8]
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
B3=$SOP_NLU_LOCAL_DATA/brainvss/b3; PY=/home/salboaie/nlp-venv/bin/python; R=$SOP_NLU_LOCAL_DATA/rvss/model; last=${1:-8}
T="strategies/brainvss/b3/train.py --data d19nf --dev-split fresh-f --k2 64 --hmm $R/stations.jsonl,$R/stations-fresh-f.jsonl"
mkdir -p $B3/decode
decode() {   # model dir, name
  PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES= $PY strategies/rvss/model/decode.py $1 $R/fresh-f-inputs.jsonl $B3/decode/$2-decoded.jsonl --workers 1 --beam 4 > $B3/decode/$2.log 2>&1
  node strategies/rvss/model/io.mjs write $B3/decode/$2-decoded.jsonl $B3/decode/$2-outputs.jsonl >> $B3/decode/$2.log 2>&1
  node --max-old-space-size=6000 strategies/brainvss/b3/two-readings.mjs $B3/decode/$2-outputs.jsonl $B3/decode/$2-two-readings.json > /dev/null 2>&1
  echo "$(date +%T) decoded $2"
}
prev=$B3/runs/control-s1; dpid=
for k in $(seq 3 $last); do
  out=$B3/runs/heldout-e$k
  if [ ! -f $out/by-decision.json ]; then
    echo "$(date +%T) start heldout-e$k from $prev"
    tools/gpu-run.sh $PY $T --init $prev --out $out --epochs 1 --lr 0.005 --lr-scalar 0.002 > $out.log 2>&1; echo "$(date +%T) end heldout-e$k exit $?"
  fi
  [ -n "$dpid" ] && wait $dpid
  [ -f $B3/decode/heldout-e$k-two-readings.json ] || { decode $out heldout-e$k & dpid=$!; }
  prev=$out
done
[ -n "$dpid" ] && wait $dpid
