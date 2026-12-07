#!/usr/bin/env bash
# brainVSS E1 root cause (Opus), fix (c): greedy decoding with decode.py --relax-head (a nominal with no head may close),
# dev split and fresh f, for a run (default e1c-s1); compare with night.sh's decodes of the same run without it.
#   strategies/brainvss/e1/rootcause-opus/relax.sh [run]
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e1; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e1
O=$SOP_NLU_LOCAL_DATA/brainvss/rootcause-opus; ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl; run=${1:-e1c-s1}
for set_ in dev fresh-f; do
  out=$O/decode/$run-$set_-b1relax; mkdir -p $O/decode
  if [ "$set_" = dev ]; then IN=$E/dev.jsonl; GOLD=$E/dev.jsonl; G="--gold $GOLD"; else IN=$R/fresh-f-inputs.jsonl; GOLD=$SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl; G="--gold $GOLD"; fi   # labels replayed from the fresh-f moves (readLabels no longer fits in memory)
  [ -f $out-measure.json ] && continue
  CUDA_VISIBLE_DEVICES= $PY $S/decode.py $E/runs/$run $IN $ST $out-decoded.jsonl --beam 1 --relax-head > $out.log 2>&1
  node --max-old-space-size=10000 $S/write.mjs $out-decoded.jsonl $out-outputs.jsonl $G > $out-write.json
  CUDA_VISIBLE_DEVICES= $PY $S/measure.py $out-decoded.jsonl $out-outputs.jsonl $GOLD $out-measure.json > /dev/null
  echo "$(date +%T) decoded $run $set_ relax"
done
