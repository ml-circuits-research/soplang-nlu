#!/usr/bin/env bash
# B1, plan step 10: the `links` head of syntacticSegmenter. The pretrained segmenter p0 (fold 0; the model inside brainVSS c22)
# gets three new heads at linking words (role, order/position relation, polarity) and a short training (2 epochs) on the
# fold-0 rows of links-data.mjs mixed with as many ordinary fold-0 rows of data.jsonl, every other head trained too.
# Held out: the fold-1 links rows (measure-links), and the syntax heads on fold 1 (measure, against p0). Evaluation texts
# are never used: links-data.mjs and data.jsonl exclude them; the real-segment dev set is excluded here as well.
# GPU through tools/gpu-run.sh, refusing to start while another process uses the GPU.
#   SNAPC=<commit> bash run-scripts/2026-12-06-noise-revisit/train-links.sh
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
N=/home/salboaie/work/sopworlds/soplang-nlu; cd $N
SNAPC=${SNAPC:?snapshot commit}
L=$SOP_NLU_LOCAL_DATA/syntactic-segmenter/links; out=$L/p0-links; S=$L/snap-$SNAPC
PY=/home/salboaie/nlp-venv/bin/python
[ -s $L/data.jsonl ] || { echo "run links-data.mjs first" >&2; exit 1; }
[ ! -e $out/tagger.pt ] || { echo "exists: $out/tagger.pt" >&2; exit 1; }
[ -d $S ] || { mkdir -p $S; git archive "$SNAPC" strategies/syntactic-segmenter strategies/brainvss/ctxrole strategies/cutter | tar -x -C $S; }
mkdir -p $out
tools/gpu-run.sh bash -ec '
  active=$(nvidia-smi --query-compute-apps=pid --format=csv,noheader)
  [[ -z "$active" ]] || { echo "GPU compute PIDs already active: $active" >&2; exit 1; }
  exec systemd-run --user --scope -q -p MemoryMax=60G "$@"
' links "$PY" "$S/strategies/syntactic-segmenter/segmenter.py" train-links --init-ckpt $SOP_NLU_LOCAL_DATA/segmenter-pretrain/p0 \
  --links-data $L/data.jsonl --data $SOP_NLU_LOCAL_DATA/syntactic-segmenter/data.jsonl --exclude-csv $SOP_NLU_RUNS/2026-12-04-real-segments-dev/segments.csv \
  --epochs 2 --lr 0.0003 --mix 1.0 --seed 1 --out $out > $out/train.log 2>&1
echo TRAINED
