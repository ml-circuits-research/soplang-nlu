#!/bin/bash
# Bulk labelling, step 2: rVSS (model .local-data/rvss/model/current, beam from its reading.json) decodes the bulk
# population chunk by chunk on the CPU, in the order population.mjs wrote (chunk 00 = calibration candidates first).
# Resumable: a chunk with outputs is skipped. The number of workers is read before every chunk from
# .local-data/bulk-general/rvss/workers (default 2), so it can grow when the spaCy run ends (at most 4 CPU workers in all).
#   tests/benchmark/syntax/bulk/decode-chunks.sh
set -e
R=/home/salboaie/work/sopworlds/soplang-nlu; D=$R/.local-data/bulk-general/rvss; PY=/home/salboaie/nlp-venv/bin/python
M=$(readlink -f $R/.local-data/rvss/model/current)
cd $R
echo "model $M started $(date +%FT%T)" >> $D/decode.log
for f in $(ls $D/inputs-*.jsonl | sort); do
  x=${f##*/inputs-}; x=${x%.jsonl}
  [ -s $D/outputs-$x.jsonl ] && continue
  w=$(cat $D/workers 2>/dev/null || echo 2)
  echo "chunk $x start $(date +%T) workers $w" >> $D/decode.log
  PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES= $PY strategies/rvss/model/decode.py $M $f $D/decoded-$x.jsonl --workers $w >> $D/decode.log 2>&1
  node strategies/rvss/model/io.mjs write $D/decoded-$x.jsonl $D/outputs-$x.jsonl.part >> $D/decode.log && mv $D/outputs-$x.jsonl.part $D/outputs-$x.jsonl
  rm -f $D/decoded-$x.jsonl
  echo "chunk $x done $(date +%T)" >> $D/decode.log
done
echo "all done $(date +%T)" >> $D/decode.log
