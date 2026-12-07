#!/usr/bin/env bash
# brainVSS E1, the walk made able to write what the labels contain (ROOT-CAUSE.md cause 2): rVSS's reopen and point moves
# (prep.py --rp, train.py --rp: the open gate's reopen option and the point gate, with their choices among candidates)
# and the message level described like a wire (prep.py --mwire, so that decode.py --end-open can see the top wires a
# coordination after the last word would gather). Records v5 = --live --rp --mwire.
# Names: e1rp-k<k> = E1 with these, after k epochs with the stack parts; its control is e1l-k<k> (rootcause/matched.sh),
# trained from the same init for the same epoch on the records v4.
#   rp.sh prep                          records v5 (fresh f, then the training set; CPU, 1 process, ~10 min)
#   rp.sh train <run> <init run> [args] one epoch on v5 (GPU through tools/gpu-run.sh)
#   rp.sh decode <run> <dev|fresh-f>    greedy decode with --end-open (night.sh decode, tag b1eo)
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e1; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e1
ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl
case "$1" in
prep)
  mkdir -p $E/v5
  CUDA_VISIBLE_DEVICES= $PY $S/prep.py eval $SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl $ST $E/v5/fresh-f --workers 1 --live --rp --mwire > $E/v5/prep-fresh-f.log 2>&1
  CUDA_VISIBLE_DEVICES= $PY $S/prep.py train $R/distill19s.jsonl $ST $E/v5/train --exclude $R/fresh-f-inputs.jsonl --workers 1 --live --rp --mwire > $E/v5/prep-train.log 2>&1 ;;
train)
  run=$2; init=$3; shift 3; mkdir -p $E/runs/$run
  tools/gpu-run.sh $PY $S/train.py --train $E/v5/train --eval $E/v5/fresh-f --out $E/runs/$run --epochs 1 --seed 1 --bs 128 --lr 0.005 \
    --holder --stack --rp --mwire --init $E/runs/$init "$@" > $E/runs/$run.log 2>&1 ;;
decode)
  $S/rootcause/night.sh decode $2 $3 b1eo --end-open ;;
*) echo "usage: rp.sh prep | train <run> <init run> [args] | decode <run> <dev|fresh-f>"; exit 1 ;;
esac
