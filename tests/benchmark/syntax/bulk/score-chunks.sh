#!/bin/bash
# Bulk labelling, step 3: the ModernBERT verifier (.local-data/verifier/models/final) scores every joined chunk that
# has no scores yet (score-in-XX.jsonl -> scored-XX.jsonl), on the GPU, in one job under tools/gpu-run.sh (one GPU job
# at a time on the machine; the job ends when the chunks waiting now are scored).
#   tests/benchmark/syntax/bulk/score-chunks.sh
R=/home/salboaie/work/sopworlds/soplang-nlu; D=$R/.local-data/bulk-general/chunks; PY=/home/salboaie/nlp-venv/bin/python
cd $R
exec tools/gpu-run.sh bash -c '
for f in $(ls '$D'/score-in-*.jsonl | sort); do
  x=${f##*/score-in-}; x=${x%.jsonl}
  [ -s '$D'/scored-$x.jsonl ] && continue
  echo "chunk $x $(date +%T)" >> '$D'/score.log
  '$PY' tests/benchmark/syntax/verifier/score.py --in $f --out '$D'/scored-$x.jsonl.part --device cuda >> '$D'/score.log 2>&1 && mv '$D'/scored-$x.jsonl.part '$D'/scored-$x.jsonl
done
echo "scored $(date +%T)" >> '$D'/score.log'
