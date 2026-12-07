#!/usr/bin/env bash
# brainVSS E1, the repairs of ROOT-CAUSE.md, with the exact commands (night of 2026-11-30). Large files under
# $SOP_NLU_LOCAL_DATA/brainvss/ (git-ignored). Names: e1l = E1 on "live" records (prep.py --live: every context is the wire's
# members as they stand at the decision; records v4); the control is e1c-cont-s1 (e1c + one epoch on the old records
# v3, trained by rootcause-opus/night.sh with the same arguments).
#   night.sh prep                      records v4 of the training set (fresh f: prep.py eval ... --live, seconds)
#   night.sh train <run> [args]        one epoch from e1c-s1 on v4, GPU through tools/gpu-run.sh (it queues)
#   night.sh decode <run> <dev|fresh-f> <tag> [decode.py args]     greedy decode on the CPU (2 processes), circuits, measures
#   night.sh classes <tag> name=decoded.jsonl ...                  grouping by class of message and at coordination words
set -uo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
E=$SOP_NLU_LOCAL_DATA/brainvss/e1; R=$SOP_NLU_LOCAL_DATA/rvss/model; PY=/home/salboaie/nlp-venv/bin/python; S=strategies/brainvss/e1
O=$SOP_NLU_LOCAL_DATA/brainvss/rootcause; ST=$R/stations.jsonl,$R/stations-fresh-f.jsonl
case "$1" in
prep)
  mkdir -p $E/v4
  CUDA_VISIBLE_DEVICES= $PY $S/prep.py eval $SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl $ST $E/v4/fresh-f --workers 1 --live > $E/v4/prep-fresh-f.log 2>&1
  CUDA_VISIBLE_DEVICES= $PY $S/prep.py train $R/distill19s.jsonl $ST $E/v4/train --exclude $R/fresh-f-inputs.jsonl --workers 1 --live > $E/v4/prep-train.log 2>&1 ;;
train)
  run=$2; shift 2
  tools/gpu-run.sh $PY $S/train.py --train $E/v4/train --eval $E/v4/fresh-f --out $E/runs/$run --epochs 1 --seed 1 --bs 128 --lr 0.005 \
    --holder --stack --init $E/runs/e1c-s1 "$@" > $E/runs/$run.log 2>&1 ;;
decode)
  run=$2; set_=$3; tag=$4; shift 4; out=$O/decode/$run-$set_-$tag; mkdir -p $O/decode
  if [ "$set_" = dev ]; then IN=$E/dev.jsonl; GOLD=$E/dev.jsonl; G="--gold $GOLD"; else IN=$R/fresh-f-inputs.jsonl; GOLD=$SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl; G="--gold $GOLD"; fi   # exact against the circuit the label's moves write (reading every label needs more than 8 GB of heap since the bulk labelling)
  for i in 0 1; do CUDA_VISIBLE_DEVICES= $PY $S/decode.py $E/runs/$run $IN $ST $out.part$i --shard $i/2 --beam 1 "$@" > $out.part$i.log 2>&1 & done
  wait
  cat $out.part0 $out.part1 > $out-decoded.jsonl; rm -f $out.part0 $out.part1
  node --max-old-space-size=8000 $S/write.mjs $out-decoded.jsonl $out-outputs.jsonl $G > $out-write.json
  CUDA_VISIBLE_DEVICES= $PY $S/measure.py $out-decoded.jsonl $out-outputs.jsonl $GOLD $out-measure.json > /dev/null
  $PY -c "import json; d=json.load(open('$out-measure.json'))['all']; print('$run $set_ $tag', {k: d[k] for k in ('valid %', 'exact % (of decoded messages)', 'grouping exact %', 'label coordinations found exactly (conjuncts and holder) %')})" ;;
classes)
  tag=$2; shift 2
  $PY $S/rootcause/classes.py $SOP_NLU_LOCAL_DATA/brainvss/b1/fresh-f.jsonl $O/classes-$tag.json "$@" ;;
*) echo "usage: night.sh prep | train <run> [args] | decode <run> <dev|fresh-f> <tag> [args] | classes <tag> name=decoded.jsonl ..."; exit 1 ;;
esac
