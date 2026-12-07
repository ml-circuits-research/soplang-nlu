#!/bin/bash
# Calibration: rVSS a19b decodes the population chunk by chunk on the CPU (resumable: a chunk with outputs is skipped).
#   tests/benchmark/syntax/calibrate/decode-chunks.sh [workers, default 2]
set -e
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
R=/home/salboaie/work/sopworlds/soplang-nlu; D=$SOP_NLU_LOCAL_DATA/calibrate/chunks; PY=/home/salboaie/nlp-venv/bin/python; w=${1:-2}
cd $R
for f in $D/inputs-*.jsonl; do
  x=${f##*/inputs-}; x=${x%.jsonl}
  [ -s $D/outputs-$x.jsonl ] && continue
  PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES= $PY strategies/rvss/model/decode.py $SOP_NLU_LOCAL_DATA/rvss/model/vsa2k2hmm-a19b $f $D/decoded-$x.jsonl --workers $w >> $D/decode.log 2>&1
  node strategies/rvss/model/io.mjs write $D/decoded-$x.jsonl $D/outputs-$x.jsonl.part >> $D/decode.log && mv $D/outputs-$x.jsonl.part $D/outputs-$x.jsonl
  rm -f $D/decoded-$x.jsonl
  echo "chunk $x done $(date +%T)" >> $D/decode.log
done
cat $D/outputs-*.jsonl > $SOP_NLU_LOCAL_DATA/calibrate/rvss-a19b-outputs.jsonl
echo "all done $(date +%T)" >> $D/decode.log
