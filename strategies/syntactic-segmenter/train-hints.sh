#!/bin/bash
# The semantic-goal hint heads of syntacticSegmenter (hints.py): build the data, train on the CPU beside the frozen trunk
# that brainVSS's installed models carry, measure on the held-out source ids, and check parity (the brainVSS channel
# with the hint heads equals the channel alone). Run as the pworker job kind workflows/jobs/segmenter-hints-train.md.
#   strategies/syntactic-segmenter/train-hints.sh <out-dir> [layers] [epochs] [trunk model dir]
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd "$(dirname "$0")/../.."
OUT=$1; LAYERS=${2:-1}; EPOCHS=${3:-40}; TRUNK=${4:-$SOP_NLU_LOCAL_DATA/brainvss/model/combvss-current}
PY=${PY:-$HOME/nlp-venv/bin/python}
D=$SOP_NLU_LOCAL_DATA/syntactic-segmenter/hints
mkdir -p "$OUT"
[ -s $D/data.jsonl ] || node strategies/syntactic-segmenter/hints-data.mjs $D/data.jsonl
CUDA_VISIBLE_DEVICES= $PY -u strategies/syntactic-segmenter/hints.py train --trunk "$TRUNK" --data $D/data.jsonl --out "$OUT" \
  --layers "$LAYERS" --epochs "$EPOCHS" --tokens 1024 --device cpu --threads 6 2>&1 | tee "$OUT/train.log"
CUDA_VISIBLE_DEVICES= $PY -u strategies/syntactic-segmenter/hints.py measure --trunk "$TRUNK" --hints "$OUT/hints.pt" --data $D/data.jsonl --out "$OUT/measure.json" --device cpu --threads 6 > "$OUT/measure.log"
CUDA_VISIBLE_DEVICES= $PY -u strategies/syntactic-segmenter/hints.py parity --trunk "$TRUNK" --hints "$OUT/hints.pt" --data $D/data.jsonl --limit 300 --threads 1 | tee "$OUT/parity.json"
