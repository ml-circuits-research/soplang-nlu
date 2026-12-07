#!/usr/bin/env bash
# brainVSS E7b: every step, with the exact commands (large files under $SOP_NLU_LOCAL_DATA/brainvss/e7b/, git-ignored).
# Reuses E7's code (../e7/) and data ($SOP_NLU_LOCAL_DATA/brainvss/e7/). At most 3 CPU processes; GPU jobs only through
# tools/gpu-run.sh, one at a time.
#   run.sh decode <model> <inputs> <tag> [decode.py args]   the reader's beam (8) and n-best (8), CPU, 3 processes
#   run.sh inst <inputs> <decoded> <prefix> [--no-gold]       histories as E1 records
#   run.sh train <run> [train.py args]                        GPU (dev: e7a's own dev beam unless --dev is given)
#   run.sh eval <run> <model> <dev prefix>                    dev measures (chooser, coverage, reader) of a model on a beam
#   run.sh trace <model> <out> [trace.py args]                where the accepted history leaves the beam (400 dev messages)
#   run.sh parity <model> <prefix> <out.json>                 decoder vs teacher-forced scores
#   run.sh heldout <model> <tag> <fresh-f|nlu3k> [decode args] decode, records, text stars, chooser comparison, reader readings
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e7; E2=$SOP_NLU_LOCAL_DATA/brainvss/e7b; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e7; S2=strategies/brainvss/e7b
ST=$E/stations-e7.jsonl; T=$E/targets-r1.npz
case "$1" in
decode)
  model=$2; in=$3; tag=$4; shift 4; mkdir -p $E2/decode
  for i in 0 1 2; do CUDA_VISIBLE_DEVICES= $PY strategies/brainvss/e1/decode.py $model $in $ST $E2/decode/$tag.part$i --shard $i/3 --beam 8 --nbest 8 --branch 4 "$@" > $E2/decode/$tag.part$i.log 2>&1 & done
  wait; cat $E2/decode/$tag.part0 $E2/decode/$tag.part1 $E2/decode/$tag.part2 > $E2/decode/$tag.jsonl ;;
inst)
  in=$2; dec=$3; out=$4; shift 4
  CUDA_VISIBLE_DEVICES= $PY $S/prep_inst.py $in $dec $ST $out --workers 3 "$@" ;;
train)
  run=$2; shift 2; mkdir -p $E2/runs
  tools/gpu-run.sh $PY $S/train.py --dev-targets $T --out $E2/runs/$run "$@" > $E2/runs/$run.log 2>&1 ;;
eval)
  run=$2; model=$3; dev=$4; mkdir -p $E2/runs
  tools/gpu-run.sh $PY $S/train.py --eval-only --dev $dev --dev-targets $T --init $model --out $E2/runs/$run > $E2/runs/$run.log 2>&1 ;;
trace)
  model=$2; out=$3; shift 3
  $PY $S2/trace.py $model $E/inputs-r1-dev.jsonl $ST $out --n 400 "$@" ;;
parity)
  tools/gpu-run.sh $PY $S2/parity.py $2 $3 $4 ;;
heldout)
  model=$2; tag=$3; set_=$4; shift 4
  in=$E/inputs-$set_.jsonl; pool=$set_; [ "$set_" = nlu3k ] && pool=nlu
  [ -s $E2/decode/$set_-$tag.jsonl ] || bash $0 decode $model $in $set_-$tag "$@"
  [ -s $E2/inst-$set_-$tag.npz ] || bash $0 inst $in $E2/decode/$set_-$tag.jsonl $E2/inst-$set_-$tag --no-gold
  tools/gpu-run.sh $PY $S/score.py $model $E2/inst-$set_-$tag $E/pool-$pool-targets.npz $E2/$tag-$set_-scores.jsonl --hist-out $E2/$tag-$set_-hist.jsonl ;;
*) echo "usage: see the header"; exit 1 ;;
esac
