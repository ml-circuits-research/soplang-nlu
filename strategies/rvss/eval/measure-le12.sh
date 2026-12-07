#!/bin/bash
# rvss: free running on the dev-B messages of at most 12 words (M2b/M2c stage one), for one model.
#   strategies/rvss/eval/measure-le12.sh <model name under $SOP_NLU_LOCAL_DATA/rvss/model/> [workers]
set -e
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
R=/home/salboaie/work/sopworlds/soplang-nlu; M=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python
name=$1; w=${2:-12}; out=$SOP_NLU_LOCAL_DATA/rvss/runs/$name; mkdir -p $out
cd $R
PYTHONWARNINGS=ignore $PY strategies/rvss/model/decode.py $M/$name $M/dev-inputs-le12.jsonl $out/dev-le12-decoded.jsonl --workers $w | tee $out/dev-le12-decode.log
node strategies/rvss/model/io.mjs write $out/dev-le12-decoded.jsonl $out/dev-le12-outputs.jsonl | tee -a $out/dev-le12-decode.log
node strategies/rvss/eval/evaluate-dev.mjs $out/dev-le12-outputs.jsonl $SOP_NLU_LOCAL_DATA/rvss/distill.jsonl.gz --split dev-B --only-outputs --json $out/dev-le12-distill.json > $out/dev-le12-distill.md
grep -E '^\| all ' $out/dev-le12-distill.md | head -1
