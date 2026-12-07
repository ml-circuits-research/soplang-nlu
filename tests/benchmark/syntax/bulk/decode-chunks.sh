#!/bin/bash
# Bulk labelling, step 2: rVSS (model $SOP_NLU_LOCAL_DATA/rvss/model/current, beam from its reading.json) decodes the bulk
# population chunk by chunk on the CPU, in the order population.mjs wrote (chunk 00 = calibration candidates first).
# The model's HMM half needs every word's station posteriors (strategies/rvss/data/stations.mjs, as the live strategy
# computes them): stations-XX.jsonl per chunk, made here when missing, given to decode.py by SOP_RVSS_STATIONS.
# Resumable: a chunk with outputs is skipped. The number of workers is read before every chunk from
# $SOP_NLU_LOCAL_DATA/bulk-general/rvss/workers (default 2), so it can grow when the spaCy run ends (at most 4 CPU workers in all).
#   tests/benchmark/syntax/bulk/decode-chunks.sh
set -e
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
R=/home/salboaie/work/sopworlds/soplang-nlu; D=$SOP_NLU_LOCAL_DATA/bulk-general/rvss; PY=/home/salboaie/nlp-venv/bin/python
M=$(readlink -f $SOP_NLU_LOCAL_DATA/rvss/model/current)
cd $R
echo "model $M started $(date +%FT%T)" >> $D/decode.log
for f in $(ls $D/inputs-*.jsonl | sort); do
  x=${f##*/inputs-}; x=${x%.jsonl}
  [ -s $D/outputs-$x.jsonl ] && continue
  w=$(cat $D/workers 2>/dev/null || echo 2)
  echo "chunk $x start $(date +%T) workers $w" >> $D/decode.log
  [ -s $D/stations-$x.jsonl ] || node strategies/rvss/data/stations.mjs $D/stations-$x.jsonl $f >> $D/decode.log
  SOP_RVSS_STATIONS=$D/stations-$x.jsonl PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES= $PY strategies/rvss/model/decode.py $M $f $D/decoded-$x.jsonl --workers $w >> $D/decode.log 2>&1
  node strategies/rvss/model/io.mjs write $D/decoded-$x.jsonl $D/outputs-$x.jsonl.part >> $D/decode.log && mv $D/outputs-$x.jsonl.part $D/outputs-$x.jsonl
  rm -f $D/decoded-$x.jsonl
  echo "chunk $x done $(date +%T)" >> $D/decode.log
done
echo "all done $(date +%T)" >> $D/decode.log
