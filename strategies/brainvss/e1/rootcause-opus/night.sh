#!/usr/bin/env bash
# brainVSS E1 root cause (Opus), the night runs (owner's decision, 2026-11-30): one epoch from e1c each, one GPU job at a
# time through tools/gpu-run.sh; each run's greedy decoding of the dev split and fresh f (one CPU process) runs while the
# next one trains.
#   control   e1c-cont-s1   e1c + one epoch, nothing new (every extra epoch has given ~+1 point)
#   (a)       e1c-gm1024-s1 the pair memories G1, G2 with 1024 slots (from e1c's 256, repeated)
#   (a)       e1c-pl-s1     the two pair codes also read by a linear map beside G1, G2
#   strategies/brainvss/e1/rootcause-opus/night.sh [run names...]
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e1; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e1
O=$SOP_NLU_LOCAL_DATA/brainvss/rootcause-opus; ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl
declare -A ARGS=([e1c-cont-s1]="" [e1c-gm1024-s1]="--gm 1024" [e1c-pl-s1]="--pairlin")
runs=("$@"); [ ${#runs[@]} -eq 0 ] && runs=(e1c-cont-s1 e1c-gm1024-s1 e1c-pl-s1)
decode() {   # run, set (dev | fresh-f), tag, extra args
  local run=$1 set_=$2 tag=$3; shift 3; local out=$O/decode/$run-$set_-$tag; mkdir -p $O/decode
  if [ "$set_" = dev ]; then IN=$E/dev.jsonl; GOLD=$E/dev.jsonl; G="--gold $GOLD"; else IN=$R/fresh-f-inputs.jsonl; GOLD=$SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl; G="--gold $GOLD"; fi   # labels replayed from the fresh-f moves (readLabels no longer fits in memory)
  CUDA_VISIBLE_DEVICES= $PY $S/decode.py $E/runs/$run $IN $ST $out-decoded.jsonl --beam 1 "$@" > $out.log 2>&1
  node --max-old-space-size=10000 $S/write.mjs $out-decoded.jsonl $out-outputs.jsonl $G > $out-write.json
  CUDA_VISIBLE_DEVICES= $PY $S/measure.py $out-decoded.jsonl $out-outputs.jsonl $GOLD $out-measure.json > /dev/null
  echo "$(date +%T) decoded $run $set_ $tag"
}
decodes() { local run=$1; [ -f $O/decode/$run-dev-b1-measure.json ] || decode $run dev b1; [ -f $O/decode/$run-fresh-f-b1-measure.json ] || decode $run fresh-f b1; }
dpid=
# the baseline e1c-s1 decoded with the same decode.py as the new runs (decode.py's contexts changed since e1c's own decodes)
[ -f $O/decode/e1c-s1-fresh-f-b1-measure.json ] || { decodes e1c-s1 & dpid=$!; }
for run in "${runs[@]}"; do
  if [ ! -f $E/runs/$run/result.json ]; then
    echo "$(date +%T) train $run ${ARGS[$run]}"
    tools/gpu-run.sh $PY $S/train.py --train $E/v3/train --eval $E/v3/fresh-f --out $E/runs/$run --epochs 1 --seed 1 --bs 128 --lr 0.005 \
      --holder --stack --init $E/runs/e1c-s1 ${ARGS[$run]} > $E/runs/$run.log 2>&1
    echo "$(date +%T) trained $run exit $?"
  fi
  [ -n "$dpid" ] && wait $dpid
  decodes $run & dpid=$!
done
[ -n "$dpid" ] && wait $dpid
