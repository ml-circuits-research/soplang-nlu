#!/usr/bin/env bash
# brainVSS B2: the verifier, end to end (README "B2"). CPU except the route book's training (tools/gpu-run.sh).
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
B=$SOP_NLU_LOCAL_DATA/brainvss/b1; B2=$SOP_NLU_LOCAL_DATA/brainvss/b2; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python
ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl,$B2/stations-b2.jsonl
# 1. registry circuits (+ one-edit corruptions), sets A / A-dev / B; fresh f's judged circuits; moves of every circuit
node --max-old-space-size=8000 strategies/brainvss/b2/export.mjs
node --max-old-space-size=6000 strategies/brainvss/b2/fresh-judged.mjs
node --max-old-space-size=8000 strategies/rvss/data/stations.mjs $B2/stations-b2.jsonl $B2/registry.jsonl
node --max-old-space-size=6000 strategies/brainvss/b2/to-moves.mjs $B2/fresh-judged.jsonl $B2/fresh-judged-moves.jsonl
node --max-old-space-size=8000 strategies/brainvss/b2/to-moves.mjs $B2/registry.jsonl $B2/registry-moves.jsonl
# 2. the route book without set A and fresh f (--beacon-raw, as B1's best)
cat $B/fresh-f.jsonl $B2/registry-A-texts.jsonl | $PY -c "import sys, json; [print(json.dumps({'text': json.loads(l)['text']})) for l in sys.stdin]" > $B2/exclude.jsonl
$PY strategies/brainvss/b1/prep.py train $R/distill19s.jsonl $R/stations.jsonl,$R/stations-fresh-f.jsonl $B2/train-noA --exclude $B2/exclude.jsonl
[ -f $B2/runs/rb-noA/model.pt ] || tools/gpu-run.sh $PY strategies/brainvss/b1/train.py --train $B2/train-noA --eval $B/fresh-f --out $B2/runs/rb-noA \
  --epochs 2 --seed 1 --beacon-raw --no-logreg > $B2/runs/rb-noA.log 2>&1
# 3. the guided score's features on the CPU (fresh f also timed one circuit at a time), the calibration, the measures
mkdir -p $B2/feat
CUDA_VISIBLE_DEVICES="" $PY strategies/brainvss/b2/features.py $B2/runs/rb-noA $B2/fresh-judged-moves.jsonl $ST $B2/feat/fresh.jsonl --threads 2 --timing 300
CUDA_VISIBLE_DEVICES="" $PY strategies/brainvss/b2/features.py $B2/runs/rb-noA $B2/registry-moves.jsonl $ST $B2/feat/registry.jsonl --threads 2
# ModernBERT holdout-e5 on the same circuits (CPU, 2 threads)
[ -f $B2/fresh-judged-modernbert.jsonl ] || CUDA_VISIBLE_DEVICES="" $PY tests/benchmark/syntax/verifier/score.py --in $B2/fresh-judged.jsonl \
  --out $B2/fresh-judged-modernbert.jsonl --model $SOP_NLU_LOCAL_DATA/verifier/models/holdout-e5 --threads 2
$PY strategies/brainvss/b2/calibrate.py $B2/feat/registry.jsonl $B2/feat/fresh.jsonl $B2/fresh-judged-modernbert.jsonl $B2/feat/calibrate.json
