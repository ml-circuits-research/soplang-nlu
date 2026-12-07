#!/usr/bin/env bash
# brainVSS B3r: the GPU jobs, one at a time through tools/gpu-run.sh (each waits for the lock and exits when done).
# 1. ModernBERT trained without set A (mb-noA: set B of B2's registry rows), as the verifier README trains holdout-e5
#    (5 epochs, dev share 0.05); at the end it scores both candidate pools (eval-fresh, eval-regA).
# 2. ModernBERT holdout-e5 (the measuring model) on both pools.
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
O=$SOP_NLU_LOCAL_DATA/brainvss/b3r; PY=/home/salboaie/nlp-venv/bin/python; V=$PWD/tests/benchmark/syntax/verifier
if [ ! -f $O/mb-noA/scores-regA.jsonl ]; then
  (cd $V && ../../../../tools/gpu-run.sh $PY train.py --data $O/mb-noA-data --out $O/mb-noA --epochs 5 --dev-share 0.05) > $O/mb-noA.log 2>&1
fi
for p in fresh regA; do
  f=$O/pool-fresh-f-circuits.jsonl; [ $p = regA ] && f=$O/regpool-circuits.jsonl
  [ -f $O/mb-e5-$p.jsonl ] || tools/gpu-run.sh $PY $V/score.py --in $f --out $O/mb-e5-$p.jsonl \
    --model $SOP_NLU_LOCAL_DATA/verifier/models/holdout-e5 --device cuda > $O/mb-e5-$p.log 2>&1
done
echo done
